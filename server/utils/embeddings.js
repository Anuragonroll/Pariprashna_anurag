/**
 * Embedding Generation — uses @xenova/transformers to run a sentence-transformer
 * model locally in Node.js (completely free, no API key needed).
 *
 * Model: Xenova/paraphrase-multilingual-MiniLM-L12-v2
 * - Multilingual (handles Sanskrit transliteration + English)
 * - Outputs 384-dim vectors
 * - Runs on CPU via ONNX Runtime
 */

const { pipeline } = require('@xenova/transformers');

// Lazy-loaded pipeline (created on first call, reused thereafter)
let pipeInstance = null;

async function getEmbeddingPipeline() {
  if (!pipeInstance) {
    console.log('🔄 Loading HuggingFace embedding model... (first load ~30s, then cached)');
    pipeInstance = await pipeline('feature-extraction', 'Xenova/paraphrase-multilingual-MiniLM-L12-v2');
    console.log('✅ Embedding model loaded');
  }
  return pipeInstance;
}

/**
 * Generate a 384-dim embedding vector for a given text string.
 * Uses mean pooling + L2 normalization (standard for cosine similarity search).
 *
 * @param {string} text - The text to embed
 * @returns {Promise<number[]>} - Array of 384 floats
 */
async function embedText(text) {
  const pipe = await getEmbeddingPipeline();
  const result = await pipe(text, { pooling: 'mean', normalize: true });
  return Array.from(result.data);
}

/**
 * Generate a combined embedding for a verse by concatenating its key fields.
 * This produces richer embeddings than any single field alone.
 *
 * @param {Object} verse - A verse document from the vedabase collection
 * @returns {Promise<number[]>} - Array of 384 floats
 */
async function embedVerse(verse) {
  const parts = [];
  if (verse.translation) parts.push(verse.translation);
  if (verse.purport) parts.push(verse.purport.slice(0, 1000)); // truncate long purports
  if (verse.iast) parts.push(verse.iast);
  if (verse.synonymsRaw) parts.push(verse.synonymsRaw);
  if (verse.sanskrit) parts.push(verse.sanskrit);
  return embedText(parts.join(' '));
}

module.exports = { embedText, embedVerse, getEmbeddingPipeline };
