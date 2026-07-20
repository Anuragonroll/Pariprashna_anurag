/**
 * Test script: Ask a question and verify AI-generated answer quality.
 * 
 * Usage: node scripts/testAIAnswer.js
 */
const mongoose = require('mongoose');
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const TEST_QUESTION = "What is the nature of the soul (atma) according to Bhagavad Gita?";

async function test() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('📦 Connected to MongoDB\n');

  const User =require('../models/User');
const Question = require('../models/Question');
const Answer = require('../models/Answer');

  // 1. Login as admin
  const admin = await User.findOne({ email: 'admin@pariprashna.local' });
  if (!admin) {
    console.error('❌ Admin user not found');
    process.exit(1);
  }
  const token = jwt.sign({ id: admin._id }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '1h' });
  console.log(`✅ Logged in as admin (${admin.name})\n`);

  // 2. Ask a test question
  const question = await Question.create({
    title: TEST_QUESTION,
    body: "Please explain based on the Bhagavad Gita verses what the soul is, its eternal nature, and how it relates to the body.",
    author: admin._id,
    tags: []
  });
  console.log(`✅ Question created: ${question.title}`);
  console.log(`   Question ID: ${question._id}\n`);

  // 3. Wait for AI answer generation (it runs in background with a small delay)
  console.log('⏳ Waiting for AI to generate answer...');
  console.log('   (Background job may take 15-30 seconds)\n');

  // Poll for answer
  let answer = null;
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 2000)); // wait 2s between polls
    
    answer = await Answer.findOne({ question: question._id }).populate('author', 'name email');
    if (answer) {
      console.log(`⏱️  Answer found after ${(i+1)*2} seconds`);
      break;
    }
    if (i % 5 === 0) process.stdout.write('.');
  }
  process.stdout.write('\n\n');

  if (!answer) {
    console.error('❌ No answer was generated after 60 seconds!');
    await mongoose.disconnect();
    process.exit(1);
  }

  // 4. Analyze the answer quality
  const body = answer.body || '';
  const wordCount = body.split(/\s+/).filter(Boolean).length;
  const charCount = body.length;

  console.log('═══════════════════════════════════════════════════════════');
  console.log('📝 ANSWER QUALITY REPORT');
  console.log('═══════════════════════════════════════════════════════════\n');

  console.log(`Author: ${answer.author?.name || 'Unknown'}`);
  console.log(`isAIGenerated: ${answer.isAIGenerated}`);
  console.log(`Word count: ${wordCount}`);
  console.log(`Character count: ${charCount}\n`);

  // Check if answer is complete
  const lastChar = body.trim().slice(-1);
  const endsWithPunctuation = '.!?'.includes(lastChar);
  const endsMidSentence = /[a-zA-Z,;:\-]$/.test(body.trim());

  console.log('🔍 COMPLETENESS CHECK:');
  console.log(`   Ends with punctuation: ${endsWithPunctuation ? '✅ YES' : '❌ NO'}`);
  console.log(`   Ends mid-sentence: ${endsMidSentence ? '❌ YES (INCOMPLETE!)' : '✅ NO'}`);
  
  if (wordCount < 30) {
    console.log('   ⚠️ Answer seems very short');
  } else if (wordCount > 200) {
    console.log('   ✅ Answer has substantial length');
  }

  // Check for scripture references
  const bgRefs = body.match(/@?BG\s+\d+\.\d+/gi) || [];
  const sbRefs = body.match(/@?SB\s+\d+\.\d+\.\d+/gi) || [];
  const ccRefs = body.match(/@?CC\s+\w+\s+\d+\.\d+/gi) || [];
  const allRefs = [...bgRefs, ...sbRefs, ...ccRefs];
  
  console.log('\n📖 SCRIPTURE REFERENCES:');
  if (allRefs.length === 0) {
    console.log('   ⚠️ No scripture references found (check if verse citations are in text)');
  } else {
    console.log(`   ✅ Found ${allRefs.length} references:`);
    allRefs.forEach(r => console.log(`      • ${r}`));
  }

  // Check for disclaimer (AI-generated answers should have it)
  console.log('\n🏷️  BADGE CHECK:');
  console.log(`   AI Generated: ${answer.isAIGenerated ? '✅ YES' : '❌ NO'}`);

  // Print the full answer
  console.log('\n═══════════════════════════════════════════════════════════');
  console.log('📄 FULL ANSWER:');
  console.log('═══════════════════════════════════════════════════════════\n');
  console.log(body);
  console.log('\n═══════════════════════════════════════════════════════════\n');

  // Overall verdict
  console.log('🏆 OVERALL VERDICT:');
  const issues = [];
  if (!endsWithPunctuation) issues.push('Answer ends without proper punctuation');
  if (endsMidSentence) issues.push('Answer cuts off mid-sentence');
  if (allRefs.length === 0) issues.push('No scripture references found');
  if (wordCount < 50) issues.push('Answer is too short');

  if (issues.length === 0) {
    console.log('   ✅ PASS - Answer is complete, well-formed, and includes scripture references!');
  } else {
    console.log(`   ⚠️  ${issues.length} issue(s) found:`);
    issues.forEach((issue, i) => console.log(`      ${i+1}. ${issue}`));
  }

  // Cleanup: remove test data
  console.log('\n🧹 Cleaning up test data...');
  await Answer.deleteOne({ _id: answer._id });
  await Question.deleteOne({ _id: question._id });
  console.log('✅ Test data cleaned up');

  await mongoose.disconnect();
  console.log('\n✅ Test complete');
  process.exit(0);
}

test().catch(err => {
  console.error('❌ Test error:', err);
  process.exit(1);
});
