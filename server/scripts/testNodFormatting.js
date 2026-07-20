const mongoose = require('mongoose');
require('dotenv').config();

// Exact copy of formatProseContent from the updated Scriptures.js
function formatProseContent(text) {
  if (!text) return '';

  let result = text;

  // 1. Strip navigation/settings markers
  result = result.replace(/Default\s*View\s*Dual\s*Language\s*View/gi, '');
  result = result.replace(/\s*Default\s*View\s*/gi, '');
  result = result.replace(/\s*Dual\s*Language\s*View\s*/gi, '');

  // 2. Strip trailing navigation artifacts FIRST (before heading formatting)
  result = result.replace(/\s*Introduction\s*CHAPTER\s+[A-Z]+(?:-[A-Z]+)*\s*$/i, '');
  result = result.replace(/\s*CHAPTER\s+[A-Z]+(?:-[A-Z]+)*\s*CHAPTER\s+[A-Z]+(?:-[A-Z]+)*\s*$/gi, '');
  result = result.replace(/\s*CHAPTER\s+[A-Z]+(?:-[A-Z]+)*[A-Za-z\s]*$/gi, '');

  // 3. Format chapter headings: "CHAPTER ONEText" -> "\n\n**CHAPTER ONE**\n\n**Text**\n\n"
  result = result.replace(
    /CHAPTER\s+([A-Z-]+?)(?=[A-Z][a-z])([A-Z][\s\S]*?)([a-z])([A-Z])/g,
    '\n\n**CHAPTER $1**\n\n**$2$3**\n\n$4'
  );
  // Fallback
  result = result.replace(
    /CHAPTER\s+([A-Z-]+?)(?=[A-Z][a-z])([A-Z][\s\S]+)$/g,
    '\n\n**CHAPTER $1**\n\n**$2**'
  );

  // 4. Bold scripture references
  result = result.replace(
    /((?:Śrīmad[- ]Bhāgavatam|Bhagavad[- ]gītā|Bhagavad Gita|Caitanya[- ]caritāmṛta|Śrī Īśopaniṣad|Nectar of Instruction|Nectar of Devotion|Śrīmad Bhāgavatam))(?:\s+(\d+(?:\.\d+)*))/gi,
    '**$1 $2**'
  );

  // 5. Clean up extra whitespace
  result = result.replace(/\n{4,}/g, '\n\n\n');
  result = result.replace(/[ \t]+\n/g, '\n');

  return result.trim();
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  const db = mongoose.connection.useDb('vedabase');
  const verses = db.collection('verses');

  const targets = [1, 10, 21, 30, 42, 45, 49, 50, 51];

  for (const ch of targets) {
    const doc = await verses.findOne({ book: 'nod', chapter: ch });
    if (!doc) { console.log('CH' + ch + ': NOT FOUND'); continue; }
    const formatted = formatProseContent(doc.translation);

    console.log('========== CH' + ch + ' (' + doc.pageTitle + ') ==========');

    const first500 = formatted.slice(0, 500);
    console.log('--- FIRST 500 ---');
    console.log(first500);

    const last300 = formatted.slice(-300);
    console.log('--- LAST 300 ---');
    console.log(last300);

    if (first500.includes('**CHAPTER ')) {
      console.log('HEADING: ✓');
    } else {
      console.log('HEADING: ✗ NOT BOLDED');
    }

    if (/CHAPTER\s+[A-Z]/.test(last300)) {
      console.log('TRAILING: ✗ JUNK PRESENT');
    } else {
      console.log('TRAILING: ✓ CLEAN');
    }

    console.log('');
  }

  await mongoose.disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });
