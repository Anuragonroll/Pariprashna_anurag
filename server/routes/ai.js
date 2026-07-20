const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const AIChat = require('../models/AIChat');
const Question = require('../models/Question');
const { auth } = require('../middleware/auth');
const { semanticSearch, loadEmbeddingCache } = require('../utils/vectorSearch');

let genAI;
if (process.env.GEMINI_API_KEY) {
  const { GoogleGenerativeAI } = require('@google/generative-ai');
  genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
}

let groq;
if (process.env.GROQ_API_KEY) {
  const Groq = require('groq-sdk');
  groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
}

// ─── Vedabase database access via Mongoose's existing connection ─────────────
// Uses mongoose.connection so we don't open a separate MongoClient per file
let versesCol;

function getVersesCollection() {
  if (!versesCol) {
    const db = mongoose.connection.useDb('vedabase', { useCache: true });
    versesCol = db.collection('verses');
  }
  return versesCol;
}

// ─── Semantic verse search (HuggingFace embeddings) ─────────────────────────
// Replaces the old MongoDB $text search with true semantic vector search.
// Uses a multilingual sentence-transformer model running locally.
async function searchVerses(query, limit = 5) {
  try {
    // Find most semantically similar verse IDs
    const matches = await semanticSearch(query, { limit });

    if (matches.length === 0) {
      console.log('  Semantic search: no results');
      return [];
    }

    // Fetch full verse documents from the verses collection
    const col = getVersesCollection();
    const verseIds = matches.map(m => new mongoose.Types.ObjectId(m.verseId));
    const verses = await col.find({ _id: { $in: verseIds } }).toArray();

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

  return '\n\n---\nRelevant scripture from vedabase.io:\n\n' +
    verses.map((v) => {
      const label = verseLabel(v);
      const syn = v.synonymsRaw || (v.synonyms?.map((s) => `${s.word}: ${s.meaning}`).join('; ') || '');
      return [
        `[${label}]`,
        v.sanskrit ? `Sanskrit: ${v.sanskrit}` : '',
        v.iast ? `Transliteration: ${v.iast}` : '',
        syn ? `Synonyms: ${syn}` : '',
        v.translation ? `Translation: ${v.translation}` : '',
        v.purport ? `Purport (excerpt): ${v.purport.slice(0, 800)}...` : '',
        `Source: ${v.url}`,
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n\n');
}

// ─── System prompt ───────────────────────────────────────────────────────────
const systemPrompt = `You are a knowledgeable and compassionate Hindu scripture guide, drawing from the complete teachings available on vedabase.io — including the Bhagavad Gita, Srimad Bhagavatam, Caitanya-caritamrta, Isopanishad, Nectar of Instruction, The Nectar of Devotion, and other Vedic texts.

GUIDELINES:
- Ground every answer in the scripture context provided to you
- Cite the specific book/chapter/verse (e.g. "Bhagavad Gita 2.47") inline in your explanation
- Explain Sanskrit terms clearly when they appear
- Keep a warm, devotional, and respectful tone
- For deep questions, include both the verse and relevant purport insights
- Cover different traditions and perspectives within Hinduism
- If asked something outside Vedic scripture, gently redirect

IMPORTANT: Do NOT include "Recommended reading", "Further reading", or any list of references at the end. Source links are shown automatically as clickable buttons below your response.`;

// ─── Preload embedding cache on startup ──────────────────────────────────────
// This loads the HuggingFace model + verse embeddings into memory so the
// first user request doesn't have to wait.
let cacheLoaded = false;
async function preloadCache() {
  try {
    console.log('🔄 Preloading semantic search cache...');
    await loadEmbeddingCache();
    cacheLoaded = true;
    console.log('✅ Semantic search cache ready (7,100 verses indexed)');
  } catch (err) {
    console.error('⚠️ Cache preload failed:', err.message);
    console.log('  Will load on first request');
  }
}
// Run preload asynchronously (doesn't block server start)
setTimeout(preloadCache, 2000);

// ─── Search related community questions (keyword-based, not semantic) ────────
async function searchCommunityQuestions(query, limit = 3) {
  try {
    const questions = await Question.find({
      $or: [
        { title: { $regex: query, $options: 'i' } },
        { body: { $regex: query, $options: 'i' } },
      ],
    })
      .populate('tags', 'name')
      .limit(limit);

    return questions;
  } catch (error) {
    console.error('Search error:', error);
    return [];
  }
}

// ─── Chat endpoint ───────────────────────────────────────────────────────────
router.post('/chat', auth, async (req, res) => {
  try {
    const { message, sessionId } = req.body;

    let chat = await AIChat.findOne({ sessionId });
    if (!chat) {
      chat = new AIChat({
        user: req.user._id,
        sessionId,
        messages: [],
      });
    }

    // Search vedabase DB for relevant verses (semantic vector search)
    const [verses, relatedQuestions] = await Promise.all([
      searchVerses(message, 5),
      searchCommunityQuestions(message, 3),
    ]);

    let communityContext = '';
    if (relatedQuestions.length > 0) {
      communityContext = '\n\nRelated questions from our community:\n';
      relatedQuestions.forEach((q, i) => {
        communityContext += `${i + 1}. ${q.title}\n`;
      });
    }

    chat.messages.push({ role: 'user', content: message });

    let assistantMessage;

    // Build messages with RAG context
    const verseContext = buildVerseContext(verses);
    const fullSystemPrompt = systemPrompt + verseContext + communityContext;
    console.log('System prompt length:', fullSystemPrompt.length, 'chars');
    console.log('Verses found:', verses.length);
    const messages = [
      { role: 'system', content: fullSystemPrompt },
      ...chat.messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
    ];

    // Try Groq first
    if (groq && process.env.GROQ_API_KEY) {
      try {
        const completion = await groq.chat.completions.create({
          messages,
          model: 'llama-3.1-8b-instant',
          max_tokens: 2000,
          temperature: 0.7,
        });
        assistantMessage = completion.choices[0].message.content;
      } catch (groqError) {
        console.error('Groq API error:', groqError.message);
        console.error('Groq error details:', JSON.stringify(groqError, null, 2));
      }
    }

    // Fallback to Gemini
    if (!assistantMessage && genAI && process.env.GEMINI_API_KEY) {
      try {
        const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
        const chatHistory = chat.messages.slice(-6).map((msg) => ({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }],
        }));
        const chatSession = model.startChat({
          history: [
            { role: 'user', parts: [{ text: 'You are a Hinduism expert.' }] },
            { role: 'model', parts: [{ text: 'Ready to answer Hinduism questions.' }] },
            ...chatHistory,
          ],
          generationConfig: { maxOutputTokens: 4000, temperature: 0.7 },
        });
        const result = await chatSession.sendMessage(
          systemPrompt + verseContext + communityContext + '\n\nUser question: ' + message
        );
        assistantMessage = result.response.text();
      } catch (geminiError) {
        console.error('Gemini API error:', geminiError.message);
        console.error('Gemini error details:', JSON.stringify(geminiError, null, 2));
      }
    }

    // Fallback message
    if (!assistantMessage) {
      assistantMessage = `Thank you for your question about "${message}". The AI assistant is temporarily unavailable. Please try again later or search the existing questions on the platform.`;
    }

    // Clean up: remove fake links, invented references, and reading recommendation blocks
    // (references are returned separately as sources buttons)
    assistantMessage = assistantMessage
      .replace(/https?:\/\/[^\s)]*/g, '')
      .replace(/en\/library\/[^\s)]+/g, '')
      .replace(/\[.*?\]\(.*?\)/g, '')
      .replace(/(?:^|\n)(?:Sources?|References?|Recommended reading|Further reading|To learn more|You can also read|For deeper|Please read the full purport)[\s\S]*$/gim, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    chat.messages.push({ role: 'assistant', content: assistantMessage });
    chat.context = { relatedQuestions: relatedQuestions.map((q) => q._id) };
    await chat.save();

    res.json({
      message: assistantMessage,
      relatedQuestions,
      sources: verses.map((v) => ({
        label: verseLabel(v),
        url: v.url,
        score: v._semanticScore,
      })),
      sessionId: chat.sessionId
    });
  } catch (error) {
    console.error('AI chat error:', error);
    res.status(500).json({ message: 'AI service error' });
  }
});

// ─── Semantic search API endpoint ────────────────────────────────────────────
// Search all verses by meaning (not just keywords)
router.get('/search', async (req, res) => {
  try {
    const { q, limit = 5, book } = req.query;

    if (!q || q.length < 2) {
      return res.status(400).json({ message: 'Query must be at least 2 characters' });
    }

    if (!cacheLoaded) {
      await loadEmbeddingCache();
      cacheLoaded = true;
    }

    const matches = await semanticSearch(q, {
      limit: parseInt(limit),
      minScore: 0.25,
      book: book || undefined,
    });

    // Fetch full verse details
    const col = getVersesCollection();
    const verseIds = matches.map(m => new mongoose.Types.ObjectId(m.verseId));
    const verses = await col.find({ _id: { $in: verseIds } }).toArray();
    const verseMap = new Map(verses.map(v => [v._id.toString(), v]));

    const results = matches.map(m => {
      const v = verseMap.get(m.verseId);
      return {
        score: m.score,
        label: m.label,
        url: m.url,
        book: m.book,
        chapter: m.chapter,
        verse: m.verse,
        translation: v?.translation || null,
        sanskrit: v?.sanskrit || null,
        iast: v?.iast || null,
        synonymsRaw: v?.synonymsRaw || null,
      };
    });

    res.json({ query: q, results });
  } catch (error) {
    console.error('Semantic search error:', error);
    res.status(500).json({ message: 'Search error' });
  }
});

// ─── Chat history ────────────────────────────────────────────────────────────
router.get('/history/:sessionId', auth, async (req, res) => {
  try {
    const chat = await AIChat.findOne({
      sessionId: req.params.sessionId,
      user: req.user._id,
    });

    if (!chat) {
      return res.json({ messages: [] });
    }

    res.json({ messages: chat.messages });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// ─── Chat sessions ───────────────────────────────────────────────────────────
router.get('/sessions', auth, async (req, res) => {
  try {
    const sessions = await AIChat.find({ user: req.user._id })
      .select('sessionId createdAt')
      .sort({ createdAt: -1 });

    res.json(sessions);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// ─── Delete session ──────────────────────────────────────────────────────────
router.delete('/sessions/:sessionId', auth, async (req, res) => {
  try {
    await AIChat.findOneAndDelete({
      sessionId: req.params.sessionId,
      user: req.user._id,
    });

    res.json({ message: 'Session deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
