// X Commenter - Background Service Worker
// Handles Ollama API communication
// Version 3.5.0 - X Pro mode: 3-10 words format, auto-refresh, visual column indicators

// ==================== SERVICE WORKER KEEP-ALIVE ====================
// Chrome вбиває service workers через 30 сек неактивності
// Використовуємо alarms API щоб підтримувати worker живим

// Створюємо alarm для keep-alive
chrome.alarms.create('keepAlive', { periodInMinutes: 0.4 }); // Кожні 24 сек

// Слухаємо alarm
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'keepAlive') {
    // Просто логуємо - цього достатньо щоб підтримати worker живим
    console.log('💓 Service Worker heartbeat');
  }
});

// Додатковий keep-alive через self-messaging
setInterval(() => {
  chrome.runtime.sendMessage({ type: 'ping' }).catch(() => {
    // Ігноруємо помилки - це нормально якщо немає listeners
  });
}, 25000);

// Main message handler
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('📨 Message received:', request.type || request.action);

  // Ping handler для keep-alive
  if (request.type === 'ping') {
    console.log('🏓 Ping received, responding with pong');
    sendResponse({ pong: true });
    return true;
  }

  // Support both old format (action) and new format (type)
  const action = request.action || request.type;

  if (action === 'generate_comment' || action === 'generateComment') {
    console.log('🤖 Generate comment request received');
    handleGenerateComment(request).then(result => {
      console.log('✅ Comment generated successfully');
      // Return in format expected by content.js
      sendResponse({ success: true, data: result.comment });
    }).catch(err => {
      console.error('❌ Comment generation failed:', err.message);
      sendResponse({ success: false, error: err.message });
    });
    return true; // async response
  }
  
  if (action === 'checkOllama') {
    checkOllamaConnection(request.url).then(sendResponse).catch(err => {
      sendResponse({ error: err.message });
    });
    return true;
  }
});

async function handleGenerateComment(request) {
  // Support multiple formats from content.js
  const tweetText = request.tweetText || '';
  const authorName = request.authorName || 'user';
  const language = request.language || 'en';
  const imageBase64 = request.imageBase64 || null;

  // Get Ollama settings from storage
  const settings = await chrome.storage.sync.get([
    'ollamaUrl', 'ollamaModel', 'ollamaVisionModel',
    'commentStyle', 'responseLength', 'aiCreativity',
    'proMinWords', 'proMaxWords', 'proEnglishOnly'
  ]);
  const ollamaUrl = request.ollamaUrl || settings.ollamaUrl || 'http://localhost:11434';
  const ollamaModel = request.ollamaModel || settings.ollamaModel || 'qwen2.5:0.5b';
  const visionModel = settings.ollamaVisionModel || 'llava:7b';
  const commentStyle = settings.commentStyle || 'casual';
  const responseLength = settings.responseLength || 1;
  const aiCreativity = settings.aiCreativity || 70;

  // X Pro mode detection (from pro-content.js or if proEnglishOnly is true with English language)
  const isXProMode = request.isXProMode || (settings.proEnglishOnly && language === 'en');
  const proMinWords = settings.proMinWords || 3;
  const proMaxWords = settings.proMaxWords || 10;

  // Calculate temperature from creativity (0-100 -> 0.5-1.3)
  const temperature = 0.5 + (aiCreativity / 100) * 0.8;

  // Try vision model first if image is present
  if (imageBase64) {
    try {
      console.log('🖼️ Trying vision model:', visionModel);
      const prompt = isXProMode
        ? buildXProPrompt(tweetText, authorName, proMinWords, proMaxWords)
        : buildPrompt(tweetText, authorName, language, true, commentStyle, responseLength);
      const response = await callOllama(ollamaUrl, visionModel, prompt, imageBase64, temperature);
      return { comment: cleanResponse(response, responseLength, isXProMode, proMinWords, proMaxWords) };
    } catch (error) {
      // If vision model fails, fallback to text-only
      console.warn('⚠️ Vision model failed, falling back to text model:', error.message);
    }
  }

  // Use text model (default or fallback)
  const prompt = isXProMode
    ? buildXProPrompt(tweetText, authorName, proMinWords, proMaxWords)
    : buildPrompt(tweetText, authorName, language, false, commentStyle, responseLength);

  try {
    const response = await callOllama(ollamaUrl, ollamaModel, prompt, null, temperature);
    return { comment: cleanResponse(response, responseLength, isXProMode, proMinWords, proMaxWords) };
  } catch (error) {
    console.error('Ollama API error:', error);
    throw error;
  }
}

// Special X Pro prompt format: English, 3-10 words, no emojis, natural
function buildXProPrompt(tweetText, authorName, minWords = 3, maxWords = 10) {
  const shortTweet = tweetText.length > 200 ? tweetText.substring(0, 200) + '...' : tweetText;

  // Різні типи реплаїв для варіативності
  const replyTypes = [
    'a genuine observation',
    'a quick thought',
    'a curious question',
    'a personal insight',
    'a subtle agreement',
    'an interesting angle',
    'a relatable reaction'
  ];
  const replyType = replyTypes[Math.floor(Math.random() * replyTypes.length)];

  const randomSeed = Math.floor(Math.random() * 10000);

  return `You are a real person on X (Twitter). Reply to this tweet with ${replyType}.

Tweet by @${authorName}: "${shortTweet}"

STRICT FORMAT RULES:
- Write EXACTLY ${minWords}-${maxWords} words in ONE sentence
- English ONLY
- ALL LOWERCASE
- NO emojis ever
- NO punctuation at the end (no period, no question mark unless genuinely asking)
- NO dashes, ellipsis, or extra commas
- Sound like a real human scrolling their feed

BANNED AI WORDS (never use):
build, innovate, revolution, beacon, leverage, synergy, ecosystem, paradigm,
disrupt, empower, holistic, scalable, sustainable, utilize, enhance, optimize,
streamline, robust, comprehensive, cutting-edge, amazing, wonderful, incredible,
literally, honestly, absolutely, definitely, obviously, basically, essentially,
great, nice, cool, awesome, interesting, thanks, agree, love this

GOOD NATURAL REPLY STYLES:
- "wait this actually makes a lot of sense"
- "been thinking about this exact thing lately"
- "ok but what if we consider"
- "real talk i felt this"
- "hmm hadnt thought of it that way"
- "nah fr someone needed to say it"
- "this changes how i see it tbh"
- "lowkey the best take ive seen today"

Unique seed: ${randomSeed}

Reply (${minWords}-${maxWords} words, one sentence):`;
}

function buildPrompt(tweetText, authorName, language, hasImage = false, commentStyle = 'casual', responseLength = 1) {
  const langInstructions = {
    en: 'Write in English only',
    uk: 'Пиши ТІЛЬКИ українською мовою',
    ru: 'Пиши ТОЛЬКО на русском языке',
    es: 'Escribe SOLO en español',
    de: 'Schreibe NUR auf Deutsch',
    fr: 'Écris UNIQUEMENT en français',
    pt: 'Escreva APENAS em português',
    it: 'Scrivi SOLO in italiano',
    pl: 'Pisz TYLKO po polsku',
    ja: '日本語のみで書いてください',
    zh: '只用中文写',
    ko: '한국어로만 작성하세요'
  };

  const langNote = langInstructions[language] || langInstructions.en;

  // Скорочуємо текст твіту якщо занадто довгий
  const shortTweet = tweetText.length > 200 ? tweetText.substring(0, 200) + '...' : tweetText;

  // Стилі коментарів з налаштувань
  const stylePrompts = {
    casual: 'relaxed and chill, like texting a friend',
    witty: 'clever with a hint of humor, quick-witted',
    friendly: 'warm and supportive, encouraging',
    curious: 'asking questions, genuinely interested to learn more',
    supportive: 'positive and uplifting, showing solidarity',
    skeptical: 'questioning but respectful, wanting proof'
  };

  const styleNote = stylePrompts[commentStyle] || stylePrompts.casual;

  // Довжина відповіді
  const lengthRules = {
    1: '3-5 words max',
    2: '5-8 words',
    3: '8-12 words'
  };
  const lengthNote = lengthRules[responseLength] || lengthRules[1];

  // РІЗНІ ПІДХОДИ для варіативності
  const approaches = [
    'share a quick thought or insight',
    'react like you just saw this on your feed',
    'respond as if continuing a conversation',
    'add your perspective briefly',
    'ask a follow-up question if curious'
  ];
  const randomApproach = approaches[Math.floor(Math.random() * approaches.length)];

  // Типи реакцій для природності
  const reactionTypes = [
    'agreement with nuance',
    'mild surprise',
    'relatable moment',
    'quick insight',
    'genuine question',
    'personal take',
    'casual observation'
  ];
  const randomReaction = reactionTypes[Math.floor(Math.random() * reactionTypes.length)];

  const randomSeed = Math.floor(Math.random() * 1000);

  return `Reply to this tweet naturally. Style: ${styleNote}. ${randomApproach}.

Tweet: "${shortTweet}"

YOUR TASK:
- ${lengthNote}
- ${langNote}
- Be ${randomReaction}
- NO punctuation, NO emojis
- all lowercase
- Sound like a real person scrolling twitter

BANNED WORDS (never use these AI-sounding words):
build, innovate, revolution, beacon, leverage, synergy, ecosystem, paradigm,
disrupt, empower, holistic, scalable, sustainable, utilize, facilitate,
enhance, optimize, streamline, robust, comprehensive, cutting-edge, game-changer,
thought leader, dive deep, unpack, at the end of the day, moving forward,
nice, cool, great, awesome, interesting, thanks, agree, amazing, wonderful

GOOD NATURAL REPLIES (vary your structure):
- lowkey been thinking about this
- wait that actually makes sense
- huh never saw it that way
- nah fr tho
- ok but what about
- this hits different today
- someone finally said it
- where is the lie
- hold up youre onto something
- real talk though
- felt this one
- thats a take i can respect

Random seed for uniqueness: ${randomSeed}

Reply now:`;
}

async function callOllama(baseUrl, model, prompt, imageBase64 = null, temperature = 1.0) {
  console.log('🌐 Calling Ollama:', baseUrl, 'model:', model);
  let url = baseUrl.trim();

  // Fix URL
  if (url.startsWith('https://localhost') || url.startsWith('https://127.')) {
    url = url.replace('https://', 'http://');
  }
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = 'http://' + url;
  }
  if (url.endsWith('/')) {
    url = url.slice(0, -1);
  }

  // Build request body with dynamic temperature
  const requestBody = {
    model: model || 'qwen2.5:0.5b',
    prompt: prompt,
    stream: false,
    options: {
      temperature: temperature,
      top_p: 0.95,
      top_k: 50,
      num_predict: 60,
      repeat_penalty: 1.4
    }
  };
  
  // Add image for vision models
  if (imageBase64) {
    requestBody.images = [imageBase64];
    console.log('🖼️ Sending image to vision model:', model);
  }

  try {
    const response = await fetch(`${url}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(60000) // Longer timeout for vision
    });

    if (!response.ok) {
      const text = await response.text();
      if (response.status === 404) {
        throw new Error(`Model "${model}" not found. Install it: ollama pull ${model}`);
      }
      if (response.status === 403) {
        throw new Error('CORS blocked. Run Ollama with: $env:OLLAMA_ORIGINS="*"; ollama serve');
      }
      throw new Error(`Ollama error ${response.status}: ${text.substring(0, 100)}`);
    }

    const data = await response.json();
    console.log('✅ Ollama response received, length:', (data.response || '').length);
    return data.response || '';
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new Error('Ollama request timeout. Check if Ollama is running.');
    }
    if (error.message.includes('Failed to fetch')) {
      throw new Error('Cannot connect to Ollama. Make sure Ollama is running: ollama serve');
    }
    throw error;
  }
}

function cleanResponse(text, responseLength = 1, isXProMode = false, minWords = 3, maxWords = 10) {
  if (!text) return getRandomFallback(isXProMode);

  let clean = text.trim();

  // REMOVE ALL EMOJIS - comprehensive removal
  clean = clean.replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, '');
  clean = clean.replace(/[\u{1F300}-\u{1FAF8}]/gu, '');
  clean = clean.replace(/[\u{2600}-\u{26FF}]/gu, '');
  clean = clean.replace(/[\u{2700}-\u{27BF}]/gu, '');
  clean = clean.replace(/[\u{FE00}-\u{FE0F}]/gu, '');
  clean = clean.replace(/[\u{1F000}-\u{1FFFF}]/gu, '');

  // Remove quotes
  clean = clean.replace(/^["']+|["']+$/g, '');
  clean = clean.replace(/^[«»„""]+|[«»„""]+$/g, '');

  // Remove common AI prefixes/suffixes
  const prefixes = [
    /^(reply|response|comment|here'?s?|my reply|my response|sure|ok|okay)[:\s,!.]*/i,
    /^@\w+\s*/,
    /^(user|you|note|output)[:\s,!.]*/i,
    /^(write|here is|this is)[:\s]*/i,
  ];
  for (const p of prefixes) clean = clean.replace(p, '');

  // Remove hashtags and mentions
  clean = clean.replace(/#\w+/g, '').replace(/@\w+/g, '');

  // X Pro mode: Additional cleaning
  if (isXProMode) {
    // Remove trailing punctuation for X Pro mode
    clean = clean.replace(/[.!,:;-]+$/g, '');

    // Remove multiple spaces/dashes/commas
    clean = clean.replace(/[-—]+/g, ' ');
    clean = clean.replace(/\s*,\s*/g, ' ');
    clean = clean.replace(/\.{2,}/g, '');

    // Lowercase everything
    clean = clean.toLowerCase();

    // Validate word count
    const words = clean.split(/\s+/).filter(w => w.length > 0);
    if (words.length < minWords || words.length > maxWords) {
      console.log(`⚠️ X Pro response word count: ${words.length} (expected ${minWords}-${maxWords}), using fallback`);
      return getRandomFallback(true);
    }
  }

  // BANNED AI WORDS - видаляємо ці слова повністю
  const bannedWords = [
    'build', 'innovate', 'innovation', 'revolutionary', 'revolution', 'beacon',
    'leverage', 'synergy', 'ecosystem', 'paradigm', 'disrupt', 'disruption',
    'empower', 'holistic', 'scalable', 'sustainable', 'utilize', 'facilitate',
    'enhance', 'optimize', 'streamline', 'robust', 'comprehensive', 'cutting-edge',
    'game-changer', 'gamechanging', 'thought-leader', 'thoughtleader', 'dive deep',
    'unpack', 'moving forward', 'at the end of the day', 'impactful', 'synergize',
    'transform', 'transformative', 'elevate', 'curate', 'curated', 'resonate',
    'resonates', 'passionate', 'journey', 'narrative', 'authentic', 'authenticity'
  ];

  // Перевіряємо наявність banned words
  const lowerClean = clean.toLowerCase();
  for (const word of bannedWords) {
    if (lowerClean.includes(word)) {
      return getRandomFallback();
    }
  }
  
  // Фільтруємо ТІЛЬКИ найгірші generic фрази (ослаблено - було занадто агресивно)
  const boringPatterns = [
    /^interesting$/i, /^nice$/i, /^cool$/i, /^great$/i, /^good$/i,
    /^awesome$/i, /^amazing$/i, /^wonderful$/i,
    /^thanks$/i, /^thank you$/i,
    /^i agree$/i, /^agreed$/i,
    /^exactly$/i, /^yes$/i, /^no$/i,
    /^true$/i, /^same$/i, /^this$/i,
    /^so true$/i, /^absolutely$/i,
  ];

  // Перевіряємо ТІЛЬКИ точні співпадіння (не початок рядка!)
  const cleanLower = clean.trim().toLowerCase();
  for (const pattern of boringPatterns) {
    if (pattern.test(cleanLower) && cleanLower.split(' ').length <= 2) {
      return getRandomFallback();
    }
  }
  
  // REMOVE ALL PUNCTUATION
  clean = clean.replace(/[.,!?;:()\[\]{}"'`~@#$%^&*+=<>|\\\/«»„""—–-]/g, ' ');
  
  // Clean up spaces
  clean = clean.replace(/\s+/g, ' ').trim();
  
  // Split to words
  let words = clean.split(/\s+/).filter(w => w.length > 0 && w.length < 20);

  // Remove single letters except 'a', 'i'
  words = words.filter(w => w.length > 1 || w === 'a' || w === 'i');

  // Word limits based on responseLength setting
  const maxWordsMap = { 1: 5, 2: 8, 3: 12 };
  const minWordsMap = { 1: 2, 2: 4, 3: 6 };
  const maxLimit = maxWordsMap[responseLength] || 5;
  const minLimit = minWordsMap[responseLength] || 2;

  // ENFORCE WORD LIMIT
  if (words.length > maxLimit) {
    words = words.slice(0, maxLimit);
  }

  // Too short - return fallback
  if (words.length < minLimit) {
    return getRandomFallback();
  }
  
  // Rebuild and lowercase
  clean = words.join(' ').toLowerCase();
  
  // Final cleanup - keep only letters, spaces, hyphens, apostrophes and cyrillic
  clean = clean.replace(/[^a-zA-Z\u0430-\u044f\u0410-\u042f\u0456\u0406\u0457\u0407\u0454\u0404\u0491\u0490їієґ\s']/gi, '');
  clean = clean.replace(/\s+/g, ' ').trim();
  
  // Final validation
  if (!clean || clean.length < 4 || clean.split(' ').length < 2) {
    return getRandomFallback();
  }
  
  return clean;
}

// Random fallback responses for when AI fails - РОЗШИРЕНИЙ СПИСОК для варіативності
function getRandomFallback(isXProMode = false) {
  // X Pro mode: 3-10 words, English, natural
  if (isXProMode) {
    const xProFallbacks = [
      // 3-5 words
      'been thinking about this',
      'wait that makes sense',
      'hadnt considered that angle',
      'fr someone said it',
      'this one hits different',
      // 5-7 words
      'lowkey been thinking the same thing',
      'wait hold up youre onto something',
      'nah this actually makes a lot of sense',
      'hmm never saw it that way before',
      'ok but what about the other side',
      // 7-10 words
      'thats a perspective i hadnt really thought about before',
      'wait this changes how i look at things now',
      'honestly been wondering about this for a while now',
      'nah fr someone finally put it into words right'
    ];
    return xProFallbacks[Math.floor(Math.random() * xProFallbacks.length)];
  }

  const fallbacks = [
    // Погодження
    'lowkey thought the same',
    'nah fr though',
    'been saying this forever',
    'kinda true ngl',
    'this but unironically',
    'hmm not wrong',
    // Здивування/Реакція
    'wait this actually hits',
    'hold up thats real',
    'yo thats a take',
    'ok but hear me out',
    'didnt expect that tbh',
    'wait what hold on',
    // Роздуми
    'lemme think on this',
    'got me thinking now',
    'never saw it that way',
    'huh fair point tho',
    'makes you wonder tbh',
    // Скептицизм
    'idk about that one',
    'hmm not so sure',
    'thats one way to see it',
    'depends on context tho',
    // Casual
    'mood honestly',
    'felt that one',
    'literally me rn',
    'say it louder',
    'where is the lie',
    'spitting facts here',
    'no cap on this',
    'based take honestly'
  ];
  return fallbacks[Math.floor(Math.random() * fallbacks.length)];
}

async function checkOllamaConnection(baseUrl) {
  let url = baseUrl.trim();
  
  if (url.startsWith('https://localhost') || url.startsWith('https://127.')) {
    url = url.replace('https://', 'http://');
  }
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = 'http://' + url;
  }
  if (url.endsWith('/')) {
    url = url.slice(0, -1);
  }

  const response = await fetch(`${url}/api/tags`, {
    method: 'GET',
    signal: AbortSignal.timeout(5000)
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const data = await response.json();
  return {
    connected: true,
    models: data.models || []
  };
}

console.log('X Commenter background service worker loaded');
