// Icon for the button
const GEMINI_ICON = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.02-3.01-1.09-4.12-1.1-1.1-2.72-1.55-4.12-1.09C14.17 2.05 12.93 1.17 11.5 1.17c-1.43 0-2.67.88-3.34 2.19-1.39-.46-3.01-.02-4.12 1.09-1.1 1.1-1.55 2.72-1.09 4.12C2.05 9.33 1.17 10.57 1.17 12c0 1.43.88 2.67 2.19 3.34-.46 1.39-.02 3.01 1.09 4.12 1.1 1.1 2.72 1.55 4.12 1.09.67 1.31 1.91 2.19 3.34 2.19 1.43 0 2.67-.88 3.34-2.19 1.39.46 3.01.02 4.12-1.09 1.1-1.1 1.55-2.72 1.09-4.12 1.31-.67 2.19-1.91 2.19-3.34zm-11.71 4.2L6.8 12.46l1.41-1.42 2.26 2.26 6.18-6.18 1.42 1.42-7.6 7.6z"></path>
</svg>
<span>Generate</span>
`;

// Persistent reply history using IndexedDB
let repliedTweetsDB = null;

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

// Function to get user-friendly error messages
function getUserFriendlyErrorMessage(errorMessage) {
  if (errorMessage.includes('Extension context invalidated')) {
    return 'Extension was reloaded. Please refresh the page to continue.';
  } else if (errorMessage.includes('rate limited') || errorMessage.includes('wait')) {
    return 'API rate limit reached. Please wait a few minutes before trying again.';
  } else if (errorMessage.includes('API Key not found')) {
    return 'Please configure your Gemini API keys in the extension popup.';
  } else if (errorMessage.includes('All API keys failed') || errorMessage.includes('quota')) {
    return 'All API keys have exceeded their quotas. Please wait or add more API keys.';
  } else if (errorMessage.includes('401') || errorMessage.includes('Invalid API key')) {
    return 'Invalid API key. Please check your API keys in the extension settings.';
  } else if (errorMessage.includes('429')) {
    return 'Rate limit exceeded. Please try again in a few minutes.';
  } else if (errorMessage.includes('not found') || errorMessage.includes('404')) {
    return 'Model not available. Using fixed model: gemini-2.0-flash';
  } else if (errorMessage.includes('model crashed') || errorMessage.includes('All models failed')) {
    return 'Ollama model crashed. Install: ollama pull qwen2.5:0.5b';
  } else {
    return 'Error generating comment: ' + errorMessage;
  }
}

function showUserFriendlyError(errorMessage) {
  alert(getUserFriendlyErrorMessage(errorMessage));
}

function createAIButton() {
  const btn = document.createElement('div');
  btn.className = 'gemini-reply-btn';
  btn.role = 'button';
  btn.innerHTML = GEMINI_ICON;
  btn.title = 'Згенерувати відповідь (Gemini)';
  return btn;
}

function findTweetText(tweetElement) {
  const textNode = tweetElement.querySelector('[data-testid="tweetText"]');
  return textNode ? textNode.innerText : '';
}

function injectButtons() {
  const tweets = document.querySelectorAll('article[data-testid="tweet"]');
  
  tweets.forEach(tweet => {
    if (tweet.querySelector('.gemini-reply-btn')) return;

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
            const response = await chrome.runtime.sendMessage({
              action: 'generate_comment',
              tweetText: text,
              prompt: settings.geminiPrompt,
              language: settings.geminiLanguage
            });

            if (response.success) {
              openReplyAndInsert(tweet, response.data);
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
    const maxAttempts = 50;
    
    const interval = setInterval(() => {
      attempts++;
      const modal = document.querySelector('[role="dialog"]');
      let editor;
      
      if (modal) {
        editor = modal.querySelector('[data-testid="tweetTextarea_0"]') || 
                 modal.querySelector('[role="textbox"]') ||
                 modal.querySelector('.public-DraftEditor-content') ||
                 modal.querySelector('[contenteditable="true"]');
      } else {
        editor = document.querySelector('[data-testid="tweetTextarea_0"]') ||
                 document.querySelector('[role="textbox"]') ||
                 document.querySelector('.public-DraftEditor-content') ||
                 document.querySelector('[contenteditable="true"]');
      }
      
      if (editor && editor.offsetParent !== null) {
        clearInterval(interval);
        setTimeout(() => insertTextIntoEditor(editor, text), 500);
      } else if (attempts >= maxAttempts) {
        clearInterval(interval);
        console.error('Could not find reply editor');
      }
    }, 100);
  }
}

function insertTextIntoEditor(editorElement, text) {
  console.log('🔧 Inserting text into editor:', editorElement);
  
  editorElement.focus();
  editorElement.click();

  document.execCommand('selectAll', false, null);
  document.execCommand('delete', false, null);

  const dataTransfer = new DataTransfer();
  dataTransfer.setData('text/plain', text);
  
  const pasteEvent = new ClipboardEvent('paste', {
    clipboardData: dataTransfer,
    bubbles: true,
    cancelable: true,
    composed: true
  });
  
  editorElement.dispatchEvent(pasteEvent);
  
  setTimeout(() => {
    if (!editorElement.innerText || editorElement.innerText.trim() === '') {
      console.log('🔧 Paste failed, trying execCommand...');
      
      editorElement.focus();
      document.execCommand('insertText', false, text);
      
      setTimeout(() => {
        if (!editorElement.innerText || editorElement.innerText.trim() === '') {
          console.log('🔧 execCommand failed, trying direct manipulation...');
          
          editorElement.innerText = text;
          
          const events = [
            new Event('input', { bubbles: true, composed: true }),
            new Event('change', { bubbles: true, composed: true }),
            new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }),
            new Event('keyup', { bubbles: true }),
            new Event('keydown', { bubbles: true })
          ];
          
          events.forEach(event => {
            editorElement.dispatchEvent(event);
          });
        }
        
        const finalEvents = [
          new Event('input', { bubbles: true }),
          new Event('change', { bubbles: true }),
          new Event('blur', { bubbles: true })
        ];
        
        finalEvents.forEach(event => {
          editorElement.dispatchEvent(event);
        });
        
        setTimeout(() => {
          document.body.focus();
          setTimeout(() => {
            editorElement.focus();
          }, 50);
        }, 100);
        
      }, 200);
    }
  }, 300);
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
  const spans = tweetElement.querySelectorAll('span');
  for (const span of spans) {
    const text = span.innerText;
    if (text.startsWith('Replying to @') || text.startsWith('У відповідь @') || text.startsWith('В ответ @')) {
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
    'coffee + focus', 'clear head', 'calm focus', 'light mode on', 'build mode on',
    'small wins', 'ship small', 'iterate daily', 'eyes up', 'steady pace', 'ship safely', 'dev energy',
    'sprint clean', 'clean commits', 'refactor day', 'shipping mindset', 'good morning team'
  ];
  const tails = [
    '☀️', '🚀', '✨', '🌞', '⚡', '🏁', '📈', '📦', '🧠', '🧘', '✅', '🔧', '🟢', '📜', '🛠️', '🎯', '🐢', '🔁',
    'more reps', 'less noise', 'ship it', 'test then ship', 'no regressions', 'clean PRs', 'lint first', 'pair later',
    'hydrate + code', 'docs matter', 'focus mode', 'no scope creep', 'cut scope smart', 'ship responsibly', 'calm speed',
    'tight loops', 'micro commits', 'CI green', 'review ready', 'merge smart', 'launch smooth', 'iterate fast', 'protect quality'
  ];
  return expandVariants(lead, tails, 140);
})();

const gm_uk_pool = (() => {
  const lead = [
    'ГМ', 'Доброго ранку', 'Ранковий фокус', 'Світла й натхнення', 'Кава + фокус', 'Чистий старт', 'Будуємо',
    'Малими кроками', 'Рухаємося вперед', 'Менше шуму', 'Чистий код', 'Шипимо акуратно', 'Гарний день', 'Спокійний темп',
    'Дисципліна зранку', 'Плануємо й шипимо', 'Свіжий погляд', 'Швидкі перемоги', 'Ранкові вібрації'
  ];
  const tails = [
    '☀️', '🚀', '✨', '🌞', '⚡', '🏁', '📈', '📦', '🧠', '🧘', '✅', '🔧', '🟢', '📜', '🛠️', '🎯', '🐢', '🔁',
    'менше шуму', 'більше діла', 'швидкі ревʼю', 'акуратні PR', 'без регресій', 'юніт-тести first', 'чіткі задачі',
    'чисті коміти', 'фокус і кава', 'без поспіху', 'крок за кроком', 'малі таски', 'великий результат', 'скромно й якісно',
    'план готовий', 'команди гріються', 'світлий день', 'потужний старт'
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
    '🌙', '✨', '💤', '🌌', '🧘', '🧠', '💾', '🌅', '🔕', '📜', '🚀 tomorrow', 'clean exit', 'deep sleep', 'no pages tonight',
    'logs saved', 'tests tomorrow', 'PRs can wait', 'stack trace later', 'see you soon', 'restored energy'
  ];
  return expandVariants(lead, tails, 130);
})();

const gn_uk_pool = (() => {
  const lead = [
    'ГН, друзі', 'Спокійної ночі', 'Вимикаюсь', 'Нічний режим', 'Закриваю вкладки', 'Логаут', 'Бекап думок',
    'Мрій сміливо', 'Спимо зараз', 'Шипимо завтра', 'Тиха ніч', 'Режим сну', 'Чистий розум', 'Мирне вимкнення'
  ];
  const tails = [
    '🌙', '✨', '💤', '🌌', '🧘', '🧠', '💾', '🌅', '🔕', '📜', 'без спаму помилок', 'логів досить', 'коміти завтра',
    'ніч без алертів', 'тиша і сон', 'без дедлайнів на ніч', 'легких снів', 'мʼяка посадка', 'спокійна пауза'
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
  if (document.querySelector('.gemini-auto-panel')) return;

  const panel = document.createElement('div');
  panel.className = 'gemini-auto-panel';
  panel.innerHTML = `
    <div class="gemini-auto-panel-header">
      <h3>⚡ Autopilot</h3>
      <div class="gemini-panel-drag-indicator"></div>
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
}

function makeDraggable(element) {
  let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
  const header = element.querySelector('.gemini-auto-panel-header');
  
  if (header) {
    header.onmousedown = dragMouseDown;
  }

  function dragMouseDown(e) {
    e.preventDefault();
    pos3 = e.clientX;
    pos4 = e.clientY;
    document.onmouseup = closeDragElement;
    document.onmousemove = elementDrag;
  }

  function elementDrag(e) {
    e.preventDefault();
    pos1 = pos3 - e.clientX;
    pos2 = pos4 - e.clientY;
    pos3 = e.clientX;
    pos4 = e.clientY;
    
    let newTop = element.offsetTop - pos2;
    let newLeft = element.offsetLeft - pos1;
    
    const maxTop = window.innerHeight - element.offsetHeight;
    const maxLeft = window.innerWidth - element.offsetWidth;
    
    newTop = Math.max(0, Math.min(newTop, maxTop));
    newLeft = Math.max(0, Math.min(newLeft, maxLeft));
    
    element.style.top = newTop + "px";
    element.style.left = newLeft + "px";
    element.style.bottom = "auto";
    element.style.right = "auto";
  }

  function closeDragElement() {
    document.onmouseup = null;
    document.onmousemove = null;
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
}

async function startAutoPilot() {
  isAutoRunning = true;
  document.getElementById('geminiStartBtn').disabled = true;
  document.getElementById('geminiStopBtn').disabled = false;
  
  const settings = await chrome.storage.sync.get(['maxComments']);
  maxCommentsLimit = settings.maxComments || 0;
  commentsCount = 0;

  updateStatus(`RUNNING | ${maxCommentsLimit > 0 ? maxCommentsLimit : '∞'}`);

  while (isAutoRunning) {
    if (maxCommentsLimit > 0 && commentsCount >= maxCommentsLimit) {
      updateStatus('LIMIT REACHED');
      stopAutoPilot();
      break;
    }

    try {
      await processNextTweetInLoop();
    } catch (e) {
      console.error('Auto-Pilot Error:', e);
      updateStatus('ERROR: ' + e.message.substring(0, 30));
      await wait(5000);
    }
  }
}

async function processNextTweetInLoop() {
  if (!isAutoRunning) return;

  const tweets = Array.from(document.querySelectorAll('article[data-testid="tweet"]'));
  
  const settings = await chrome.storage.sync.get([
    'minDelay', 'maxDelay', 'autoSend', 'autoLike', 'verifiedOnly', 'skipReplies', 'likeProbability', 'myUsername', 'blacklist',
    'enableEthosFilter', 'minEthosScore', 'enableWallchainFilter', 'minWallchainScore', 'enableKaitoFilter', 'minKaitoYaps',
    'enableMoniFilter', 'minMoniScore', 'maxEthosScore', 'maxWallchainScore', 'maxKaitoYaps', 'maxMoniScore',
    'reputationLogic', 'reputationMissingPolicy'
  ]);
  const myUsername = settings.myUsername ? settings.myUsername.toLowerCase() : null;
  const blacklist = settings.blacklist || [];

  let targetTweet = null;
  
  for (const tweet of tweets) {
    if (tweet.hasAttribute('data-gemini-processed')) continue;
    if (tweet.classList.contains('gemini-processing')) continue;
    
    const tweetId = getTweetId(tweet);
    if (tweetId && await hasRepliedTo(tweetId)) {
      tweet.setAttribute('data-gemini-processed', 'true');
      continue;
    }

    const author = getTweetAuthor(tweet);
    if (myUsername && author && author.toLowerCase() === myUsername) {
      console.log(`Skipping my own tweet: @${author}`);
      tweet.setAttribute('data-gemini-processed', 'true');
      continue;
    }

    if (author && blacklist.length > 0) {
      const authorLower = author.toLowerCase();
      if (blacklist.includes(authorLower)) {
        console.log(`🚫 Blacklist: Skipping @${author}`);
        tweet.setAttribute('data-gemini-processed', 'true');
        continue;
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
      const response = await chrome.runtime.sendMessage({
        action: 'generate_comment',
        tweetText: text,
        prompt: apiSettings.geminiPrompt,
        language: apiSettings.geminiLanguage
      });

      if (!response.success) {
        console.error('Comment generation failed:', response.error);
        updateStatus(`Error: ${getUserFriendlyErrorMessage(response.error)}`);
        throw new Error(response.error);
      }
      generatedText = response.data;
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
        
        // Try multiple selectors for send button (X.com changes these frequently)
        let sendBtn = document.querySelector('[data-testid="tweetButton"]');
        if (!sendBtn) {
          sendBtn = document.querySelector('[data-testid="tweetButtonInline"]');
        }
        if (!sendBtn) {
          // Find by aria-label
          sendBtn = document.querySelector('button[aria-label="Post"]') || 
                    document.querySelector('button[aria-label="Reply"]') ||
                    document.querySelector('button[aria-label="Опублікувати"]') ||
                    document.querySelector('button[aria-label="Відповісти"]');
        }
        if (!sendBtn) {
          // Find button with "Reply" or "Post" text inside modal
          const modal = document.querySelector('[role="dialog"]');
          if (modal) {
            const buttons = modal.querySelectorAll('button[role="button"]');
            for (const btn of buttons) {
              const text = btn.innerText?.toLowerCase() || '';
              if (text.includes('reply') || text.includes('post') || text.includes('відповісти') || text.includes('опублікувати')) {
                sendBtn = btn;
                break;
              }
            }
          }
        }
        if (!sendBtn) {
          // Last resort: find by color/style (blue button)
          const allButtons = document.querySelectorAll('button');
          for (const btn of allButtons) {
            const style = window.getComputedStyle(btn);
            const bg = style.backgroundColor;
            // Twitter blue is rgb(29, 155, 240) or similar
            if (bg.includes('29, 155, 240') || bg.includes('29,155,240')) {
              if (btn.offsetParent !== null && !btn.disabled) {
                sendBtn = btn;
                break;
              }
            }
          }
        }
        
        if (sendBtn && !sendBtn.disabled) {
          console.log('🚀 Clicking send button:', sendBtn);
          sendBtn.click();
          commentsCount++;
          
          const tweetId = getTweetId(targetTweet);
          if (tweetId) await markAsReplied(tweetId);

          updateStatus(`Sent! (${commentsCount}/${maxCommentsLimit > 0 ? maxCommentsLimit : '∞'})`);
          await wait(3000);
        } else {
          updateStatus('Send button not found or disabled.');
          console.error('❌ Send button issue:', sendBtn ? 'disabled' : 'not found');
          // Log all buttons for debugging
          console.log('Available buttons:', Array.from(document.querySelectorAll('button')).map(b => ({
            testid: b.getAttribute('data-testid'),
            ariaLabel: b.getAttribute('aria-label'),
            text: b.innerText?.substring(0, 30),
            disabled: b.disabled
          })));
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
    console.error(err);
    
    if (err.message && (err.message.includes('Extension context invalidated') || 
        err.message.includes('message port closed') ||
        err.message.includes('disconnected port'))) {
      updateStatus('Extension reloaded. Refreshing...');
      await wait(1000);
      window.location.reload();
      return;
    }
    
    updateStatus('Error generating.');
    closeModal();
  } finally {
    targetTweet.classList.remove('gemini-processing');
    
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

// Initial run
injectButtons();
createAutoPanel();
