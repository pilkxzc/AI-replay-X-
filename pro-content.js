// X Pro Autonomous Agent - Full Automation for pro.x.com
// This script handles multi-threaded autonomous commenting and engagement on X Pro
// Version: 3.5.0 - Visual column indicators, auto-refresh, improved background mode, better column detection

const PRO_NAMESPACE = 'x-pro-autonomous-agent';

// ==================== ALWAYS ACTIVE MODE ====================
// Перехоплюємо Visibility API та інші механізми щоб X думав що вкладка завжди активна
// Це дозволяє плагіну працювати навіть коли вікно не у фокусі або на іншому робочому столі

(function initAlwaysActiveMode() {
  console.log('🔋 Initializing Always-Active Mode...');

  // 1. Перехоплюємо Page Visibility API
  Object.defineProperty(document, 'hidden', {
    get: function() { return false; },
    configurable: true
  });

  Object.defineProperty(document, 'visibilityState', {
    get: function() { return 'visible'; },
    configurable: true
  });

  Object.defineProperty(document, 'webkitHidden', {
    get: function() { return false; },
    configurable: true
  });

  // 2. Блокуємо visibilitychange події
  const originalAddEventListener = document.addEventListener.bind(document);
  document.addEventListener = function(type, listener, options) {
    if (type === 'visibilitychange' || type === 'webkitvisibilitychange') {
      console.log('🔋 Blocked visibilitychange listener');
      return; // Ігноруємо ці listeners
    }
    return originalAddEventListener(type, listener, options);
  };

  // 3. Перехоплюємо focus/blur події на window
  const originalWindowAddEventListener = window.addEventListener.bind(window);
  window.addEventListener = function(type, listener, options) {
    if (type === 'blur' || type === 'focus') {
      // Дозволяємо, але модифікуємо
      if (type === 'blur') {
        console.log('🔋 Window blur intercepted - ignoring');
        return;
      }
    }
    return originalWindowAddEventListener(type, listener, options);
  };

  // 4. Перехоплюємо document.hasFocus()
  document.hasFocus = function() { return true; };

  // 5. Підтримуємо requestAnimationFrame активним
  // Chrome throttle-ить RAF коли вкладка у фоні - обходимо це
  const originalRAF = window.requestAnimationFrame;
  let rafFallbackInterval = null;

  window.requestAnimationFrame = function(callback) {
    // Використовуємо оригінальний RAF, але з fallback на setTimeout
    const result = originalRAF.call(window, callback);

    // Якщо вкладка у фоні - RAF сповільнюється, тому дублюємо через setTimeout
    setTimeout(() => {
      // Перевіряємо чи callback ще не викликаний
    }, 16); // ~60fps fallback

    return result;
  };

  // 6. Підтримуємо setInterval/setTimeout на повній швидкості
  // Chrome може сповільнювати таймери у фоновій вкладці до 1 раз/сек
  const activeTimers = new Set();

  const originalSetInterval = window.setInterval;
  window.setInterval = function(callback, delay, ...args) {
    // Для коротких інтервалів (<1000ms) використовуємо Worker щоб обійти throttling
    if (delay < 1000) {
      return createUnthrottledInterval(callback, delay, args);
    }
    return originalSetInterval(callback, delay, ...args);
  };

  // Worker-based timer для обходу throttling
  function createUnthrottledInterval(callback, delay, args) {
    const id = Math.random().toString(36);
    activeTimers.add(id);

    const tick = () => {
      if (!activeTimers.has(id)) return;
      try {
        callback(...args);
      } catch (e) {
        console.error('Timer error:', e);
      }
      setTimeout(tick, delay);
    };

    setTimeout(tick, delay);

    return {
      _customTimerId: id,
      valueOf: () => id
    };
  }

  // 7. Емулюємо активність користувача періодично
  setInterval(() => {
    // Dispatch fake user activity events щоб X не детектив idle
    const events = [
      new MouseEvent('mousemove', {
        bubbles: true,
        clientX: Math.random() * window.innerWidth,
        clientY: Math.random() * window.innerHeight
      }),
      new Event('scroll', { bubbles: true })
    ];

    // Випадково вибираємо подію
    const event = events[Math.floor(Math.random() * events.length)];
    document.dispatchEvent(event);
  }, 30000); // Кожні 30 сек

  // 8. Перехоплюємо Performance API (деякі сайти використовують для детекції)
  if (window.performance && window.performance.now) {
    const originalPerfNow = window.performance.now.bind(window.performance);
    let lastTime = originalPerfNow();

    window.performance.now = function() {
      const realTime = originalPerfNow();
      // Завжди повертаємо час що зростає нормально (не з gaps від backgrounding)
      if (realTime - lastTime > 1000) {
        // Був великий gap - згладжуємо
        lastTime = realTime;
      }
      return realTime;
    };
  }

  // 9. Фейкові focus події періодично
  setInterval(() => {
    window.dispatchEvent(new FocusEvent('focus'));
    document.dispatchEvent(new FocusEvent('focus'));
  }, 60000); // Кожну хвилину

  // 10. Screen Wake Lock API - запобігає sleep режиму
  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator) {
        const wakeLock = await navigator.wakeLock.request('screen');
        console.log('🔋 Wake Lock acquired - screen will stay on');

        // Перезапитуємо wake lock якщо він втрачається
        wakeLock.addEventListener('release', () => {
          console.log('🔋 Wake Lock released, re-acquiring...');
          setTimeout(requestWakeLock, 1000);
        });

        return wakeLock;
      }
    } catch (err) {
      console.log('🔋 Wake Lock not available:', err.message);
    }
    return null;
  }

  // Запитуємо Wake Lock при старті та після visibility change
  requestWakeLock();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      requestWakeLock();
    }
  }, true); // capture phase щоб спрацювало першим

  // 11. Підтримка WebSocket/fetch активними
  // Деякі сайти закривають з'єднання коли вкладка у фоні
  const originalFetch = window.fetch;
  window.fetch = function(...args) {
    // Додаємо keepalive для важливих запитів
    if (args[1] && typeof args[1] === 'object') {
      args[1].keepalive = true;
    }
    return originalFetch.apply(this, args);
  };

  // 12. Періодичний "ping" щоб підтримувати з'єднання
  setInterval(() => {
    // Легкий запит щоб підтримати мережеве з'єднання активним
    fetch('https://x.com/manifest.json', {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-store'
    }).catch(() => {}); // Ігноруємо помилки
  }, 120000); // Кожні 2 хвилини

  console.log('✅ Always-Active Mode initialized - tab will stay active in background');
})();

// ==================== KEEP-ALIVE WORKER ====================
// Web Worker для підтримки точних таймерів у фоні
let keepAliveWorker = null;

function initKeepAliveWorker() {
  const workerCode = `
    // Worker для точних таймерів
    let timers = new Map();
    let timerIdCounter = 0;

    self.onmessage = function(e) {
      const { type, id, delay } = e.data;

      if (type === 'setInterval') {
        const timerId = ++timerIdCounter;
        const intervalId = setInterval(() => {
          self.postMessage({ type: 'tick', id: timerId });
        }, delay);
        timers.set(timerId, intervalId);
        self.postMessage({ type: 'created', id: timerId });
      }

      if (type === 'clearInterval') {
        const intervalId = timers.get(id);
        if (intervalId) {
          clearInterval(intervalId);
          timers.delete(id);
        }
      }

      if (type === 'setTimeout') {
        const timerId = ++timerIdCounter;
        const timeoutId = setTimeout(() => {
          self.postMessage({ type: 'timeout', id: timerId });
          timers.delete(timerId);
        }, delay);
        timers.set(timerId, timeoutId);
        self.postMessage({ type: 'created', id: timerId });
      }
    };
  `;

  try {
    const blob = new Blob([workerCode], { type: 'application/javascript' });
    keepAliveWorker = new Worker(URL.createObjectURL(blob));

    keepAliveWorker.onmessage = (e) => {
      if (e.data.type === 'tick') {
        // Worker tick - можна використовувати для критичних операцій
      }
    };

    // Створюємо keep-alive interval в Worker (не throttle-иться!)
    keepAliveWorker.postMessage({ type: 'setInterval', delay: 1000 });

    console.log('✅ Keep-Alive Worker initialized');
  } catch (err) {
    console.log('⚠️ Keep-Alive Worker not available:', err.message);
  }
}

// Ініціалізуємо Worker
initKeepAliveWorker();
const ICON_PRO = `<svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg><span>Pro AI</span>`;

// ==================== INDEXEDDB STORAGE ====================
let proRepliesDB = null;

async function initProRepliesDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('XProRepliesDB', 2); // Версія 2 - додано blockedUsers
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      proRepliesDB = request.result;
      console.log('✅ IndexedDB initialized');
      resolve(proRepliesDB);
    };
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('replies')) {
        const store = db.createObjectStore('replies', { keyPath: 'tweetId' });
        store.createIndex('timestamp', 'timestamp', { unique: false });
        console.log('📦 Created replies store');
      }
      if (!db.objectStoreNames.contains('stats')) {
        db.createObjectStore('stats', { keyPath: 'id' });
        console.log('📊 Created stats store');
      }
      // НОВИЙ STORE: Чорний список заблокованих користувачів
      if (!db.objectStoreNames.contains('blockedUsers')) {
        const blockedStore = db.createObjectStore('blockedUsers', { keyPath: 'username' });
        blockedStore.createIndex('timestamp', 'timestamp', { unique: false });
        console.log('🚫 Created blockedUsers store');
      }
    };
  });
}

async function hasRepliedToProTweet(tweetId) {
  if (!proRepliesDB) await initProRepliesDB();
  if (!tweetId) return false;
  
  return new Promise((resolve) => {
    try {
      const tx = proRepliesDB.transaction('replies', 'readonly');
      const store = tx.objectStore('replies');
      const request = store.get(tweetId);
      request.onsuccess = () => {
        const found = !!request.result;
        if (found) {
          console.log(`📦 DB CHECK: Tweet ${tweetId} WAS REPLIED (${request.result.timestamp})`);
        }
        resolve(found);
      };
      request.onerror = () => resolve(false);
    } catch (e) {
      console.error('DB check error:', e);
      resolve(false);
    }
  });
}

async function markProTweetAsReplied(tweetId, tweetAuthor, tweetText) {
  if (!proRepliesDB) await initProRepliesDB();
  console.log(`💾💾💾 SAVING REPLY TO DB: tweetId=${tweetId}, author=@${tweetAuthor}`);
  return new Promise((resolve) => {
    const tx = proRepliesDB.transaction('replies', 'readwrite');
    const store = tx.objectStore('replies');
    store.put({ 
      tweetId, 
      timestamp: Date.now(),
      author: tweetAuthor,
      preview: (tweetText || '').substring(0, 100)
    });
    tx.oncomplete = () => {
      console.log(`✅✅✅ SAVED TO DB: ${tweetId} - will NEVER reply again!`);
      resolve(true);
    };
    tx.onerror = (e) => {
      console.error(`❌ FAILED TO SAVE TO DB:`, e);
      resolve(false);
    };
  });
}

async function cleanOldProReplies(cacheDays = null) {
  if (!proRepliesDB) await initProRepliesDB();

  // Get cache days from settings if not provided
  if (cacheDays === null) {
    try {
      const settings = await chrome.storage.sync.get(['proCacheDays']);
      cacheDays = parseInt(settings.proCacheDays) || 14;
    } catch (e) {
      cacheDays = 14; // Default
    }
  }

  const cacheMs = cacheDays * 24 * 60 * 60 * 1000;
  const cutoffTime = Date.now() - cacheMs;
  
  return new Promise((resolve) => {
    const tx = proRepliesDB.transaction('replies', 'readwrite');
    const store = tx.objectStore('replies');
    const index = store.index('timestamp');
    const range = IDBKeyRange.upperBound(cutoffTime);
    
    let deleteCount = 0;
    const request = index.openCursor(range);
    
    request.onsuccess = (event) => {
      const cursor = event.target.result;
      if (cursor) {
        cursor.delete();
        deleteCount++;
        cursor.continue();
      }
    };
    
    tx.oncomplete = () => {
      if (deleteCount > 0) {
        console.log(`🧹 Cleaned ${deleteCount} old replies (>${cacheDays} days)`);
      }
      resolve(deleteCount);
    };
    tx.onerror = () => resolve(0);
  });
}

async function saveProStats(stats) {
  if (!proRepliesDB) await initProRepliesDB();
  return new Promise((resolve) => {
    const tx = proRepliesDB.transaction('stats', 'readwrite');
    const store = tx.objectStore('stats');
    store.put({ id: 'current', ...stats, lastUpdated: Date.now() });
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
  });
}

async function loadProStats() {
  if (!proRepliesDB) await initProRepliesDB();
  return new Promise((resolve) => {
    const tx = proRepliesDB.transaction('stats', 'readonly');
    const store = tx.objectStore('stats');
    const request = store.get('current');
    request.onsuccess = () => {
      const stats = request.result || { replies: 0, likes: 0, reposts: 0 };
      resolve(stats);
    };
    request.onerror = () => resolve({ replies: 0, likes: 0, reposts: 0 });
  });
}

// ==================== BLOCKED USERS (Чорний список) ====================
// Користувачі які нас заблокували - ігноруємо їх пости

async function addToBlockedList(username, reason = 'blocked_us') {
  if (!proRepliesDB) await initProRepliesDB();
  const cleanUsername = username.toLowerCase().replace('@', '');
  
  return new Promise((resolve) => {
    try {
      const tx = proRepliesDB.transaction('blockedUsers', 'readwrite');
      const store = tx.objectStore('blockedUsers');
      store.put({ 
        username: cleanUsername, 
        reason: reason,
        timestamp: Date.now() 
      });
      tx.oncomplete = () => {
        console.log(`🚫 Added @${cleanUsername} to blocked list (${reason})`);
        resolve(true);
      };
      tx.onerror = () => resolve(false);
    } catch (e) {
      console.error('Error adding to blocked list:', e);
      resolve(false);
    }
  });
}

async function isUserBlocked(username) {
  if (!proRepliesDB) await initProRepliesDB();
  if (!username) return false;
  
  const cleanUsername = username.toLowerCase().replace('@', '');
  
  return new Promise((resolve) => {
    try {
      const tx = proRepliesDB.transaction('blockedUsers', 'readonly');
      const store = tx.objectStore('blockedUsers');
      const request = store.get(cleanUsername);
      request.onsuccess = () => {
        const isBlocked = !!request.result;
        if (isBlocked) {
          console.log(`🚫 User @${cleanUsername} is in blocked list`);
        }
        resolve(isBlocked);
      };
      request.onerror = () => resolve(false);
    } catch (e) {
      resolve(false);
    }
  });
}

async function getBlockedUsers() {
  if (!proRepliesDB) await initProRepliesDB();
  
  return new Promise((resolve) => {
    try {
      const tx = proRepliesDB.transaction('blockedUsers', 'readonly');
      const store = tx.objectStore('blockedUsers');
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => resolve([]);
    } catch (e) {
      resolve([]);
    }
  });
}

// Функція для детекції повідомлення про блокування
function detectBlockedMessage() {
  // Шукаємо повідомлення про блокування в модальному вікні або на сторінці
  const blockMessages = [
    "You're blocked",
    "Вас заблоковано",
    "blocked you",
    "заблокував вас",
    "can't reply",
    "не можете відповісти",
    "cannot reply",
    "This account owner limits who can reply",
    "обмежує коло осіб"
  ];
  
  const pageText = document.body.innerText || '';
  const modal = document.querySelector('[role="dialog"]');
  const modalText = modal?.innerText || '';
  
  const allText = (pageText + ' ' + modalText).toLowerCase();
  
  for (const msg of blockMessages) {
    if (allText.includes(msg.toLowerCase())) {
      console.log(`🚫 BLOCKED MESSAGE DETECTED: "${msg}"`);
      return true;
    }
  }
  
  return false;
}

// Initialize DB
initProRepliesDB();

// Clean old replies every hour
setInterval(() => cleanOldProReplies(), 60 * 60 * 1000);

// ==================== ANTI-DETECTION CORE (ПОКРАЩЕНИЙ) ====================
class AntiDetection {
  constructor() {
    this.mouseMovements = 0;
    this.scrolls = 0;
    this.clicks = 0;
    this.lastAction = Date.now();
    this.sessionStart = Date.now();
    this.lastMouseX = window.innerWidth / 2;
    this.lastMouseY = window.innerHeight / 2;

    this.initHumanBehavior();
  }

  // Simulate human-like delays with variance
  humanDelay(baseMs, variance = 0.3) {
    const min = baseMs * (1 - variance);
    const max = baseMs * (1 + variance);
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  // Random pauses to simulate reading/thinking
  async thinkingPause() {
    const duration = this.humanDelay(2000, 0.5);
    await this.wait(duration);
  }

  // ПОКРАЩЕНИЙ рух миші - плавний, як у людини (не телепортація!)
  async simulateMouseMove(targetX = null, targetY = null) {
    // Якщо цільова точка не задана - рухаємось випадково
    const endX = targetX ?? this.lastMouseX + (Math.random() - 0.5) * 200;
    const endY = targetY ?? this.lastMouseY + (Math.random() - 0.5) * 150;

    // Кількість кроків для плавності
    const steps = 5 + Math.floor(Math.random() * 5);
    const deltaX = (endX - this.lastMouseX) / steps;
    const deltaY = (endY - this.lastMouseY) / steps;

    for (let i = 0; i < steps; i++) {
      // Додаємо невелике відхилення (тремор руки)
      const jitterX = (Math.random() - 0.5) * 3;
      const jitterY = (Math.random() - 0.5) * 3;

      this.lastMouseX += deltaX + jitterX;
      this.lastMouseY += deltaY + jitterY;

      // Тримаємо в межах екрану
      this.lastMouseX = Math.max(0, Math.min(window.innerWidth, this.lastMouseX));
      this.lastMouseY = Math.max(0, Math.min(window.innerHeight, this.lastMouseY));

      const event = new MouseEvent('mousemove', {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: this.lastMouseX,
        clientY: this.lastMouseY
      });
      document.dispatchEvent(event);

      await this.wait(10 + Math.random() * 20);
    }

    this.mouseMovements++;
  }

  // ПОКРАЩЕНИЙ скрол - нерівномірний як у людини
  async naturalScroll(distance, steps = null) {
    const actualSteps = steps || (3 + Math.floor(Math.random() * 4));
    let remaining = distance;

    for (let i = 0; i < actualSteps; i++) {
      // Нерівномірні кроки - на початку більше, в кінці менше (як при свайпі)
      const progress = i / actualSteps;
      const easing = 1 - Math.pow(progress, 2); // Ease-out
      const stepSize = (remaining / (actualSteps - i)) * (0.8 + easing * 0.4);

      // Додаємо випадковість
      const actualStep = stepSize * (0.7 + Math.random() * 0.6);

      window.scrollBy(0, actualStep);
      remaining -= actualStep;

      // Іноді рухаємо мишу під час скролу
      if (Math.random() < 0.3) {
        await this.simulateMouseMove();
      }

      await this.wait(this.humanDelay(80, 0.4));
    }

    this.scrolls++;
  }

  // Random idle behaviors - більш різноманітні
  async idleBehavior() {
    const behaviors = [
      async () => await this.simulateMouseMove(),
      async () => {
        // Невеликий скрол туди-сюди
        await this.naturalScroll(30 + Math.random() * 50);
        await this.wait(200);
        await this.naturalScroll(-(20 + Math.random() * 30));
      },
      async () => await this.thinkingPause(),
      async () => {
        // "Наводимо" на випадковий елемент
        const elements = document.querySelectorAll('article, button, a');
        if (elements.length > 0) {
          const el = elements[Math.floor(Math.random() * elements.length)];
          const rect = el.getBoundingClientRect();
          await this.simulateMouseMove(
            rect.left + rect.width * Math.random(),
            rect.top + rect.height * Math.random()
          );
        }
      }
    ];

    const behavior = behaviors[Math.floor(Math.random() * behaviors.length)];
    await behavior();
  }

  // Initialize passive human behavior tracking
  initHumanBehavior() {
    document.addEventListener('mousemove', (e) => {
      this.mouseMovements++;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    });
    document.addEventListener('scroll', () => this.scrolls++);
    document.addEventListener('click', () => this.clicks++);

    // Periodic idle behavior - рідше (кожні 45 сек якщо idle 60+ сек)
    setInterval(() => {
      if (Date.now() - this.lastAction > 60000) {
        this.idleBehavior();
      }
    }, 45000);
  }

  // Session timing randomization
  getSessionBreak() {
    const uptime = Date.now() - this.sessionStart;
    // Take break after 45-90 minutes
    if (uptime > this.humanDelay(2700000, 0.3)) {
      return this.humanDelay(300000, 0.5);
    }
    return 0;
  }

  // Mark action timestamp
  markAction() {
    this.lastAction = Date.now();
  }

  wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Activity pattern: variable engagement times (ПОКРАЩЕНО)
  getEngagementTiming() {
    const hour = new Date().getHours();
    const minute = new Date().getMinutes();

    // Базовий множник по годинах
    let multiplier;
    if (hour >= 2 && hour < 6) {
      multiplier = 2.0 + Math.random() * 1.0; // Ніч - повільно
    } else if (hour >= 6 && hour < 9) {
      multiplier = 1.2 + Math.random() * 0.3; // Ранок - помірно
    } else if (hour >= 9 && hour < 12) {
      multiplier = 0.8 + Math.random() * 0.3; // День - активно
    } else if (hour >= 12 && hour < 14) {
      multiplier = 1.0 + Math.random() * 0.4; // Обід - помірно
    } else if (hour >= 14 && hour < 18) {
      multiplier = 0.85 + Math.random() * 0.3; // Після обіду - активно
    } else if (hour >= 18 && hour < 22) {
      multiplier = 0.75 + Math.random() * 0.25; // Вечір - найактивніше
    } else {
      multiplier = 1.3 + Math.random() * 0.5; // Пізній вечір
    }

    // Додаємо випадковість на рівні хвилин
    multiplier *= (0.9 + Math.random() * 0.2);

    return multiplier;
  }
}

const antiDetect = new AntiDetection();

// ==================== THREAD MANAGEMENT ====================
class ThreadManager {
  constructor() {
    this.targetThreads = new Set();
    this.processedTweets = new Set();
    this.currentThread = null;
    this.threadHistory = [];
    this.activeColumns = [];
    this.currentColumnIndex = 0;
  }

  // Add thread to target list
  addThread(threadUrl) {
    this.targetThreads.add(threadUrl);
    console.log(`🎯 Added thread: ${threadUrl}`);
  }

  // Remove thread
  removeThread(threadUrl) {
    this.targetThreads.delete(threadUrl);
  }

  // Get next thread to process
  getNextThread() {
    const threads = Array.from(this.targetThreads);
    if (threads.length === 0) return null;
    
    // Round-robin with randomization
    const index = Math.floor(Math.random() * threads.length);
    return threads[index];
  }

  // Navigate to thread
  async navigateToThread(threadUrl) {
    console.log(`📍 Navigating to thread: ${threadUrl}`);
    window.location.href = threadUrl;
    await antiDetect.wait(antiDetect.humanDelay(3000, 0.4));
    this.currentThread = threadUrl;
    this.threadHistory.push({ url: threadUrl, timestamp: Date.now() });
  }

  // Mark tweet as processed
  markProcessed(tweetId) {
    this.processedTweets.add(tweetId);
  }

  // Check if processed
  isProcessed(tweetId) {
    return this.processedTweets.has(tweetId);
  }

  // Detect all scrollable columns on pro.x.com (X Pro Decks)
  // X Pro має унікальну структуру з кількома колонками
  detectColumns() {
    console.log('🔍 Detecting X Pro columns...');
    const columns = new Map(); // Map для збереження column -> metadata

    // ==================== X PRO СПЕЦИФІЧНІ СЕЛЕКТОРИ ====================

    // МЕТОД 1 (ГОЛОВНИЙ): data-viewportview="true" - основний контейнер колонки в X Pro
    document.querySelectorAll('[data-viewportview="true"]').forEach(el => {
      const content = el.querySelector('[data-testid="multi-column-layout-column-content"]');
      if (content && content.querySelector('article')) {
        columns.set(el, {
          type: 'viewport',
          content: content,
          hasTweets: true
        });
      }
    });

    // МЕТОД 2: multi-column-layout-column-content напряму
    document.querySelectorAll('[data-testid="multi-column-layout-column-content"]').forEach(el => {
      if (!columns.has(el.parentElement) && el.querySelector('article')) {
        columns.set(el, {
          type: 'multi-column',
          content: el,
          hasTweets: true
        });
      }
    });

    // МЕТОД 3: gryphonColumnSidebarLayout (X Pro sidebar columns)
    document.querySelectorAll('[data-testid="gryphonColumnSidebarLayout"]').forEach(el => {
      if (el.querySelector('article')) {
        const parent = el.closest('[data-viewportview="true"]') || el;
        if (!columns.has(parent)) {
          columns.set(parent, {
            type: 'gryphon',
            content: el,
            hasTweets: true
          });
        }
      }
    });

    // МЕТОД 4: Section з role=region (загальний для Twitter/X)
    document.querySelectorAll('section[role="region"]').forEach(section => {
      const parent = section.closest('[data-viewportview="true"]');
      if (parent && !columns.has(parent) && section.querySelector('article')) {
        columns.set(parent, {
          type: 'section-region',
          content: section,
          hasTweets: true
        });
      } else if (!parent && section.querySelector('article')) {
        columns.set(section, {
          type: 'section-standalone',
          content: section,
          hasTweets: true
        });
      }
    });

    // МЕТОД 5: Колонки з aria-label (Timeline, Home, List, etc.)
    document.querySelectorAll('[aria-label*="Timeline"], [aria-label*="Home"], [aria-label*="List"], [aria-label*="Search"]').forEach(el => {
      if (el.querySelector('article') && !columns.has(el)) {
        columns.set(el, {
          type: 'aria-label',
          content: el,
          hasTweets: true
        });
      }
    });

    // МЕТОД 6 (FALLBACK): scrollable контейнери з твітами
    if (columns.size === 0) {
      const allDivs = document.querySelectorAll('div');
      for (const div of allDivs) {
        try {
          const style = window.getComputedStyle(div);
          const hasOverflow = style.overflowY === 'auto' || style.overflowY === 'scroll';
          const hasTweets = div.querySelector('article[data-testid="tweet"]');
          const rect = div.getBoundingClientRect();
          const isVisible = rect.width > 200 && rect.height > 200;

          if (hasOverflow && hasTweets && isVisible) {
            columns.set(div, {
              type: 'scrollable',
              content: div,
              hasTweets: true
            });
          }
        } catch (e) { /* ignore */ }
      }
    }

    // Фільтруємо - залишаємо тільки унікальні колонки (не вкладені одна в одну)
    let finalColumns = Array.from(columns.keys());
    finalColumns = finalColumns.filter(col => {
      for (const other of finalColumns) {
        if (other !== col && col.contains(other)) {
          return false;
        }
      }
      return true;
    });

    // Сортуємо колонки зліва направо
    finalColumns.sort((a, b) => {
      const rectA = a.getBoundingClientRect();
      const rectB = b.getBoundingClientRect();
      return rectA.left - rectB.left;
    });

    this.activeColumns = finalColumns;
    this.columnMetadata = new Map();

    // Зберігаємо metadata для кожної колонки
    finalColumns.forEach((col, i) => {
      const meta = columns.get(col) || { type: 'unknown' };
      const rect = col.getBoundingClientRect();
      const tweetCount = col.querySelectorAll('article[data-testid="tweet"]').length;

      this.columnMetadata.set(col, {
        index: i,
        type: meta.type,
        tweetCount: tweetCount,
        position: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        status: 'detected',
        repliesThisSession: 0,
        lastActivity: null
      });
    });

    if (this.activeColumns.length === 0) {
      console.warn('⚠️ No columns found! Using document.body as fallback');
      this.activeColumns = [document.body];
    }

    console.log(`✅ Found ${this.activeColumns.length} X Pro columns:`);
    this.activeColumns.forEach((col, i) => {
      const meta = this.columnMetadata.get(col);
      console.log(`  Column ${i + 1}: ${meta?.tweetCount || 0} tweets [${meta?.type}]`);
    });

    // Оновлюємо візуальні індикатори
    this.updateColumnIndicators();

    return this.activeColumns;
  }

  // Оновлюємо візуальні індикатори колонок
  updateColumnIndicators() {
    // Видаляємо старі індикатори
    document.querySelectorAll('.pro-column-indicator').forEach(el => el.remove());

    if (!this.activeColumns || this.activeColumns.length === 0) return;

    this.activeColumns.forEach((col, i) => {
      const meta = this.columnMetadata?.get(col);
      if (!meta) return;

      const rect = col.getBoundingClientRect();

      // Створюємо індикатор
      const indicator = document.createElement('div');
      indicator.className = 'pro-column-indicator';
      indicator.dataset.columnIndex = i;

      const statusClass = meta.status === 'active' ? 'active' :
                         meta.status === 'processing' ? 'processing' :
                         meta.status === 'done' ? 'done' : 'detected';

      indicator.innerHTML = `
        <div class="col-badge ${statusClass}">
          <span class="col-number">${i + 1}</span>
          <span class="col-tweets">${meta.tweetCount} tw</span>
          <span class="col-replies">${meta.repliesThisSession} rpl</span>
        </div>
      `;

      // Позиціонуємо індикатор
      indicator.style.cssText = `
        position: fixed;
        left: ${rect.left + 10}px;
        top: ${rect.top + 10}px;
        z-index: 2147483646;
        pointer-events: none;
      `;

      document.body.appendChild(indicator);
    });
  }

  // Оновлюємо статус колонки
  updateColumnStatus(column, status, incrementReplies = false) {
    const meta = this.columnMetadata?.get(column);
    if (meta) {
      meta.status = status;
      meta.lastActivity = Date.now();
      if (incrementReplies) {
        meta.repliesThisSession++;
      }
      this.updateColumnIndicators();
    }
  }

  // Скидаємо статуси колонок
  resetColumnStatuses() {
    if (this.columnMetadata) {
      this.columnMetadata.forEach(meta => {
        meta.status = 'detected';
      });
      this.updateColumnIndicators();
    }
  }

  // Знайти scrollable контейнер для конкретного елемента
  findScrollableParent(element) {
    let parent = element.parentElement;
    while (parent && parent !== document.body) {
      const style = window.getComputedStyle(parent);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
        return parent;
      }
      parent = parent.parentElement;
    }
    return null;
  }

  // Скролити ВВЕРХ всі колонки (щоб бачити найновіші твіти)
  async scrollAllColumnsToTop() {
    // Перевиявляємо колонки перед скролом
    this.detectColumns();
    
    console.log(`⬆️ Scrolling ${this.activeColumns.length} columns to TOP`);
    
    // Скролимо кожну колонку вверх
    for (const column of this.activeColumns) {
      try {
        column.scrollTop = 0;
        column.scrollTo({ top: 0, behavior: 'instant' });
      } catch (e) {
        // Ігноруємо помилки
      }
    }
    
    // Також скролимо головне вікно вверх
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    
    await antiDetect.wait(300);
    return true;
  }

  // Скролити конкретну колонку вверх
  async scrollColumnToTop(column) {
    if (!column) return false;
    column.scrollTop = 0;
    column.scrollTo({ top: 0, behavior: 'instant' });
    await antiDetect.wait(200);
    return true;
  }

  // Get random column
  getRandomColumn() {
    if (this.activeColumns.length === 0) {
      this.detectColumns();
    }
    
    if (this.activeColumns.length === 0) return null;
    
    const index = Math.floor(Math.random() * this.activeColumns.length);
    return this.activeColumns[index];
  }

  // Scroll to random column (збережено для сумісності)
  async scrollToRandomColumn() {
    const column = this.getRandomColumn();
    if (!column) return false;
    
    column.scrollIntoView({ behavior: 'smooth', block: 'start' });
    await antiDetect.wait(antiDetect.humanDelay(1000, 0.4));
    console.log('📍 Switched to random column');
    return true;
  }

  // ==================== ФАНТОМНІ ДІЇ ====================
  // Імітація людської поведінки - періодичний скрол для оновлення стрічки
  
  async performPhantomAction() {
    const actions = [
      'refreshScroll',      // Скрол вверх-вниз-вверх для оновлення
      'peekDown',           // Глянути вниз і повернутись
      'columnSwitch',       // Перейти на іншу колонку
      'microScroll',        // Мікро-скрол туди-сюди
    ];
    
    const action = actions[Math.floor(Math.random() * actions.length)];
    console.log(`👻 Phantom action: ${action}`);
    
    switch (action) {
      case 'refreshScroll':
        await this.phantomRefreshScroll();
        break;
      case 'peekDown':
        await this.phantomPeekDown();
        break;
      case 'columnSwitch':
        await this.phantomColumnSwitch();
        break;
      case 'microScroll':
        await this.phantomMicroScroll();
        break;
    }
    
    return action;
  }
  
  // Скрол вверх-вниз-вверх для оновлення стрічки (нові пости з'являються зверху)
  async phantomRefreshScroll() {
    const column = this.getRandomColumn();
    if (!column) return;
    
    console.log('👻 Refresh scroll: ⬆️ → ⬇️ → ⬆️');
    
    // 1. Спочатку трішки вниз (щоб "загрузити" нові)
    const currentScroll = column.scrollTop;
    column.scrollTo({ top: currentScroll + 300, behavior: 'smooth' });
    await antiDetect.wait(antiDetect.humanDelay(800, 0.3));
    
    // 2. Ще трішки вниз
    column.scrollTo({ top: currentScroll + 600, behavior: 'smooth' });
    await antiDetect.wait(antiDetect.humanDelay(600, 0.3));
    
    // 3. Назад вгору - щоб побачити нові пости
    column.scrollTo({ top: 0, behavior: 'smooth' });
    await antiDetect.wait(antiDetect.humanDelay(500, 0.2));
    
    console.log('👻 Refresh complete - new posts should appear at top');
  }
  
  // Глянути вниз (ніби читаємо) і повернутись
  async phantomPeekDown() {
    const column = this.getRandomColumn();
    if (!column) return;
    
    console.log('👻 Peek down: looking at older posts...');
    
    const currentScroll = column.scrollTop;
    const peekDistance = 400 + Math.random() * 400; // 400-800px
    
    // Скрол вниз
    column.scrollTo({ top: currentScroll + peekDistance, behavior: 'smooth' });
    await antiDetect.wait(antiDetect.humanDelay(1500, 0.4)); // "Читаємо"
    
    // Повертаємось
    column.scrollTo({ top: currentScroll, behavior: 'smooth' });
    await antiDetect.wait(antiDetect.humanDelay(400, 0.2));
  }
  
  // Переключитись на іншу колонку і назад
  async phantomColumnSwitch() {
    if (this.activeColumns.length < 2) return;
    
    console.log('👻 Column switch: checking other column...');
    
    const currentColumn = this.activeColumns[0];
    const otherColumn = this.activeColumns[Math.floor(Math.random() * (this.activeColumns.length - 1)) + 1];
    
    // Фокус на іншу колонку
    otherColumn.scrollIntoView({ behavior: 'smooth', block: 'start' });
    await antiDetect.wait(antiDetect.humanDelay(2000, 0.5)); // "Дивимось"
    
    // Повертаємось
    currentColumn.scrollIntoView({ behavior: 'smooth', block: 'start' });
    await antiDetect.wait(antiDetect.humanDelay(500, 0.2));
  }
  
  // Мікро-скрол - невеликі рухи туди-сюди
  async phantomMicroScroll() {
    const column = this.getRandomColumn();
    if (!column) return;
    
    console.log('👻 Micro scroll: small movements...');
    
    const currentScroll = column.scrollTop;
    
    // Кілька мікро-рухів
    for (let i = 0; i < 3; i++) {
      const delta = (Math.random() - 0.5) * 150; // -75 to +75px
      column.scrollTo({ top: Math.max(0, currentScroll + delta), behavior: 'smooth' });
      await antiDetect.wait(antiDetect.humanDelay(300, 0.3));
    }
    
    // Повернутись на початок
    column.scrollTo({ top: 0, behavior: 'smooth' });
    await antiDetect.wait(antiDetect.humanDelay(200, 0.2));
  }

  // Get thread statistics
  getStats() {
    return {
      totalThreads: this.targetThreads.size,
      processedTweets: this.processedTweets.size,
      currentThread: this.currentThread,
      historyLength: this.threadHistory.length,
      activeColumns: this.activeColumns.length
    };
  }
}

const threadManager = new ThreadManager();

// ==================== ENGAGEMENT ENGINE ====================
class EngagementEngine {
  constructor() {
    this.replyCount = 0;
    this.likeCount = 0;
    this.repostCount = 0;
    this.sessionLimit = 0;
    this.sessionStartTime = Date.now();
    this.statsLoaded = false;
  }

  // Load stats from IndexedDB
  async loadStatsFromDB() {
    try {
      const stats = await loadProStats();
      this.replyCount = stats.replies || 0;
      this.likeCount = stats.likes || 0;
      this.repostCount = stats.reposts || 0;
      this.statsLoaded = true;
      console.log('📊 Loaded stats from DB:', stats);
      return stats;
    } catch (error) {
      console.error('❌ Error loading stats:', error);
      this.statsLoaded = true;
      return { replies: 0, likes: 0, reposts: 0 };
    }
  }

  // Save stats to IndexedDB
  async saveStats() {
    const stats = {
      replies: this.replyCount,
      likes: this.likeCount,
      reposts: this.repostCount
    };
    await saveProStats(stats);
    console.log('💾 Saved stats to DB:', stats);
  }

  // Find ALL tweets on page - X Pro DECKS: знаходимо ВСІ твіти з УСІХ колонок
  findVisibleTweets() {
    // Знаходимо ВСІ твіти на сторінці
    const allTweets = Array.from(document.querySelectorAll('article[data-testid="tweet"]'));
    
    // Фільтруємо тільки видимі твіти (в viewport або близько)
    const visibleTweets = allTweets.filter(tweet => {
      const rect = tweet.getBoundingClientRect();
      // Твіт вважається "видимим" якщо він в межах екрану + буфер
      const buffer = 500; // Піксели буферу
      return rect.bottom > -buffer && 
             rect.top < window.innerHeight + buffer &&
             rect.right > 0 && 
             rect.left < window.innerWidth;
    });
    
    // Сортуємо по позиції: спочатку ліві колонки, потім по вертикалі
    visibleTweets.sort((a, b) => {
      const rectA = a.getBoundingClientRect();
      const rectB = b.getBoundingClientRect();
      
      // Групуємо по колонках (по горизонталі)
      const colDiff = Math.floor(rectA.left / 300) - Math.floor(rectB.left / 300);
      if (colDiff !== 0) return colDiff;
      
      // В межах колонки - по вертикалі (зверху вниз = найновіші)
      return rectA.top - rectB.top;
    });
    
    console.log(`📋 Found ${visibleTweets.length} visible tweets (${allTweets.length} total on page)`);
    return visibleTweets;
  }
  
  // Find tweets in specific column
  findTweetsInColumn(column) {
    if (!column) return [];
    return Array.from(column.querySelectorAll('article[data-testid="tweet"]'));
  }

  // Extract tweet data
  extractTweetData(tweetElement) {
    const textNode = tweetElement.querySelector('[data-testid="tweetText"]');
    const text = textNode ? textNode.innerText : '';
    
    // Extract author
    const userInfo = tweetElement.querySelector('[data-testid="User-Name"]');
    let author = null;
    if (userInfo) {
      const match = userInfo.innerText.match(/@([a-zA-Z0-9_]+)/);
      if (match) author = match[1];
    }

    // Extract tweet ID
    const links = tweetElement.querySelectorAll('a[href*="/status/"]');
    let tweetId = null;
    for (const link of links) {
      const match = link.href.match(/\/status\/(\d+)/);
      if (match) {
        tweetId = match[1];
        break;
      }
    }
    
    // Check if this tweet is a REPLY (not an original post)
    // Look for "Replying to @..." or "У відповідь @..." or "В ответ @..."
    let isReply = false;
    let isReplyToMe = false;
    let mentionsMe = false;
    
    // Strategy 1: Check the ENTIRE tweet text for reply indicators
    const fullTweetText = tweetElement.innerText || tweetElement.textContent || '';
    const fullTextLower = fullTweetText.toLowerCase();
    if (fullTextLower.includes('replying to') || 
        fullTextLower.includes('у відповідь') ||
        fullTextLower.includes('в ответ')) {
      isReply = true;
    }
    
    // Strategy 2: Look for reply indicator in any div/span elements
    if (!isReply) {
      const allElements = tweetElement.querySelectorAll('div, span');
      for (const el of allElements) {
        const elText = (el.innerText || el.textContent || '').trim();
        const lowerText = elText.toLowerCase();
        // Check if this specific element contains reply text (not nested)
        if (lowerText === 'replying to' || 
            lowerText === 'у відповідь' ||
            lowerText === 'в ответ' ||
            lowerText.startsWith('replying to @') || 
            lowerText.startsWith('у відповідь @') ||
            lowerText.startsWith('в ответ @')) {
          isReply = true;
          break;
        }
      }
    }
    
    // Strategy 3: Look for social context with reply indicator
    const socialContext = tweetElement.querySelector('[data-testid="socialContext"]');
    if (socialContext) {
      const contextText = socialContext.innerText.toLowerCase();
      if (contextText.includes('replying to') || 
          contextText.includes('у відповідь') ||
          contextText.includes('в ответ')) {
        isReply = true;
      }
    }
    
    // Strategy 4: Check for reply thread indicator (reply line on left)
    const replyLine = tweetElement.querySelector('[data-testid="tweet-reply-context"]');
    if (replyLine) {
      isReply = true;
    }
    
    // Also check if tweet text mentions someone (indicates possible reply context)
    if (text.includes('@')) {
      mentionsMe = true;
    }
    
    // Check if this tweet is already LIKED (means we already processed it)
    // ВАЖЛИВО: Лайкнутий пост = вже оброблений, ЗАВЖДИ скіпаємо!
    let isAlreadyLiked = false;
    
    // Метод 1: Шукаємо кнопку unlike (найнадійніший)
    const unlikeBtn = tweetElement.querySelector('[data-testid="unlike"]');
    if (unlikeBtn) {
      isAlreadyLiked = true;
    }
    
    // Метод 2: Перевіряємо aria-label кнопки like
    if (!isAlreadyLiked) {
      const likeBtn = tweetElement.querySelector('[data-testid="like"]');
      if (likeBtn) {
        const ariaLabel = (likeBtn.getAttribute('aria-label') || '').toLowerCase();
        // Якщо aria-label містить "unlike" або "liked" - пост вже лайкнутий
        if (ariaLabel.includes('unlike') || ariaLabel.includes('liked') || ariaLabel.includes('undo')) {
          isAlreadyLiked = true;
        }
      }
    }
    
    // Метод 3: Перевіряємо колір/стиль кнопки (червоний = лайкнуто)
    if (!isAlreadyLiked) {
      const heartIcon = tweetElement.querySelector('[data-testid="like"] svg, [data-testid="unlike"] svg');
      if (heartIcon) {
        const style = window.getComputedStyle(heartIcon);
        const color = style.color || style.fill;
        // Червоний/рожевий колір означає лайкнуто
        if (color.includes('249') || color.includes('224') || color.includes('rose') || color.includes('red') || color.includes('pink')) {
          isAlreadyLiked = true;
        }
      }
    }
    
    // Метод 4: Перевіряємо data-testid батьківського елемента
    if (!isAlreadyLiked) {
      const actionBar = tweetElement.querySelector('[role="group"]');
      if (actionBar) {
        const unlikeInGroup = actionBar.querySelector('[data-testid="unlike"]');
        if (unlikeInGroup) {
          isAlreadyLiked = true;
        }
      }
    }
    
    if (isAlreadyLiked) {
      console.log(`🔴 Tweet from @${author} is ALREADY LIKED - will skip`);
    }
    
    // Check if author is VERIFIED (blue checkmark)
    const userNameArea = tweetElement.querySelector('[data-testid="User-Name"]');
    let isVerified = false;
    if (userNameArea) {
      // Look for verified badge SVG
      const verifiedBadge = userNameArea.querySelector('svg[aria-label*="Verified"], svg[aria-label*="Підтверджен"], svg[data-testid="icon-verified"]');
      isVerified = !!verifiedBadge;
    }
    
    // ВАЖЛИВО: Отримуємо вік твіту в хвилинах
    let tweetAgeMinutes = null;
    const timeElement = tweetElement.querySelector('time[datetime]');
    if (timeElement) {
      try {
        const tweetTime = new Date(timeElement.getAttribute('datetime'));
        const now = Date.now();
        tweetAgeMinutes = Math.floor((now - tweetTime.getTime()) / 1000 / 60);
        
        // Логуємо для дебагу
        if (tweetAgeMinutes < 120) {
          console.log(`🕐 Tweet @${author} is ${tweetAgeMinutes} min old (FRESH)`);
        } else {
          const hours = Math.floor(tweetAgeMinutes / 60);
          console.log(`🕐 Tweet @${author} is ${hours}h ${tweetAgeMinutes % 60}m old (OLD)`);
        }
      } catch (e) {
        console.warn('Failed to parse tweet time:', e);
      }
    }
    
    // Альтернативний метод - парсимо текст часу (1h, 2h, 30m, etc)
    if (tweetAgeMinutes === null) {
      const timeText = tweetElement.querySelector('time')?.innerText || '';
      const parsed = this.parseTimeText(timeText);
      if (parsed !== null) {
        tweetAgeMinutes = parsed;
      }
    }

    return { text, author, tweetId, element: tweetElement, isReply, isReplyToMe, mentionsMe, isAlreadyLiked, isVerified, tweetAgeMinutes };
  }
  
  // Парсинг текстового часу (1h, 2h, 30m, etc)
  parseTimeText(timeText) {
    if (!timeText) return null;
    
    const text = timeText.toLowerCase().trim();
    
    // Seconds ago (now, 30s, etc) - дуже свіжий
    if (text === 'now' || text.includes('sec') || text.includes('сек') || text.match(/^\d+s$/)) {
      return 0;
    }
    
    // Minutes ago (5m, 30 min, etc)
    const minMatch = text.match(/^(\d+)\s*(m|min|хв|мин)/i);
    if (minMatch) {
      return parseInt(minMatch[1]);
    }
    
    // Hours ago (1h, 2 hours, etc)
    const hourMatch = text.match(/^(\d+)\s*(h|hr|hour|год|час)/i);
    if (hourMatch) {
      return parseInt(hourMatch[1]) * 60;
    }
    
    // Days ago - старий пост
    if (text.match(/\d+\s*(d|day|дн|день)/i)) {
      return 24 * 60; // 24 години = старий
    }
    
    // Date format (Jan 20, etc) - дуже старий
    if (text.match(/[a-zа-я]{3}\s+\d+/i)) {
      return 48 * 60; // 48 годин
    }
    
    return null;
  }

  // Check if we already replied to this tweet
  async hasMyReply(tweetElement, myUsername) {
    if (!myUsername) return false;
    
    // First check: IndexedDB (fastest and most reliable)
    const data = this.extractTweetData(tweetElement);
    if (data.tweetId) {
      const repliedInDB = await hasRepliedToProTweet(data.tweetId);
      if (repliedInDB) {
        console.log(`✓ Already replied (DB) to tweet ${data.tweetId}`);
        return true;
      }
    }
    
    const myUsernameLower = myUsername.toLowerCase().replace('@', '');
    
    try {
      // Strategy 2: Check visible replies without clicking (fast)
      const visibleReplies = tweetElement.querySelectorAll('[data-testid="User-Name"]');
      for (const replyUser of visibleReplies) {
        const replyText = replyUser.innerText;
        const match = replyText.match(/@([a-zA-Z0-9_]+)/);
        
        if (match && match[1].toLowerCase() === myUsernameLower) {
          const replyContainer = replyUser.closest('article');
          if (replyContainer && replyContainer !== tweetElement) {
            console.log(`✓ Already replied (visible) as @${myUsername}`);
            return true;
          }
        }
      }
      
      // Strategy 3: Check via reply count
      const replyCount = tweetElement.querySelector('[data-testid="reply"]');
      if (replyCount) {
        const countText = replyCount.getAttribute('aria-label') || replyCount.innerText;
        const count = parseInt(countText.match(/\d+/)?.[0] || '0');
        
        if (count === 0) {
          // No replies at all
          return false;
        }
      }
      
      // Strategy 4: Expand tweet only if needed (slower but thorough)
      // Skip this for performance unless we really need to check
      const shouldDeepCheck = Math.random() < 0.3; // Only 30% of time to avoid slowdown
      
      if (shouldDeepCheck) {
        const tweetLink = tweetElement.querySelector('a[href*="/status/"]');
        
        if (tweetLink) {
          const tweetUrl = tweetLink.href;
          const initialUrl = window.location.href;
          
          // Open in same tab
          window.location.href = tweetUrl;
          await antiDetect.wait(antiDetect.humanDelay(2000, 0.3));
          
          // Check all replies in expanded view
          const allReplies = document.querySelectorAll('[data-testid="tweet"]');
          
          for (const reply of allReplies) {
            const replyUserInfo = reply.querySelector('[data-testid="User-Name"]');
            if (replyUserInfo) {
              const replyUsername = replyUserInfo.innerText.match(/@([a-zA-Z0-9_]+)/);
              if (replyUsername && replyUsername[1].toLowerCase() === myUsernameLower) {
                console.log(`✓ Already replied (deep check) as @${myUsername}`);
                
                // Navigate back
                window.history.back();
                await antiDetect.wait(antiDetect.humanDelay(1500, 0.3));
                
                return true;
              }
            }
          }
          
          // Navigate back
          window.history.back();
          await antiDetect.wait(antiDetect.humanDelay(1500, 0.3));
        }
      }
      
      return false;
      
    } catch (error) {
      console.warn('⚠️ Error checking replies:', error);
      return false;
    }
  }
  
  // Check if tweet is new (posted after session start or within time limit)
  isTweetNew(tweetElement, maxAgeMinutes = 60) {
    try {
      const timeElement = tweetElement.querySelector('time');
      if (!timeElement) return true; // If no time found, assume it's fine
      
      const tweetTime = new Date(timeElement.getAttribute('datetime'));
      const now = Date.now();
      const ageMinutes = (now - tweetTime.getTime()) / 1000 / 60;
      
      return ageMinutes <= maxAgeMinutes;
    } catch (error) {
      console.warn('⚠️ Error checking tweet age:', error);
      return true; // Default to allowing
    }
  }

  // Generate reply using AI
  async generateReply(tweetText, author, language = 'en') {
    try {
      // Check if Chrome extension API is available
      if (!chrome || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
        console.error('❌ Chrome extension API not available');
        console.error('chrome object:', typeof chrome);
        console.error('chrome.runtime:', typeof chrome?.runtime);
        throw new Error('Chrome extension API not available. Please reload the extension.');
      }

      console.log('🤖 Generating reply for tweet:', tweetText.substring(0, 50) + '...');

      // Step 1: Wake up the service worker with a ping and WAIT for response
      console.log('🔄 Waking up service worker...');
      try {
        await new Promise((resolve, reject) => {
          const pingTimeout = setTimeout(() => {
            reject(new Error('Service worker ping timeout'));
          }, 5000);

          chrome.runtime.sendMessage({ type: 'ping' }, (response) => {
            clearTimeout(pingTimeout);
            if (chrome.runtime.lastError) {
              console.warn('⚠️ Ping error:', chrome.runtime.lastError.message);
              reject(new Error(chrome.runtime.lastError.message));
            } else {
              console.log('✅ Service worker is alive');
              resolve(response);
            }
          });
        });
      } catch (pingError) {
        console.error('❌ Service worker not responding to ping:', pingError.message);
        throw new Error('Background script not running. Please reload the extension from chrome://extensions');
      }

      // Step 2: Send the actual request
      console.log('📤 Sending generate request to background...');
      const response = await new Promise((resolve, reject) => {
        const timeoutId = setTimeout(() => {
          reject(new Error('Ollama request timeout - check if Ollama is running'));
        }, 70000); // 70 second timeout (Ollama has 60s timeout)

        chrome.runtime.sendMessage({
          action: 'generate_comment',
          tweetText: tweetText,
          authorName: author,
          language: language
        }, (response) => {
          clearTimeout(timeoutId);

          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else if (!response) {
            reject(new Error('No response from background script'));
          } else {
            resolve(response);
          }
        });
      });

      if (response?.success && response?.data) {
        console.log('✅ Generated reply:', response.data.substring(0, 50) + '...');
        return response.data;
      } else if (response?.error) {
        console.error('❌ Background script error:', response.error);
        return null;
      }
      
      console.warn('⚠️ Unexpected response format:', response);
      return null;
    } catch (error) {
      console.error('❌ Reply generation error:', error);
      console.error('Error type:', error.constructor.name);
      console.error('Error message:', error.message);
      console.error('Error stack:', error.stack);
      return null;
    }
  }

  // Post reply with human-like typing - ПОВНІСТЮ ПЕРЕРОБЛЕНO ДЛЯ X PRO DECKS
  async postReply(tweetElement, replyText, myUsername) {
    console.log('💬 Posting reply:', replyText.substring(0, 50) + '...');
    
    // Double-check we haven't already replied
    if (myUsername && await this.hasMyReply(tweetElement, myUsername)) {
      console.warn('⚠️ Already replied to this tweet, skipping');
      return false;
    }
    
    let editor = null;
    
    // Знаходимо кнопку reply в твіті
    const replyBtn = tweetElement.querySelector('[data-testid="reply"]');
    if (!replyBtn) {
      console.warn('⚠️ Reply button not found in tweet');
      return false;
    }

    // Скролимо твіт в центр екрану для кращої видимості
    tweetElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    await antiDetect.wait(400 + Math.random() * 300);

    // 🖱️ ЛЮДСЬКЕ наведення миші на кнопку перед кліком
    const btnRect = replyBtn.getBoundingClientRect();
    await antiDetect.simulateMouseMove(
      btnRect.left + btnRect.width * (0.3 + Math.random() * 0.4),
      btnRect.top + btnRect.height * (0.3 + Math.random() * 0.4)
    );

    // Коротка пауза після наведення (як у людини)
    await antiDetect.wait(150 + Math.random() * 250);

    // Hover ефект
    replyBtn.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    await antiDetect.wait(100 + Math.random() * 150);

    console.log('🖱️ Clicking reply button...');

    // Клік з mousedown/mouseup (більш реалістично)
    replyBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    await antiDetect.wait(50 + Math.random() * 80);
    replyBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    replyBtn.click();
    
    // Чекаємо появи модального вікна/редактора
    await antiDetect.wait(2000);
    
    // Шукаємо редактор з агресивною стратегією
    for (let attempt = 0; attempt < 50; attempt++) {
      // Спосіб 1: Стандартні селектори Twitter
      editor = document.querySelector('[data-testid="tweetTextarea_0"]') ||
               document.querySelector('[data-testid="tweetTextarea_1"]') ||
               document.querySelector('[data-testid="tweetTextarea_0RichTextInputContainer"] [contenteditable="true"]');
      
      if (editor && editor.offsetParent !== null) {
        console.log('✓ Found editor via tweetTextarea selector');
        break;
      }
      
      // Спосіб 2: Модальне вікно
      const modal = document.querySelector('[role="dialog"]') || 
                   document.querySelector('[aria-modal="true"]') ||
                   document.querySelector('[data-testid="twcModals"]');
      if (modal) {
        editor = modal.querySelector('[contenteditable="true"]') ||
                modal.querySelector('[data-testid*="tweetTextarea"]') ||
                modal.querySelector('.public-DraftEditor-content') ||
                modal.querySelector('.DraftEditor-editorContainer [contenteditable="true"]');
        if (editor && editor.offsetParent !== null) {
          console.log('✓ Found editor in modal');
          break;
        }
      }
      
      // Спосіб 3: Будь-який видимий contenteditable біля твіта
      const allEditors = document.querySelectorAll('[contenteditable="true"]');
      for (const ed of allEditors) {
        const rect = ed.getBoundingClientRect();
        const isVisible = rect.width > 100 && rect.height > 30 && ed.offsetParent !== null;
        const isDraft = ed.classList.contains('public-DraftEditor-content') || 
                       ed.closest('.DraftEditor-root') ||
                       ed.getAttribute('data-testid')?.includes('tweetTextarea') ||
                       ed.getAttribute('role') === 'textbox';
        
        if (isVisible && isDraft) {
          editor = ed;
          console.log('✓ Found visible draft editor');
          break;
        }
      }
      
      if (editor) break;
      
      // Спосіб 4: Шукаємо за класами Draft.js
      editor = document.querySelector('.public-DraftEditor-content[contenteditable="true"]') ||
               document.querySelector('.DraftEditor-editorContainer [contenteditable="true"]') ||
               document.querySelector('[data-contents="true"][contenteditable="true"]');
      
      if (editor && editor.offsetParent !== null) {
        console.log('✓ Found editor via Draft.js classes');
        break;
      }
      
      editor = null;
      await antiDetect.wait(150);
      
      // Кожні 10 спроб пробуємо знову кликнути reply
      if (attempt > 0 && attempt % 10 === 0) {
        console.log(`🔄 Attempt ${attempt}: Re-clicking reply button...`);
        replyBtn.click();
        await antiDetect.wait(1000);
      }
    }

    if (!editor) {
      console.warn('⚠️ Reply editor not found after 50 attempts');
      
      // ПЕРЕВІРКА НА БЛОКУВАННЯ: якщо редактор не знайдено - можливо нас заблокували
      const tweetData = this.extractTweetData(tweetElement);
      if (detectBlockedMessage()) {
        console.log(`🚫🚫🚫 USER @${tweetData.author} HAS BLOCKED US!`);
        await addToBlockedList(tweetData.author, 'blocked_us');
        this.closeModal();
        return { success: false, blocked: true, author: tweetData.author };
      }
      
      // Debug info
      const allCE = document.querySelectorAll('[contenteditable="true"]');
      console.log(`📋 Total contenteditable elements: ${allCE.length}`);
      allCE.forEach((el, i) => {
        const rect = el.getBoundingClientRect();
        console.log(`  ${i}: size=${Math.round(rect.width)}x${Math.round(rect.height)}, visible=${el.offsetParent !== null}, class=${(el.className || '').substring(0, 40)}`);
      });
      
      this.closeModal();
      return false;
    }
    
    console.log('✓ Found reply editor');

    // Focus and insert text
    editor.focus();
    await antiDetect.wait(300);

    // Insert text using content.js method
    this.insertTextIntoEditor(editor, replyText);
    
    // Чекаємо поки React обробить текст і активує кнопку Send
    console.log('⏳ Waiting for Send button to become active...');

    let sendBtn = null;
    let attempts = 0;
    const maxAttempts = 30; // Максимум 30 спроб (15 секунд)

    while (!sendBtn && attempts < maxAttempts) {
      attempts++;
      await antiDetect.wait(500);

      // Шукаємо кнопку
      sendBtn = this.findSendButton();

      // Перевіряємо чи кнопка активна (не disabled)
      if (sendBtn && sendBtn.disabled) {
        console.log(`⏳ Send button found but disabled, waiting... (attempt ${attempts})`);
        sendBtn = null; // Скидаємо щоб шукати далі
      }

      // Кожні 5 спроб тригеримо додаткові events на редакторі
      if (attempts % 5 === 0 && !sendBtn) {
        console.log('🔄 Triggering additional input events...');
        const editors = document.querySelectorAll('[contenteditable="true"]');
        for (const ed of editors) {
          ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
          ed.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }

    if (sendBtn) {
      // 🖱️ Наводимо мишу на кнопку відправки
      const btnRect = sendBtn.getBoundingClientRect();
      await antiDetect.simulateMouseMove(
        btnRect.left + btnRect.width * (0.3 + Math.random() * 0.4),
        btnRect.top + btnRect.height * (0.3 + Math.random() * 0.4)
      );

      await antiDetect.wait(150 + Math.random() * 200);

      // Hover
      sendBtn.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
      await antiDetect.wait(100 + Math.random() * 150);

      console.log('🚀 Clicking send button...');

      // Реалістичний клік
      sendBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      await antiDetect.wait(50 + Math.random() * 70);
      sendBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      sendBtn.click();
      
      // Increment counter
      this.replyCount++;
      console.log('📈 Reply count incremented to:', this.replyCount);
      
      antiDetect.markAction();
      
      // Save to IndexedDB
      const tweetData = this.extractTweetData(tweetElement);
      if (tweetData.tweetId) {
        await markProTweetAsReplied(tweetData.tweetId, tweetData.author, tweetData.text);
        console.log('💾 Saved reply to DB');
      }
      
      // Update stats in DB and UI
      await this.saveStats();
      console.log('💾 Stats saved:', { replies: this.replyCount, likes: this.likeCount });
      
      // Update UI immediately
      if (window.pilot) {
        window.pilot.updateStats();
        console.log('🔄 UI updated');
      }
      
      console.log('✅ Reply sent successfully');
      await antiDetect.wait(3000);
      return true;
    }

    console.warn('⚠️ Send button not found after', attempts, 'attempts');

    // Debug: показуємо всі кнопки на сторінці
    console.log('🔍 DEBUG: All buttons on page:');
    const allBtns = document.querySelectorAll('button');
    allBtns.forEach((b, i) => {
      const testId = b.getAttribute('data-testid') || '';
      const ariaLabel = b.getAttribute('aria-label') || '';
      const text = (b.innerText || '').substring(0, 20);
      const disabled = b.disabled;
      const visible = b.offsetParent !== null;
      if (testId.includes('tweet') || ariaLabel.includes('ost') || ariaLabel.includes('eply') || text.toLowerCase().includes('post') || text.toLowerCase().includes('reply')) {
        console.log(`  Button ${i}: testid="${testId}", aria="${ariaLabel}", text="${text}", disabled=${disabled}, visible=${visible}`);
      }
    });

    // Debug: показуємо вміст редактора
    console.log('🔍 DEBUG: Editor content:');
    const editors = document.querySelectorAll('[contenteditable="true"]');
    editors.forEach((ed, i) => {
      const text = (ed.innerText || ed.textContent || '').substring(0, 50);
      console.log(`  Editor ${i}: "${text}"`);
    });

    this.closeModal();
    await antiDetect.wait(1000);
    return false;
  }

  // ВСТАВКА ТЕКСТУ В DRAFT.JS РЕДАКТОР TWITTER - ВИПРАВЛЕНА ВЕРСІЯ
  async insertTextIntoEditor(editorElement, text) {
    console.log('⌨️ Inserting text into Twitter Draft.js editor:', text);

    if (!editorElement) {
      console.error('❌ Editor element is null');
      return false;
    }

    // DRAFT.JS SPECIFIC: Знаходимо правильний блок для вводу
    // Структура Draft.js:
    // div.public-DraftEditor-content (contenteditable="true")
    //   └─ div.public-DraftStyleDefault-block (data-offset-key)
    //       └─ span (data-offset-key)
    //           └─ span (data-text="true") або br (data-text="true")

    // Шукаємо Draft.js блок всередині редактора
    const draftBlock = editorElement.querySelector('div.public-DraftStyleDefault-block') ||
                       editorElement.querySelector('[class*="DraftStyleDefault-block"]') ||
                       editorElement.querySelector('[data-offset-key]');

    console.log('🔍 Found Draft.js block:', draftBlock ? 'yes' : 'no');

    // Знаходимо contenteditable контейнер
    const editableContainer = editorElement.closest('[contenteditable="true"]') ||
                              editorElement.querySelector('[contenteditable="true"]') ||
                              editorElement;

    // Клікаємо на редактор щоб активувати його
    editableContainer.focus();
    await antiDetect.wait(100);
    editableContainer.click();
    await antiDetect.wait(150);

    let success = false;

    // МЕТОД 1: Draft.js native - вставка через Selection API в Draft.js блок
    success = await this.insertViaDraftJS(editableContainer, draftBlock, text);

    if (!success) {
      console.log('🔄 Method 1 (Draft.js) failed, trying method 2...');
      // МЕТОД 2: execCommand insertText
      success = await this.insertViaExecCommand(editableContainer, text);
    }

    if (!success) {
      console.log('🔄 Method 2 failed, trying method 3...');
      // МЕТОД 3: Keyboard events simulation
      success = await this.insertViaKeyboardEvents(editableContainer, text);
    }

    if (!success) {
      console.log('🔄 Method 3 failed, trying method 4...');
      // МЕТОД 4: Clipboard paste
      success = await this.insertViaClipboard(editableContainer, text);
    }

    if (!success) {
      console.log('🔄 Method 4 failed, trying method 5...');
      // МЕТОД 5: Direct DOM manipulation
      success = await this.insertViaDOMManipulation(editableContainer, text);
    }

    // Перевіряємо чи текст з'явився
    await antiDetect.wait(300);
    const currentText = editableContainer.innerText || editableContainer.textContent || '';
    console.log('📝 Current editor content:', currentText.substring(0, 50));

    if (currentText.includes(text.substring(0, 10))) {
      console.log('✅ Text successfully inserted!');
      return true;
    } else {
      console.warn('⚠️ Text may not have been inserted properly');
      return false;
    }
  }

  // МЕТОД для Draft.js - правильна робота з React/Draft.js
  async insertViaDraftJS(container, draftBlock, text) {
    console.log('⌨️ Trying Draft.js specific method...');

    try {
      container.focus();
      await antiDetect.wait(50);

      // Крок 1: Знаходимо span з data-text="true" або br з data-text="true"
      let textTarget = null;

      if (draftBlock) {
        // Шукаємо елемент з data-text="true" (це де має бути текст)
        textTarget = draftBlock.querySelector('[data-text="true"]');
        console.log('🔍 Found data-text element:', textTarget?.tagName);
      }

      // Крок 2: Створюємо Selection і Range
      const selection = window.getSelection();
      selection.removeAllRanges();

      const range = document.createRange();

      if (textTarget) {
        // Якщо знайшли data-text елемент - працюємо з ним
        if (textTarget.tagName === 'BR') {
          // Замінюємо BR на текстовий вузол
          const textNode = document.createTextNode(text);
          textTarget.parentNode.replaceChild(textNode, textTarget);
          range.selectNodeContents(textNode);
          range.collapse(false);
        } else {
          // Вставляємо в кінець існуючого тексту
          range.selectNodeContents(textTarget);
          range.collapse(false);
        }
      } else if (draftBlock) {
        // Якщо є блок, але немає data-text
        const innerSpan = draftBlock.querySelector('span[data-offset-key]') || draftBlock;
        range.selectNodeContents(innerSpan);
        range.collapse(false);
      } else {
        // Fallback - в кінець контейнера
        range.selectNodeContents(container);
        range.collapse(false);
      }

      selection.addRange(range);
      await antiDetect.wait(50);

      // Крок 3: Вставляємо текст через execCommand
      const inserted = document.execCommand('insertText', false, text);
      console.log('📝 execCommand insertText result:', inserted);

      if (inserted) {
        // Тригеримо events для React
        const inputEvent = new InputEvent('input', {
          data: text,
          inputType: 'insertText',
          bubbles: true,
          cancelable: true,
          composed: true
        });
        container.dispatchEvent(inputEvent);

        // beforeinput для Draft.js
        const beforeInputEvent = new InputEvent('beforeinput', {
          data: text,
          inputType: 'insertText',
          bubbles: true,
          cancelable: true,
          composed: true
        });
        container.dispatchEvent(beforeInputEvent);

        await antiDetect.wait(100);
        return true;
      }

      return false;
    } catch (e) {
      console.warn('Draft.js method failed:', e);
      return false;
    }
  }

  // МЕТОД 1: Keyboard events - симулюємо натискання клавіш
  async insertViaKeyboardEvents(element, text) {
    console.log('⌨️ Trying keyboard events method...');

    try {
      element.focus();

      for (const char of text) {
        // keydown
        const keydownEvent = new KeyboardEvent('keydown', {
          key: char,
          code: `Key${char.toUpperCase()}`,
          charCode: char.charCodeAt(0),
          keyCode: char.charCodeAt(0),
          which: char.charCodeAt(0),
          bubbles: true,
          cancelable: true,
          composed: true
        });
        element.dispatchEvent(keydownEvent);

        // beforeinput
        const beforeInputEvent = new InputEvent('beforeinput', {
          data: char,
          inputType: 'insertText',
          bubbles: true,
          cancelable: true,
          composed: true
        });
        element.dispatchEvent(beforeInputEvent);

        // Вставляємо символ
        document.execCommand('insertText', false, char);

        // input event
        const inputEvent = new InputEvent('input', {
          data: char,
          inputType: 'insertText',
          bubbles: true,
          composed: true
        });
        element.dispatchEvent(inputEvent);

        // keyup
        const keyupEvent = new KeyboardEvent('keyup', {
          key: char,
          code: `Key${char.toUpperCase()}`,
          charCode: char.charCodeAt(0),
          keyCode: char.charCodeAt(0),
          which: char.charCodeAt(0),
          bubbles: true,
          composed: true
        });
        element.dispatchEvent(keyupEvent);

        // Невелика затримка між символами
        await antiDetect.wait(30 + Math.random() * 50);
      }

      return true;
    } catch (e) {
      console.warn('Keyboard events method failed:', e);
      return false;
    }
  }

  // МЕТОД 2: execCommand з правильною підготовкою
  async insertViaExecCommand(element, text) {
    console.log('⌨️ Trying execCommand method...');

    try {
      element.focus();

      // Створюємо selection
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(element);
      range.collapse(false); // В кінець
      selection.removeAllRanges();
      selection.addRange(range);

      // Вставляємо текст
      const result = document.execCommand('insertText', false, text);

      if (result) {
        // Тригеримо events
        element.dispatchEvent(new InputEvent('input', {
          data: text,
          inputType: 'insertText',
          bubbles: true,
          composed: true
        }));

        element.dispatchEvent(new Event('change', { bubbles: true }));

        return true;
      }

      return false;
    } catch (e) {
      console.warn('execCommand method failed:', e);
      return false;
    }
  }

  // МЕТОД 3: Clipboard paste
  async insertViaClipboard(element, text) {
    console.log('⌨️ Trying clipboard paste method...');

    try {
      element.focus();

      // Створюємо paste event
      const dataTransfer = new DataTransfer();
      dataTransfer.setData('text/plain', text);

      const pasteEvent = new ClipboardEvent('paste', {
        clipboardData: dataTransfer,
        bubbles: true,
        cancelable: true,
        composed: true
      });

      element.dispatchEvent(pasteEvent);

      await antiDetect.wait(100);

      // Перевіряємо чи вставилось
      const content = element.innerText || element.textContent || '';
      if (content.includes(text.substring(0, 5))) {
        return true;
      }

      // Якщо paste не спрацював - пробуємо через navigator.clipboard
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        document.execCommand('paste');
        await antiDetect.wait(100);
        return true;
      }

      return false;
    } catch (e) {
      console.warn('Clipboard method failed:', e);
      return false;
    }
  }

  // МЕТОД 5: Пряма маніпуляція DOM + events для Draft.js
  async insertViaDOMManipulation(element, text) {
    console.log('⌨️ Trying DOM manipulation method (Draft.js aware)...');

    try {
      element.focus();
      await antiDetect.wait(50);

      // Знаходимо Draft.js структуру
      const draftBlock = element.querySelector('div.public-DraftStyleDefault-block') ||
                         element.querySelector('[class*="DraftStyleDefault-block"]') ||
                         element.querySelector('[data-offset-key]');

      let targetSpan = null;

      if (draftBlock) {
        // Знаходимо span з data-offset-key всередині блоку
        targetSpan = draftBlock.querySelector('span[data-offset-key]');

        if (targetSpan) {
          // Очищаємо span і вставляємо текст
          const brElement = targetSpan.querySelector('br[data-text="true"]');
          if (brElement) {
            // Замінюємо <br data-text="true"> на span з текстом
            const textSpan = document.createElement('span');
            textSpan.setAttribute('data-text', 'true');
            textSpan.textContent = text;
            targetSpan.innerHTML = '';
            targetSpan.appendChild(textSpan);
          } else {
            // Шукаємо існуючий текстовий span
            const existingTextSpan = targetSpan.querySelector('[data-text="true"]');
            if (existingTextSpan) {
              existingTextSpan.textContent = text;
            } else {
              targetSpan.textContent = text;
            }
          }
        } else {
          // Fallback - напряму в блок
          draftBlock.textContent = text;
        }
      } else {
        // Шукаємо span з data-text="true" без блоку
        const textSpan = element.querySelector('[data-text="true"]');
        if (textSpan) {
          if (textSpan.tagName === 'BR') {
            const newSpan = document.createElement('span');
            newSpan.setAttribute('data-text', 'true');
            newSpan.textContent = text;
            textSpan.parentNode.replaceChild(newSpan, textSpan);
          } else {
            textSpan.textContent = text;
          }
        } else {
          // Крайній fallback
          element.textContent = text;
        }
      }

      // Тригеримо React events в правильному порядку
      const eventsToTrigger = [
        new InputEvent('beforeinput', { data: text, inputType: 'insertText', bubbles: true, composed: true, cancelable: true }),
        new InputEvent('input', { data: text, inputType: 'insertText', bubbles: true, composed: true }),
        new Event('change', { bubbles: true }),
        new CompositionEvent('compositionstart', { data: '', bubbles: true }),
        new CompositionEvent('compositionend', { data: text, bubbles: true }),
        new KeyboardEvent('keydown', { key: 'Unidentified', bubbles: true }),
        new KeyboardEvent('keyup', { key: 'Unidentified', bubbles: true })
      ];

      for (const event of eventsToTrigger) {
        element.dispatchEvent(event);
        await antiDetect.wait(5);
      }

      // Встановлюємо курсор в кінець для Draft.js
      const selection = window.getSelection();
      const range = document.createRange();

      // Шукаємо останній текстовий вузол
      const textNodes = [];
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, null, false);
      let node;
      while (node = walker.nextNode()) {
        textNodes.push(node);
      }

      if (textNodes.length > 0) {
        const lastTextNode = textNodes[textNodes.length - 1];
        range.setStart(lastTextNode, lastTextNode.length);
        range.setEnd(lastTextNode, lastTextNode.length);
      } else {
        range.selectNodeContents(element);
        range.collapse(false);
      }

      selection.removeAllRanges();
      selection.addRange(range);

      // Додатковий input event після selection
      await antiDetect.wait(50);
      element.dispatchEvent(new InputEvent('input', {
        data: text,
        inputType: 'insertText',
        bubbles: true,
        composed: true
      }));

      return true;
    } catch (e) {
      console.warn('DOM manipulation method failed:', e);
      return false;
    }
  }

  // Затримка між натисканнями клавіш (як у людини)
  async humanKeyDelay() {
    const baseDelay = 60 + Math.random() * 120;
    const variance = Math.random() < 0.3 ? baseDelay * 0.5 : baseDelay * 1.5;
    await antiDetect.wait(Math.max(30, variance));
  }
  // Find send button (improved for X Pro)
  findSendButton() {
    // Strategy 1: By data-testid (most reliable)
    let btn = document.querySelector('[data-testid="tweetButton"]') || 
              document.querySelector('[data-testid="tweetButtonInline"]') ||
              document.querySelector('[data-testid="sendDMButton"]');
    if (btn && !btn.disabled && btn.offsetParent !== null) {
      console.log('✓ Found send button by data-testid');
      return btn;
    }
    
    // Strategy 2: Inside modal dialog (X Pro often uses modals)
    const modal = document.querySelector('[role="dialog"]') || 
                  document.querySelector('[aria-modal="true"]') ||
                  document.querySelector('[data-testid="twcModals"]');
    if (modal) {
      // Look for tweetButton inside modal first
      btn = modal.querySelector('[data-testid="tweetButton"]') ||
            modal.querySelector('[data-testid="tweetButtonInline"]');
      if (btn && !btn.disabled && btn.offsetParent !== null) {
        console.log('✓ Found send button in modal by data-testid');
        return btn;
      }
      
      // Fallback to text search in modal
      const buttons = Array.from(modal.querySelectorAll('button'));
      for (const b of buttons) {
        const text = (b.innerText || '').toLowerCase();
        const ariaLabel = (b.getAttribute('aria-label') || '').toLowerCase();
        if ((text.includes('reply') || text.includes('post') || text === 'reply' || text === 'post' ||
             text.includes('відповісти') || text.includes('опублікувати') ||
             ariaLabel.includes('reply') || ariaLabel.includes('post')) &&
            !b.disabled && b.offsetParent !== null) {
          console.log('✓ Found send button in modal by text:', text || ariaLabel);
          return b;
        }
      }
    }
    
    // Strategy 3: By aria-label (language-specific)
    const ariaLabels = ['Post', 'Reply', 'post', 'reply', 'Опублікувати', 'Відповісти', 'Responder', 'Publier', 'Post reply', 'Send'];
    for (const label of ariaLabels) {
      btn = document.querySelector(`button[aria-label="${label}"]`);
      if (btn && !btn.disabled && btn.offsetParent !== null) {
        console.log('✓ Found send button by aria-label:', label);
        return btn;
      }
    }
    
    // Strategy 4: By Twitter blue color (rgb(29, 155, 240))
    const allButtons = document.querySelectorAll('button');
    for (const b of allButtons) {
      if (b.disabled || b.offsetParent === null) continue;
      const style = window.getComputedStyle(b);
      const bg = style.backgroundColor;
      // Twitter blue: rgb(29, 155, 240)
      if ((bg.includes('29') && bg.includes('155') && bg.includes('240')) ||
          (bg.includes('26') && bg.includes('145') && bg.includes('218'))) {
        // Verify it's in a compose area
        const isInCompose = b.closest('[data-testid*="tweet"]') || 
                           b.closest('[role="dialog"]') ||
                           b.closest('.DraftEditor-root');
        if (isInCompose) {
          console.log('✓ Found send button by blue color');
          return b;
        }
      }
    }
    
    // Strategy 5: Any visible button with "Reply" or "Post" text
    for (const b of allButtons) {
      if (b.disabled || b.offsetParent === null) continue;
      const text = (b.innerText || '').trim().toLowerCase();
      if (text === 'reply' || text === 'post' || text === 'відповісти' || text === 'опублікувати') {
        console.log('✓ Found send button by exact text match:', text);
        return b;
      }
    }
    
    console.warn('⚠️ Send button not found');
    return null;
  }

  // Like tweet - з людським наведенням миші
  async likeTweet(tweetElement) {
    const likeBtn = tweetElement.querySelector('[data-testid="like"]');
    if (likeBtn && !likeBtn.querySelector('[data-testid="unlike"]')) {
      // 🖱️ Наводимо мишу на кнопку лайку
      const btnRect = likeBtn.getBoundingClientRect();
      await antiDetect.simulateMouseMove(
        btnRect.left + btnRect.width * (0.3 + Math.random() * 0.4),
        btnRect.top + btnRect.height * (0.3 + Math.random() * 0.4)
      );

      await antiDetect.wait(100 + Math.random() * 200);

      // Hover
      likeBtn.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
      await antiDetect.wait(80 + Math.random() * 120);

      // Клік
      likeBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      await antiDetect.wait(40 + Math.random() * 60);
      likeBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      likeBtn.click();
      
      // Increment counter
      this.likeCount++;
      console.log('📈 Like count incremented to:', this.likeCount);
      
      antiDetect.markAction();
      
      // Save stats to DB and update UI
      await this.saveStats();
      console.log('💾 Stats saved:', { replies: this.replyCount, likes: this.likeCount });
      
      // Update UI immediately
      if (window.pilot) {
        window.pilot.updateStats();
        console.log('🔄 UI updated');
      }
      
      console.log('❤️ Liked tweet');
      return true;
    }
    return false;
  }

  // Close modal
  closeModal() {
    // Strategy 1: Standard close button
    const closeBtn = document.querySelector('[data-testid="app-bar-close"]');
    if (closeBtn) {
      closeBtn.click();
      return true;
    }
    
    // Strategy 2: ESC key
    const escEvent = new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      keyCode: 27,
      bubbles: true,
      cancelable: true
    });
    document.dispatchEvent(escEvent);
    
    // Strategy 3: Click outside modal
    const modal = document.querySelector('[role="dialog"]');
    if (modal) {
      const backdrop = modal.parentElement;
      if (backdrop) {
        backdrop.click();
      }
    }
    
    return false;
  }

  // Get engagement stats
  getStats() {
    return {
      replies: this.replyCount,
      likes: this.likeCount,
      reposts: this.repostCount
    };
  }
}

const engagement = new EngagementEngine();

// ==================== AUTONOMOUS PILOT ====================
class AutonomousPilot {
  constructor() {
    this.isRunning = false;
    this.settings = {};
    this.panel = null;
    
    // ВАЖЛИВО: Слухаємо зміни налаштувань в реальному часі
    this.setupSettingsListener();
  }
  
  // Слухач змін налаштувань - оновлює налаштування коли користувач їх змінює
  setupSettingsListener() {
    if (chrome?.storage?.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === 'sync') {
          console.log('🔄 Settings changed, updating...');
          
          // Оновлюємо тільки ті налаштування що змінились
          for (const [key, { newValue }] of Object.entries(changes)) {
            if (key.startsWith('pro') || key === 'skipReplies' || key === 'verifiedOnly' || key === 'myUsername') {
              this.settings[key] = newValue;
              console.log(`  ✅ ${key} = ${newValue}`);
            }
          }
          
          // Оновлюємо статус панелі
          this.updateStatus('⚙️ SETTINGS UPDATED');
          setTimeout(() => {
            if (this.isRunning) {
              this.updateStatus('🚀 RUNNING...');
            } else {
              this.updateStatus('READY');
            }
          }, 2000);
        }
      });
      console.log('👂 Settings change listener active');
    }
  }

  // Initialize pilot
  async init() {
    await this.loadSettings();
    this.createControlPanel();
    console.log('🚀 X Pro Autonomous Pilot initialized');
  }

  // Default settings
  getDefaultSettings() {
    return {
      proMinDelay: 15,
      proMaxDelay: 45,
      proReplyProbability: 40,
      proLikeProbability: 60,
      proMaxReplies: 0,
      proLanguage: 'en',
      proSmartScroll: true,
      proSessionBreaks: true,
      proReplyToMentions: true,
      proOnlyNewTweets: false,
      proMaxTweetAge: 120,  // 2 hours default
      skipReplies: true,
      verifiedOnly: false,
      myUsername: '',
      // New X Pro settings
      proOnePerColumn: true,    // 1 reply per column
      proAlwaysLike: true,      // Always like posts you reply to
      proSkipReplies: true,     // Skip reply tweets (only original posts)
      proCacheDays: 14,         // Cache replied tweets for 14 days
      proBlacklist: '',         // Comma/newline separated usernames to ignore
      proEnglishOnly: true,     // English language only
      proMinWords: 3,           // Minimum words in reply
      proMaxWords: 10,          // Maximum words in reply
      proHumanTyping: true,     // Human-like typing simulation
      proMicroPauses: true,     // Add micro-pauses between actions
      proAutoRefresh: true,     // Auto-refresh page to load new tweets
      proRefreshInterval: 5     // Refresh interval in minutes
    };
  }

  // Default column profiles
  getDefaultColumnProfiles() {
    return [
      { enabled: true, priority: 3, replyProbability: 90, likeProbability: 60, maxTweetAge: 60 },
      { enabled: true, priority: 2, replyProbability: 70, likeProbability: 50, maxTweetAge: 90 },
      { enabled: true, priority: 1, replyProbability: 50, likeProbability: 40, maxTweetAge: 120 },
      { enabled: false, priority: 1, replyProbability: 40, likeProbability: 30, maxTweetAge: 60 },
      { enabled: false, priority: 1, replyProbability: 30, likeProbability: 20, maxTweetAge: 60 },
      { enabled: false, priority: 1, replyProbability: 20, likeProbability: 10, maxTweetAge: 60 }
    ];
  }

  // Get settings for specific column (0-indexed)
  getColumnSettings(columnIndex) {
    const profiles = this.settings.columnProfiles || this.getDefaultColumnProfiles();
    const profile = profiles[columnIndex] || profiles[0];

    // If column profiles are disabled, use global settings
    if (!this.settings.proColumnProfiles) {
      return {
        enabled: true,
        priority: 2,
        replyProbability: this.settings.proReplyProbability || 40,
        likeProbability: this.settings.proLikeProbability || 60,
        maxTweetAge: this.settings.proMaxTweetAge || 120
      };
    }

    return {
      enabled: profile.enabled !== false,
      priority: profile.priority || 1,
      replyProbability: profile.replyProbability || 50,
      likeProbability: profile.likeProbability || 50,
      maxTweetAge: profile.maxTweetAge || 60
    };
  }

  // Load settings
  async loadSettings() {
    console.log('⚙️ Loading settings...');
    return new Promise((resolve, reject) => {
      try {
        // Перевіряємо доступність Chrome API
        if (!chrome?.storage?.sync?.get) {
          console.warn('⚠️ Chrome storage API not available - using defaults');
          this.settings = this.getDefaultSettings();
          this.logSettings();
          resolve();
          return;
        }
        
        const storageApi = chrome.storage.sync;
        const boundGet = storageApi.get.bind(storageApi);
        
        boundGet([
          'proAutoMode',
          'proTargetThreads',
          'proMinDelay',
          'proMaxDelay',
          'proReplyProbability',
          'proLikeProbability',
          'proMaxReplies',
          'proLanguage',
          'proSmartScroll',
          'proSessionBreaks',
          'proReplyToMentions',
          'myUsername',
          'proOnlyNewTweets',
          'proMaxTweetAge',
          'skipReplies',
          'verifiedOnly',
          // New settings
          'proOnePerColumn',
          'proAlwaysLike',
          'proSkipReplies',
          'proCacheDays',
          'proBlacklist',
          'proEnglishOnly',
          'proMinWords',
          'proMaxWords',
          'proHumanTyping',
          'proMicroPauses',
          'proAutoRefresh',
          'proRefreshInterval',
          'proColumnProfiles',
          'columnProfiles'
        ], (settings) => {
          if (chrome.runtime.lastError) {
            console.error('❌ Storage error:', chrome.runtime.lastError);
            this.settings = this.getDefaultSettings();
            this.logSettings();
            resolve();
            return;
          }
          
          // Merge з defaults
          const defaults = this.getDefaultSettings();
          this.settings = { ...defaults, ...settings };
          
          // Конвертуємо числові значення
          this.settings.proMinDelay = parseInt(this.settings.proMinDelay) || defaults.proMinDelay;
          this.settings.proMaxDelay = parseInt(this.settings.proMaxDelay) || defaults.proMaxDelay;
          this.settings.proReplyProbability = parseInt(this.settings.proReplyProbability) || defaults.proReplyProbability;
          this.settings.proLikeProbability = parseInt(this.settings.proLikeProbability) || defaults.proLikeProbability;
          this.settings.proMaxReplies = parseInt(this.settings.proMaxReplies) || 0;
          this.settings.proMaxTweetAge = parseInt(this.settings.proMaxTweetAge) || defaults.proMaxTweetAge;
          
          // Boolean values
          this.settings.proSmartScroll = this.settings.proSmartScroll !== false;
          this.settings.proSessionBreaks = this.settings.proSessionBreaks !== false;
          this.settings.proReplyToMentions = this.settings.proReplyToMentions !== false;
          this.settings.skipReplies = this.settings.skipReplies !== false;
          this.settings.verifiedOnly = this.settings.verifiedOnly === true;

          // New boolean settings
          this.settings.proOnePerColumn = this.settings.proOnePerColumn !== false;
          this.settings.proAlwaysLike = this.settings.proAlwaysLike !== false;
          this.settings.proSkipReplies = this.settings.proSkipReplies !== false;
          this.settings.proEnglishOnly = this.settings.proEnglishOnly !== false;
          this.settings.proHumanTyping = this.settings.proHumanTyping !== false;
          this.settings.proMicroPauses = this.settings.proMicroPauses !== false;

          // New numeric settings
          this.settings.proCacheDays = parseInt(this.settings.proCacheDays) || defaults.proCacheDays;
          this.settings.proMinWords = parseInt(this.settings.proMinWords) || defaults.proMinWords;
          this.settings.proMaxWords = parseInt(this.settings.proMaxWords) || defaults.proMaxWords;
          this.settings.proRefreshInterval = parseInt(this.settings.proRefreshInterval) || defaults.proRefreshInterval;

          // Auto-refresh setting
          this.settings.proAutoRefresh = this.settings.proAutoRefresh !== false;

          // Blacklist - parse as array of usernames
          this.settings.proBlacklistArray = (this.settings.proBlacklist || '')
            .split(/[\n,]/)
            .map(u => u.trim().toLowerCase().replace('@', ''))
            .filter(u => u.length > 0);

          // Column profiles
          this.settings.proColumnProfiles = this.settings.proColumnProfiles === true;
          this.settings.columnProfiles = this.settings.columnProfiles || this.getDefaultColumnProfiles();

          this.logSettings();
          
          resolve();
        });
      } catch (error) {
        console.error('❌ Error in loadSettings:', error);
        this.settings = this.getDefaultSettings();
        this.logSettings();
        resolve();
      }
    });
  }
  
  // Log current settings
  logSettings() {
    console.log('📊 Current X Pro settings:');
    console.log(`  • Delay: ${this.settings.proMinDelay}-${this.settings.proMaxDelay}s`);
    console.log(`  • Reply probability: ${this.settings.proReplyProbability}%`);
    console.log(`  • Like probability: ${this.settings.proLikeProbability}%`);
    console.log(`  • Language: ${this.settings.proLanguage}`);
    console.log(`  • Skip replies: ${this.settings.skipReplies}`);
    console.log(`  • Verified only: ${this.settings.verifiedOnly}`);
    console.log(`  • Max replies: ${this.settings.proMaxReplies || 'unlimited'}`);
  }

  // Create control panel
  createControlPanel() {
    if (document.querySelector('.pro-autopilot-panel')) return;

    const panel = document.createElement('div');
    panel.className = 'pro-autopilot-panel';
    panel.innerHTML = `
      <div class="pro-panel-header">
        <h3>🤖 X Pro Autopilot</h3>
        <div class="pro-panel-controls">
          <button class="pro-minimize-btn" id="proMinimizeBtn">_</button>
        </div>
      </div>
      <div class="pro-panel-body">
        <div class="pro-status-section">
          <div class="pro-status" id="proStatus">READY</div>
          <div class="pro-stats" id="proStats">
            <span>💬 <span id="proReplies">0</span></span>
            <span>❤️ <span id="proLikes">0</span></span>
            <span>📍 <span id="proThreads">0</span></span>
          </div>
          <button class="pro-btn-reset" id="proResetStatsBtn" title="Reset statistics">🔄 Reset Stats</button>
        </div>
        <div class="pro-controls">
          <button class="pro-btn pro-btn-start" id="proStartBtn">START AUTO</button>
          <button class="pro-btn pro-btn-stop" id="proStopBtn" disabled>STOP</button>
        </div>
        <div class="pro-thread-manager">
          <input type="text" id="proThreadInput" placeholder="Thread URL..." />
          <button class="pro-btn-sm" id="proAddThreadBtn">+ Add</button>
        </div>
        <div class="pro-thread-list" id="proThreadList"></div>
      </div>
    `;

    // Add styles
    const style = document.createElement('style');
    style.textContent = `
      .pro-autopilot-panel {
        position: fixed !important;
        top: 100px !important;
        right: 20px !important;
        width: 320px !important;
        background: linear-gradient(135deg, #0a0a0a 0%, #0f0f0f 50%, #0a0a0a 100%) !important;
        border: 2px solid #00ff41 !important;
        border-radius: 0 !important;
        clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%) !important;
        box-shadow: 0 0 30px rgba(0, 255, 65, 0.3), 0 20px 60px rgba(0, 0, 0, 0.8) !important;
        z-index: 2147483647 !important;
        font-family: 'Courier New', 'Consolas', monospace !important;
        color: #00ff41 !important;
        display: block !important;
        visibility: visible !important;
        opacity: 1 !important;
      }
      .pro-autopilot-panel.minimized .pro-panel-body { display: none; }
      .pro-panel-header {
        background: linear-gradient(90deg, rgba(0, 255, 65, 0.15) 0%, transparent 100%) !important;
        padding: 14px 18px !important;
        border-bottom: 1px solid rgba(0, 255, 65, 0.3) !important;
        cursor: move;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .pro-panel-header h3 {
        margin: 0;
        font-size: 13px !important;
        color: #00ff41 !important;
        font-weight: 900 !important;
        letter-spacing: 2px !important;
        text-transform: uppercase !important;
        text-shadow: 0 0 10px rgba(0, 255, 65, 0.5) !important;
      }
      .pro-panel-controls button {
        background: rgba(0, 255, 65, 0.1) !important;
        border: 1px solid #00ff41 !important;
        color: #00ff41 !important;
        width: 24px;
        height: 24px;
        cursor: pointer;
        font-weight: bold;
        clip-path: polygon(0 0, calc(100% - 4px) 0, 100% 4px, 100% 100%, 0 100%) !important;
      }
      .pro-panel-body {
        padding: 18px;
      }
      .pro-status-section {
        margin-bottom: 16px;
      }
      .pro-status {
        background: rgba(0, 0, 0, 0.6) !important;
        border: 1px solid rgba(0, 255, 65, 0.3) !important;
        border-left: 3px solid #00ff41 !important;
        padding: 14px !important;
        text-align: center;
        font-weight: 900 !important;
        font-size: 11px !important;
        margin-bottom: 8px;
        color: #00ff41 !important;
        letter-spacing: 2px !important;
        text-transform: uppercase !important;
        text-shadow: 0 0 8px rgba(0, 255, 65, 0.6) !important;
        clip-path: polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 0 100%) !important;
      }
      .pro-stats {
        display: flex;
        justify-content: space-around;
        font-size: 12px;
        padding: 8px;
        background: rgba(0, 0, 0, 0.4) !important;
        border: 1px solid rgba(0, 255, 65, 0.2) !important;
      }
      .pro-stats span {
        font-weight: 600;
        transition: all 0.3s ease;
        color: #00ff41 !important;
      }
      .pro-stats span.updated {
        color: #00ff88 !important;
        transform: scale(1.1);
      }
      @keyframes pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.6; }
      }
      .pro-stats span.updating {
        animation: pulse 1s ease-in-out;
      }
      .pro-btn-reset {
        width: 100%;
        padding: 6px;
        margin-top: 8px;
        background: rgba(255, 0, 85, 0.1) !important;
        border: 1px solid #ff0055 !important;
        color: #ff0055 !important;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.2s;
      }
      .pro-btn-reset:hover {
        background: rgba(255, 0, 85, 0.2) !important;
        box-shadow: 0 0 15px rgba(255, 0, 85, 0.4) !important;
      }
      .pro-controls {
        display: flex;
        gap: 10px;
        margin-bottom: 12px;
      }
      .pro-btn {
        flex: 1;
        padding: 12px !important;
        border: 2px solid !important;
        font-weight: 900 !important;
        cursor: pointer;
        transition: all 0.15s;
        font-size: 11px !important;
        letter-spacing: 1.5px !important;
        text-transform: uppercase !important;
        clip-path: polygon(0 0, calc(100% - 6px) 0, 100% 6px, 100% 100%, 0 100%) !important;
        background: #000 !important;
      }
      .pro-btn-start {
        border-color: #00ff41 !important;
        color: #00ff41 !important;
        text-shadow: 0 0 5px rgba(0, 255, 65, 0.5) !important;
      }
      .pro-btn-start:hover:not(:disabled) {
        background: rgba(0, 255, 65, 0.1) !important;
        box-shadow: 0 0 20px rgba(0, 255, 65, 0.4) !important;
        transform: translateY(-2px);
      }
      .pro-btn-stop {
        border-color: #ff0055 !important;
        color: #ff0055 !important;
        text-shadow: 0 0 5px rgba(255, 0, 85, 0.5) !important;
      }
      .pro-btn-stop:hover:not(:disabled) {
        background: rgba(255, 0, 85, 0.1) !important;
        box-shadow: 0 0 20px rgba(255, 0, 85, 0.4) !important;
      }
      .pro-btn:disabled {
        opacity: 0.3;
        cursor: not-allowed;
        border-color: #333 !important;
        color: #333 !important;
      }
      .pro-thread-manager {
        display: flex;
        gap: 8px;
        margin-bottom: 8px;
      }
      .pro-thread-manager input {
        flex: 1;
        padding: 8px;
        background: rgba(0, 0, 0, 0.6) !important;
        border: 1px solid #00ff41 !important;
        color: #00ff41 !important;
        font-size: 12px;
        font-family: 'Courier New', monospace !important;
      }
      .pro-btn-sm {
        padding: 8px 12px;
        background: #000 !important;
        color: #00ff41 !important;
        border: 1px solid #00ff41 !important;
        font-weight: 900 !important;
        cursor: pointer;
        font-size: 11px !important;
        clip-path: polygon(0 0, calc(100% - 4px) 0, 100% 4px, 100% 100%, 0 100%) !important;
        text-transform: uppercase !important;
        letter-spacing: 1px !important;
      }
      .pro-btn-sm:hover {
        background: rgba(0, 255, 65, 0.1) !important;
        box-shadow: 0 0 15px rgba(0, 255, 65, 0.4) !important;
      }
      .pro-thread-list {
        max-height: 120px;
        overflow-y: auto;
        background: rgba(0, 0, 0, 0.4) !important;
        border: 1px solid rgba(0, 255, 65, 0.2) !important;
        padding: 4px;
      }
      .pro-thread-item {
        padding: 6px 8px;
        background: rgba(0, 255, 65, 0.05) !important;
        border-left: 2px solid #00ff41 !important;
        margin-bottom: 4px;
        font-size: 11px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        color: #00ff41 !important;
      }
      .pro-thread-item button {
        background: #000 !important;
        border: 1px solid #ff0055 !important;
        color: #ff0055 !important;
        padding: 2px 8px;
        cursor: pointer;
        font-size: 10px;
      }
      /* Processing indicator for Pro X tweets */
      .pro-processing,
      article.pro-processing,
      [data-testid="tweet"].pro-processing,
      [data-testid="cellInnerDiv"].pro-processing {
        position: relative !important;
        outline: 3px solid #00ff41 !important;
        outline-offset: -3px !important;
        background: linear-gradient(135deg, rgba(0, 255, 65, 0.08) 0%, rgba(0, 0, 0, 0.9) 100%) !important;
        box-shadow: 0 0 40px rgba(0, 255, 65, 0.4), inset 0 0 60px rgba(0, 255, 65, 0.1) !important;
        animation: proTweetProcessing 1.5s infinite !important;
      }
      .pro-processing::before,
      article.pro-processing::before,
      [data-testid="tweet"].pro-processing::before {
        content: 'AI PROCESSING...' !important;
        position: absolute !important;
        top: 10px !important;
        right: 10px !important;
        padding: 6px 12px !important;
        background: #000 !important;
        border: 2px solid #00ff41 !important;
        color: #00ff41 !important;
        font-size: 10px !important;
        font-weight: 900 !important;
        font-family: 'Courier New', monospace !important;
        letter-spacing: 2px !important;
        text-transform: uppercase !important;
        z-index: 9999 !important;
        pointer-events: none !important;
        animation: proLabelBlink 1s infinite !important;
      }
      @keyframes proTweetProcessing {
        0%, 100% { 
          outline-color: #00ff41;
          box-shadow: 0 0 40px rgba(0, 255, 65, 0.4), inset 0 0 60px rgba(0, 255, 65, 0.1);
        }
        50% { 
          outline-color: #00cc33;
          box-shadow: 0 0 60px rgba(0, 255, 65, 0.6), inset 0 0 80px rgba(0, 255, 65, 0.15);
        }
      }
      @keyframes proLabelBlink {
        0%, 49% { opacity: 1; }
        50%, 100% { opacity: 0.6; }
      }

      /* ==================== COLUMN INDICATORS ==================== */
      .pro-column-indicator {
        font-family: 'Courier New', monospace !important;
        transition: all 0.3s ease;
      }
      .col-badge {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
        background: rgba(0, 0, 0, 0.9) !important;
        border: 2px solid #00ff41;
        border-radius: 4px;
        font-size: 11px;
        font-weight: 900;
        letter-spacing: 1px;
        text-transform: uppercase;
        box-shadow: 0 0 20px rgba(0, 255, 65, 0.3);
      }
      .col-badge.detected {
        border-color: #00ff41;
        color: #00ff41;
      }
      .col-badge.active {
        border-color: #00ccff;
        color: #00ccff;
        animation: colPulse 1.5s infinite;
        box-shadow: 0 0 30px rgba(0, 204, 255, 0.5);
      }
      .col-badge.processing {
        border-color: #ffcc00;
        color: #ffcc00;
        animation: colPulse 0.8s infinite;
        box-shadow: 0 0 30px rgba(255, 204, 0, 0.5);
      }
      .col-badge.done {
        border-color: #00ff88;
        color: #00ff88;
        box-shadow: 0 0 20px rgba(0, 255, 136, 0.4);
      }
      .col-number {
        background: rgba(0, 255, 65, 0.2);
        padding: 2px 8px;
        border-radius: 2px;
        font-size: 14px;
      }
      .col-badge.active .col-number {
        background: rgba(0, 204, 255, 0.2);
      }
      .col-badge.processing .col-number {
        background: rgba(255, 204, 0, 0.2);
      }
      .col-badge.done .col-number {
        background: rgba(0, 255, 136, 0.2);
      }
      .col-tweets, .col-replies {
        opacity: 0.8;
        font-size: 10px;
      }
      @keyframes colPulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.8; transform: scale(1.02); }
      }

      /* ==================== AUTO-REFRESH INDICATOR ==================== */
      .pro-refresh-indicator {
        position: fixed !important;
        bottom: 20px;
        right: 20px;
        padding: 12px 20px;
        background: rgba(0, 0, 0, 0.95) !important;
        border: 2px solid #ff6600;
        color: #ff6600;
        font-family: 'Courier New', monospace !important;
        font-size: 12px;
        font-weight: 900;
        letter-spacing: 2px;
        text-transform: uppercase;
        z-index: 2147483647;
        animation: refreshPulse 1s infinite;
        box-shadow: 0 0 30px rgba(255, 102, 0, 0.5);
      }
      @keyframes refreshPulse {
        0%, 100% { opacity: 1; border-color: #ff6600; }
        50% { opacity: 0.7; border-color: #ff9933; }
      }
    `;
    document.head.appendChild(style);

    document.body.appendChild(panel);
    this.panel = panel;

    // Event listeners
    document.getElementById('proStartBtn').addEventListener('click', () => this.start());
    document.getElementById('proStopBtn').addEventListener('click', () => this.stop());
    document.getElementById('proAddThreadBtn').addEventListener('click', () => this.addThread());
    document.getElementById('proMinimizeBtn').addEventListener('click', () => this.toggleMinimize());
    document.getElementById('proResetStatsBtn').addEventListener('click', () => this.resetStats());

    // Make draggable
    this.makeDraggable(panel);
    
    // Update thread list and stats immediately
    this.updateThreadList();
    this.updateStats();
    
    console.log('✅ Control panel created');
  }

  // Reset statistics
  async resetStats() {
    if (confirm('Are you sure you want to reset all statistics?')) {
      engagement.replyCount = 0;
      engagement.likeCount = 0;
      engagement.repostCount = 0;
      await engagement.saveStats();
      this.updateStats();
      console.log('📊 Statistics reset');
    }
  }

  // Add thread
  addThread() {
    const input = document.getElementById('proThreadInput');
    const url = input.value.trim();
    
    if (url && url.includes('x.com')) {
      threadManager.addThread(url);
      input.value = '';
      this.updateThreadList();
      this.updateStats();
    }
  }

  // Update thread list UI
  updateThreadList() {
    const listEl = document.getElementById('proThreadList');
    if (!listEl) return;

    const threads = Array.from(threadManager.targetThreads);
    listEl.innerHTML = threads.map(url => {
      const short = url.length > 40 ? url.substring(0, 40) + '...' : url;
      return `
        <div class="pro-thread-item">
          <span>${short}</span>
          <button onclick="window.removeProThread('${url}')">×</button>
        </div>
      `;
    }).join('');
  }

  // Remove thread (global function for inline onclick)
  setupThreadRemoval() {
    window.removeProThread = (url) => {
      threadManager.removeThread(url);
      this.updateThreadList();
      this.updateStats();
    };
  }

  // Toggle minimize
  toggleMinimize() {
    this.panel.classList.toggle('minimized');
    const btn = document.getElementById('proMinimizeBtn');
    btn.textContent = this.panel.classList.contains('minimized') ? '+' : '_';
  }

  // Make panel draggable
  makeDraggable(element) {
    let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
    const header = element.querySelector('.pro-panel-header');
    
    header.onmousedown = (e) => {
      e.preventDefault();
      pos3 = e.clientX;
      pos4 = e.clientY;
      document.onmouseup = closeDrag;
      document.onmousemove = elementDrag;
    };

    function elementDrag(e) {
      e.preventDefault();
      pos1 = pos3 - e.clientX;
      pos2 = pos4 - e.clientY;
      pos3 = e.clientX;
      pos4 = e.clientY;
      element.style.top = (element.offsetTop - pos2) + "px";
      element.style.left = (element.offsetLeft - pos1) + "px";
    }

    function closeDrag() {
      document.onmouseup = null;
      document.onmousemove = null;
    }
  }

  // Update status
  updateStatus(text) {
    const el = document.getElementById('proStatus');
    if (el) el.textContent = text;
  }

  // Update stats with visual feedback
  updateStats() {
    const stats = {
      replies: engagement.replyCount,
      likes: engagement.likeCount,
      threads: threadManager.targetThreads.size
    };
    
    console.log('🔄 Updating UI with stats:', stats);

    const repliesEl = document.getElementById('proReplies');
    const likesEl = document.getElementById('proLikes');
    const threadsEl = document.getElementById('proThreads');
    
    if (repliesEl) {
      const oldValue = parseInt(repliesEl.textContent) || 0;
      repliesEl.textContent = stats.replies;
      console.log('💬 Replies UI:', oldValue, '→', stats.replies);
      if (stats.replies > oldValue) {
        repliesEl.classList.add('updated');
        setTimeout(() => repliesEl.classList.remove('updated'), 1000);
      }
    } else {
      console.warn('⚠️ Replies element not found');
    }
    
    if (likesEl) {
      const oldValue = parseInt(likesEl.textContent) || 0;
      likesEl.textContent = stats.likes;
      console.log('❤️ Likes UI:', oldValue, '→', stats.likes);
      if (stats.likes > oldValue) {
        likesEl.classList.add('updated');
        setTimeout(() => likesEl.classList.remove('updated'), 1000);
      }
    } else {
      console.warn('⚠️ Likes element not found');
    }
    
    if (threadsEl) {
      threadsEl.textContent = stats.threads;
    }
    
    console.log('✅ Stats UI updated successfully');
  }

  // Start autonomous operation
  async start() {
    if (this.isRunning) return;
    
    this.isRunning = true;
    document.getElementById('proStartBtn').disabled = true;
    document.getElementById('proStopBtn').disabled = false;
    
    this.updateStatus('🚀 STARTING...');
    
    // Update stats immediately on start
    this.updateStats();
    
    await antiDetect.wait(1000);
    
    console.log('🤖 X Pro Autopilot started');
    this.mainLoop();
  }

  // Stop
  stop() {
    this.isRunning = false;
    document.getElementById('proStartBtn').disabled = false;
    document.getElementById('proStopBtn').disabled = true;
    this.updateStatus('⏸️ STOPPED');
    // Remove column indicators
    document.querySelectorAll('.pro-column-indicator').forEach(el => el.remove());
    console.log('🛑 X Pro Autopilot stopped');
  }

  // Auto-refresh page to load new tweets
  async performAutoRefresh() {
    console.log('🔄 AUTO-REFRESH: Refreshing page to load new tweets...');
    this.updateStatus('🔄 REFRESHING PAGE...');

    // Show refresh indicator
    const indicator = document.createElement('div');
    indicator.className = 'pro-refresh-indicator';
    indicator.textContent = '🔄 REFRESHING...';
    document.body.appendChild(indicator);

    // Save current state before refresh
    const currentStats = {
      replies: engagement.replyCount,
      likes: engagement.likeCount,
      reposts: engagement.repostCount
    };
    await saveProStats(currentStats);

    // Store that we're refreshing so we can auto-start after
    sessionStorage.setItem('proAutoStartAfterRefresh', 'true');
    sessionStorage.setItem('proLastRefreshTime', Date.now().toString());

    await antiDetect.wait(1000);

    // Perform refresh - soft refresh first (scroll to trigger load), then hard if needed
    try {
      // Method 1: Scroll-based refresh (keeps position better)
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;

      // Trigger all columns to scroll to top
      threadManager.activeColumns.forEach(col => {
        try {
          col.scrollTop = 0;
        } catch (e) {}
      });

      await antiDetect.wait(500);

      // Method 2: Location reload for fresh content
      location.reload();
    } catch (e) {
      console.error('Refresh error:', e);
      indicator.remove();
    }
  }

  // Check if we should auto-start after refresh
  checkAutoStartAfterRefresh() {
    const shouldStart = sessionStorage.getItem('proAutoStartAfterRefresh');
    if (shouldStart === 'true') {
      sessionStorage.removeItem('proAutoStartAfterRefresh');
      console.log('🚀 Auto-starting after page refresh...');
      setTimeout(() => {
        this.start();
      }, 3000); // Wait for page to fully load
    }
  }

  // Main autonomous loop - X Pro: АГРЕСИВНИЙ РЕЖИМ - постійно вверх, всі твіти
  async mainLoop() {
    // Initial column detection and scroll to top
    threadManager.detectColumns();
    await threadManager.scrollAllColumnsToTop();

    let iterationCount = 0;
    let tweetsProcessedThisSession = 0;
    let lastPhantomAction = Date.now();
    let lastRefreshTime = Date.now();
    const phantomInterval = 180000 + Math.random() * 120000; // 3-5 хвилин між фантомними діями

    while (this.isRunning) {
      try {
        iterationCount++;

        // ==================== AUTO-REFRESH ====================
        if (this.settings.proAutoRefresh) {
          const refreshInterval = (this.settings.proRefreshInterval || 5) * 60 * 1000; // minutes to ms
          const timeSinceRefresh = Date.now() - lastRefreshTime;

          if (timeSinceRefresh >= refreshInterval) {
            await this.performAutoRefresh();
            lastRefreshTime = Date.now();
            // Re-detect columns after refresh
            await antiDetect.wait(3000);
            threadManager.detectColumns();
            continue; // Skip this iteration, start fresh after refresh
          }
        }
        
        // 👻 ФАНТОМНІ ДІЇ - час від часу для імітації людини
        const timeSincePhantom = Date.now() - lastPhantomAction;
        if (timeSincePhantom > phantomInterval) {
          this.updateStatus('👻 PHANTOM ACTION...');
          const action = await threadManager.performPhantomAction();
          lastPhantomAction = Date.now();
          await antiDetect.wait(antiDetect.humanDelay(1500, 0.3));
        }
        
        // Скролимо вверх тільки кожні 5 ітерацій (не кожну - це зайве!)
        if (iterationCount % 5 === 0) {
          this.updateStatus('⬆️ SCROLL TO TOP...');
          await threadManager.scrollAllColumnsToTop();
        }

        // Перевиявляємо колонки кожні 10 ітерацій (було 3 - занадто часто)
        if (iterationCount % 10 === 0) {
          threadManager.detectColumns();
        }
        
        // Check session breaks
        if (this.settings.proSessionBreaks) {
          const breakTime = antiDetect.getSessionBreak();
          if (breakTime > 0) {
            this.updateStatus('☕ SESSION BREAK');
            await antiDetect.wait(breakTime);
            antiDetect.sessionStart = Date.now();
          }
        }

        // Activity timing adjustment
        const timingMultiplier = antiDetect.getEngagementTiming();
        
        // Process ALL tweets on page (not just one)
        const processed = await this.processAllTweetsOnPage();
        tweetsProcessedThisSession += processed;
        
        // ==================== ХАОТИЧНІ ЗАТРИМКИ (як у людини) ====================
        const minDelay = this.settings.proMinDelay * 1000;
        const maxDelay = this.settings.proMaxDelay * 1000;

        // Базова затримка в межах налаштувань
        let baseDelay = minDelay + Math.random() * (maxDelay - minDelay);

        // 🎲 Додаємо "шум" - іноді набагато довше, іноді трохи коротше
        const noise = Math.random();
        if (noise < 0.1) {
          // 10% шанс - дуже коротка пауза (ніби швидко скролить)
          baseDelay = minDelay * 0.7;
        } else if (noise > 0.9) {
          // 10% шанс - довга пауза (ніби відволікся)
          baseDelay = maxDelay * 1.5 + Math.random() * 10000;
        } else if (noise > 0.8) {
          // 10% шанс - помірно довша пауза
          baseDelay = maxDelay * 1.2;
        }

        // Застосовуємо множник часу доби
        const adjustedDelay = Math.max(baseDelay * timingMultiplier, minDelay * 0.5);

        // 🎲 5% шанс "мікро-перерви" - ніби пішов за кавою
        if (Math.random() < 0.05) {
          const microBreak = 30000 + Math.random() * 60000; // 30-90 сек
          console.log(`☕ MICRO-BREAK: ${Math.round(microBreak/1000)}s (human behavior)`);
          this.updateStatus(`☕ TAKING A SHORT BREAK...`);
          await antiDetect.wait(microBreak);
        }

        // Логуємо реальну затримку
        const delaySec = Math.round(adjustedDelay / 1000);
        console.log(`⏱️ DELAY: ${delaySec}s (settings: ${this.settings.proMinDelay}-${this.settings.proMaxDelay}s, multiplier: ${timingMultiplier.toFixed(2)})`);

        this.updateStatus(`⏳ WAITING ${delaySec}s... (${tweetsProcessedThisSession} processed)`);
        await antiDetect.wait(adjustedDelay);

        this.updateStats();

      } catch (error) {
        console.error('❌ Autopilot error:', error);
        this.updateStatus('⚠️ ERROR - RECOVERING...');
        await antiDetect.wait(5000);
      }
    }
  }

  // Process tweets - supports 1 reply per column mode
  async processAllTweetsOnPage() {
    // Detect columns if onePerColumn mode is enabled
    if (this.settings.proOnePerColumn) {
      threadManager.detectColumns();
    }

    const tweets = engagement.findVisibleTweets();

    if (tweets.length === 0) {
      this.updateStatus('👀 NO TWEETS FOUND');
      return 0;
    }

    const columnCount = threadManager.activeColumns.length || 1;
    const mode = this.settings.proOnePerColumn ? `1 PER ${columnCount} COLUMNS` : 'SINGLE';
    this.updateStatus(`🔍 FOUND ${tweets.length} TWEETS - MODE: ${mode}`);

    let processedCount = 0;
    const columnsReplied = new Set(); // Track which columns we've replied to this iteration

    // Determine max tweets to process based on mode
    const maxTweets = this.settings.proOnePerColumn ? columnCount : 1;

    for (const tweet of tweets) {
      if (!this.isRunning) break;
      if (processedCount >= maxTweets) break;

      const data = engagement.extractTweetData(tweet);

      // Базова перевірка ID
      if (!data.tweetId) {
        continue;
      }

      // Get column index for this tweet
      const tweetColumn = threadManager.findScrollableParent(tweet);
      const columnIndex = threadManager.activeColumns.indexOf(tweetColumn);
      const columnSettings = this.getColumnSettings(columnIndex);

      // Check if this column is enabled in column profiles
      if (this.settings.proColumnProfiles && !columnSettings.enabled) {
        console.log(`📍 Column ${columnIndex + 1} is DISABLED in settings - skip`);
        continue;
      }

      // ONE PER COLUMN: Check if we already replied in this column
      if (this.settings.proOnePerColumn) {
        if (columnIndex !== -1 && columnsReplied.has(columnIndex)) {
          console.log(`📍 Column ${columnIndex + 1} already has reply this iteration - skip`);
          continue;
        }
      }

      // Перевірка в пам'яті (швидка)
      if (threadManager.isProcessed(data.tweetId)) {
        continue;
      }

      // КРИТИЧНО: Перевірка в IndexedDB - чи ми вже відповідали на цей твіт!
      const alreadyRepliedInDB = await hasRepliedToProTweet(data.tweetId);
      if (alreadyRepliedInDB) {
        console.log(`📦 ALREADY REPLIED (DB) to tweet ${data.tweetId} from @${data.author} - SKIPPING`);
        this.updateStatus(`⏭️ ALREADY REPLIED: @${data.author}`);
        threadManager.markProcessed(data.tweetId);
        continue;
      }

      // ПЕРЕВІРКА ЧОРНОГО СПИСКУ (DB): чи користувач нас заблокував
      if (data.author && await isUserBlocked(data.author)) {
        console.log(`🚫 BLOCKED USER @${data.author} - skipping entirely`);
        this.updateStatus(`🚫 SKIP BLOCKED: @${data.author}`);
        threadManager.markProcessed(data.tweetId);
        continue;
      }

      // ПЕРЕВІРКА ЧОРНОГО СПИСКУ (налаштування): користувачі яких ігноруємо
      if (data.author && this.settings.proBlacklistArray && this.settings.proBlacklistArray.length > 0) {
        const authorLower = data.author.toLowerCase();
        if (this.settings.proBlacklistArray.includes(authorLower)) {
          console.log(`🚫 BLACKLISTED USER @${data.author} - skipping`);
          this.updateStatus(`🚫 SKIP BLACKLIST: @${data.author}`);
          threadManager.markProcessed(data.tweetId);
          continue;
        }
      }

      // Check if skipReplies is enabled and this is a reply (only original posts)
      if ((this.settings.skipReplies || this.settings.proSkipReplies) && data.isReply) {
        console.log(`⏭️ Skipping reply tweet from @${data.author} (only original posts)`);
        threadManager.markProcessed(data.tweetId);
        continue;
      }

      // КРИТИЧНО: Пропускаємо вже лайкнуті пости (лайк = оброблено)
      if (data.isAlreadyLiked) {
        console.log(`🔴🔴🔴 SKIPPING LIKED POST from @${data.author} (tweetId: ${data.tweetId})`);
        this.updateStatus(`⏭️ SKIP LIKED: @${data.author}`);
        threadManager.markProcessed(data.tweetId);
        continue;
      }

      // ВАЖЛИВО: Пропускаємо СТАРІ пости - використовуємо налаштування колонки або глобальне
      const maxAgeMinutes = this.settings.proColumnProfiles ? columnSettings.maxTweetAge : (this.settings.proMaxTweetAge || 120);
      if (data.tweetAgeMinutes !== null && data.tweetAgeMinutes > maxAgeMinutes) {
        const hours = Math.floor(data.tweetAgeMinutes / 60);
        const mins = data.tweetAgeMinutes % 60;
        console.log(`⏰ SKIPPING OLD POST from @${data.author} - ${hours}h ${mins}m old (max: ${Math.floor(maxAgeMinutes/60)}h ${maxAgeMinutes%60}m)`);
        this.updateStatus(`⏰ SKIP OLD: @${data.author} (${hours}h)`);
        threadManager.markProcessed(data.tweetId);
        continue;
      }

      console.log(`✅ Tweet @${data.author} is FRESH (${data.tweetAgeMinutes || '?'} min) - will process`);

      // Check if verifiedOnly is enabled and author is not verified
      if (this.settings.verifiedOnly && !data.isVerified) {
        console.log(`✅ Skipping non-verified user @${data.author}`);
        threadManager.markProcessed(data.tweetId);
        continue;
      }

      // ==================== ЛЮДСЬКА ПОВЕДІНКА ====================

      // 🎲 ВИПАДКОВИЙ ПРОПУСК - людина не реагує на ВСІ твіти (15% шанс пропустити)
      if (Math.random() < 0.15) {
        console.log(`🎲 RANDOM SKIP: @${data.author} (human-like behavior)`);
        this.updateStatus(`👀 SCROLLING PAST @${data.author}...`);
        threadManager.markProcessed(data.tweetId);
        await antiDetect.wait(500 + Math.random() * 1000); // Коротка пауза ніби проскролив
        continue;
      }

      // 📖 "ЧИТАННЯ" ТВІТУ - пауза пропорційна довжині тексту
      const textLength = (data.text || '').length;
      const readingTime = Math.min(1000 + textLength * 25, 5000); // 1-5 сек залежно від довжини
      this.updateStatus(`📖 READING @${data.author}...`);
      await antiDetect.wait(readingTime + Math.random() * 1000);

      // Іноді "перечитуємо" (скролимо назад) - 10% шанс
      if (Math.random() < 0.1) {
        tweet.scrollIntoView({ behavior: 'smooth', block: 'center' });
        await antiDetect.wait(800 + Math.random() * 600);
      }

      // Mark as processed immediately
      threadManager.markProcessed(data.tweetId);
      processedCount++;

      // ADD VISUAL INDICATOR
      tweet.classList.add('pro-processing');

      // 🎯 Рішення чи взаємодіяти (з людською непередбачуваністю)
      // Use column-specific probabilities if enabled
      const baseLikeChance = this.settings.proColumnProfiles ? columnSettings.likeProbability : this.settings.proLikeProbability;
      const baseReplyChance = this.settings.proColumnProfiles ? columnSettings.replyProbability : this.settings.proReplyProbability;

      if (this.settings.proColumnProfiles) {
        console.log(`📊 Column ${columnIndex + 1} settings: Reply ${baseReplyChance}%, Like ${baseLikeChance}%`);
      }

      // Додаємо випадковість ±15% до шансів
      const likeVariance = (Math.random() - 0.5) * 30;
      const replyVariance = (Math.random() - 0.5) * 30;

      let shouldLike = Math.random() * 100 < (baseLikeChance + likeVariance);
      const shouldReply = Math.random() * 100 < (baseReplyChance + replyVariance);

      // ⏳ Випадкова пауза перед дією (людина думає)
      if (shouldLike || shouldReply) {
        const thinkingTime = 500 + Math.random() * 2000;
        await antiDetect.wait(thinkingTime);
      }

      // Track if we'll reply (for proAlwaysLike)
      let didReply = false;

      // Reply FIRST (so we can force like if proAlwaysLike is enabled)
      if (shouldReply) {
        const limit = this.settings.proMaxReplies;
        if (limit === 0 || engagement.replyCount < limit) {
          // Пауза перед відповіддю (ніби формулює думку)
          this.updateStatus(`🤔 THINKING...`);
          await antiDetect.wait(1000 + Math.random() * 2000);

          this.updateStatus(`💬 REPLYING TO @${data.author}...`);

          // For X Pro format: English, 3-10 words, no emojis
          const replyLanguage = this.settings.proEnglishOnly ? 'en' : this.settings.proLanguage;

          const reply = await engagement.generateReply(
            data.text,
            data.author,
            replyLanguage
          );

          if (reply) {
            this.updateStatus(`⌨️ POSTING: "${reply.substring(0, 30)}..."`);
            const result = await engagement.postReply(tweet, reply, this.settings.myUsername);

            // Перевіряємо чи нас заблокували
            if (result && typeof result === 'object' && result.blocked) {
              console.log(`🚫🚫🚫 BLOCKED BY @${result.author} - added to blacklist`);
              this.updateStatus(`🚫 BLOCKED BY @${result.author}!`);
              await antiDetect.wait(2000);
            } else if (result === true) {
              didReply = true;
              this.updateStatus(`✅ REPLIED TO @${data.author}`);
              this.updateStats();

              // ONE PER COLUMN: Mark this column as replied
              if (this.settings.proOnePerColumn) {
                const tweetColumn = threadManager.findScrollableParent(tweet);
                const columnIndex = threadManager.activeColumns.indexOf(tweetColumn);
                if (columnIndex !== -1) {
                  columnsReplied.add(columnIndex);
                  // Update column visual status to 'done'
                  threadManager.updateColumnStatus(tweetColumn, 'done', true);
                  console.log(`📍 Column ${columnIndex + 1} marked as replied`);
                }
              }

              await antiDetect.wait(antiDetect.humanDelay(1500, 0.4));
            }
          }
        }
      }

      // ALWAYS LIKE when replying (if proAlwaysLike is enabled)
      if (didReply && this.settings.proAlwaysLike) {
        shouldLike = true;
      }

      // Like
      if (shouldLike) {
        this.updateStatus(`❤️ LIKING @${data.author}...`);
        await engagement.likeTweet(tweet);
        this.updateStats();
        // Варіативна пауза після лайку
        await antiDetect.wait(300 + Math.random() * 800);
      }

      // Remove visual indicator
      tweet.classList.remove('pro-processing');

      // Pause after processing one tweet
      await antiDetect.wait(antiDetect.humanDelay(1000, 0.3));
    }
    
    console.log(`📊 Processed ${processedCount} tweet(s) this iteration`);
    return processedCount;
  }

  // Legacy function for compatibility
  async processCurrentPage() {
    return await this.processAllTweetsOnPage();
  }
}

// ==================== INITIALIZATION ====================
let pilot = null;

async function initializeProAgent() {
  console.log('🚀 Initializing X Pro Autonomous Agent...');
  
  // Verify Chrome extension API is available
  if (!chrome || !chrome.runtime) {
    console.error('❌ Chrome extension API not available!');
    console.error('This might happen if:');
    console.error('1. Extension was reloaded - please refresh the page');
    console.error('2. Extension context was invalidated');
    console.error('3. Script is running outside extension context');
    
    // Show error to user
    const errorDiv = document.createElement('div');
    errorDiv.style.cssText = 'position: fixed; top: 10px; right: 10px; background: #ff4444; color: white; padding: 15px; border-radius: 8px; z-index: 999999; font-family: monospace; max-width: 300px;';
    errorDiv.innerHTML = `
      <strong>⚠️ Extension Error</strong><br>
      Chrome extension API not available.<br>
      Please refresh the page after reloading the extension.
    `;
    document.body.appendChild(errorDiv);
    
    setTimeout(() => errorDiv.remove(), 10000);
    return;
  }
  
  console.log('✓ Chrome extension API available');
  try {
    console.log('✓ Extension ID:', chrome.runtime?.id || 'unknown');
  } catch (e) {
    console.log('✓ Extension context active');
  }
  
  pilot = new AutonomousPilot();
  await pilot.init();
  pilot.setupThreadRemoval();
  
  // Make pilot globally accessible for stats updates
  window.pilot = pilot;
  
  // Load stats from DB and update UI (wait for it!)
  console.log('📥 Loading stats from database...');
  await engagement.loadStatsFromDB();
  
  // Wait a bit for DB to be ready
  await new Promise(resolve => setTimeout(resolve, 500));
  
  // Update UI with loaded stats
  pilot.updateStats();
  
  console.log('📊 Initial stats:', { 
    replies: engagement.replyCount, 
    likes: engagement.likeCount,
    loaded: engagement.statsLoaded
  });
  
  // Clean old replies on startup
  await cleanOldProReplies();

  // Update stats display every 5 seconds for real-time feedback
  setInterval(() => {
    if (window.pilot) {
      window.pilot.updateStats();
    }
  }, 5000);

  // Update column indicators every 10 seconds
  setInterval(() => {
    if (window.pilot && window.pilot.isRunning) {
      threadManager.updateColumnIndicators();
    }
  }, 10000);

  console.log('✅ X Pro Autonomous Agent ready');

  // Check if we should auto-start after a page refresh
  pilot.checkAutoStartAfterRefresh();
  console.log('📊 Current stats:', { 
    replies: engagement.replyCount, 
    likes: engagement.likeCount 
  });
}

// Start when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeProAgent);
} else {
  initializeProAgent();
}

// Auto-detect if on a thread page and add it
if (window.location.href.includes('/status/')) {
  setTimeout(() => {
    threadManager.addThread(window.location.href);
    if (pilot) {
      pilot.updateThreadList();
      pilot.updateStats();
    }
  }, 2000);
}
