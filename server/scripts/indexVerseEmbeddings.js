/**
 * indexVerseEmbeddings.js
 *
 * One-time script to generate semantic embeddings for all verses in the
 * vedabase database and store them in a `verseEmbeddings` collection for
 * fast similarity search.
 *
 * Usage: node scripts/indexVerseEmbeddings.js
 *
 * The script:
 * 1. Connects to MongoDB
 * 2. Reads all verses from the `vedabase.verses` collection that don't have embeddings yet
 * 3. Generates embeddings using the HuggingFace multilingual model
 * 4. Stores embeddings in `vedabase.verseEmbeddings` collection
 * 5. Processes in batches to avoid memory issues
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const { embedVerse } = require('../utils/embeddings');

// Batch size — process N verses at a time to avoid OOM
const BATCH_SIZE = 20;
const SLEEP_MS = 500; // brief pause between batches to let CPU breathe

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function run() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/pariprashna';
  await mongoose.connect(uri);
  console.log('✅ Connected to MongoDB');

  const conn = mongoose.connection;
  const vedabaseDb = conn.client.db('vedabase');
  const versesCol = vedabaseDb.collection('verses');
  const embeddingsCol = vedabaseDb.collection('verseEmbeddings');

  // Get total verses and already-indexed count
  const totalVerses = await versesCol.countDocuments();
  const indexedCount = await embeddingsCol.countDocuments();
  const remaining = totalVerses - indexedCount;

  console.log(`📊 Total verses: ${totalVerses}`);
  console.log(`📊 Already indexed: ${indexedCount}`);
  console.log(`📊 Remaining: ${remaining}`);

  if (remaining === 0) {
    console.log('✅ All verses already indexed!');
    await mongoose.disconnect();
    return;
  }

  // Fetch verses that haven't been indexed yet
  const alreadyIndexed = await embeddingsCol.find({}).project({ _id: 0, verseId: 1 }).toArray();
  const indexedIds = new Set(alreadyIndexed.map(e => e.verseId.toString()));

  const unindexedVerses = await versesCol.find({}).toArray();
  const toProcess = unindexedVerses.filter(v => !indexedIds.has(v._id.toString()));

  console.log(`🔄 Processing ${toProcess.length} verses in batches of ${BATCH_SIZE}...\n`);

  let processed = 0;
  let errors = 0;

  for (let i = 0; i < toProcess.length; i += BATCH_SIZE) {
    const batch = toProcess.slice(i, i + BATCH_SIZE);

    const docs = [];
    for (const verse of batch) {
      try {
        const embedding = await embedVerse(verse);
        docs.push({
          verseId: verse._id,
          book: verse.book,
          chapter: verse.chapter || null,
          verse: verse.verse || null,
          canto: verse.canto || null,
          part: verse.part || null,
          label: verse.pageTitle || `${verse.book} ${verse.chapter || ''}.${verse.verse || ''}`,
          url: verse.url,
          embedding,
          createdAt: new Date(),
        });
        processed++;
      } catch (err) {
        errors++;
        console.error(`  ❌ Error processing ${verse.pageTitle || verse.url}: ${err.message}`);
      }
    }

    if (docs.length > 0) {
      await embeddingsCol.insertMany(docs, { ordered: false });
    }

    const pct = ((processed / toProcess.length) * 100).toFixed(1);
    process.stdout.write(`\r  📦 ${processed}/${toProcess.length} (${pct}%) — errors: ${errors}`);

    // Brief pause between batches
    await sleep(SLEEP_MS);
  }

  console.log('\n');
  console.log(`✅ Done!`);
  console.log(`   Processed: ${processed}`);
  console.log(`   Errors: ${errors}`);

  // Create index for book-based filtering
  await embeddingsCol.createIndex({ book: 1 });
  console.log('📌 Created index on book field');

  await mongoose.disconnect();
  console.log('👋 Disconnected from MongoDB');
}

run().catch(err => {
  console.error('❌ Fatal error:', err);
  process.exit(1);
});
