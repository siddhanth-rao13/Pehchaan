const fs = require('fs');
const { spawnSync } = require('child_process');
const FormData = require('form-data');
const fetch = require('node-fetch');
require('dotenv').config();

function isFfmpegAvailable() {
  try {
    const result = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
    return !result.error && result.status === 0;
  } catch {
    return false;
  }
}

async function transcribeAudio(filePath, languageCode = 'hi-IN') {
  if (!process.env.SARVAM_API_KEY) {
    throw new Error('Missing SARVAM_API_KEY');
  }
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error('Audio file not found');
  }

  // Convert webm → wav (Sarvam requires wav/mp3)
  const wavPath = filePath + '.wav';
  try {
    if (!isFfmpegAvailable()) {
      return '';
    }

    const ffmpeg = spawnSync('ffmpeg', [
      '-i', filePath,
      '-ar', '16000',
      '-ac', '1',
      '-f', 'wav',
      wavPath,
      '-y',
      '-loglevel', 'error'
    ], { encoding: 'utf8' });

    if (ffmpeg.error) {
      throw ffmpeg.error;
    }

    if (ffmpeg.status !== 0) {
      throw new Error(ffmpeg.stderr || 'ffmpeg failed');
    }
  } catch (e) {
    return '';
  }

  const form = new FormData();
  form.append('file', fs.createReadStream(wavPath));
  form.append('language_code', languageCode);
  form.append('model', 'saarika:v2.5');

  try {
    const res = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      timeout: 45000,
      headers: {
        'api-subscription-key': process.env.SARVAM_API_KEY,
        ...form.getHeaders()
      },
      body: form
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Sarvam API error: ${err}`);
    }

    const data = await res.json();
    return typeof data.transcript === 'string' ? data.transcript.trim() : '';
  } finally {
    // Cleanup both files
    if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath);
  }
}

module.exports = { transcribeAudio };
