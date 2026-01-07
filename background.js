chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'generate_comment') {
    generateCommentWithRetry(request.tweetText, request.prompt, request.language)
      .then(response => sendResponse({ success: true, data: response }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }
});

chrome.runtime.onStartup.addListener(() => {
  cleanupExpiredRateLimits();
});

chrome.runtime.onInstalled.addListener(() => {
  cleanupExpiredRateLimits();
});

async function cleanupExpiredRateLimits() {
  const data = await chrome.storage.sync.get(['rateLimitStatus']);
  const rateLimitStatus = data.rateLimitStatus || {};
  
  const now = Date.now();
  let hasChanges = false;
  
  for (const [keyId, status] of Object.entries(rateLimitStatus)) {
    if (now > status.resetTime) {
      delete rateLimitStatus[keyId];
      hasChanges = true;
    }
  }
  
  if (hasChanges) {
    await chrome.storage.sync.set({ rateLimitStatus });
    console.log('Cleaned up expired rate limit data');
  }
}

async function generateCommentWithRetry(tweetText, customPrompt, language) {
  const storage = await chrome.storage.sync.get(['ollamaModel', 'ollamaUrl']);
  const OLLAMA_MODEL = storage.ollamaModel || 'llama3.2';
  let ollamaUrl = storage.ollamaUrl || 'http://127.0.0.1:11434';
  
  // Normalize URL
  ollamaUrl = ollamaUrl.trim();
  if (ollamaUrl.startsWith('https://127.') || ollamaUrl.startsWith('https://localhost') || ollamaUrl.startsWith('https://0.0.0.0')) {
    ollamaUrl = ollamaUrl.replace('https://', 'http://');
  }
  if (!ollamaUrl.startsWith('http://') && !ollamaUrl.startsWith('https://')) {
    ollamaUrl = 'http://' + ollamaUrl;
  }
  
  console.log('🧠 USING OLLAMA MODEL:', OLLAMA_MODEL);
  console.log('🌐 Normalized Ollama URL:', ollamaUrl);
  
  try {
    return await callOllamaApi(OLLAMA_MODEL, tweetText, customPrompt, language, ollamaUrl);
  } catch (error) {
    console.error('❌ Model failed:', error.message);
    
    if (error.message.includes('Failed to fetch') || error.message.includes('Cannot connect')) {
      throw new Error('🚨 Ollama не запущено!\n\nЗапустіть Ollama:\n\nset OLLAMA_ORIGINS=* && ollama serve');
    } else if (error.message.includes('404') || error.message.includes('not found')) {
      throw new Error(`🤖 Модель "${OLLAMA_MODEL}" не знайдено!\n\nВстановіть модель:\n\nollama pull ${OLLAMA_MODEL}`);
    } else if (error.message.includes('crashed') || error.message.includes('exit status')) {
      throw new Error(`🔥 Модель "${OLLAMA_MODEL}" зламалась!\n\nПереінсталюйте:\n\nollama pull ${OLLAMA_MODEL}`);
    } else {
      throw new Error('🔧 Помилка Ollama: ' + error.message);
    }
  }
}

async function callOllamaApi(model, tweetText, customPrompt, language, baseUrl) {
  const apiUrl = `${baseUrl}/api/generate`;
  
  const langInstruction = language === 'uk' 
    ? 'Відповідай ТІЛЬКИ українською мовою.' 
    : 'Reply ONLY in English.';
  
  const systemPrompt = `You are a friendly Twitter/X user writing natural, human-sounding replies. Your comments should feel like they come from a real person, not a bot.

CRITICAL RULES:
1. ${langInstruction}
2. Keep replies SHORT (1-2 sentences max, under 200 characters)
3. Sound natural, casual, and conversational - like a real person chatting
4. NO hashtags, NO emojis overload (max 1-2 if appropriate)
5. NO generic phrases like "Great post!" or "I agree!" - be specific
6. NO questions back unless genuinely curious
7. Match the vibe of the original tweet
8. Be authentic - share a quick thought, observation, or friendly reaction
9. Vary your style - sometimes short, sometimes a bit longer, sometimes just a reaction
10. NEVER mention that you're an AI or assistant

Examples of good natural replies:
- "honestly same, been thinking about this all week"
- "this is exactly what I needed to see today"
- "lol the accuracy here"
- "underrated take tbh"
- "solid point, hadn't thought of it that way"

${customPrompt ? `Additional context: ${customPrompt}` : ''}`;

  const prompt = `${systemPrompt}

Tweet to reply to:
"${tweetText}"

Write a natural, human-sounding reply:`;

  const payload = {
    model: model,
    prompt: prompt,
    stream: false,
    options: {
      temperature: 0.8,
      top_p: 0.9
    }
  };

  try {
    console.log('🌐 Making fetch request to:', apiUrl);
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, 60000);
    
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    
    clearTimeout(timeoutId);
    
    console.log('📡 Response status:', response.status);
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('🚨 Ollama API Error:', `HTTP ${response.status}: ${response.statusText} - ${errorText}`);
      
      if (errorText.includes('llama runner process has terminated') || errorText.includes('exit status')) {
        throw new Error('model crashed');
      }
      
      throw new Error(`HTTP ${response.status}: ${response.statusText} - ${errorText}`);
    }

    const result = await response.json();
    console.log('✅ Got response from Ollama');
    
    if (result.response) {
      // Clean up the response
      let cleanResponse = result.response.trim();
      
      // Remove quotes if the model wrapped the response in them
      if ((cleanResponse.startsWith('"') && cleanResponse.endsWith('"')) ||
          (cleanResponse.startsWith("'") && cleanResponse.endsWith("'"))) {
        cleanResponse = cleanResponse.slice(1, -1);
      }
      
      // Remove any "Reply:" or similar prefixes
      cleanResponse = cleanResponse.replace(/^(Reply|Response|Comment|Answer):\s*/i, '');
      
      return cleanResponse;
    } else {
      throw new Error('No response field in Ollama result');
    }
  } catch (error) {
    console.error('🚨 Ollama API Error:', error);
    
    if (error.name === 'AbortError') {
      throw new Error('Request timeout - Ollama is taking too long');
    }
    
    throw error;
  }
}
