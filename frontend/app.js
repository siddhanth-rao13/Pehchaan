let sessionId         = createSessionId();
const API             = window.location.origin;

let mediaRecorder    = null;
let audioChunks      = [];
let isRecording      = false;
let isThinking       = false;
let conversationDone = false;
let stepCount        = 0;
let stream           = null;
let audioContext     = null;
let analyser         = null;
let vadInterval      = null;
let silenceTimer     = null;
let isListeningMode  = false;
let recordingStart   = 0;
let speechPromiseId  = 0;
let pendingBusinessData = null;
let isReviewMode = false;
let shouldProcessAudio = true;
let isCorrectionMode = false;

const VAD_THRESHOLD  = 12;
const SILENCE_DELAY  = 1800;
const MIN_RECORD_MS  = 600;
const REQUEST_TIMEOUT_MS = 45000;

window.addEventListener('load', init);

async function init() {
  const orb = document.getElementById('orb');
  const langSelect = document.getElementById('lang-select');
  const confirmBtn = document.getElementById('confirm-details-btn');
  const editBtn = document.getElementById('edit-details-btn');

  orb.addEventListener('click', toggleRecord);
  langSelect.addEventListener('change', resetConversation);
  confirmBtn.addEventListener('click', confirmAndBuildSite);
  editBtn.addEventListener('click', resumeEditingConversation);

  setOrb('idle', 'Tap orb to start');
  await startConversation();
}

function createSessionId() {
  return 'session_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
}

async function startConversation() {
  try {
    const data = await postJson('/chat', {
      sessionId,
      userMessage: '__START__',
      language: document.getElementById('lang-select').value
    });

    if (!data.reply) throw new Error('Empty greeting');

    addMsg('ai', data.reply);
    await speakAssistantText(data.reply);
    setOrb('idle', 'Tap to speak');
    document.getElementById('hint').textContent = 'Tap the orb once — then just talk naturally';
  } catch (e) {
    setOrb('idle', 'Server not running');
    document.getElementById('hint').textContent = 'Start the server and refresh the page.';
  }
}

async function postJson(endpoint, payload) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${API}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(payload)
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed with status ${res.status}`);
    }

    return data;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('Request timed out');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function postForm(endpoint, formData) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${API}${endpoint}`, {
      method: 'POST',
      body: formData,
      signal: controller.signal
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed with status ${res.status}`);
    }

    return data;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('Request timed out');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

function getSpeechLang() {
  const selected = document.getElementById('lang-select').value;
  const speechLangMap = {
    'hi-IN': 'hi-IN',
    'te-IN': 'te-IN',
    'kn-IN': 'kn-IN'
  };

  return speechLangMap[selected] || 'hi-IN';
}

function pickVoice(language) {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const exact = voices.find((voice) => voice.lang === language);
  if (exact) return exact;

  const prefix = language.split('-')[0];
  return voices.find((voice) => voice.lang && voice.lang.startsWith(prefix)) || null;
}

function speakAssistantText(text) {
  if (!text || !('speechSynthesis' in window)) {
    return Promise.resolve();
  }

  window.speechSynthesis.cancel();
  const currentSpeechId = ++speechPromiseId;

  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    const language = getSpeechLang();
    const voice = pickVoice(language);
    const safetyTimeout = setTimeout(resolve, 15000);

    utterance.lang = language;
    if (voice) utterance.voice = voice;

    const finish = () => {
      if (currentSpeechId !== speechPromiseId) return;
      clearTimeout(safetyTimeout);
      resolve();
    };

    utterance.onend = finish;
    utterance.onerror = finish;
    window.speechSynthesis.speak(utterance);
  });
}

function showError(message) {
  addMsg('system', message);
  document.getElementById('hint').textContent = message;
  setOrb('ready', 'Error — try again');
}

async function resetConversation() {
  window.speechSynthesis.cancel();
  stopListeningMode();
  sessionId = createSessionId();
  conversationDone = false;
  isReviewMode = false;
  isCorrectionMode = false;
  pendingBusinessData = null;
  isThinking = false;
  stepCount = 0;
  document.getElementById('chat-box').innerHTML = '';
  document.getElementById('summary-grid').innerHTML = '';
  document.getElementById('summary-card').style.display = 'none';
  document.getElementById('result-bar').style.display = 'none';
  resetProgress();
  setOrb('idle', 'Loading...');
  document.getElementById('hint').textContent = 'Switching language...';
  await startConversation();
}

async function toggleRecord() {
  if (conversationDone || isThinking || isReviewMode) return;
  if (isListeningMode) {
    stopListeningMode({ discardPendingAudio: true });
  } else {
    await startListeningMode();
  }
}

async function startListeningMode() {
  if (isListeningMode) return;
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Microphone is not supported in this browser');
    }

    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    isListeningMode = true;

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      throw new Error('Audio input is not supported in this browser');
    }

    audioContext = new AudioContextClass();
    analyser     = audioContext.createAnalyser();
    analyser.fftSize = 512;
    audioContext.createMediaStreamSource(stream).connect(analyser);

    const buf = new Uint8Array(analyser.frequencyBinCount);

    vadInterval = setInterval(() => {
      if (!isListeningMode || isThinking) return;
      analyser.getByteFrequencyData(buf);
      const vol = buf.reduce((a, b) => a + b, 0) / buf.length;

      if (vol > VAD_THRESHOLD) {
        if (!isRecording) startCapture();
        clearTimeout(silenceTimer);
      } else if (isRecording) {
        const elapsed = Date.now() - recordingStart;
        if (elapsed > MIN_RECORD_MS && !silenceTimer) {
          silenceTimer = setTimeout(() => {
            silenceTimer = null;
            if (isRecording) stopCapture();
          }, SILENCE_DELAY);
        }
      }
    }, 80);

    setOrb('ready', 'Listening — speak now');
    document.getElementById('hint').textContent = 'Speak naturally. Pehchaan will detect your voice.';
  } catch (e) {
    showError(e.message || 'Mic access denied');
    stopListeningMode({ discardPendingAudio: true, preserveErrorState: true });
  }
}

function stopListeningMode(options = {}) {
  const { discardPendingAudio = false, preserveErrorState = false } = options;
  clearInterval(vadInterval);
  clearTimeout(silenceTimer);
  vadInterval = null;
  silenceTimer = null;
  isListeningMode = false;
  isRecording     = false;
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    shouldProcessAudio = !discardPendingAudio;
    mediaRecorder.onstop = processAudio;
    mediaRecorder.stop();
  } else {
    shouldProcessAudio = true;
  }
  mediaRecorder = null;
  if (audioContext) { audioContext.close().catch(() => {}); audioContext = null; }
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
  if (!preserveErrorState) {
    setOrb('idle', 'Tap to speak');
    document.getElementById('hint').textContent = 'Tap the orb once — then just talk naturally';
  }
}

function startCapture() {
  if (!stream || isRecording) return;
  audioChunks    = [];
  shouldProcessAudio = true;
  mediaRecorder  = new MediaRecorder(stream);
  mediaRecorder.ondataavailable = e => { if (e.data.size > 0) audioChunks.push(e.data); };
  mediaRecorder.onstop = processAudio;
  mediaRecorder.start(200);
  isRecording    = true;
  recordingStart = Date.now();
  setOrb('recording', 'Speaking...');
}

function stopCapture() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
  isRecording = false;
}

async function processAudio() {
  if (!shouldProcessAudio) {
    shouldProcessAudio = true;
    audioChunks = [];
    return;
  }

  const blob = new Blob(audioChunks, { type: 'audio/webm' });
  audioChunks = [];
  if (blob.size < 800) { resumeAfterResponse(); return; }

  isThinking = true;
  setOrb('thinking', 'Processing...');

  const form = new FormData();
  form.append('audio', blob, 'recording.webm');
  form.append('language', document.getElementById('lang-select').value);

  try {
    const { text } = await postForm('/transcribe', form);

    if (!text || !text.trim()) { isThinking = false; resumeAfterResponse(); return; }

    addMsg('usr', text);
    setOrb('thinking', 'Thinking...');

    const data = isCorrectionMode
      ? await postJson('/revise-business-data', {
          sessionId,
          userMessage: text,
          language: document.getElementById('lang-select').value,
          businessData: pendingBusinessData
        })
      : await postJson('/chat', {
          sessionId,
          userMessage: text,
          language: document.getElementById('lang-select').value
        });

    if (!data.reply) {
      throw new Error('Assistant returned an empty response');
    }

    addMsg('ai', data.reply);
    if (!isCorrectionMode) advanceStep();

    if (isCorrectionMode) {
      pendingBusinessData = normalizeBusinessData(data.businessData);
      stopListeningMode({ discardPendingAudio: true });
      renderSummary(pendingBusinessData);
      await speakAssistantText(data.reply);
      addMsg('system', 'Updated details ready for review.');
      document.getElementById('summary-card').style.display = 'block';
      document.getElementById('result-bar').style.display = 'none';
      conversationDone = true;
      isReviewMode = true;
      isCorrectionMode = false;
      isThinking = false;
      setOrb('done', 'Review details');
      document.getElementById('hint').textContent = 'Review the updated details, then confirm to build.';
    } else if (data.isDone) {
      conversationDone = true;
      isReviewMode = true;
      isCorrectionMode = false;
      pendingBusinessData = normalizeBusinessData(data.businessData);
      stopListeningMode({ discardPendingAudio: true });
      renderSummary(pendingBusinessData);
      await speakAssistantText(data.reply);
      addMsg('system', 'Sab jankari mil gayi. Ab details review karke confirm kijiye.');
      document.getElementById('summary-card').style.display = 'block';
      document.getElementById('result-bar').style.display = 'none';
      setOrb('done', 'Review details');
      document.getElementById('hint').textContent = 'Review, edit if needed, then confirm to build the website.';
      isThinking = false;
      markDone();
    } else {
      stopListeningMode({ discardPendingAudio: true });
      await speakAssistantText(data.reply);
      isThinking = false;
      await startListeningMode();
    }
  } catch (e) {
    isThinking = false;
    showError(e.message || 'Something went wrong');
    resumeAfterResponse();
  }
}

function resumeAfterResponse() {
  if (conversationDone || !isListeningMode) return;
  setTimeout(() => {
    if (!isThinking && !isRecording) setOrb('ready', 'Listening — speak now');
  }, 400);
}

// ── Orb state machine ─────────────────────────────────────
function setOrb(state, label) {
  const orb      = document.getElementById('orb');
  const outer    = document.getElementById('orb-outer');
  const labelEl  = document.getElementById('orb-label');

  orb.className   = 'orb';
  outer.className = 'orb-outer';

  if (state === 'recording') { orb.classList.add('recording'); outer.classList.add('recording'); }
  if (state === 'thinking')  { orb.classList.add('thinking');  outer.classList.add('thinking'); }
  if (state === 'done')      { orb.classList.add('done');      outer.classList.add('done'); }

  labelEl.textContent = label;
}

// ── UI helpers ────────────────────────────────────────────
function addMsg(role, text) {
  const box = document.getElementById('chat-box');
  const div = document.createElement('div');
  div.className   = `msg ${role}`;
  div.textContent = text;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function normalizeBusinessData(data = {}) {
  return {
    business_name: data.business_name || '',
    category: data.category || '',
    products: Array.isArray(data.products) ? data.products : [],
    location: data.location || '',
    hours: data.hours || '',
    contact: data.contact || '',
    whatsapp: data.whatsapp || '',
    tagline: data.tagline || '',
    description: data.description || '',
    language_detected: data.language_detected || 'hi'
  };
}

function advanceStep() {
  const cur = document.getElementById(`pd${stepCount}`);
  if (cur) cur.classList.add('done');
  stepCount = Math.min(stepCount + 1, 6);
  const nxt = document.getElementById(`pd${stepCount}`);
  if (nxt) { nxt.classList.remove('done'); nxt.classList.add('active'); }
}

function markDone() {
  for (let i = 0; i <= 6; i++) {
    const d = document.getElementById(`pd${i}`);
    if (d) { d.classList.remove('active'); d.classList.add('done'); }
  }
}

function resetProgress() {
  for (let i = 0; i <= 6; i++) {
    const d = document.getElementById(`pd${i}`);
    if (!d) continue;
    d.classList.remove('active', 'done');
    if (i === 0) d.classList.add('active');
  }
}

function renderSummary(data) {
  if (!data) return;

  const grid = document.getElementById('summary-grid');
  const rows = [
    ['Business name', 'business_name', data.business_name, 'input'],
    ['Category', 'category', data.category, 'input'],
    ['Products / Services', 'products', Array.isArray(data.products) ? data.products.join(', ') : '', 'textarea'],
    ['Location', 'location', data.location, 'textarea'],
    ['Hours', 'hours', data.hours, 'input'],
    ['Phone', 'contact', data.contact, 'input'],
    ['WhatsApp', 'whatsapp', data.whatsapp, 'input'],
    ['Tagline', 'tagline', data.tagline, 'input'],
    ['Description', 'description', data.description, 'textarea']
  ];

  grid.innerHTML = rows
    .map(([label, key, value, fieldType]) => `
      <div class="summary-row">
        <div class="summary-label">${label}</div>
        ${fieldType === 'textarea'
          ? `<textarea class="summary-textarea" data-field="${key}">${escapeHtml(value)}</textarea>`
          : `<input class="summary-input" data-field="${key}" value="${escapeAttribute(value)}" />`
        }
      </div>
    `)
    .join('');
}

function getEditedBusinessData() {
  const data = normalizeBusinessData(pendingBusinessData || {});
  const fields = document.querySelectorAll('[data-field]');

  fields.forEach((field) => {
    const key = field.dataset.field;
    const value = field.value.trim();
    if (key === 'products') {
      data.products = value ? value.split(',').map((item) => item.trim()).filter(Boolean) : [];
    } else {
      data[key] = value;
    }
  });

  return data;
}

async function confirmAndBuildSite() {
  if (!pendingBusinessData || isThinking) return;

  isThinking = true;
  pendingBusinessData = getEditedBusinessData();
  document.getElementById('hint').textContent = 'Building website...';
  setOrb('thinking', 'Building...');

  try {
    const data = await postJson('/generate-site', {
      sessionId,
      businessData: pendingBusinessData
    });

    if (data.html) {
      const blob = new Blob([data.html], { type: 'text/html' });
      const htmlUrl = URL.createObjectURL(blob);
      document.querySelector('#result-bar a').setAttribute('href', htmlUrl);
    } else {
      document.getElementById('result-bar').style.display = 'block';
      document.querySelector('#result-bar a').setAttribute('href', data.outputUrl || '/output/index.html');
    }
    document.getElementById('result-bar').style.display = 'block';
    addMsg('system', 'Website tayar ho gayi. Neeche link se preview dekhiye.');
    setOrb('done', 'Website ready!');
    document.getElementById('hint').textContent = 'Website built. Open the preview link below.';
  } catch (e) {
    showError(e.message || 'Unable to build website');
    setOrb('done', 'Review details');
  } finally {
    isThinking = false;
  }
}

function resumeEditingConversation() {
  pendingBusinessData = getEditedBusinessData();
  conversationDone = false;
  isReviewMode = false;
  isCorrectionMode = true;
  isThinking = false;
  document.getElementById('summary-card').style.display = 'none';
  document.getElementById('result-bar').style.display = 'none';
  setOrb('idle', 'Tap to speak');
  document.getElementById('hint').textContent = 'Tap the orb and say what you want to correct.';
  addMsg('system', 'Agar kuch badalna hai, bolkar update kar sakte hain.');
}

window.addEventListener('beforeunload', () => {
  window.speechSynthesis.cancel();
  stopListeningMode({ discardPendingAudio: true, preserveErrorState: true });
});

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttribute(value) {
  return escapeHtml(value).replace(/"/g, '&quot;');
}
