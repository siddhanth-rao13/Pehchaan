const express = require('express');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const { transcribeAudio } = require('./sarvam');
const { chat, reviseBusinessData } = require('./conversation');
const { generateSite } = require('./generator');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../frontend')));
app.use('/output', express.static(path.join(__dirname, '../output')));
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

const upload = multer({
  dest: 'uploads/',
  limits: { fileSize: 12 * 1024 * 1024 }
});
const sessions = {};
const SESSION_TTL_MS = 1000 * 60 * 30;
const ALLOWED_LANGUAGES = new Set(['hi-IN', 'te-IN', 'kn-IN']);
const MAX_MESSAGE_LENGTH = 1200;

function ensureOutputDir() {
  const outputDir = path.join(__dirname, '../output');
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
  return outputDir;
}

function sanitizeSessionId(sessionId) {
  const cleaned = String(sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  return cleaned || `session_${Date.now()}`;
}

function getSessionOutputDir(sessionId) {
  return path.join(ensureOutputDir(), 'sites', sanitizeSessionId(sessionId));
}

function normalizeLanguage(language) {
  return ALLOWED_LANGUAGES.has(language) ? language : 'hi-IN';
}

function normalizeText(value, maxLength = MAX_MESSAGE_LENGTH) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function normalizeProducts(products) {
  if (Array.isArray(products)) {
    return products
      .map((item) => normalizeText(String(item), 120))
      .filter(Boolean)
      .slice(0, 10);
  }

  if (typeof products === 'string') {
    return products
      .split(',')
      .map((item) => normalizeText(item, 120))
      .filter(Boolean)
      .slice(0, 10);
  }

  return [];
}

function normalizeBusinessData(data = {}, language = 'hi-IN') {
  return {
    business_name: normalizeText(data.business_name, 120),
    category: normalizeText(data.category, 120),
    tagline: normalizeText(data.tagline, 180),
    products: normalizeProducts(data.products),
    location: normalizeText(data.location, 240),
    hours: normalizeText(data.hours, 120),
    contact: normalizeText(data.contact, 40),
    whatsapp: normalizeText(data.whatsapp, 40),
    description: normalizeText(data.description, 400),
    language_detected: normalizeText(data.language_detected, 10) || normalizeLanguage(language).slice(0, 2)
  };
}

function pruneSessions() {
  const now = Date.now();
  Object.entries(sessions).forEach(([sessionId, session]) => {
    if (!session || now - session.updatedAt > SESSION_TTL_MS) {
      delete sessions[sessionId];
    }
  });
}

function getOrCreateSession(sessionId) {
  pruneSessions();

  if (!sessions[sessionId]) {
    sessions[sessionId] = {
      history: [],
      businessData: null,
      updatedAt: Date.now()
    };
    log.info(`New session started: ${sessionId}`);
  }

  sessions[sessionId].updatedAt = Date.now();
  return sessions[sessionId];
}

// ─── Logger ───────────────────────────────────────────────
const log = {
  info:    (msg) => console.log(`\n[INFO]  ${msg}`),
  input:   (msg) => console.log(`\n[USER]  🎙️  ${msg}`),
  sarvam:  (msg) => console.log(`[SARVAM] 🔊 ${msg}`),
  groq:    (msg) => console.log(`[GROQ]  🤖 ${msg}`),
  site:    (msg) => console.log(`[SITE]  🌐 ${msg}`),
  ok:      (msg) => console.log(`[OK]    ✅ ${msg}`),
  warn:    (msg) => console.log(`[WARN]  ⚠️  ${msg}`),
  error:   (msg) => console.log(`[ERROR] ❌ ${msg}`),
};
// ──────────────────────────────────────────────────────────

if (!process.env.GROQ_API_KEY) {
  console.warn('Missing GROQ_API_KEY');
}

app.get('/health', (req, res) => {
  log.ok('Health check ping');
  res.json({ status: 'Pehchaan is running!' });
});

app.post('/transcribe', upload.single('audio'), async (req, res) => {
  console.log('POST /transcribe hit');
  const lang = normalizeLanguage(req.body.language);
  log.info(`Transcribe request — language: ${lang}`);

  if (!req.file) {
    log.error('No audio file received');
    return res.status(400).json({ error: 'No audio file received' });
  }

  log.sarvam(`Sending audio to Sarvam AI (model: saarika:v2.5, lang: ${lang})`);

  try {
    const text = await transcribeAudio(req.file.path, lang);
    if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);

    if (!text || text.trim() === '') {
      log.warn('Sarvam returned empty transcript');
      return res.json({ text: '' });
    }

    log.sarvam(`Transcript received: "${text}"`);
    log.ok('Transcription complete');
    res.json({ text });
  } catch (e) {
    log.error(`Sarvam transcription failed: ${e.message}`);
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.status(500).json({ error: e.message });
  }
});

app.post('/chat', async (req, res) => {
  console.log('POST /chat hit');
  const sessionId = sanitizeSessionId(normalizeText(req.body.sessionId, 80));
  const userMessage = req.body.userMessage === '__START__'
    ? '__START__'
    : normalizeText(req.body.userMessage);
  const language = normalizeLanguage(req.body.language);

  if (!sessionId || !userMessage) {
    log.error('Missing sessionId or userMessage in /chat request');
    return res.status(400).json({ error: 'Missing sessionId or userMessage' });
  }

  const session = getOrCreateSession(sessionId);

  if (userMessage !== '__START__') {
    log.input(`User said: "${userMessage}"`);
  } else {
    log.info('Conversation start triggered');
  }

  log.groq(`Sending to Groq (llama-3.3-70b) — history length: ${session.history.length} messages`);

  try {
    const { reply, isDone, businessData } = await chat(
      session.history,
      userMessage,
      language
    );

    log.groq(`Groq replied: "${reply.slice(0, 80)}${reply.length > 80 ? '...' : ''}"`);

    if (userMessage !== '__START__') {
      session.history.push(
        { role: 'user', content: userMessage },
        { role: 'assistant', content: reply }
      );
    } else {
      session.history.push({ role: 'assistant', content: reply });
    }

    if (session.history.length > 30) {
      session.history = session.history.slice(-30);
    }
    session.updatedAt = Date.now();

    if (isDone && businessData) {
      const normalizedBusinessData = normalizeBusinessData(businessData, language);
      log.ok('All business data collected');
      log.info(`Business: ${normalizedBusinessData.business_name} | Category: ${normalizedBusinessData.category}`);
      session.businessData = normalizedBusinessData;
      return res.json({ reply, isDone, businessData: normalizedBusinessData });
    }

    res.json({ reply, isDone, businessData: isDone ? businessData : null });
  } catch (e) {
    log.error(`Chat failed: ${e.message}`);
    res.status(500).json({ error: e.message });
  }
});

app.post('/generate-site', async (req, res) => {
  console.log('POST /generate-site hit');
  const sessionId = sanitizeSessionId(normalizeText(req.body.sessionId, 80));
  const rawBusinessData = req.body.businessData;

  if (!sessionId || !rawBusinessData || typeof rawBusinessData !== 'object') {
    log.error('Missing sessionId or businessData in /generate-site request');
    return res.status(400).json({ error: 'Missing sessionId or businessData' });
  }

  try {
    const session = getOrCreateSession(sessionId);
    const normalizedBusinessData = normalizeBusinessData(
      rawBusinessData,
      rawBusinessData.language_detected ? `${rawBusinessData.language_detected}-IN` : 'hi-IN'
    );

    if (!normalizedBusinessData.business_name) {
      return res.status(400).json({ error: 'Business name is required to build the website' });
    }

    session.businessData = normalizedBusinessData;

    const outputDir = getSessionOutputDir(sessionId);
    fs.mkdirSync(outputDir, { recursive: true });

    fs.writeFileSync(
      path.join(outputDir, 'business_data.json'),
      JSON.stringify(normalizedBusinessData, null, 2)
    );
    log.site('business_data.json saved to output/');

    const siteHtml = generateSite(normalizedBusinessData);
    fs.writeFileSync(path.join(outputDir, 'index.html'), siteHtml);
    log.site(`index.html generated at output/sites/${sessionId}/index.html`);
    log.ok(`Website ready → http://localhost:3001/output/sites/${sessionId}/index.html`);

    res.json({
      ok: true,
      outputUrl: `/output/sites/${sessionId}/index.html`,
      html: siteHtml
    });
  } catch (e) {
    log.error(`Site generation failed: ${e.message}`);
    res.status(500).json({ error: e.message || 'Something went wrong' });
  }
});

app.post('/revise-business-data', async (req, res) => {
  console.log('POST /revise-business-data hit');
  const sessionId = sanitizeSessionId(normalizeText(req.body.sessionId, 80));
  const userMessage = normalizeText(req.body.userMessage);
  const language = normalizeLanguage(req.body.language);
  const rawBusinessData = req.body.businessData;

  if (!sessionId || !userMessage || !rawBusinessData || typeof rawBusinessData !== 'object') {
    log.error('Missing sessionId, userMessage, or businessData in /revise-business-data request');
    return res.status(400).json({ error: 'Missing sessionId, userMessage, or businessData' });
  }

  try {
    const session = getOrCreateSession(sessionId);
    const currentBusinessData = normalizeBusinessData(rawBusinessData, language);
    const { reply, businessData } = await reviseBusinessData(currentBusinessData, userMessage, language);

    session.businessData = normalizeBusinessData(businessData, language);
    session.updatedAt = Date.now();

    res.json({ reply, businessData: session.businessData });
  } catch (e) {
    log.error(`Business data revision failed: ${e.message}`);
    res.status(500).json({ error: e.message || 'Something went wrong' });
  }
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    log.error(`Upload failed: ${err.message}`);
    return res.status(400).json({ error: 'Audio upload failed. Please try a shorter recording.' });
  }

  if (err) {
    log.error(`Unhandled server error: ${err.message}`);
    return res.status(500).json({ error: 'Unexpected server error' });
  }

  next();
});

if (require.main === module) {
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('  🎙️  Pehchaan Server');
    console.log(`  🚀  http://localhost:${PORT}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  });
}

module.exports = { app };
