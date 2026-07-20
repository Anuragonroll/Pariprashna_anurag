const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const mongoose = require('mongoose');
const Question = require('../models/Question');
const Answer = require('../models/Answer');
const Tag = require('../models/Tag');
const User = require('../models/User');
const { auth } = require('../middleware/auth');
const { evaluateAndAward } = require('../utils/badges');
const { semanticSearch } = require('../utils/vectorSearch');

// ─── Vedabase database access via Mongoose's existing connection ─────────────
let vedabaseDb;

function getVedabaseDB() {
  if (!vedabaseDb) {
    vedabaseDb = mongoose.connection.useDb('vedabase', { useCache: true });
  }
  return vedabaseDb;
}

// ─── Semantic verse search using HuggingFace embeddings ──────────────────────
async function searchVerses(query, limit = 5) {
  try {
    // Use semantic vector search for meaningful retrieval
    const matches = await semanticSearch(query, { limit });

    if (matches.length === 0) {
      console.log('  Semantic search: no results');
      return [];
    }

    // Fetch full verse documents
    const db = getVedabaseDB();
    const collection = db.collection('verses');
    const verseIds = matches.map(m => new mongoose.Types.ObjectId(m.verseId));
    const verses = await collection.find({ _id: { $in: verseIds } }).toArray();

    // Re-sort to match similarity ranking
    const verseMap = new Map(verses.map(v => [v._id.toString(), v]));
    const sorted = [];
    for (const match of matches) {
      const verse = verseMap.get(match.verseId);
      if (verse) {
        verse._semanticScore = match.score;
        sorted.push(verse);
      }
    }

    console.log(`  Semantic search: ${sorted.length} results (scores: ${sorted.map(v => v._semanticScore.toFixed(3)).join(', ')})`);
    return sorted;
  } catch (err) {
    console.error('Semantic verse search error:', err.message);
    return [];
  }
}

// ─── Format verse reference ──────────────────────────────────────────────────
function verseLabel(v) {
  if (v.book === 'bg') return `Bhagavad Gita ${v.chapter}.${v.verse}`;
  if (v.book === 'sb') return `Srimad Bhagavatam ${v.canto}.${v.chapter}.${v.verse}`;
  if (v.book === 'cc') return `Caitanya-caritamrta ${v.part ? v.part.charAt(0).toUpperCase() + v.part.slice(1) : ''} ${v.chapter}.${v.verse}`;
  if (v.book === 'iso') return `Sri Isopanishad Mantra ${v.mantra || v.verse}`;
  if (v.book === 'noi') return `Nectar of Instruction ${v.verse}`;
  if (v.book === 'nod') return `Nectar of Devotion Chapter ${v.chapter}`;
  return v.pageTitle || v.url;
}

// ─── Build context block from verses ─────────────────────────────────────────
function buildVerseContext(verses) {
  if (verses.length === 0) return '';

  return '\n\n---\nRelevant scripture from the Vedabase corpus:\n\n' +
    verses.map((v) => {
      const label = verseLabel(v);
      return [
        `[${label}]`,
        v.sanskrit ? `Sanskrit: ${v.sanskrit}` : '',
        v.iast ? `Transliteration: ${v.iast}` : '',
        v.translation ? `Translation: ${v.translation}` : '',
        v.purport ? `Purport (excerpt): ${v.purport.slice(0, 1000)}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n\n');
}

// AI answer generation function using semantic RAG
// ─── Find or create the AI system user ───────────────────────────────────────
async function getSystemUserId() {
  const SYSTEM_EMAIL = 'ai@pariprashna.local';
  let user = await User.findOne({ email: SYSTEM_EMAIL });
  if (!user) {
    user = new User({
      name: 'AI Assistant',
      email: SYSTEM_EMAIL,
      role: 'user',
      password: require('crypto').randomBytes(32).toString('hex'),
      isApproved: true
    });
    await user.save();
    console.log('✅ Created AI system user:', user._id);
  }
  return user._id;
}

async function generateAIAnswer(questionId, title, body) {
  try {
    const query = title + ' ' + body;
    const verses = await searchVerses(query, 7);
    const verseContext = buildVerseContext(verses);

    const prompt = [
      'You are a knowledgeable Hinduism expert and spiritual teacher writing a thorough forum answer.',
      '',
      'CRITICAL INSTRUCTIONS:',
      '1. Write in clear, flowing prose. No code blocks or tables.',
      '2. CRITICAL: You MUST complete EVERY sentence. Never leave a sentence hanging.',
      '3. CRITICAL: Write a COMPLETE answer that fully addresses the question. Do not stop mid-thought.',
      '4. Cite specific scripture verses inline by name and chapter-verse (e.g., "Bhagavad Gita 2.47 states…").',
      '5. Include the English translation of each cited verse in quotes as part of your explanation.',
      '6. Use the provided scripture references as your source material — cite the most relevant ones.',
      '7. Explain the meaning of the verses in context of the question being asked.',
      '8. Write a well-structured answer with an introduction, body paragraphs, and a conclusion.',
      '9. Do NOT end with "Sources:", "References:", "Recommended reading", or similar sections.',
      '10. Do NOT include raw URLs in your answer.',
      '',
      `Question: ${title}`,
      `Details: ${body}`,
      '',
      'REFERENCE MATERIAL from the Vedic scripture corpus (use these to ground your answer):',
      verseContext || 'No specific verses found. Answer from your general knowledge of Hindu scripture, citing verses you recall.'
    ].join('\n');

    let aiMessage = '';

    // Try Groq first — with generous token limit for complete answers
    if (process.env.GROQ_API_KEY) {
      try {
        const Groq = require('groq-sdk');
        const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
        const completion = await groq.chat.completions.create({
          messages: [{ role: 'user', content: prompt }],
          model: 'llama-3.1-8b-instant',
          max_tokens: 2000,
          temperature: 0.6
        });
        aiMessage = completion.choices[0].message.content;
      } catch (e) {
        console.error('Groq AI answer error:', e.message);
      }
    }

    // Fallback to Gemini
    if (!aiMessage && process.env.GEMINI_API_KEY) {
      try {
        const { GoogleGenerativeAI } = require('@google/generative-ai');
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
        const result = await model.generateContent(prompt);
        aiMessage = result.response.text();
      } catch (e) {
        console.error('Gemini AI answer error:', e.message);
      }
    }

    if (!aiMessage) return;

    // Gentle post-processing — preserve scripture references, only remove raw artifacts
    // 1. Remove fenced code blocks (safety)
    aiMessage = aiMessage.replace(/```[\s\S]*?```/g, '');
    // 2. Remove raw URLs (but keep verse references like "Bhagavad Gita 2.47")
    aiMessage = aiMessage.replace(/https?:\/\/\S+/g, '');
    // 3. Remove "Sources / References / Recommended reading" trailing blocks (LLMs sometimes add these)
    aiMessage = aiMessage.replace(/\n{2,}(?:Sources?|References?|Recommended reading|Further reading|To learn more|You can also read|For deeper|Related verses)[\s\S]*$/gim, '');
    // 4. Collapse extra blank lines
    aiMessage = aiMessage.replace(/\n{3,}/g, '\n\n').trim();
    // 5. Verify the answer doesn't end mid-sentence — if it ends without proper punctuation,
    //    the model was likely cut off. In that case, truncate to last complete sentence.
    const lastChar = aiMessage.charAt(aiMessage.length - 1);
    if (!['.', '!', '?', '"', ')', '】', '。'].includes(lastChar)) {
      const lastSentenceEnd = Math.max(
        aiMessage.lastIndexOf('. '),
        aiMessage.lastIndexOf('! '),
        aiMessage.lastIndexOf('? '),
        aiMessage.lastIndexOf('。')
      );
      if (lastSentenceEnd > aiMessage.length * 0.5) {
        aiMessage = aiMessage.slice(0, lastSentenceEnd + 1);
      }
    }

    // Append the standard disclaimer
    aiMessage +=
      '\n\n[AI_DISCLAIMER]\n' +
      '**⚠️ AI-GENERATED ANSWER:** This answer was generated by an AI assistant drawing on the scripture corpus at vedabase.io. ' +
      'It has not yet been reviewed or verified by a **Pariprashna expert** — you will be notified within **12 hours** once a scholar reviews it.\n' +
      '[/AI_DISCLAIMER]';

    // Get system user ID and create AI answer
    const systemUserId = await getSystemUserId();
    const aiAnswer = new Answer({
      body: aiMessage,
      author: systemUserId,
      question: questionId,
      isAIGenerated: true,
      aiModel: 'groq-llama-3.1-8b',
      isVerifiedByAdmin: false
    });

    await aiAnswer.save();

    // Add to question's answers
    await Question.findByIdAndUpdate(questionId, {
      $push: { answers: aiAnswer._id }
    });

    console.log(`AI answer generated for question ${questionId}`);
  } catch (error) {
    console.error('AI answer generation error:', error.message);
  }
}

// Get all questions
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 20, sort = 'newest', tag, search } = req.query;
    
    let query = {};
    
    if (tag) {
      const tagDoc = await Tag.findOne({ name: tag });
      if (tagDoc) {
        query.tags = tagDoc._id;
      }
    }
    
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { body: { $regex: search, $options: 'i' } }
      ];
    }

    let sortOption = { createdAt: -1 };
    if (sort === 'votes') sortOption = { upvotes: -1 };
    if (sort === 'views') sortOption = { views: -1 };
    if (sort === 'unverified') {
      // Find questions that have unverified AI answers
      const unverifiedAnswers = await Answer.find({ isAIGenerated: true, isVerifiedByAdmin: false }).distinct('question');
      query._id = { $in: unverifiedAnswers };
    }

    const questions = await Question.find(query)
      .populate('author', 'name avatar reputation')
      .populate('tags', 'name')
      .sort(sortOption)
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Question.countDocuments(query);

    res.json({
      questions,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page)
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Get single question
router.get('/:id', async (req, res) => {
  try {
    let userId = null;
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (token) {
      try {
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        userId = decoded.userId;
      } catch (e) {}
    }

    const question = await Question.findById(req.params.id)
      .populate('author', 'name avatar reputation badges')
      .populate('tags', 'name description')
      .populate({
        path: 'answers',
        populate: [
          { path: 'author', select: 'name avatar reputation' },
          { path: 'verifiedBy', select: 'name avatar' },
          { path: 'adminVerifiedBy', select: 'name avatar' },
          {
            path: 'comments',
            populate: { path: 'author', select: 'name avatar' }
          }
        ],
        options: { sort: { isAccepted: -1, isVerifiedByAdmin: -1, upvotes: -1 } }
      })
      .populate({
        path: 'comments',
        populate: { path: 'author', select: 'name avatar' }
      });

    if (!question) {
      return res.status(404).json({ message: 'Question not found' });
    }

    // All answers visible to everyone (AI answers show pending badge until verified)
    const filteredAnswers = question.answers;

    question.answers = filteredAnswers;

    res.json(question);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Increment view count (called once per session)
router.post('/:id/view', async (req, res) => {
  try {
    await Question.findByIdAndUpdate(req.params.id, { $inc: { views: 1 } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Create question
router.post('/', auth, [
  body('title').trim().isLength({ min: 15, max: 300 }),
  body('body').optional().trim(),
  body('tags').isArray({ min: 1, max: 5 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { title, body = '', tags } = req.body;

    // Find or create tags
    const tagIds = [];
    for (const tagName of tags) {
      let tag = await Tag.findOne({ name: tagName.toLowerCase() });
      if (!tag) {
        tag = new Tag({ name: tagName.toLowerCase() });
        await tag.save();
      }
      tag.count += 1;
      await tag.save();
      tagIds.push(tag._id);
    }

    const question = new Question({
      title,
      body,
      author: req.user._id,
      tags: tagIds
    });

    await question.save();

    // Add to user's questions
    req.user.questions.push(question._id);
    await req.user.save();

    // Add reputation
    req.user.reputation += 5;
    await req.user.save();

    // Evaluate and award any new badges
    try { await evaluateAndAward(req.user); } catch (e) { console.error('Badge eval failed:', e.message); }

    // Auto-generate AI answer in background
    generateAIAnswer(question._id, title, body).catch(err => 
      console.error('AI answer generation failed:', err.message)
    );

    res.status(201).json(question);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Update question
router.put('/:id', auth, async (req, res) => {
  try {
    const question = await Question.findById(req.params.id);
    
    if (!question) {
      return res.status(404).json({ message: 'Question not found' });
    }

    if (question.author.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const { title, body, tags } = req.body;
    
    if (title) question.title = title;
    if (body) question.body = body;
    if (tags) {
      // Update tags
      for (const tagId of question.tags) {
        const tag = await Tag.findById(tagId);
        if (tag) {
          tag.count -= 1;
          await tag.save();
        }
      }
      
      const tagIds = [];
      for (const tagName of tags) {
        let tag = await Tag.findOne({ name: tagName.toLowerCase() });
        if (!tag) {
          tag = new Tag({ name: tagName.toLowerCase() });
          await tag.save();
        }
        tag.count += 1;
        await tag.save();
        tagIds.push(tag._id);
      }
      question.tags = tagIds;
    }

    await question.save();
    res.json(question);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete question
router.delete('/:id', auth, async (req, res) => {
  try {
    const question = await Question.findById(req.params.id);
    
    if (!question) {
      return res.status(404).json({ message: 'Question not found' });
    }

    if (question.author.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }

    // Remove tags
    for (const tagId of question.tags) {
      const tag = await Tag.findById(tagId);
      if (tag) {
        tag.count -= 1;
        await tag.save();
      }
    }

    // Remove answers
    await Answer.deleteMany({ question: question._id });

    // Remove from user
    await User.findByIdAndUpdate(req.user._id, {
      $pull: { questions: question._id }
    });

    await question.deleteOne();
    res.json({ message: 'Question deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Vote on question
router.post('/:id/vote', auth, [
  body('type').isIn(['upvote', 'downvote']).withMessage('Vote type must be upvote or downvote')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { type } = req.body;
    const question = await Question.findById(req.params.id);
    
    if (!question) {
      return res.status(404).json({ message: 'Question not found' });
    }

    if (question.author.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot vote on your own question' });
    }

    const upvoteIndex = question.upvotes.findIndex(id => id.toString() === req.user._id.toString());
    const downvoteIndex = question.downvotes.findIndex(id => id.toString() === req.user._id.toString());

    if (type === 'upvote') {
      if (upvoteIndex === -1) {
        question.upvotes.push(req.user._id);
        if (downvoteIndex !== -1) {
          question.downvotes.splice(downvoteIndex, 1);
        }
      } else {
        question.upvotes.splice(upvoteIndex, 1);
      }
    } else if (type === 'downvote') {
      if (downvoteIndex === -1) {
        question.downvotes.push(req.user._id);
        if (upvoteIndex !== -1) {
          question.upvotes.splice(upvoteIndex, 1);
        }
      } else {
        question.downvotes.splice(downvoteIndex, 1);
      }
    }

    await question.save();
    res.json({ upvotes: question.upvotes.length, downvotes: question.downvotes.length });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Accept answer
router.post('/:id/accept/:answerId', auth, async (req, res) => {
  try {
    const question = await Question.findById(req.params.id);
    
    if (!question) {
      return res.status(404).json({ message: 'Question not found' });
    }

    if (question.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only question author can accept answers' });
    }

    const answer = await Answer.findById(req.params.answerId);
    if (!answer) {
      return res.status(404).json({ message: 'Answer not found' });
    }

    // Unaccept previous accepted answer
    if (question.acceptedAnswer) {
      await Answer.findByIdAndUpdate(question.acceptedAnswer, { isAccepted: false });
    }

    // Accept new answer
    answer.isAccepted = true;
    await answer.save();

    question.acceptedAnswer = answer._id;
    await question.save();

    // Add reputation to answer author
    await User.findByIdAndUpdate(answer.author, { $inc: { reputation: 15 } });

    res.json({ message: 'Answer accepted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
