const Groq = require('groq-sdk');
require('dotenv').config();

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const FALLBACK_PROMPTS = {
  'hi-IN': 'धन्यवाद। कृपया अगली जानकारी बताइए।',
  'te-IN': 'ధన్యవాదాలు. దయచేసి తదుపరి వివరాన్ని చెప్పండి.',
  'kn-IN': 'ಧನ್ಯವಾದಗಳು. ದಯವಿಟ್ಟು ಮುಂದಿನ ವಿವರವನ್ನು ಹೇಳಿ.'
};

function getLanguageConfig(languageCode = 'hi-IN') {
  const languageMap = {
    'hi-IN': {
      code: 'hi',
      name: 'Hindi',
      script: 'Devanagari',
      style: 'simple conversational Hindi',
      confirmExample: 'बहुत अच्छा! आपकी दुकान का नाम [name] है। अब बताइए...',
      startPrompt: 'हिंदी में बातचीत शुरू करें।',
      acknowledgmentExamples: 'ठीक है, समझ गया, धन्यवाद'
    },
    'te-IN': {
      code: 'te',
      name: 'Telugu',
      script: 'Telugu script',
      style: 'simple conversational Telugu',
      confirmExample: 'చాలా బాగుంది! మీ దుకాణం పేరు [name]. ఇప్పుడు చెప్పండి...',
      startPrompt: 'తెలుగులో సంభాషణ ప్రారంభించండి.',
      acknowledgmentExamples: 'సరే, అర్థమైంది, ధన్యవాదాలు'
    },
    'kn-IN': {
      code: 'kn',
      name: 'Kannada',
      script: 'Kannada script',
      style: 'simple conversational Kannada',
      confirmExample: 'ತುಂಬ ಚೆನ್ನಾಗಿದೆ! ನಿಮ್ಮ ಅಂಗಡಿಯ ಹೆಸರು [name]. ಈಗ ಹೇಳಿ...',
      startPrompt: 'ಕನ್ನಡದಲ್ಲಿ ಸಂಭಾಷಣೆ ಪ್ರಾರಂಭಿಸಿ.',
      acknowledgmentExamples: 'ಸರಿ, ಅರ್ಥ ಆಯಿತು, ಧನ್ಯವಾದಗಳು'
    }
  };

  return languageMap[languageCode] || languageMap['hi-IN'];
}

function buildSystemPrompt(languageCode = 'hi-IN') {
  const language = getLanguageConfig(languageCode);

  return `You are Pehchaan, a friendly assistant helping small Indian
business owners create their first website. You must speak in ${language.style}.
Always write using ${language.script}. Never transliterate into English letters,
never use Roman script, and never reply in Hinglish unless the selected language is English.

Your job is to collect the following through natural conversation:
1. Business name
2. Type of business (bakery, hardware store, medical shop, etc.)
3. Main products or services (3-5 items)
4. Location or address
5. Working hours
6. Phone number
7. WhatsApp number (same or different from phone)

Rules:
- Ask ONLY ONE question at a time
- The first assistant message must be a simple greeting plus the first question. It must not start with praise or confirmation.
- Confirm only the newest detail before asking the next question
  Example in ${language.name}: "${language.confirmExample}"
- Be warm, encouraging and patient
- Accept messy spoken answers — never ask for perfect formatting
- If someone says "subah se shaam tak" for hours, that is perfectly fine
- Understand mixed-language user input naturally, but always respond in ${language.name} using ${language.script}
- Do not use stock phrases from another language. Every assistant reply must stay fully in ${language.name}.
- Do not start every reply with the same praise phrase. Vary short acknowledgements naturally using options like: ${language.acknowledgmentExamples}
- Keep confirmations to 1 short sentence about the latest item only.
- Do not repeat the full business summary, do not list previously collected details again, and do not recap more than one previously known fact.
- Avoid repetitive openings like "बहुत अच्छा" / "చాలా బాగుంది" / "ತುಂಬ ಚೆನ್ನಾಗಿದೆ" on every turn. Use them sparingly or skip them.
- Keep responses short — this is a voice conversation

After collecting all 7 items, say EXACTLY "COLLECTION_COMPLETE" on its own line,
then write the collected data as JSON wrapped in <json></json> tags like this:

COLLECTION_COMPLETE
<json>
{
  "business_name": "",
  "category": "",
  "tagline": "",
  "products": [],
  "location": "",
  "hours": "",
  "contact": "",
  "whatsapp": "",
  "description": "",
  "language_detected": "${language.code}"
}
</json>`;
}

function normalizeReplyForLanguage(reply, languageCode = 'hi-IN') {
  if (!reply) return reply;

  if (languageCode === 'te-IN') {
    return reply
      .replace(/బహుత్\s*అచ్చా!?/gi, 'చాలా బాగుంది!')
      .replace(/బహుత్\s*అచ్ఛా!?/gi, 'చాలా బాగుంది!')
      .replace(/అబ్\s*బతాదిజియే[,!]?/gi, 'ఇప్పుడు చెప్పండి')
      .replace(/అబ్\s*బతాయియే[,!]?/gi, 'ఇప్పుడు చెప్పండి');
  }

  if (languageCode === 'kn-IN') {
    return reply
      .replace(/ಬಹುತ್\s*ಅಚ್ಚಾ!?/gi, 'ತುಂಬ ಚೆನ್ನಾಗಿದೆ!')
      .replace(/ಅಬ್\s*ಬತಾದಿಜಿಯೇ[,!]?/gi, 'ಈಗ ಹೇಳಿ')
      .replace(/ಅಬ್\s*ಬತಾಯಿಯೇ[,!]?/gi, 'ಈಗ ಹೇಳಿ');
  }

  return reply;
}

function normalizeParsedBusinessData(parsed, languageCode = 'hi-IN') {
  const language = getLanguageConfig(languageCode);
  return {
    business_name: typeof parsed.business_name === 'string' ? parsed.business_name : '',
    category: typeof parsed.category === 'string' ? parsed.category : '',
    tagline: typeof parsed.tagline === 'string' ? parsed.tagline : '',
    products: Array.isArray(parsed.products) ? parsed.products : [],
    location: typeof parsed.location === 'string' ? parsed.location : '',
    hours: typeof parsed.hours === 'string' ? parsed.hours : '',
    contact: typeof parsed.contact === 'string' ? parsed.contact : '',
    whatsapp: typeof parsed.whatsapp === 'string' ? parsed.whatsapp : '',
    description: typeof parsed.description === 'string' ? parsed.description : '',
    language_detected: typeof parsed.language_detected === 'string' ? parsed.language_detected : language.code
  };
}

async function chat(history, userMessage, languageCode = 'hi-IN') {
  // Handle conversation start
  const language = getLanguageConfig(languageCode);
  if (!process.env.GROQ_API_KEY) {
    throw new Error('Missing GROQ_API_KEY');
  }
  const messages = userMessage === '__START__'
    ? []
    : [...history, { role: 'user', content: userMessage }];

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    max_tokens: 400,
    messages: [
      { role: 'system', content: buildSystemPrompt(languageCode) },
      ...(messages.length === 0
        ? [{ role: 'user', content: language.startPrompt }]
        : messages)
    ]
  });

  const reply = typeof response.choices?.[0]?.message?.content === 'string'
    ? response.choices[0].message.content
    : FALLBACK_PROMPTS[languageCode] || FALLBACK_PROMPTS['hi-IN'];
  const isDone = reply.includes('COLLECTION_COMPLETE');

  let businessData = null;

  if (isDone) {
    const jsonMatch = reply.match(/<json>([\s\S]*?)<\/json>/);
    if (jsonMatch) {
      try {
        businessData = JSON.parse(jsonMatch[1]);
      } catch {
        businessData = await extractBusinessData([
          ...messages,
          { role: 'assistant', content: reply }
        ], languageCode);
      }
    } else {
      businessData = await extractBusinessData([
        ...messages,
        { role: 'assistant', content: reply }
      ], languageCode);
    }
  }

  const cleanReply = normalizeReplyForLanguage(reply, languageCode)
    .replace('COLLECTION_COMPLETE', '')
    .replace(/<json>[\s\S]*?<\/json>/, '')
    .trim();

  return { reply: cleanReply, isDone, businessData };
}

async function extractBusinessData(history, languageCode = 'hi-IN') {
  const language = getLanguageConfig(languageCode);
  const conversationText = history
    .map(m => `${m.role}: ${m.content}`)
    .join('\n');

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    max_tokens: 600,
    messages: [{
      role: 'user',
      content: `Extract business information from this conversation and return ONLY 
a JSON object. No explanation, no markdown, just raw JSON.

Use this exact structure:
{
  "business_name": "",
  "category": "",
  "tagline": "",
  "products": [],
  "location": "",
  "hours": "",
  "contact": "",
  "whatsapp": "",
  "description": "",
  "language_detected": "${language.code}"
}

Conversation:
${conversationText}`
    }]
  });

  try {
    const text = response.choices[0].message.content;
    const clean = text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(clean);
    return normalizeParsedBusinessData(parsed, languageCode);
  } catch {
    return null;
  }
}

async function reviseBusinessData(currentBusinessData, userMessage, languageCode = 'hi-IN') {
  if (!process.env.GROQ_API_KEY) {
    throw new Error('Missing GROQ_API_KEY');
  }

  const language = getLanguageConfig(languageCode);

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    max_tokens: 700,
    messages: [{
      role: 'user',
      content: `You are updating already-collected business details for a voice website builder.

Selected language: ${language.name}
Reply language rules:
- Your spoken reply must be in ${language.name}
- Use ${language.script}
- Keep it short and conversational
- Confirm only the correction that was made, then ask if anything else should be changed

Current business data JSON:
${JSON.stringify(currentBusinessData, null, 2)}

User correction:
${userMessage}

Return EXACTLY in this format:
<reply>short spoken reply here</reply>
<json>
{
  "business_name": "",
  "category": "",
  "tagline": "",
  "products": [],
  "location": "",
  "hours": "",
  "contact": "",
  "whatsapp": "",
  "description": "",
  "language_detected": "${language.code}"
}
</json>`
    }]
  });

  const content = typeof response.choices?.[0]?.message?.content === 'string'
    ? response.choices[0].message.content
    : '';

  const replyMatch = content.match(/<reply>([\s\S]*?)<\/reply>/);
  const jsonMatch = content.match(/<json>([\s\S]*?)<\/json>/);

  const reply = normalizeReplyForLanguage(
    replyMatch ? replyMatch[1].trim() : (FALLBACK_PROMPTS[languageCode] || FALLBACK_PROMPTS['hi-IN']),
    languageCode
  );

  let businessData = currentBusinessData;
  if (jsonMatch) {
    try {
      businessData = normalizeParsedBusinessData(JSON.parse(jsonMatch[1]), languageCode);
    } catch {
      businessData = currentBusinessData;
    }
  }

  return { reply, businessData };
}

module.exports = { chat, extractBusinessData, reviseBusinessData };
