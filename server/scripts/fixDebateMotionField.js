/**
 * Migration script: Rename `proposition` to `motion` in existing debate documents.
 * 
 * The schema was changed from `proposition` to `motion` at some point,
 * but existing documents still have the old field name. This causes
 * Mongoose validation errors when saving debates.
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');

async function fixDebateMotionField() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const db = mongoose.connection.db;
    const collection = db.collection('debates');

    // Find documents that have `proposition` but not `motion`
    const docsToFix = await collection.find({
      proposition: { $exists: true },
      motion: { $exists: false }
    }).toArray();

    console.log(`Found ${docsToFix.length} debate(s) with 'proposition' field (needs migration)`);

    if (docsToFix.length === 0) {
      console.log('✅ No documents need migration');
      await mongoose.disconnect();
      return;
    }

    // Rename `proposition` to `motion`
    const result = await collection.updateMany(
      { proposition: { $exists: true }, motion: { $exists: false } },
      { $rename: { proposition: 'motion' } }
    );

    console.log(`✅ Migrated ${result.modifiedCount} document(s) — renamed 'proposition' → 'motion'`);

    // Verify
    const remaining = await collection.find({
      proposition: { $exists: true }
    }).count();

    if (remaining > 0) {
      console.warn(`⚠️ ${remaining} document(s) still have 'proposition'`);
    } else {
      console.log('✅ All documents now use the correct field name');
    }

    await mongoose.disconnect();
    console.log('✅ Disconnected from MongoDB');
  } catch (err) {
    console.error('❌ Migration error:', err);
    process.exit(1);
  }
}

fixDebateMotionField();
