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
  
  // Get Ollama settings from storage
  const settings = await chrome.storage.sync.get(['ollamaUrl', 'ollamaModel']);
  const ollamaUrl = request.ollamaUrl || settings.ollamaUrl || 'http://localhost:11434';
  const ollamaModel = request.ollamaModel || settings.ollamaModel || 'qwen2.5:0.5b';
  
  const prompt = buildPrompt(tweetText, authorName, language);
  
  try {
    const response = await callOllama(ollamaUrl, ollamaModel, prompt);
    return { comment: cleanResponse(response) };
  } catch (error) {
    console.error('Ollama API error:', error);
    throw error;
  }
}

function buildPrompt(tweetText, authorName, language) {
  const langInstructions = {
    en: 'Reply in English. Be casual and friendly.',
    uk: 'Відповідай українською. Будь дружнім і невимушеним.',
    ru: 'Отвечай по-русски. Будь дружелюбным и непринуждённым.',
    es: 'Responde en español. Sé casual y amigable.',
    de: 'Antworte auf Deutsch. Sei locker und freundlich.',
    fr: 'Réponds en français. Sois décontracté et amical.',
    pt: 'Responda em português. Seja casual e amigável.',
    it: 'Rispondi in italiano. Sii casual e amichevole.',
    pl: 'Odpowiedz po polsku. Bądź swobodny i przyjazny.',
    ja: '日本語で返信してください。カジュアルでフレンドリーに。',
    zh: '用中文回复。要随意友好。',
    ko: '한국어로 답변해 주세요. 캐주얼하고 친근하게.'
  };

  const greetings = [
    '', 'Hey!', 'Nice!', 'Oh wow', 'Haha', 'True!', 'Right?', 
    'Yep', 'Hmm', 'Interesting', 'Cool', 'Awesome', 'lol', 
    'fr fr', 'deadass', 'no cap', 'facts', 'based', 'W take',
    'love this', 'this is it', 'exactly', 'so true', 'real talk',
    '', '', '', '' // More empty for variety
  ];

  const tones = [
    'genuinely curious',
    'supportive and encouraging', 
    'thoughtfully agreeing',
    'adding a personal perspective',
    'casually engaging',
    'playfully responding',
    'showing interest',
    'being relatable',
    'keeping it real'
  ];

  const greeting = greetings[Math.floor(Math.random() * greetings.length)];
  const tone = tones[Math.floor(Math.random() * tones.length)];
  const langNote = langInstructions[language] || langInstructions.en;
  
  const maxLen = Math.floor(Math.random() * 80) + 60; // 60-140 chars

  return `You are replying to a tweet. Write a short, natural reply like a real person would.

Tweet by @${authorName}: "${tweetText}"

Instructions:
- ${langNote}
- Tone: ${tone}
- ${greeting ? `Maybe start with "${greeting}" or similar` : 'No greeting needed'}
- Max ${maxLen} characters
- No hashtags
- No emojis unless it fits naturally
- Sound human, not like AI
- Don't repeat what they said
- One sentence max
- Can include typos or casual abbreviations occasionally

Reply:`;
}

async function callOllama(baseUrl, model, prompt) {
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

  const response = await fetch(`${url}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model || 'qwen2.5:0.5b',
      prompt: prompt,
      stream: false,
      options: {
        temperature: 0.8,
        top_p: 0.9,
        num_predict: 80
      }
    }),
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Ollama error ${response.status}: ${text}`);
  }

  const data = await response.json();
  return data.response || '';
}

function cleanResponse(text) {
  let clean = text.trim();
  
  // Remove quotes
  if ((clean.startsWith('"') && clean.endsWith('"')) ||
      (clean.startsWith("'") && clean.endsWith("'"))) {
    clean = clean.slice(1, -1);
  }
  
  // Remove common AI prefixes
  const prefixes = [
    /^(reply|response|comment|here'?s?|my reply|my response):\s*/i,
    /^(sure|ok|okay|alright)[,!.]?\s*/i,
    /^@\w+\s+/,
  ];
  
  for (const prefix of prefixes) {
    clean = clean.replace(prefix, '');
  }
  
  // Limit length
  if (clean.length > 280) {
    clean = clean.substring(0, 277) + '...';
  }
  
  return clean.trim();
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
