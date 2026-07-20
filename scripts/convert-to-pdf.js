/**
 * Script: convert-to-pdf.js
 * Purpose: Convert DEBATE_ARCHITECTURE.md to a beautifully styled PDF
 * 
 * Usage: node scripts/convert-to-pdf.js
 * 
 * Requires: puppeteer-core, marked
 * Install: npm install puppeteer-core marked (in server/ or project root)
 */

const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

// Ensure dependencies are installed
try {
  require.resolve('marked');
  require.resolve('puppeteer-core');
} catch (e) {
  console.log('📦 Installing dependencies (puppeteer-core, marked)...');
  execSync('npm install puppeteer-core marked', { 
    cwd: path.join(__dirname, '..'),
    stdio: 'inherit'
  });
  console.log('✅ Dependencies installed.\n');
}

const marked = require('marked');
const puppeteer = require('puppeteer-core');

// ── Configuration ─────────────────────────────────────────────────────────────
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const MD_PATH = path.join(__dirname, '..', 'DEBATE_ARCHITECTURE.md');
const PDF_PATH = path.join(__dirname, '..', 'DEBATE_ARCHITECTURE.pdf');

// ── CSS Styling (makes the PDF look professional) ─────────────────────────────
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');

  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  body {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    font-size: 11pt;
    line-height: 1.6;
    color: #1a1a2e;
    padding: 40px 45px;
    max-width: 900px;
    margin: 0 auto;
  }

  /* ── Cover Page ── */
  .cover-page {
    text-align: center;
    padding: 80px 0 60px;
    border-bottom: 3px solid #ea6f1e;
    margin-bottom: 40px;
    page-break-after: always;
  }

  .cover-page .icon {
    font-size: 48pt;
    margin-bottom: 20px;
  }

  .cover-page h1 {
    font-size: 28pt;
    font-weight: 700;
    color: #c2410c;
    margin-bottom: 10px;
    line-height: 1.3;
  }

  .cover-page .subtitle {
    font-size: 14pt;
    color: #64748b;
    margin-bottom: 30px;
  }

  .cover-page .meta {
    font-size: 10pt;
    color: #94a3b8;
    margin-top: 40px;
  }

  .cover-page .meta div {
    margin: 4px 0;
  }

  /* ── TOC ── */
  .toc {
    page-break-after: always;
    margin-bottom: 40px;
  }

  .toc h2 {
    font-size: 18pt;
    color: #c2410c;
    margin-bottom: 20px;
    padding-bottom: 8px;
    border-bottom: 2px solid #fed7aa;
  }

  .toc ul {
    list-style: none;
    padding: 0;
  }

  .toc li {
    padding: 6px 0;
    border-bottom: 1px dotted #e2e8f0;
    font-size: 11pt;
  }

  .toc li a {
    color: #334155;
    text-decoration: none;
  }

  .toc li a:hover { color: #c2410c; }

  .toc .section-num {
    display: inline-block;
    width: 30px;
    font-weight: 600;
    color: #c2410c;
  }

  /* ── Typography ── */
  h1 { font-size: 22pt; color: #c2410c; margin: 30px 0 15px; padding-bottom: 8px; border-bottom: 2px solid #fed7aa; }
  h2 { font-size: 16pt; color: #c2410c; margin: 25px 0 12px; }
  h3 { font-size: 13pt; color: #334155; margin: 20px 0 10px; }
  h4 { font-size: 11pt; color: #475569; margin: 15px 0 8px; }

  p { margin: 8px 0; }

  /* ── Code Blocks ── */
  pre {
    background: #1e293b;
    color: #e2e8f0;
    padding: 14px 16px;
    border-radius: 8px;
    overflow-x: auto;
    font-family: 'JetBrains Mono', monospace;
    font-size: 9pt;
    line-height: 1.5;
    margin: 12px 0;
  }

  code {
    font-family: 'JetBrains Mono', monospace;
    font-size: 9.5pt;
    background: #f1f5f9;
    padding: 2px 5px;
    border-radius: 3px;
    color: #c2410c;
  }

  pre code {
    background: transparent;
    padding: 0;
    color: inherit;
  }

  /* ── Tables ── */
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 15px 0;
    font-size: 10pt;
  }

  th {
    background: #fff7ed;
    color: #c2410c;
    font-weight: 600;
    text-align: left;
    padding: 10px 12px;
    border: 1px solid #fed7aa;
  }

  td {
    padding: 8px 12px;
    border: 1px solid #e2e8f0;
  }

  tr:nth-child(even) td {
    background: #fafafa;
  }

  /* ── Lists ── */
  ul, ol { margin: 8px 0; padding-left: 24px; }
  li { margin: 4px 0; }

  /* ── Blockquotes ── */
  blockquote {
    border-left: 4px solid #c2410c;
    padding: 10px 16px;
    margin: 12px 0;
    background: #fff7ed;
    color: #475569;
    font-style: italic;
    border-radius: 0 8px 8px 0;
  }

  /* ── Horizontal Rules ── */
  hr {
    border: none;
    border-top: 2px solid #fed7aa;
    margin: 30px 0;
  }

  /* ── Diagrmas (ASCII art / code blocks used as diagrams) ── */
  .diagram {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 16px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 9pt;
    line-height: 1.4;
    margin: 12px 0;
    white-space: pre;
  }

  /* ── Status Badges (for table of contents) ── */
  .badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 8pt;
    font-weight: 600;
  }

  .badge-blue { background: #dbeafe; color: #1d4ed8; }
  .badge-green { background: #dcfce7; color: #15803d; }
  .badge-orange { background: #fed7aa; color: #c2410c; }
  .badge-purple { background: #f3e8ff; color: #7c3aed; }
  .badge-gray { background: #f1f5f9; color: #475569; }

  /* ── Page Breaks ── */
  .page-break { page-break-before: always; }

  /* ── Footer ── */
  .footer {
    margin-top: 50px;
    padding-top: 20px;
    border-top: 2px solid #fed7aa;
    text-align: center;
    font-size: 9pt;
    color: #94a3b8;
  }

  /* ── Strong / Em ── */
  strong { color: #c2410c; font-weight: 600; }
  em { color: #64748b; }

  /* ── Links (printed as plain text) ── */
  a { color: #c2410c; text-decoration: none; }

  /* ── Special: Flow arrows in diagrams ── */
  .arrow { color: #c2410c; font-weight: bold; }
`;

// ── Renderer Customization ────────────────────────────────────────────────────
const renderer = new marked.Renderer();

// Wrap headings to add anchor IDs for TOC
renderer.heading = function ({ text, depth }) {
  const id = text.toLowerCase().replace(/[^\w]+/g, '-');
  return `<h${depth} id="${id}">${text}</h${depth}>`;
};

renderer.table = function (header, body) {
  return `<table><thead>${header}</thead><tbody>${body}</tbody></table>`;
};

marked.setOptions({
  renderer,
  gfm: true,
  breaks: false,
});

// ── Main Conversion ───────────────────────────────────────────────────────────
async function convert() {
  console.log('📖 Reading markdown file...');
  const md = fs.readFileSync(MD_PATH, 'utf-8');

  console.log('🔄 Converting to HTML...');
  let html = marked.parse(md);

  // Extract the first h1 for the cover page
  const titleMatch = md.match(/^# (.+)$/m);
  const title = titleMatch ? titleMatch[1] : 'Architecture Document';
  const subtitle = 'Complete Architecture Document';
  const today = new Date().toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric'
  });

  // Build TOC from h1/h2 headings
  const tocEntries = [];
  const headingRegex = /^## (\d+)\.\s+(.+)$/gm;
  let match;
  while ((match = headingRegex.exec(md)) !== null) {
    const num = match[1];
    const text = match[2];
    const id = `#${num.toLowerCase()}-${text.toLowerCase().replace(/[^\w]+/g, '-')}`;
    const cleanText = text.replace(/[🎯🏛️📋]/g, '').trim();
    tocEntries.push({ num, text: cleanText, id });
  }

  let tocHtml = '';
  if (tocEntries.length > 0) {
    tocHtml = `
      <div class="toc">
        <h2>📑 Table of Contents</h2>
        <ul>
          ${tocEntries.map(e => `<li><span class="section-num">${e.num}.</span> <a href="${e.id}">${e.text}</a></li>`).join('\n          ')}
        </ul>
      </div>
    `;
  }

  // Wrap content in full HTML document
  const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <style>${CSS}</style>
</head>
<body>
  <!-- Cover Page -->
  <div class="cover-page">
    <div class="icon">🏛️</div>
    <h1>Śāstrārtha Debate Feature</h1>
    <div class="subtitle">${subtitle}</div>
    <div class="meta">
      <div><strong>Project:</strong> Hindu Q&A Platform</div>
      <div><strong>Feature:</strong> Structured Scriptural Debates</div>
      <div><strong>Date:</strong> ${today}</div>
      <div style="margin-top: 12px; font-size: 9pt;">Generated from <code>DEBATE_ARCHITECTURE.md</code></div>
    </div>
  </div>

  <!-- Table of Contents -->
  ${tocHtml}

  <!-- Content -->
  ${html}

  <!-- Footer -->
  <div class="footer">
    <p>Śāstrārtha Debate Feature — Hindu Q&A Platform — Generated ${today}</p>
    <p style="margin-top: 4px; font-size: 8pt;">This document is auto-generated from the project source code.</p>
  </div>
</body>
</html>`;

  console.log('🚀 Launching Chrome...');
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
    ],
  });

  const page = await browser.newPage();

  // Set page content
  await page.setContent(fullHtml, {
    waitUntil: 'networkidle0',
    timeout: 30000,
  });

  console.log('📄 Generating PDF...');
  await page.pdf({
    path: PDF_PATH,
    format: 'A4',
    margin: {
      top: '30px',
      bottom: '30px',
      left: '25px',
      right: '25px',
    },
    printBackground: true,
    displayHeaderFooter: false,
    preferCSSPageSize: true,
  });

  await browser.close();

  const stats = fs.statSync(PDF_PATH);
  const sizeKB = (stats.size / 1024).toFixed(1);
  console.log(`✅ PDF created successfully!`);
  console.log(`   📁 ${PDF_PATH}`);
  console.log(`   📦 ${sizeKB} KB`);
}

convert().catch(err => {
  console.error('❌ Error:', err.message);
  console.error(err.stack);
  process.exit(1);
});
