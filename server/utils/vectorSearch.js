/**
 * vectorSearch.js
 *
 * Semantic vector search for Vedic verses using HuggingFace embeddings.
 *
 * How it works:
 * 1. On first call, loads all pre-computed embeddings from MongoDB into memory
 * 2. When a search query comes in, generates its embedding
 * 3. Computes cosine similarity against all cached verse embeddings
 * 4. Returns the top-N most semantically similar verses
 *
 * This avoids needing MongoDB Atlas Vector Search — works on any MongoDB.
 * For 13K verses × 384-dim vectors, in-memory search takes ~20ms.
 */

const mongoose = require('mongoose');
const { embedText } = require('./embeddings');

// In-memory cache of all verse embeddings
let embeddingCache = null;
let cachePromise = null;

/**
 * Load all verse embeddings from MongoDB into memory.
 * Called once, then cached for subsequent searches.
 *
 * @returns {Promise<Array<{verseId: string, book: string, label: string, url: string, embedding: number[]}>>}
 */
async function loadEmbeddingCache() {
  if (embeddingCache) return embeddingCache;

  // Deduplicate concurrent loads
  if (cachePromise) return cachePromise;

  cachePromise = (async () => {
    console.log('🔄 Loading verse embeddings into memory...');
    const db = mongoose.connection.useDb('vedabase', { useCache: true });
    const embeddingsCol = db.collection('verseEmbeddings');

    const count = await embeddingsCol.countDocuments();
    const cursor = embeddingsCol.find({});
    const entries = [];

    while (await cursor.hasNext()) {
      const doc = await cursor.next();
      entries.push({
        verseId: doc.verseId.toString(),
        book: doc.book,
        chapter: doc.chapter,
        verse: doc.verse,
        canto: doc.canto,
        part: doc.part,
        label: doc.label,
        url: doc.url,
        embedding: doc.embedding,
      });
    }

    embeddingCache = entries;
    console.log(`✅ Loaded ${entries.length} verse embeddings into memory`);
    return entries;
  })();

  return cachePromise;
}

/**
 * Compute cosine similarity between two vectors.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number} - similarity score between -1 and 1
 */
function cosineSimilarity(a, b) {
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

/**
 * Search verses semantically by meaning — not just keyword matching.
 *
 * @param {string} query - The search query (e.g., "karma and detachment")
 * @param {Object} options
 * @param {number} options.limit - Max results to return (default 5)
 * @param {number} options.minScore - Minimum similarity score (default 0.3)
 * @param {string} [options.book] - Optional book filter (e.g., "bg", "sb")
 * @returns {Promise<Array<{verseId: string, book: string, label: string, url: string, score: number}>>}
 */
async function semanticSearch(query, options = {}) {
  const { limit = 5, minScore = 0.3, book } = options;

  // Load cache if not already loaded
  const cache = await loadEmbeddingCache();

  // Generate query embedding
  const queryEmbedding = await embedText(query);

  // Filter by book if specified
  let candidates = cache;
  if (book) {
    candidates = cache.filter(e => e.book === book);
  }

  // Compute similarity scores
  const scored = candidates.map(entry => ({
    verseId: entry.verseId,
    book: entry.book,
    chapter: entry.chapter,
    verse: entry.verse,
    canto: entry.canto,
    part: entry.part,
    label: entry.label,
    url: entry.url,
    score: cosineSimilarity(queryEmbedding, entry.embedding),
  }));

  // Sort by score descending, filter by minScore
  const filtered = scored
    .filter(s => s.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return filtered;
}

/**
 * Clear the in-memory cache (useful after re-indexing).
 */
function clearCache() {
  embeddingCache = null;
  cachePromise = null;
  console.log('🧹 Embedding cache cleared');
}

module.exports = { semanticSearch, loadEmbeddingCache, clearCache, cosineSimilarity };
