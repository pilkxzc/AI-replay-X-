// Icon for the button
const GEMINI_ICON = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.02-3.01-1.09-4.12-1.1-1.1-2.72-1.55-4.12-1.09C14.17 2.05 12.93 1.17 11.5 1.17c-1.43 0-2.67.88-3.34 2.19-1.39-.46-3.01-.02-4.12 1.09-1.1 1.1-1.55 2.72-1.09 4.12C2.05 9.33 1.17 10.57 1.17 12c0 1.43.88 2.67 2.19 3.34-.46 1.39-.02 3.01 1.09 4.12 1.1 1.1 2.72 1.55 4.12 1.09.67 1.31 1.91 2.19 3.34 2.19 1.43 0 2.67-.88 3.34-2.19 1.39.46 3.01.02 4.12-1.09 1.1-1.1 1.55-2.72 1.09-4.12 1.31-.67 2.19-1.91 2.19-3.34zm-11.71 4.2L6.8 12.46l1.41-1.42 2.26 2.26 6.18-6.18 1.42 1.42-7.6 7.6z"></path>
</svg>
<span>Generate</span>
`;

// Persistent reply history using IndexedDB
let repliedTweetsDB = null;

// Track recently generated comments to avoid duplicates
const recentComments = new Set();
const MAX_RECENT_COMMENTS = 50;

// Namespace for this extension to avoid conflicts with other plugins
const EXTENSION_NAMESPACE = 'x-gemini-commenter';

// Helper function to send message to background with wake-up ping
async function sendMessageToBackground(message) {
  // First, wake up the service worker with a ping
  try {
    await new Promise((resolve, reject) => {
      const pingTimeout = setTimeout(() => reject(new Error('Service worker ping timeout')), 5000);
      chrome.runtime.sendMessage({ type: 'ping' }, (response) => {
        clearTimeout(pingTimeout);
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(response);
        }
      });
    });
  } catch (pingError) {
    console.error('❌ Service worker not responding:', pingError.message);
    throw new Error('Background script not running. Please reload the extension.');
  }

  // Then send the actual message
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error('Request timeout - Ollama may be slow or not running'));
    }, 70000);

    chrome.runtime.sendMessage(message, (response) => {
      clearTimeout(timeoutId);
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}

async function initRepliedTweetsDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('GeminiRepliedTweets', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      repliedTweetsDB = request.result;
      resolve(repliedTweetsDB);
    };
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('tweets')) {
        db.createObjectStore('tweets', { keyPath: 'id' });
      }
    };
  });
}

async function hasRepliedTo(tweetId) {
  if (!repliedTweetsDB) await initRepliedTweetsDB();
  return new Promise((resolve) => {
    const tx = repliedTweetsDB.transaction('tweets', 'readonly');
    const store = tx.objectStore('tweets');
    const request = store.get(tweetId);
    request.onsuccess = () => resolve(!!request.result);
    request.onerror = () => resolve(false);
  });
}

async function markAsReplied(tweetId) {
  if (!repliedTweetsDB) await initRepliedTweetsDB();
  return new Promise((resolve) => {
    const tx = repliedTweetsDB.transaction('tweets', 'readwrite');
    const store = tx.objectStore('tweets');
    store.put({ id: tweetId, timestamp: Date.now() });
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
  });
}

// Initialize DB on load
initRepliedTweetsDB();

let isAutoRunning = false;

// ==================== STATS & ACTIVITY LOG ====================
// Update statistics in chrome.storage.local
async function updateStats(type) {
  try {
    const data = await chrome.storage.local.get(['stats', 'sessionStart']);
    const stats = data.stats || { replies: 0, likes: 0, skipped: 0 };

    if (type === 'reply') stats.replies++;
    else if (type === 'like') stats.likes++;
    else if (type === 'skipped') stats.skipped++;

    // Set session start if not exists
    const updates = { stats };
    if (!data.sessionStart) {
      updates.sessionStart = new Date().toISOString();
    }

    await chrome.storage.local.set(updates);
    console.log(`📊 Stats updated: ${type} | Total: R:${stats.replies} L:${stats.likes} S:${stats.skipped}`);
  } catch (err) {
    console.warn('Failed to update stats:', err);
  }
}

// Add entry to activity log
async function addActivityLog(message, type = 'info') {
  try {
    const data = await chrome.storage.local.get(['activityLog']);
    const log = data.activityLog || [];

    log.push({
      time: new Date().toISOString(),
      message: message,
      type: type // 'reply', 'like', 'skip', 'error', 'info'
    });

    // Keep only last 100 entries
    if (log.length > 100) {
      log.splice(0, log.length - 100);
    }

    await chrome.storage.local.set({ activityLog: log });
  } catch (err) {
    console.warn('Failed to add activity log:', err);
  }
}

// Function to get user-friendly error messages
function getUserFriendlyErrorMessage(errorMessage) {
  if (!errorMessage) return 'Unknown error occurred';
  const msg = String(errorMessage);
  
  if (msg.includes('Extension context invalidated')) {
    return 'Extension was reloaded. Please refresh the page to continue.';
  } else if (msg.includes('CORS blocked') || msg.includes('403')) {
    return 'CORS blocked! Run Ollama with:\n$env:OLLAMA_ORIGINS="*"; ollama serve';
  } else if (msg.includes('rate limited') || msg.includes('wait')) {
    return 'API rate limit reached. Please wait a few minutes before trying again.';
  } else if (msg.includes('API Key not found')) {
    return 'Please configure your API keys in the extension popup.';
  } else if (msg.includes('All API keys failed') || msg.includes('quota')) {
    return 'All API keys have exceeded their quotas. Please wait or add more API keys.';
  } else if (msg.includes('401') || msg.includes('Invalid API key')) {
    return 'Invalid API key. Please check your API keys in the extension settings.';
  } else if (msg.includes('429')) {
    return 'Rate limit exceeded. Please try again in a few minutes.';
  } else if (msg.includes('not found') || msg.includes('404')) {
    return 'Model not available. Run: ollama pull qwen2.5:0.5b';
  } else if (msg.includes('model crashed') || msg.includes('All models failed') || msg.includes('Failed to fetch')) {
    return 'Cannot connect to Ollama. Run: ollama serve';
  } else {
    return 'Error: ' + msg.substring(0, 100);
  }
}

function showUserFriendlyError(errorMessage) {
  const message = getUserFriendlyErrorMessage(errorMessage);
  console.error('❌ Error:', message);
  alert(message);
}

function createAIButton() {
  const btn = document.createElement('div');
  btn.className = 'gemini-reply-btn';
  btn.role = 'button';
  btn.innerHTML = GEMINI_ICON;
  btn.title = 'Згенерувати відповідь (Gemini)';
  // Add namespace to avoid conflicts with other extensions
  btn.setAttribute('data-extension', EXTENSION_NAMESPACE);
  return btn;
}

// Check if comment is too similar to recent ones
function isCommentTooSimilar(newComment) {
  const normalized = newComment.toLowerCase().trim();
  for (const recent of recentComments) {
    const recentNorm = recent.toLowerCase().trim();
    // Check for exact match or very high similarity
    if (recentNorm === normalized) return true;
    
    // Check for high word overlap (>70%)
    const words1 = normalized.split(/\s+/);
    const words2 = recentNorm.split(/\s+/);
    const common = words1.filter(w => words2.includes(w)).length;
    const similarity = (common * 2) / (words1.length + words2.length);
    if (similarity > 0.7) return true;
  }
  return false;
}

// Add comment to recent history
function addToRecentComments(comment) {
  recentComments.add(comment);
  // Keep only last N comments
  if (recentComments.size > MAX_RECENT_COMMENTS) {
    const first = recentComments.values().next().value;
    recentComments.delete(first);
  }
}

function findTweetText(tweetElement) {
  const textNode = tweetElement.querySelector('[data-testid="tweetText"]');
  return textNode ? textNode.innerText : '';
}

// Extract image URLs from tweet
function findTweetImages(tweetElement) {
  const images = [];
  
  // Find media container
  const mediaContainer = tweetElement.querySelector('[data-testid="tweetPhoto"]');
  if (mediaContainer) {
    const img = mediaContainer.querySelector('img');
    if (img && img.src) {
      images.push(img.src);
    }
  }
  
  // Also check for multiple images in carousel
  const allTweetPhotos = tweetElement.querySelectorAll('[data-testid="tweetPhoto"] img');
  allTweetPhotos.forEach(img => {
    if (img.src && !images.includes(img.src)) {
      images.push(img.src);
    }
  });
  
  // Check for card images
  const cardImages = tweetElement.querySelectorAll('[data-testid="card.layoutLarge.media"] img, [data-testid="card.layoutSmall.media"] img');
  cardImages.forEach(img => {
    if (img.src && !images.includes(img.src)) {
      images.push(img.src);
    }
  });
  
  return images;
}

// Convert image URL to base64
async function imageUrlToBase64(url) {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        // Remove data URL prefix to get pure base64
        const base64 = reader.result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (error) {
    console.warn('Failed to convert image to base64:', error);
    return null;
  }
}

function injectButtons() {
  const tweets = document.querySelectorAll('article[data-testid="tweet"]');
  
  tweets.forEach(tweet => {
    // Check if our button already exists (with namespace)
    if (tweet.querySelector(`[data-extension="${EXTENSION_NAMESPACE}"]`)) return;

    const actionBar = tweet.querySelector('div[role="group"]');
    if (actionBar) {
      const btn = createAIButton();
      
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        e.preventDefault();
        
        const text = findTweetText(tweet);
        if (!text) {
          alert('Could not find tweet text.');
          return;
        }

        btn.classList.add('gemini-loading');
        btn.innerHTML = '<span>Generating...</span>';

        try {
          if (!chrome.runtime?.id) {
            alert('Розширення було перезагружено. Оновлюю сторінку...');
            window.location.reload();
            return;
          }
          
          const settings = await chrome.storage.sync.get(['geminiPrompt', 'geminiLanguage']);
          
          const localVariant = maybeGreetingVariant(text, settings.geminiLanguage);
          if (localVariant) {
            openReplyAndInsert(tweet, localVariant);
          } else {
            // Get images from tweet if any
            const imageUrls = findTweetImages(tweet);
            let imageBase64 = null;
            
            if (imageUrls.length > 0) {
              console.log('🖼️ Found image in tweet, processing with vision...');
              imageBase64 = await imageUrlToBase64(imageUrls[0]); // Use first image
            }
            
            const response = await sendMessageToBackground({
              action: 'generate_comment',
              tweetText: text,
              prompt: settings.geminiPrompt,
              language: settings.geminiLanguage,
              imageBase64: imageBase64
            });

            if (response.success) {
              // Check if comment is too similar to recent ones
              if (isCommentTooSimilar(response.data)) {
                console.warn('⚠️ Generated comment too similar to recent ones, regenerating...');
                // Try one more time
                const retry = await sendMessageToBackground({
                  action: 'generate_comment',
                  tweetText: text + ' (vary response)',
                  prompt: settings.geminiPrompt,
                  language: settings.geminiLanguage
                });
                if (retry.success && !isCommentTooSimilar(retry.data)) {
                  addToRecentComments(retry.data);
                  openReplyAndInsert(tweet, retry.data);
                } else {
                  console.warn('⚠️ Could not generate unique comment, skipping');
                }
              } else {
                addToRecentComments(response.data);
                openReplyAndInsert(tweet, response.data);
              }
            } else {
              showUserFriendlyError(response.error);
            }
          }
        } catch (err) {
          console.error(err);
          if (err.message && err.message.includes('Extension context invalidated')) {
            alert('Розширення було перезагружено. Оновлюю сторінку...');
            window.location.reload();
          } else {
            showUserFriendlyError('Unexpected error occurred');
          }
        } finally {
          btn.classList.remove('gemini-loading');
          btn.innerHTML = GEMINI_ICON;
        }
      });

      actionBar.appendChild(btn);
    }
  });
}

async function openReplyAndInsert(tweetElement, text) {
  const replyBtn = tweetElement.querySelector('[data-testid="reply"]');
  if (replyBtn) {
    replyBtn.click();
    
    let attempts = 0;
    const maxAttempts = 80; // Збільшу спроби з 50 до 80
    
    const interval = setInterval(() => {
      attempts++;
      let editor = null;
      
      // Strategy 1: Check all modals first (новий X.com часто використовує їх)
      const modal = document.querySelector('[role="dialog"]');
      
      if (modal) {
        // Спробуємо різні селектори для модалу
        editor = modal.querySelector('[data-testid="tweetTextarea_0"]') ||
                 modal.querySelector('[data-testid="tweetTextarea_1"]') ||
                 modal.querySelector('[contenteditable="true"][role="textbox"]') ||
                 modal.querySelector('[contenteditable="true"][spellcheck="true"]') ||
                 modal.querySelector('[aria-label*="Tweet text"]') ||
                 modal.querySelector('[aria-label*="Post text"]') ||
                 modal.querySelector('[aria-label*="text"][contenteditable="true"]') ||
                 modal.querySelector('.DraftEditor-editorContainer [contenteditable="true"]') ||
                 modal.querySelector('[role="textbox"]');
      }
      
      // Strategy 2: Check document-wide if modal search failed
      if (!editor) {
        editor = document.querySelector('[data-testid="tweetTextarea_0"]') ||
                 document.querySelector('[data-testid="tweetTextarea_1"]') ||
                 document.querySelector('[contenteditable="true"][spellcheck="true"]') ||
                 document.querySelector('[aria-label*="Tweet text"][contenteditable="true"]') ||
                 document.querySelector('[aria-label*="Post text"][contenteditable="true"]') ||
                 document.querySelector('[aria-label*="text"][contenteditable="true"][role="textbox"]') ||
                 document.querySelector('[contenteditable="true"][role="textbox"]:not([aria-label*="Like"])') ||
                 document.querySelector('.DraftEditor-editorContainer [contenteditable="true"]') ||
                 document.querySelector('[contenteditable="true"][data-text="true"]');
      }
      
      // Strategy 3: Get all contenteditable divs and find the right one (fallback)
      if (!editor) {
        const editables = Array.from(document.querySelectorAll('[contenteditable="true"]'));
        editor = editables.find(el => {
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          // Find visible, not-disabled editable with reasonable size
          return el.offsetParent !== null && 
                 rect.height > 20 &&
                 style.display !== 'none' &&
                 !el.closest('[aria-label*="Like"]');
        });
      }
      
      // Check if editor is valid and visible
      if (editor && editor.offsetParent !== null && !editor.disabled) {
        clearInterval(interval);
        console.log('✅ Found editor after', attempts, 'attempts');
        setTimeout(() => insertTextIntoEditor(editor, text), 500);
      } else if (attempts >= maxAttempts) {
        clearInterval(interval);
        console.error('❌ Could not find reply editor after', attempts, 'attempts');
        console.log('📋 Debug info:');
        console.log('  - Modals:', document.querySelectorAll('[role="dialog"]').length);
        console.log('  - Contenteditable:', document.querySelectorAll('[contenteditable="true"]').length);
        console.log('  - Text inputs:', document.querySelectorAll('input[type="text"]').length);
        // Log all visible contenteditable elements for debugging
        const editables = Array.from(document.querySelectorAll('[contenteditable="true"]'));
        editables.forEach((el, i) => {
          console.log(`  [${i}] visible:${el.offsetParent !== null} aria:${el.getAttribute('aria-label')} class:${el.className}`);
        });
      }
    }, 100);
  }
}

function insertTextIntoEditor(editorElement, text) {
  console.log('🔧 Inserting text into editor:', editorElement?.tagName, editorElement?.className);
  
  if (!editorElement) {
    console.error('❌ Editor element is null');
    return;
  }
  
  // Ensure element is visible
  if (editorElement.offsetParent === null) {
    console.warn('⚠️ Editor is not visible');
    return;
  }
  
  try {
    // Step 1: Focus and activate the editor
    editorElement.focus();
    editorElement.click();
    
    // Small delay for focus to register
    setTimeout(() => {
      // Step 2: Clear any existing content
      const selection = window.getSelection();
      selection?.selectAllChildren(editorElement);
      document.execCommand('delete', false, null);
      
      // Step 3: Try clipboard paste (most reliable for X.com)
      const dataTransfer = new DataTransfer();
      dataTransfer.setData('text/plain', text);
      dataTransfer.setData('text/html', `<div>${text}</div>`);
      
      const pasteEvent = new ClipboardEvent('paste', {
        clipboardData: dataTransfer,
        bubbles: true,
        cancelable: true,
        composed: true
      });
      
      editorElement.dispatchEvent(pasteEvent);
      
      // Step 4: If paste didn't work, try direct insertion
      setTimeout(() => {
        const currentContent = editorElement.innerText?.trim() || editorElement.textContent?.trim() || '';
        
        if (!currentContent) {
          console.log('🔧 Paste failed, trying alternative methods...');
          
          // Method 2: insertText command
          editorElement.focus();
          document.execCommand('insertText', false, text);
          
          setTimeout(() => {
            const afterCommand = editorElement.innerText?.trim() || editorElement.textContent?.trim() || '';
            
            if (!afterCommand) {
              console.log('🔧 execCommand failed, using innerText...');
              
              // Method 3: Direct DOM manipulation
              editorElement.innerText = text;
              editorElement.textContent = text;
            }
            
            // Dispatch input events to trigger React/framework state updates
            const events = [
              new Event('beforeinput', { bubbles: true, cancelable: true }),
              new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText', data: text }),
              new Event('change', { bubbles: true, cancelable: true }),
              new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }),
              new KeyboardEvent('keyup', { bubbles: true, key: 'Enter' })
            ];
            
            events.forEach(event => {
              try {
                editorElement.dispatchEvent(event);
              } catch (e) {
                console.warn('⚠️ Event dispatch error:', e.message);
              }
            });
            
            // Final blur/focus cycle
            setTimeout(() => {
              editorElement.blur();
              setTimeout(() => {
                editorElement.focus();
                console.log('✅ Text insertion completed, content:', editorElement.innerText?.substring(0, 50));
              }, 50);
            }, 100);
          }, 200);
        } else {
          console.log('✅ Paste successful, content:', currentContent.substring(0, 50));
          
          // Still dispatch events to be safe
          const finalEvents = [
            new Event('input', { bubbles: true }),
            new Event('change', { bubbles: true })
          ];
          finalEvents.forEach(e => editorElement.dispatchEvent(e));
        }
      }, 300);
    }, 100);
    
  } catch (error) {
    console.error('❌ Error inserting text:', error);
    console.error('Error details:', error.message, error.stack);
  }
}

// Observer to handle infinite scroll
const observer = new MutationObserver((mutations) => {
  injectButtons();
});

observer.observe(document.body, {
  childList: true,
  subtree: true
});

// --- HELPERS FOR TWEET ANALYSIS ---

function getTweetId(tweetElement) {
  const links = tweetElement.querySelectorAll('a[href*="/status/"]');
  for (const link of links) {
    const match = link.href.match(/\/status\/(\d+)/);
    if (match) return match[1];
  }
  return null;
}

function getTweetAuthor(tweetElement) {
  const userInfo = tweetElement.querySelector('[data-testid="User-Name"]');
  if (userInfo) {
    const text = userInfo.innerText;
    const match = text.match(/@([a-zA-Z0-9_]+)/);
    if (match) return match[1];
  }
  return null;
}

function isVerified(tweetElement) {
  const userInfo = tweetElement.querySelector('[data-testid="User-Name"]');
  if (!userInfo) return false;
  
  const verifiedBadge = userInfo.querySelector('svg[aria-label="Verified account"], svg[aria-label="Verified organization"], svg[data-testid="icon-verified"]');
  return !!verifiedBadge;
}

function isReply(tweetElement) {
  // Шукаємо текст "У відповідь", "Replying to", "В ответ" в різних елементах
  const replyIndicators = ['у відповідь', 'replying to', 'в ответ'];
  
  // Стратегія 1: Шукаємо в всіх текстових елементах (div, span, p, a)
  const textElements = tweetElement.querySelectorAll('div, span, p, a');
  for (const el of textElements) {
    // Беремо тільки прямий текст елемента (не дочірні)
    const directText = Array.from(el.childNodes)
      .filter(node => node.nodeType === Node.TEXT_NODE)
      .map(node => node.textContent.trim())
      .join(' ')
      .toLowerCase();
    
    for (const indicator of replyIndicators) {
      if (directText.includes(indicator)) {
        return true;
      }
    }
    
    // Також перевіряємо innerText якщо він короткий (щоб не захопити весь твіт)
    if (el.innerText && el.innerText.length < 100) {
      const text = el.innerText.toLowerCase();
      for (const indicator of replyIndicators) {
        if (text.includes(indicator)) {
          return true;
        }
      }
    }
  }
  
  // Стратегія 2: Перевіряємо перші 200 символів всього твіта
  const fullText = tweetElement.innerText.toLowerCase().substring(0, 200);
  for (const indicator of replyIndicators) {
    if (fullText.includes(indicator)) {
      return true;
    }
  }
  
  return false;
}

// --- REPUTATION SIGNALS (Ethos, Wallchain, Kaito Yaps, Moni) ---
// Ці розширення інжектять свої скори в DOM біля юзернейму або в data-атрибути

function parseScoreValue(raw, maxValue) {
  if (raw === null || raw === undefined) return null;
  // Видаляємо всі нечислові символи крім крапки
  const cleaned = String(raw).replace(/[^\d.]/g, '');
  const n = parseFloat(cleaned);
  if (Number.isFinite(n) && n >= 0 && (!maxValue || n <= maxValue)) {
    return n;
  }
  return null;
}

// Шукає score в data-атрибутах елемента та його дітей
function findScoreInAttributes(element, attrNames, maxValue) {
  for (const attr of attrNames) {
    // Спочатку перевіряємо сам елемент
    const direct = element.getAttribute(attr);
    if (direct !== null) {
      const parsed = parseScoreValue(direct, maxValue);
      if (parsed !== null) return parsed;
    }
    
    // Потім шукаємо в дочірніх елементах
    const el = element.querySelector(`[${attr}]`);
    if (el) {
      const parsed = parseScoreValue(el.getAttribute(attr), maxValue);
      if (parsed !== null) return parsed;
    }
  }
  return null;
}

// Шукає score в тексті елементів (розширення часто додають текстові бейджі)
function findScoreInText(element, patterns, maxValue) {
  // Шукаємо в user-name області та в інжектованих елементах розширень
  const searchAreas = [
    element.querySelector('[data-testid="User-Name"]'),
    element.querySelector('[data-testid="UserName"]'),
    ...Array.from(element.querySelectorAll('[class*="score"], [class*="Score"], [class*="badge"], [class*="Badge"]')),
    ...Array.from(element.querySelectorAll('span, div')).slice(0, 100)
  ].filter(Boolean);
  
  for (const area of searchAreas) {
    const text = (area.innerText || area.textContent || '').trim();
    if (!text || text.length > 200) continue;
    
    for (const pattern of patterns) {
      // Різні формати: "Ethos: 1500", "1500 Ethos", "Yaps 234", тощо
      const regexes = [
        new RegExp(`${pattern}[:\\s]*([\\d,\\.]+)`, 'i'),
        new RegExp(`([\\d,\\.]+)\\s*${pattern}`, 'i'),
        new RegExp(`${pattern}[^\\d]{0,10}([\\d,\\.]+)`, 'i')
      ];
      
      for (const regex of regexes) {
        const match = text.match(regex);
        if (match && match[1]) {
          const parsed = parseScoreValue(match[1], maxValue);
          if (parsed !== null) return parsed;
        }
      }
    }
  }
  return null;
}

// Спеціальний пошук для Ethos (Chrome extension ethos.xyz)
function findEthosScore(tweetElement) {
  // Ethos додає бейдж біля юзернейму з credibility score (0-2800)
  // Дефолт для новачків: 1200
  
  // Шукаємо в data-атрибутах
  const attrScore = findScoreInAttributes(tweetElement, [
    'data-ethos-score', 
    'data-ethos-credibility',
    'data-credibility-score',
    'data-cred-score'
  ], 2800);
  if (attrScore !== null) return attrScore;
  
  // Шукаємо в тексті (Ethos badge)
  const textScore = findScoreInText(tweetElement, [
    'Ethos', 
    'Credibility', 
    'Cred',
    'Credibility Score'
  ], 2800);
  if (textScore !== null) return textScore;
  
  // Шукаємо специфічні класи Ethos розширення
  const ethosElements = tweetElement.querySelectorAll('[class*="ethos"], [class*="Ethos"], [class*="credibility"]');
  for (const el of ethosElements) {
    const text = el.innerText || el.textContent || '';
    const match = text.match(/(\d{3,4})/);
    if (match) {
      const score = parseScoreValue(match[1], 2800);
      if (score !== null && score >= 0) return score;
    }
  }
  
  return null;
}

// Спеціальний пошук для Wallchain X Score (0-1000)
function findWallchainScore(tweetElement) {
  // Wallchain показує X Score біля профілю
  
  const attrScore = findScoreInAttributes(tweetElement, [
    'data-wallchain-score',
    'data-x-score',
    'data-xscore',
    'data-wallchain'
  ], 1000);
  if (attrScore !== null) return attrScore;
  
  const textScore = findScoreInText(tweetElement, [
    'X Score',
    'XScore',
    'Wallchain',
    'X-Score'
  ], 1000);
  if (textScore !== null) return textScore;
  
  // Шукаємо специфічні класи Wallchain
  const wallchainElements = tweetElement.querySelectorAll('[class*="wallchain"], [class*="Wallchain"], [class*="xscore"], [class*="x-score"]');
  for (const el of wallchainElements) {
    const text = el.innerText || el.textContent || '';
    const match = text.match(/(\d{1,4})/);
    if (match) {
      const score = parseScoreValue(match[1], 1000);
      if (score !== null) return score;
    }
  }
  
  return null;
}

// Спеціальний пошук для Kaito Yaps Score
function findKaitoYapsScore(tweetElement) {
  // Kaito Radar показує Yaps метрику
  
  const attrScore = findScoreInAttributes(tweetElement, [
    'data-yaps',
    'data-yaps-score',
    'data-kaito-yaps',
    'data-kaito'
  ], 99999);
  if (attrScore !== null) return attrScore;
  
  const textScore = findScoreInText(tweetElement, [
    'Yaps',
    'yaps',
    'YAPS'
  ], 99999);
  if (textScore !== null) return textScore;
  
  // Шукаємо Kaito елементи
  const kaitoElements = tweetElement.querySelectorAll('[class*="kaito"], [class*="Kaito"], [class*="yaps"], [class*="Yaps"]');
  for (const el of kaitoElements) {
    const text = el.innerText || el.textContent || '';
    const match = text.match(/(\d+)/);
    if (match) {
      const score = parseScoreValue(match[1], 99999);
      if (score !== null) return score;
    }
  }
  
  return null;
}

// Спеціальний пошук для Moni Score (getmoni.io)
function findMoniScore(tweetElement) {
  // Moni показує Smart Followers score
  
  const attrScore = findScoreInAttributes(tweetElement, [
    'data-moni-score',
    'data-moni',
    'data-smart-followers'
  ], 10000);
  if (attrScore !== null) return attrScore;
  
  const textScore = findScoreInText(tweetElement, [
    'Moni',
    'Moni Score',
    'Smart Followers'
  ], 10000);
  if (textScore !== null) return textScore;
  
  // Шукаємо Moni елементи
  const moniElements = tweetElement.querySelectorAll('[class*="moni"], [class*="Moni"], [class*="getmoni"]');
  for (const el of moniElements) {
    const text = el.innerText || el.textContent || '';
    const match = text.match(/(\d+)/);
    if (match) {
      const score = parseScoreValue(match[1], 10000);
      if (score !== null) return score;
    }
  }
  
  return null;
}

// Головна функція для витягування всіх репутаційних сигналів
function extractReputationSignals(tweetElement) {
  const ethos = findEthosScore(tweetElement);
  const wallchain = findWallchainScore(tweetElement);
  const kaitoYaps = findKaitoYapsScore(tweetElement);
  const moni = findMoniScore(tweetElement);
  
  // Логування для дебагу (можна вимкнути)
  const author = getTweetAuthor(tweetElement);
  if (ethos !== null || wallchain !== null || kaitoYaps !== null || moni !== null) {
    console.log(`📊 @${author} reputation:`, { ethos, wallchain, kaitoYaps, moni });
  }
  
  return { ethos, wallchain, kaitoYaps, moni };
}

// Перевірка чи метрика проходить фільтр
function metricPasses(value, min, max) {
  if (value === null || value === undefined) return null;
  if (max && max > 0) return value >= min && value <= max;
  return value >= min;
}

// --- GREETING VARIANTS (GM/GN) ---
function detectGreetingType(rawText) {
  if (!rawText) return null;
  const t = rawText.toLowerCase();
  if (/(^|\b)(gm|good\s*morning)\b/.test(t)) return 'morning';
  if (/(^|\b)(gn|good\s*night|goodnight)\b/.test(t)) return 'night';
  return null;
}

function randomChoice(arr) { 
  return arr[Math.floor(Math.random() * arr.length)]; 
}

function expandVariants(lead, tails, cap) {
  const out = [];
  for (const l of lead) {
    for (const t of tails) {
      if (out.length >= cap) break;
      out.push(`${l} ${t}`.trim());
    }
    if (out.length >= cap) break;
  }
  return out;
}

const gm_en_pool = (() => {
  const lead = [
    'gm', 'gm frens', 'gm fam', 'morning vibes', 'rise and ship', 'rise and shine', 'fresh start',
    'coffee time', 'clear head', 'calm focus', 'build mode on',
    'small wins', 'ship small', 'iterate daily', 'eyes up', 'steady pace', 'ship safely', 'dev energy',
    'sprint clean', 'clean commits', 'refactor day', 'shipping mindset', 'good morning'
  ];
  const tails = [
    'more reps', 'less noise', 'ship it', 'test then ship', 'no regressions', 'clean PRs', 'lint first', 'pair later',
    'hydrate and code', 'docs matter', 'focus mode', 'no scope creep', 'cut scope smart', 'ship responsibly', 'calm speed',
    'tight loops', 'micro commits', 'CI green', 'review ready', 'merge smart', 'launch smooth', 'iterate fast', 'protect quality',
    'lets go', 'vibes', 'new day', 'fresh energy', 'build time', 'grind time'
  ];
  return expandVariants(lead, tails, 140);
})();

const gm_uk_pool = (() => {
  const lead = [
    'ГМ', 'Доброго ранку', 'Ранковий фокус', 'Світла й натхнення', 'Кава і фокус', 'Чистий старт', 'Будуємо',
    'Малими кроками', 'Рухаємося вперед', 'Менше шуму', 'Чистий код', 'Шипимо акуратно', 'Гарний день', 'Спокійний темп',
    'Дисципліна зранку', 'Плануємо й шипимо', 'Свіжий погляд', 'Швидкі перемоги', 'Ранкові вібрації'
  ];
  const tails = [
    'менше шуму', 'більше діла', 'швидкі ревʼю', 'акуратні PR', 'без регресій', 'юніт-тести first', 'чіткі задачі',
    'чисті коміти', 'фокус і кава', 'без поспіху', 'крок за кроком', 'малі таски', 'великий результат', 'скромно й якісно',
    'план готовий', 'команди гріються', 'світлий день', 'потужний старт', 'новий день', 'вперед'
  ];
  return expandVariants(lead, tails, 140);
})();

const gn_en_pool = (() => {
  const lead = [
    'gn frens', 'gn fam', 'night mode', 'logging off', 'good night', 'soft landing', 'shutting tabs',
    'cache cleared', 'rest mode', 'closing IDE', 'shipping tomorrow', 'backups running', 'sleep well',
    'calm shutdown', 'peaceful exit', 'lights out', 'dream big', 'rest easy', 'see you at sunrise'
  ];
  const tails = [
    'tomorrow awaits', 'clean exit', 'deep sleep', 'no pages tonight',
    'logs saved', 'tests tomorrow', 'PRs can wait', 'stack trace later', 'see you soon', 'restored energy',
    'rest up', 'recharge mode', 'peaceful night', 'until tomorrow'
  ];
  return expandVariants(lead, tails, 130);
})();

const gn_uk_pool = (() => {
  const lead = [
    'ГН друзі', 'Спокійної ночі', 'Вимикаюсь', 'Нічний режим', 'Закриваю вкладки', 'Логаут', 'Бекап думок',
    'Мрій сміливо', 'Спимо зараз', 'Шипимо завтра', 'Тиха ніч', 'Режим сну', 'Чистий розум', 'Мирне вимкнення'
  ];
  const tails = [
    'без спаму помилок', 'логів досить', 'коміти завтра',
    'ніч без алертів', 'тиша і сон', 'без дедлайнів на ніч', 'легких снів', 'мʼяка посадка', 'спокійна пауза',
    'до завтра', 'відпочинок', 'тихої ночі', 'на добраніч'
  ];
  return expandVariants(lead, tails, 130);
})();

function buildGreetingVariant(type, lang) {
  const pool = type === 'morning'
    ? (lang === 'uk' ? gm_uk_pool : gm_en_pool)
    : (lang === 'uk' ? gn_uk_pool : gn_en_pool);
  return randomChoice(pool);
}

function maybeGreetingVariant(text, lang) {
  const greetingType = detectGreetingType(text);
  if (!greetingType) return null;
  return buildGreetingVariant(greetingType, lang);
}

let processedTweets = new Set();
let autoPanel = null;
let commentsCount = 0;
let maxCommentsLimit = 0;

function createAutoPanel() {
  // Remove existing panel if broken
  const existingPanel = document.querySelector('.gemini-auto-panel');
  if (existingPanel) {
    // Check if panel is visible
    const rect = existingPanel.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return; // Panel exists and is visible
    }
    existingPanel.remove(); // Remove broken panel
  }

  const panel = document.createElement('div');
  panel.className = 'gemini-auto-panel';
  panel.id = 'geminiAutoPilotPanel';
  panel.setAttribute('data-extension', EXTENSION_NAMESPACE);
  
  // Inline critical styles as backup - use top/left for proper dragging
  const initialTop = window.innerHeight - 200;
  const initialLeft = window.innerWidth - 300;
  panel.style.cssText = `
    position: fixed !important;
    top: ${initialTop}px !important;
    left: ${initialLeft}px !important;
    width: 280px !important;
    height: auto !important;
    max-height: 180px !important;
    z-index: 2147483647 !important;
    display: block !important;
    visibility: visible !important;
    opacity: 1 !important;
  `;
  
  panel.innerHTML = `
    <div class="gemini-auto-panel-header">
      <h3>AUTOPILOT</h3>
      <div class="gemini-panel-controls">
        <button class="gemini-minimize-btn" id="geminiMinimizeBtn" title="Minimize">_</button>
      </div>
    </div>
    <div class="gemini-auto-panel-body">
      <div class="gemini-auto-status" id="geminiStatus">READY</div>
      <div class="gemini-auto-controls">
        <button class="gemini-btn gemini-btn-start" id="geminiStartBtn">START</button>
        <button class="gemini-btn gemini-btn-stop" id="geminiStopBtn" disabled>STOP</button>
      </div>
    </div>
  `;
  
  document.body.appendChild(panel);
  autoPanel = panel;

  makeDraggable(panel);

  document.getElementById('geminiStartBtn').addEventListener('click', startAutoPilot);
  document.getElementById('geminiStopBtn').addEventListener('click', stopAutoPilot);
  
  // Minimize button handler
  const minimizeBtn = document.getElementById('geminiMinimizeBtn');
  minimizeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.classList.toggle('minimized');
    minimizeBtn.textContent = panel.classList.contains('minimized') ? '+' : '_';
    minimizeBtn.title = panel.classList.contains('minimized') ? 'Maximize' : 'Minimize';
  });
  
  console.log('[X Gemini] Autopilot panel created successfully');
}

function makeDraggable(element) {
  let isDragging = false;
  let startX = 0, startY = 0;
  let startLeft = 0, startTop = 0;
  const header = element.querySelector('.gemini-auto-panel-header');
  
  if (header) {
    header.addEventListener('mousedown', dragMouseDown);
  }

  function dragMouseDown(e) {
    // Don't drag if clicking on minimize button
    if (e.target.closest('.gemini-minimize-btn')) return;
    
    e.preventDefault();
    e.stopPropagation();
    
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    
    // Get current position and size
    const rect = element.getBoundingClientRect();
    startLeft = rect.left;
    startTop = rect.top;
    
    // Fix the size before dragging to prevent stretching
    const currentWidth = rect.width;
    const currentHeight = rect.height;
    
    // Clear bottom/right and set fixed position with explicit size
    element.style.bottom = 'auto';
    element.style.right = 'auto';
    element.style.left = startLeft + 'px';
    element.style.top = startTop + 'px';
    element.style.width = currentWidth + 'px';
    element.style.height = currentHeight + 'px';
    
    // Add dragging class
    element.classList.add('dragging');
    document.body.style.userSelect = 'none';
    
    document.addEventListener('mousemove', elementDrag);
    document.addEventListener('mouseup', closeDragElement);
  }

  function elementDrag(e) {
    if (!isDragging) return;
    
    e.preventDefault();
    e.stopPropagation();
    
    const deltaX = e.clientX - startX;
    const deltaY = e.clientY - startY;
    
    let newLeft = startLeft + deltaX;
    let newTop = startTop + deltaY;
    
    // Constrain to viewport
    const panelWidth = element.offsetWidth;
    const panelHeight = element.offsetHeight;
    const maxLeft = window.innerWidth - panelWidth;
    const maxTop = window.innerHeight - panelHeight;
    
    newLeft = Math.max(0, Math.min(newLeft, maxLeft));
    newTop = Math.max(0, Math.min(newTop, maxTop));
    
    element.style.left = newLeft + 'px';
    element.style.top = newTop + 'px';
  }

  function closeDragElement() {
    isDragging = false;
    element.classList.remove('dragging');
    document.body.style.userSelect = '';
    
    // Reset to auto height after dragging
    element.style.height = 'auto';
    
    document.removeEventListener('mousemove', elementDrag);
    document.removeEventListener('mouseup', closeDragElement);
  }
}

function updateStatus(text) {
  const el = document.getElementById('geminiStatus');
  if (el) el.innerText = text;
}

function stopAutoPilot() {
  isAutoRunning = false;
  document.getElementById('geminiStartBtn').disabled = false;
  document.getElementById('geminiStopBtn').disabled = true;
  updateStatus('STOPPED');
  addActivityLog('Autopilot stopped', 'info');
}

async function startAutoPilot() {
  isAutoRunning = true;
  document.getElementById('geminiStartBtn').disabled = true;
  document.getElementById('geminiStopBtn').disabled = false;

  // Initialize session start time
  await chrome.storage.local.set({ sessionStart: new Date().toISOString() });
  await addActivityLog('Autopilot started', 'info');

  const settings = await chrome.storage.sync.get(['maxComments']);
  maxCommentsLimit = settings.maxComments || 0;
  commentsCount = 0;

  // Autonomous error tracking
  let consecutiveErrors = 0;
  const MAX_CONSECUTIVE_ERRORS = 5;

  updateStatus(`RUNNING | ${maxCommentsLimit > 0 ? maxCommentsLimit : '∞'}`);

  while (isAutoRunning) {
    if (maxCommentsLimit > 0 && commentsCount >= maxCommentsLimit) {
      updateStatus('LIMIT REACHED');
      stopAutoPilot();
      break;
    }

    try {
      await processNextTweetInLoop();
      consecutiveErrors = 0; // Reset on success
    } catch (e) {
      console.error('❌ Auto-Pilot Error:', e);
      const errorMsg = e.message ? e.message.substring(0, 50) : 'Unknown';
      consecutiveErrors++;
      
      // Self-healing: if too many errors, try to recover
      if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
        console.warn(`⚠️ ${consecutiveErrors} consecutive errors, attempting recovery...`);
        updateStatus('Self-healing...');
        
        // Close any open modals
        closeModal();
        await wait(1000);
        
        // Scroll to refresh content
        window.scrollBy(0, 300);
        await wait(2000);
        
        // Clear processed flags from recent tweets (allow retry)
        const recentTweets = document.querySelectorAll('article[data-testid="tweet"][data-gemini-processed]');
        recentTweets.forEach(t => t.removeAttribute('data-gemini-processed'));
        
        consecutiveErrors = 0;
        updateStatus('Recovered, continuing...');
      } else {
        console.warn(`⚠️ Error ${consecutiveErrors}/${MAX_CONSECUTIVE_ERRORS}: ${errorMsg}`);
        updateStatus(`Recovering (${consecutiveErrors})...`);
        await wait(3000 + consecutiveErrors * 1000);
        updateStatus('Continuing...');
      }
    }
  }
}

async function processNextTweetInLoop() {
  if (!isAutoRunning) return;

  const tweets = Array.from(document.querySelectorAll('article[data-testid="tweet"]'));
  
  const settings = await chrome.storage.sync.get([
    'minDelay', 'maxDelay', 'autoSend', 'autoLike', 'verifiedOnly', 'skipReplies', 'likeProbability', 'myUsername', 'blacklist',
    'blacklistUsers', 'blacklistWords',
    'enableEthosFilter', 'minEthosScore', 'enableWallchainFilter', 'minWallchainScore', 'enableKaitoFilter', 'minKaitoYaps',
    'enableMoniFilter', 'minMoniScore', 'maxEthosScore', 'maxWallchainScore', 'maxKaitoYaps', 'maxMoniScore',
    'reputationLogic', 'reputationMissingPolicy'
  ]);
  const myUsername = settings.myUsername ? settings.myUsername.toLowerCase() : null;
  const blacklist = settings.blacklist || [];
  
  // Parse blacklist users (one per line)
  const blacklistUsers = (settings.blacklistUsers || '')
    .split('\n')
    .map(u => u.trim().toLowerCase().replace('@', ''))
    .filter(u => u.length > 0);
  
  // Parse blacklist words (one per line)
  const blacklistWords = (settings.blacklistWords || '')
    .split('\n')
    .map(w => w.trim().toLowerCase())
    .filter(w => w.length > 0);

  let targetTweet = null;
  
  for (const tweet of tweets) {
    if (tweet.hasAttribute('data-gemini-processed')) continue;
    if (tweet.classList.contains('gemini-processing')) continue;
    
    const tweetId = getTweetId(tweet);
    if (tweetId && await hasRepliedTo(tweetId)) {
      tweet.setAttribute('data-gemini-processed', 'true');
      continue;
    }
    
    // КРИТИЧНО: Перевіряємо чи пост вже лайкнутий (лайк = оброблено, скіпаємо!)
    let isAlreadyLiked = false;
    
    // Метод 1: unlike кнопка
    const unlikeBtn = tweet.querySelector('[data-testid="unlike"]');
    if (unlikeBtn) {
      isAlreadyLiked = true;
    }
    
    // Метод 2: aria-label кнопки like
    if (!isAlreadyLiked) {
      const likeBtn = tweet.querySelector('[data-testid="like"]');
      if (likeBtn) {
        const ariaLabel = (likeBtn.getAttribute('aria-label') || '').toLowerCase();
        if (ariaLabel.includes('unlike') || ariaLabel.includes('liked') || ariaLabel.includes('undo')) {
          isAlreadyLiked = true;
        }
      }
    }
    
    // Метод 3: колір серця (червоний = лайкнуто)
    if (!isAlreadyLiked) {
      const heartIcon = tweet.querySelector('[data-testid="like"] svg, [data-testid="unlike"] svg');
      if (heartIcon) {
        const style = window.getComputedStyle(heartIcon);
        const color = style.color || style.fill;
        if (color.includes('249') || color.includes('224') || color.includes('rose') || color.includes('red') || color.includes('pink')) {
          isAlreadyLiked = true;
        }
      }
    }
    
    if (isAlreadyLiked) {
      console.log(`🔴🔴🔴 SKIPPING LIKED TWEET - already processed!`);
      tweet.setAttribute('data-gemini-processed', 'true');
      continue;
    }

    const author = getTweetAuthor(tweet);
    
    // Enhanced self-detection: check username AND profile links
    let isMyOwnTweet = false;
    if (myUsername && author) {
      const authorLower = author.toLowerCase().replace('@', '');
      const myUsernameLower = myUsername.toLowerCase().replace('@', '');
      if (authorLower === myUsernameLower) {
        isMyOwnTweet = true;
      }
    }
    
    // Also check if tweet contains link to own profile
    if (!isMyOwnTweet && myUsername) {
      const myUsernameLower = myUsername.toLowerCase().replace('@', '');
      const profileLinks = tweet.querySelectorAll('a[href*="twitter.com/"], a[href*="x.com/"]');
      for (const link of profileLinks) {
        const href = link.href.toLowerCase();
        if (href.includes(`/${myUsernameLower}/`) || href.endsWith(`/${myUsernameLower}`)) {
          isMyOwnTweet = true;
          break;
        }
      }
    }
    
    if (isMyOwnTweet) {
      console.log(`🛑 Skipping my own tweet: @${author}`);
      tweet.setAttribute('data-gemini-processed', 'true');
      continue;
    }

    // Check blacklist users (old format for backwards compatibility)
    if (author && blacklist.length > 0) {
      const authorLower = author.toLowerCase();
      if (blacklist.includes(authorLower)) {
        console.log(`🚫 Blacklist: Skipping @${author}`);
        tweet.setAttribute('data-gemini-processed', 'true');
        continue;
      }
    }
    
    // Check blacklist users (new format from textarea)
    if (author && blacklistUsers.length > 0) {
      const authorLower = author.toLowerCase().replace('@', '');
      if (blacklistUsers.includes(authorLower)) {
        console.log(`🚫 Blacklist User: Skipping @${author}`);
        tweet.setAttribute('data-gemini-processed', 'true');
        updateStats('skipped');
        addActivityLog(`Skipped blacklisted user @${author}`, 'skip');
        continue;
      }
    }
    
    // Check blacklist words in tweet content
    if (blacklistWords.length > 0) {
      const tweetText = findTweetText(tweet);
      if (tweetText) {
        const textLower = tweetText.toLowerCase();
        const foundWord = blacklistWords.find(word => textLower.includes(word));
        if (foundWord) {
          console.log(`🚫 Blacklist Word: Skipping tweet containing "${foundWord}"`);
          tweet.setAttribute('data-gemini-processed', 'true');
          updateStats('skipped');
          addActivityLog(`Skipped tweet with word: "${foundWord}"`, 'skip');
          continue;
        }
      }
    }

    if (settings.verifiedOnly) {
      if (!isVerified(tweet)) {
        console.log(`Skipping non-verified user: @${author}`);
        tweet.setAttribute('data-gemini-processed', 'true');
        continue;
      }
    }

    if (settings.skipReplies !== false) {
      if (isReply(tweet)) {
        console.log(`Skipping reply: @${author}`);
        tweet.setAttribute('data-gemini-processed', 'true');
        continue;
      }
    }

    // Reputation filters
    const rep = extractReputationSignals(tweet);
    const logic = settings.reputationLogic || 'any';
    const missingPolicy = settings.reputationMissingPolicy || 'skip';

    const requirements = [];

    const minEthos = Number(settings.minEthosScore || 0);
    const maxEthos = Number(settings.maxEthosScore || 0);
    const minWallchain = Number(settings.minWallchainScore || 0);
    const maxWallchain = Number(settings.maxWallchainScore || 0);
    const minKaito = Number(settings.minKaitoYaps || 0);
    const maxKaito = Number(settings.maxKaitoYaps || 0);
    const minMoni = Number(settings.minMoniScore || 0);
    const maxMoni = Number(settings.maxMoniScore || 0);

    const enabledMetrics = [
      { enabled: settings.enableEthosFilter, value: rep.ethos, min: minEthos, max: maxEthos },
      { enabled: settings.enableWallchainFilter, value: rep.wallchain, min: minWallchain, max: maxWallchain },
      { enabled: settings.enableKaitoFilter, value: rep.kaitoYaps, min: minKaito, max: maxKaito },
      { enabled: settings.enableMoniFilter, value: rep.moni, min: minMoni, max: maxMoni }
    ];

    let shouldSkip = false;
    for (const metric of enabledMetrics) {
      if (!metric.enabled) continue;
      if (metric.value === null || metric.value === undefined) {
        if (missingPolicy === 'skip') {
          shouldSkip = true; break;
        } else if (missingPolicy === 'zero') {
          metric.value = 0;
        } else if (missingPolicy === 'allow') {
          requirements.push(true);
          continue;
        }
      }
      const pass = metricPasses(metric.value, metric.min, metric.max);
      requirements.push(pass === null ? false : pass);
    }

    if (shouldSkip) {
      tweet.setAttribute('data-gemini-processed', 'true');
      continue;
    }

    if (requirements.length > 0) {
      const ok = logic === 'all' ? requirements.every(Boolean) : requirements.some(Boolean);
      if (!ok) {
        tweet.setAttribute('data-gemini-processed', 'true');
        updateStats('skipped');
        addActivityLog(`Skipped @${author || 'unknown'} - reputation filter`, 'skip');
        continue;
      }
    }

    targetTweet = tweet;
    break;
  }

  if (!targetTweet) {
    updateStatus('SCROLLING...');
    window.scrollBy(0, 500);
    await wait(2000);
    return;
  }

  targetTweet.classList.add('gemini-processing');
  targetTweet.setAttribute('data-gemini-processed', 'true');
  
  targetTweet.scrollIntoView({ behavior: 'smooth', block: 'center' });
  updateStatus(`PROCESSING ${commentsCount}/${maxCommentsLimit > 0 ? maxCommentsLimit : '∞'}`);
  
  const minDelay = (settings.minDelay || 5) * 1000;
  const maxDelay = (settings.maxDelay || 15) * 1000;
  
  const delay = Math.floor(Math.random() * (maxDelay - minDelay + 1)) + minDelay;
  await wait(delay);

  if (!isAutoRunning) return;

  // Auto Like
  if (settings.autoLike) {
    const probability = settings.likeProbability !== undefined ? settings.likeProbability : 50;
    const shouldLike = Math.random() * 100 < probability;
    
    if (shouldLike) {
      const likeBtn = targetTweet.querySelector('[data-testid="like"]');
      if (likeBtn) {
        updateStatus('LIKING...');
        likeBtn.click();
        const author = getTweetAuthor(targetTweet);
        await updateStats('like');
        await addActivityLog(`Liked tweet from @${author || 'unknown'}`, 'like');
        await wait(1000 + Math.random() * 1000);
      }
    }
  }

  const replyBtn = targetTweet.querySelector('[data-testid="reply"]');
  if (!replyBtn) {
    targetTweet.setAttribute('data-gemini-processed', 'true');
    return;
  }
  
  replyBtn.click();
  updateStatus('AI GENERATING...');
  
  await wait(2000);
  
  const text = findTweetText(targetTweet);
  if (!text) {
    closeModal();
    targetTweet.setAttribute('data-gemini-processed', 'true');
    return;
  }

  try {
    if (!chrome.runtime?.id) {
      updateStatus('Extension reloaded. Refreshing page...');
      await wait(1000);
      window.location.reload();
      return;
    }
    
    const apiSettings = await chrome.storage.sync.get(['geminiPrompt', 'geminiLanguage']);
    let generatedText = maybeGreetingVariant(text, apiSettings.geminiLanguage);
    if (!generatedText) {
      // Get images from tweet if any
      const imageUrls = findTweetImages(targetTweet);
      let imageBase64 = null;
      
      if (imageUrls.length > 0) {
        console.log('🖼️ Auto-pilot: Found image in tweet, processing with vision...');
        updateStatus('ANALYZING IMAGE...');
        imageBase64 = await imageUrlToBase64(imageUrls[0]); // Use first image
      }
      
      const response = await sendMessageToBackground({
        action: 'generate_comment',
        tweetText: text,
        prompt: apiSettings.geminiPrompt,
        language: apiSettings.geminiLanguage,
        imageBase64: imageBase64
      });

      if (!response || !response.success) {
        console.error('Comment generation failed:', response?.error || 'No response');
        const friendlyError = getUserFriendlyErrorMessage(response?.error || 'Connection failed');
        updateStatus(`Error: ${friendlyError}`);
        // Don't throw - just skip this tweet and continue
        console.warn(`⚠️ Skipping tweet due to generation error`);
        targetTweet.setAttribute('data-gemini-processed', 'true');
        closeModal();
        await wait(2000);
        return;
      }
      generatedText = response.data;
      
      // Check for duplicate before inserting
      if (isCommentTooSimilar(generatedText)) {
        console.warn('⚠️ Auto-pilot: Comment too similar, skipping tweet');
        targetTweet.setAttribute('data-gemini-processed', 'true');
        closeModal();
        await wait(1000);
        return;
      }
      
      addToRecentComments(generatedText);
    }

    let editor = document.querySelector('[data-testid="tweetTextarea_0"]');
    
    if (!editor) {
      editor = document.querySelector('[role="textbox"]');
    }
    if (!editor) {
      editor = document.querySelector('.public-DraftEditor-content');
    }
    if (!editor) {
      editor = document.querySelector('[contenteditable="true"]');
    }
    
    if (editor) {
      console.log('🎯 Found editor element:', editor);
      insertTextIntoEditor(editor, generatedText);
      updateStatus('Comment inserted.');
      
      if (settings.autoSend) {
        updateStatus('Auto-sending in 3s...');
        await wait(3000);
        
        // Optimized send button finder with fallback strategy
        const findSendButton = () => {
          // Strategy 1: By data-testid (most reliable)
          let btn = document.querySelector('[data-testid="tweetButton"]') || 
                    document.querySelector('[data-testid="tweetButtonInline"]');
          if (btn && !btn.disabled && btn.offsetParent !== null) return btn;
          
          // Strategy 2: By aria-label (language-specific)
          const ariaLabels = ['Post', 'Reply', 'Опублікувати', 'Відповісти', 'Responder', 'Publier'];
          for (const label of ariaLabels) {
            btn = document.querySelector(`button[aria-label="${label}"]`);
            if (btn && !btn.disabled && btn.offsetParent !== null) return btn;
          }
          
          // Strategy 3: Inside modal dialog
          const modal = document.querySelector('[role="dialog"]');
          if (modal) {
            const buttons = Array.from(modal.querySelectorAll('button'));
            for (const b of buttons) {
              const text = (b.innerText || '').toLowerCase();
              if ((text.includes('reply') || text.includes('post') || text.includes('відповісти') || text.includes('опублікувати')) &&
                  !b.disabled && b.offsetParent !== null) {
                return b;
              }
            }
          }
          
          // Strategy 4: By Twitter blue color
          const allButtons = document.querySelectorAll('button');
          for (const b of allButtons) {
            if (b.disabled || b.offsetParent === null) continue;
            const style = window.getComputedStyle(b);
            const bg = style.backgroundColor;
            if (bg.includes('29') && bg.includes('155') && bg.includes('240')) {
              return b;
            }
          }
          
          return null;
        };
        
        const sendBtn = findSendButton();
        
        if (sendBtn) {
          console.log('🚀 Clicking send button:', sendBtn);
          sendBtn.click();
          commentsCount++;

          const tweetId = getTweetId(targetTweet);
          if (tweetId) await markAsReplied(tweetId);

          // Update stats and activity log
          const author = getTweetAuthor(targetTweet);
          await updateStats('reply');
          await addActivityLog(`Replied to @${author || 'unknown'}: "${generatedText.substring(0, 40)}..."`, 'reply');

          updateStatus(`Sent! (${commentsCount}/${maxCommentsLimit > 0 ? maxCommentsLimit : '∞'})`);
          await wait(3000);
        } else {
          updateStatus('Send button not found.');
          console.warn('⚠️ Send button not found, skipping send');
          // Don't log all buttons - too verbose
          closeModal();
          await wait(1000);
        }
      } else {
        updateStatus('Auto-send OFF. Pausing.');
        stopAutoPilot();
        return; 
      }
    } else {
      updateStatus('Editor not found!');
      console.error('❌ Could not find tweet editor element');
    }
  } catch (err) {
    console.error('❌ Error in auto-pilot:', err);
    
    const errorMsg = err?.message || String(err);
    
    // Critical errors that require page reload
    if (errorMsg.includes('Extension context invalidated') || 
        errorMsg.includes('message port closed') ||
        errorMsg.includes('disconnected port') ||
        errorMsg.includes('Receiving end does not exist')) {
      updateStatus('Extension reloaded. Refreshing...');
      await wait(1000);
      window.location.reload();
      return;
    }
    
    // Non-critical errors: log, skip this tweet, continue
    const shortMsg = errorMsg.substring(0, 50);
    console.warn(`⚠️ Skipping tweet due to error: ${shortMsg}`);
    updateStatus(`Skipped (error), continuing...`);
    await updateStats('skipped');
    await addActivityLog(`Error: ${shortMsg}`, 'error');
    
    // Mark tweet as processed to avoid retry loop
    if (targetTweet) {
      targetTweet.setAttribute('data-gemini-processed', 'true');
      targetTweet.classList.remove('gemini-processing');
    }
    
    closeModal();
    // Continue to next tweet after short delay
    await wait(3000);
  } finally {
    if (targetTweet) {
      targetTweet.classList.remove('gemini-processing');
    }
    
    setTimeout(() => {
      closeModal();
    }, 1000);
  }
}

function closeModal() {
  const closeBtn = document.querySelector('[data-testid="app-bar-close"]');
  if (closeBtn) closeBtn.click();
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Ensure panel stays visible
function ensurePanelVisible() {
  const panel = document.querySelector('.gemini-auto-panel');
  if (!panel || panel.offsetWidth === 0 || panel.offsetHeight === 0) {
    console.log('[X Gemini] Panel missing or hidden, recreating...');
    createAutoPanel();
  }
}

// Initial run with delay for SPA
function initExtension() {
  console.log('[X Gemini] Initializing extension...');
  
  // Wait for DOM to be ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      setTimeout(() => {
        injectButtons();
        createAutoPanel();
      }, 1000);
    });
  } else {
    setTimeout(() => {
      injectButtons();
      createAutoPanel();
    }, 500);
  }
  
  // Re-check panel visibility periodically
  setInterval(ensurePanelVisible, 5000);
  
  // Also re-inject on navigation (SPA support)
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      setTimeout(() => {
        injectButtons();
        ensurePanelVisible();
      }, 1000);
    }
  }).observe(document.body, { subtree: true, childList: true });
}

// Start
initExtension();
