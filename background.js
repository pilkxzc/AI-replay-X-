// X Commenter - Background Service Worker
// Handles Ollama API communication

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // Support both old format (action) and new format (type)
  const action = request.action || request.type;
  
  if (action === 'generate_comment' || action === 'generateComment') {
    handleGenerateComment(request).then(result => {
      // Return in format expected by content.js
      sendResponse({ success: true, data: result.comment });
    }).catch(err => {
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
  const settings = await chrome.storage.sync.get(['ollamaUrl', 'ollamaModel', 'ollamaVisionModel']);
  const ollamaUrl = request.ollamaUrl || settings.ollamaUrl || 'http://localhost:11434';
  const ollamaModel = request.ollamaModel || settings.ollamaModel || 'qwen2.5:0.5b';
  const visionModel = settings.ollamaVisionModel || 'llava:7b';
  
  // Try vision model first if image is present
  if (imageBase64) {
    try {
      console.log('🖼️ Trying vision model:', visionModel);
      const prompt = buildPrompt(tweetText, authorName, language, true);
      const response = await callOllama(ollamaUrl, visionModel, prompt, imageBase64);
      return { comment: cleanResponse(response) };
    } catch (error) {
      // If vision model fails, fallback to text-only
      console.warn('⚠️ Vision model failed, falling back to text model:', error.message);
    }
  }
  
  // Use text model (default or fallback)
  const prompt = buildPrompt(tweetText, authorName, language, false);
  
  try {
    const response = await callOllama(ollamaUrl, ollamaModel, prompt, null);
    return { comment: cleanResponse(response) };
  } catch (error) {
    console.error('Ollama API error:', error);
    throw error;
  }
}

function buildPrompt(tweetText, authorName, language, hasImage = false) {
  const langInstructions = {
    en: 'Reply in English.',
    uk: 'Відповідай українською.',
    ru: 'Отвечай по-русски.',
    es: 'Responde en español.',
    de: 'Antworte auf Deutsch.',
    fr: 'Réponds en français.',
    pt: 'Responda em português.',
    it: 'Rispondi in italiano.',
    pl: 'Odpowiedz po polsku.',
    ja: '日本語で返信してください。',
    zh: '用中文回复。',
    ko: '한국어로 답변해 주세요.'
  };

  const langNote = langInstructions[language] || langInstructions.en;
  
  const imageContext = hasImage ? `
The tweet contains an image. React naturally to what you see but DO NOT describe the image.
Never say interesting nice pic cool photo or similar generic image comments.` : '';
  
  return `Write a tweet reply. EXTREMELY SHORT.

Tweet: "${tweetText}"${imageContext}

RULES:
- ${langNote}
- EXACTLY 3 to 6 words only
- NO PUNCTUATION no commas no periods no dots
- NEVER USE EMOJIS absolutely forbidden
- NO hashtags
- NO mentions
- lowercase only
- sound human casual natural
- never say interesting nice cool great about images

Examples:
- yeah makes sense
- facts tho
- fair point there
- not sure about that
- prob true tbh
- same here
- idk seems off
- can see that
- true
- nah not really
- solid point
- fair enough
- real talk
- based take
- hard agree

JUST WRITE THE REPLY nothing else. 3-6 words no punctuation.`;
}

async function callOllama(baseUrl, model, prompt, imageBase64 = null) {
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

  // Build request body
  const requestBody = {
    model: model || 'qwen2.5:0.5b',
    prompt: prompt,
    stream: false,
    options: {
      temperature: 0.8,
      top_p: 0.9,
      num_predict: 80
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

function cleanResponse(text) {
  let clean = text.trim();
  
  // REMOVE ALL EMOJIS - comprehensive removal
  clean = clean.replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, '');
  clean = clean.replace(/[\u{1F300}-\u{1FAF8}]/gu, ''); // extended emoji range
  clean = clean.replace(/[\u{2600}-\u{26FF}]/gu, ''); // misc symbols
  clean = clean.replace(/[\u{2700}-\u{27BF}]/gu, ''); // dingbats
  clean = clean.replace(/[\u{FE00}-\u{FE0F}]/gu, ''); // variation selectors
  clean = clean.replace(/[\u{1F000}-\u{1FFFF}]/gu, ''); // all supplemental symbols
  
  // Remove quotes around response
  if ((clean.startsWith('"') && clean.endsWith('"')) ||
      (clean.startsWith("'") && clean.endsWith("'"))) {
    clean = clean.slice(1, -1);
  }
  clean = clean.replace(/^"|"$/g, '').replace(/^'|'$/g, '');
  
  // Remove common AI prefixes
  const prefixes = [
    /^(reply|response|comment|here'?s?|my reply|my response):\s*/i,
    /^(sure|ok|okay|alright)[,!.]?\s*/i,
    /^@\w+\s+/,
    /^(user|you)[,!.]?\s*/i,
  ];
  
  for (const prefix of prefixes) {
    clean = clean.replace(prefix, '');
  }
  
  // Remove hashtags and mentions
  clean = clean.replace(/#\w+/g, '');
  clean = clean.replace(/@\w+/g, '');
  
  // Remove generic image comments
  const genericPhrases = [
    /^interesting.*/i, /^nice.*/i, /^cool.*/i, /^great.*/i,
    /^awesome.*/i, /^beautiful.*/i, /^looks\s*(good|great|nice|cool).*/i,
    /^amazing.*/i, /^love\s*(it|this|that).*/i, /^wow.*/i
  ];
  
  for (const phrase of genericPhrases) {
    if (phrase.test(clean.trim())) {
      // Pick random replacement
      const replacements = ['solid point', 'fair enough', 'makes sense', 'real talk', 'true that', 'hard agree'];
      clean = replacements[Math.floor(Math.random() * replacements.length)];
      break;
    }
  }
  
  // REMOVE ALL PUNCTUATION - commas, periods, exclamation marks, question marks etc
  clean = clean.replace(/[.,!?;:()\[\]{}"'`~@#$%^&*+=<>|\\\/]/g, '');
  
  // Remove multiple spaces
  clean = clean.replace(/\s+/g, ' ').trim();
  
  // Enforce word limit: pick random from 3, 4, or 6 words max
  const targetWordCounts = [3, 4, 6];
  const targetCount = targetWordCounts[Math.floor(Math.random() * targetWordCounts.length)];
  
  let words = clean.split(/\s+/).filter(w => w.length > 0);
  
  // If too many words, truncate to target
  if (words.length > targetCount) {
    words = words.slice(0, targetCount);
  }
  
  // Rebuild clean text
  clean = words.join(' ').toLowerCase();
  
  // Final safety check - remove any remaining non-letter/space/hyphen chars
  clean = clean.replace(/[^a-zA-Z\u0430-\u044f\u0410-\u042f\u0456\u0406\u0457\u0407\u0454\u0404\u0491\u0490\s\-']/g, '');
  clean = clean.replace(/\s+/g, ' ').trim();
  
  // If empty after cleaning, return fallback
  if (!clean || clean.length < 2) {
    const fallbacks = ['fair enough', 'makes sense', 'true', 'same tbh', 'real talk', 'based'];
    clean = fallbacks[Math.floor(Math.random() * fallbacks.length)];
  }
  
  return clean;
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
