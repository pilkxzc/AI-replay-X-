// X Pro Autonomous Agent - Full Automation for pro.x.com
// This script handles multi-threaded autonomous commenting and engagement on X Pro
// Version: 3.1.0 - Added IndexedDB storage, improved stats tracking, enhanced AI prompts

const PRO_NAMESPACE = 'x-pro-autonomous-agent';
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

async function cleanOldProReplies() {
  if (!proRepliesDB) await initProRepliesDB();
  const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
  
  return new Promise((resolve) => {
    const tx = proRepliesDB.transaction('replies', 'readwrite');
    const store = tx.objectStore('replies');
    const index = store.index('timestamp');
    const range = IDBKeyRange.upperBound(sevenDaysAgo);
    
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
        console.log(`🧹 Cleaned ${deleteCount} old replies (>7 days)`);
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

// ==================== ANTI-DETECTION CORE ====================
class AntiDetection {
  constructor() {
    this.mouseMovements = 0;
    this.scrolls = 0;
    this.clicks = 0;
    this.lastAction = Date.now();
    this.sessionStart = Date.now();
    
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
    const duration = this.humanDelay(2000, 0.5); // 1-3 seconds
    await this.wait(duration);
  }

  // Simulate mouse movements
  simulateMouseMove() {
    const event = new MouseEvent('mousemove', {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: Math.random() * window.innerWidth,
      clientY: Math.random() * window.innerHeight
    });
    document.dispatchEvent(event);
    this.mouseMovements++;
  }

  // Natural scrolling patterns
  async naturalScroll(distance, steps = 5) {
    const stepSize = distance / steps;
    for (let i = 0; i < steps; i++) {
      window.scrollBy(0, stepSize + (Math.random() * 50 - 25));
      await this.wait(this.humanDelay(150, 0.5));
      this.simulateMouseMove();
    }
    this.scrolls++;
  }

  // Random idle behaviors
  async idleBehavior() {
    const behaviors = [
      () => this.simulateMouseMove(),
      () => window.scrollBy(0, Math.random() * 100 - 50),
      () => this.thinkingPause(),
    ];
    
    const behavior = behaviors[Math.floor(Math.random() * behaviors.length)];
    await behavior();
  }

  // Initialize passive human behavior tracking
  initHumanBehavior() {
    // Track real user interactions
    document.addEventListener('mousemove', () => this.mouseMovements++);
    document.addEventListener('scroll', () => this.scrolls++);
    document.addEventListener('click', () => this.clicks++);

    // Periodic idle behavior
    setInterval(() => {
      if (Date.now() - this.lastAction > 30000) { // 30s idle
        this.idleBehavior();
      }
    }, 15000);
  }

  // Session timing randomization
  getSessionBreak() {
    const uptime = Date.now() - this.sessionStart;
    // Take break after 45-90 minutes
    if (uptime > this.humanDelay(2700000, 0.3)) {
      return this.humanDelay(300000, 0.5); // 2.5-7.5 min break
    }
    return 0;
  }

  // Fingerprint randomization helpers
  randomizeTypingSpeed() {
    return this.humanDelay(80, 0.6); // 30-130ms per char
  }

  // Mark action timestamp
  markAction() {
    this.lastAction = Date.now();
  }

  wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Activity pattern: variable engagement times
  getEngagementTiming() {
    const hour = new Date().getHours();
    // Less active 2-6am, more active 9-11am, 2-4pm, 7-10pm
    const activityMultiplier = 
      (hour >= 2 && hour < 6) ? 2.5 :
      (hour >= 9 && hour < 11) ? 0.7 :
      (hour >= 14 && hour < 16) ? 0.8 :
      (hour >= 19 && hour < 22) ? 0.75 : 1.0;
    
    return activityMultiplier;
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
  // X Pro Decks має унікальну структуру з кількома колонками
  detectColumns() {
    const columns = new Set();
    
    // X PRO DECKS SPECIFIC: Шукаємо колонки по структурі decks
    // Decks URL pattern: /i/decks/XXXXXXX
    const isDecks = window.location.pathname.includes('/decks/');
    
    if (isDecks) {
      console.log('🎯 Detected X Pro Decks mode');
      
      // Метод 1: Шукаємо section з role="region" (колонки decks)
      document.querySelectorAll('section[role="region"]').forEach(section => {
        columns.add(section);
      });
      
      // Метод 2: Шукаємо div з aria-label що містить "Column" або "Timeline"
      document.querySelectorAll('[aria-label*="Column"], [aria-label*="Timeline"], [aria-label*="column"]').forEach(el => {
        columns.add(el);
      });
      
      // Метод 3: Шукаємо scrollable контейнери в decks
      document.querySelectorAll('div[style*="overflow"], div[class*="column"], div[class*="Column"]').forEach(div => {
        if (div.querySelector('article[data-testid="tweet"]')) {
          columns.add(div);
        }
      });
    }
    
    // Метод 4: Універсальний - шукаємо будь-які scrollable контейнери з твітами
    document.querySelectorAll('div').forEach(div => {
      const style = window.getComputedStyle(div);
      const hasOverflow = style.overflowY === 'auto' || style.overflowY === 'scroll' || 
                          style.overflow === 'auto' || style.overflow === 'scroll';
      const hasTweets = div.querySelector('article[data-testid="tweet"]');
      const isLargeEnough = div.offsetHeight > 100 && div.offsetWidth > 150;
      
      if (hasOverflow && hasTweets && isLargeEnough) {
        columns.add(div);
      }
    });
    
    // Метод 5: Знаходимо найближчий scrollable батьківський елемент для кожного твіта
    document.querySelectorAll('article[data-testid="tweet"]').forEach(tweet => {
      let parent = tweet.parentElement;
      let depth = 0;
      while (parent && parent !== document.body && depth < 20) {
        const style = window.getComputedStyle(parent);
        const hasOverflow = style.overflowY === 'auto' || style.overflowY === 'scroll';
        const isScrollable = parent.scrollHeight > parent.clientHeight;
        
        if (hasOverflow || isScrollable) {
          columns.add(parent);
          break; // Знайшли найближчий scrollable - зупиняємось
        }
        parent = parent.parentElement;
        depth++;
      }
    });
    
    this.activeColumns = Array.from(columns);
    console.log(`🔍 Detected ${this.activeColumns.length} scrollable columns/decks`);
    
    // Логуємо деталі колонок
    this.activeColumns.forEach((col, i) => {
      const tweets = col.querySelectorAll('article[data-testid="tweet"]').length;
      const label = col.getAttribute('aria-label') || col.className?.substring(0, 30) || 'unknown';
      console.log(`  Column ${i + 1}: ${tweets} tweets, label: ${label}`);
    });
    
    return this.activeColumns;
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

    return { text, author, tweetId, element: tweetElement, isReply, isReplyToMe, mentionsMe, isAlreadyLiked, isVerified };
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
      
      // Wrap chrome.runtime.sendMessage in Promise for better error handling
      const response = await new Promise((resolve, reject) => {
        const timeoutId = setTimeout(() => {
          reject(new Error('Request timeout - background script not responding'));
        }, 10000); // 10 second timeout
        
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
    await antiDetect.wait(500);
    
    // Клікаємо на кнопку reply
    console.log('🖱️ Clicking reply button...');
    await antiDetect.thinkingPause();
    
    // Пробуємо різні способи кліку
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
    
    // Wait for auto-send (3 seconds like in content.js)
    console.log('⏳ Waiting 3 seconds before sending...');
    await antiDetect.wait(3000);
    
    // Find send button (same strategy as content.js)
    const sendBtn = this.findSendButton();
    
    if (sendBtn) {
      console.log('🚀 Clicking send button:', sendBtn);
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

    console.warn('⚠️ Send button not found');
    this.closeModal();
    await antiDetect.wait(1000);
    return false;
  }

  // Insert text into editor (exact copy from content.js)
  insertTextIntoEditor(editorElement, text) {
    console.log('🔧 Inserting text into editor:', editorElement);
    
    if (!editorElement) {
      console.error('❌ Editor element is null');
      return;
    }
    
    editorElement.focus();
    editorElement.click();

    // Clear existing content
    document.execCommand('selectAll', false, null);
    document.execCommand('delete', false, null);

    // Try clipboard paste first (most reliable)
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
      const currentText = editorElement.innerText || editorElement.textContent || '';
      
      if (!currentText || currentText.trim() === '') {
        console.log('🔧 Paste failed, trying execCommand...');
        
        editorElement.focus();
        document.execCommand('insertText', false, text);
        
        setTimeout(() => {
          const secondAttempt = editorElement.innerText || editorElement.textContent || '';
          
          if (!secondAttempt || secondAttempt.trim() === '') {
            console.log('🔧 execCommand failed, trying direct manipulation...');
            
            editorElement.innerText = text;
            
            // Dispatch all necessary events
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
          
          // Final events to ensure X.com detects the text
          const finalEvents = [
            new Event('input', { bubbles: true }),
            new Event('change', { bubbles: true }),
            new Event('blur', { bubbles: true })
          ];
          
          finalEvents.forEach(event => {
            editorElement.dispatchEvent(event);
          });
          
          // Focus cycling to trigger React state update
          setTimeout(() => {
            document.body.focus();
            setTimeout(() => {
              editorElement.focus();
              console.log('✅ Text insertion completed');
            }, 50);
          }, 100);
        }, 200);
      } else {
        console.log('✅ Paste successful');
      }
    }, 300);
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

  // Like tweet
  async likeTweet(tweetElement) {
    const likeBtn = tweetElement.querySelector('[data-testid="like"]');
    if (likeBtn && !likeBtn.querySelector('[data-testid="unlike"]')) {
      await antiDetect.wait(antiDetect.humanDelay(500, 0.4));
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

  // Load settings
  async loadSettings() {
    return new Promise((resolve, reject) => {
      try {
        // Safely access chrome.storage with proper context binding
        const storageApi = chrome?.storage?.sync;
        if (!storageApi || typeof storageApi.get !== 'function') {
          console.error('❌ chrome.storage.sync.get not available');
          reject(new Error('Chrome storage API not available'));
          return;
        }
        
        // Use bind to preserve context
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
          'verifiedOnly'
        ], (settings) => {
          if (chrome.runtime.lastError) {
            console.error('❌ Storage error:', chrome.runtime.lastError);
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          
          // Defaults
          this.settings = settings;
          this.settings.proMinDelay = this.settings.proMinDelay || 15;
          this.settings.proMaxDelay = this.settings.proMaxDelay || 45;
          this.settings.proReplyProbability = this.settings.proReplyProbability || 40;
          this.settings.proLikeProbability = this.settings.proLikeProbability || 60;
          this.settings.proMaxReplies = this.settings.proMaxReplies || 0;
          this.settings.proLanguage = this.settings.proLanguage || 'en';
          this.settings.proSmartScroll = this.settings.proSmartScroll !== false;
          this.settings.proSessionBreaks = this.settings.proSessionBreaks !== false;
          this.settings.proReplyToMentions = this.settings.proReplyToMentions !== false;
          this.settings.proOnlyNewTweets = this.settings.proOnlyNewTweets || false;
          this.settings.proMaxTweetAge = this.settings.proMaxTweetAge || 60; // minutes
          this.settings.skipReplies = this.settings.skipReplies !== false; // default: skip replies
          this.settings.verifiedOnly = this.settings.verifiedOnly || false;
          
          // Логуємо завантажені налаштування
          console.log('📊 Loaded X Pro settings:');
          console.log(`  • proMinDelay: ${this.settings.proMinDelay}s`);
          console.log(`  • proMaxDelay: ${this.settings.proMaxDelay}s`);
          console.log(`  • proReplyProbability: ${this.settings.proReplyProbability}%`);
          console.log(`  • proLikeProbability: ${this.settings.proLikeProbability}%`);
          console.log(`  • proLanguage: ${this.settings.proLanguage}`);
          console.log(`  • skipReplies: ${this.settings.skipReplies}`);
          console.log(`  • verifiedOnly: ${this.settings.verifiedOnly}`);
          
          resolve();
        });
      } catch (error) {
        console.error('❌ Error in loadSettings:', error);
        reject(error);
      }
    });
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
    console.log('🛑 X Pro Autopilot stopped');
  }

  // Main autonomous loop - X Pro: АГРЕСИВНИЙ РЕЖИМ - постійно вверх, всі твіти
  async mainLoop() {
    // Initial column detection and scroll to top
    threadManager.detectColumns();
    await threadManager.scrollAllColumnsToTop();
    
    let iterationCount = 0;
    let tweetsProcessedThisSession = 0;
    let lastPhantomAction = Date.now();
    const phantomInterval = 45000 + Math.random() * 60000; // 45-105 сек між фантомними діями
    
    while (this.isRunning) {
      try {
        iterationCount++;
        
        // 👻 ФАНТОМНІ ДІЇ - час від часу для імітації людини
        const timeSincePhantom = Date.now() - lastPhantomAction;
        if (timeSincePhantom > phantomInterval) {
          this.updateStatus('👻 PHANTOM ACTION...');
          const action = await threadManager.performPhantomAction();
          lastPhantomAction = Date.now();
          await antiDetect.wait(antiDetect.humanDelay(1500, 0.3));
        }
        
        // КОЖНУ ітерацію скролимо ВСІ колонки вверх - нові пости завжди зверху!
        this.updateStatus('⬆️ SCROLL TO TOP...');
        await threadManager.scrollAllColumnsToTop();
        
        // Перевиявляємо колонки кожні 3 ітерації
        if (iterationCount % 3 === 0) {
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
        
        // Variable delay between iterations (shorter for more activity)
        const baseDelay = (this.settings.proMinDelay + Math.random() * 
                          (this.settings.proMaxDelay - this.settings.proMinDelay)) * 1000;
        const adjustedDelay = Math.max(baseDelay * timingMultiplier * 0.5, 2000); // Мінімум 2 сек
        
        this.updateStatus(`⏳ WAITING... (${threadManager.activeColumns.length} cols, ${tweetsProcessedThisSession} processed)`);
        await antiDetect.wait(adjustedDelay);

        this.updateStats();

      } catch (error) {
        console.error('❌ Autopilot error:', error);
        this.updateStatus('⚠️ ERROR - RECOVERING...');
        await antiDetect.wait(5000);
      }
    }
  }

  // Process ONE tweet at a time - щоб уникнути багів при паралельній обробці
  async processAllTweetsOnPage() {
    const tweets = engagement.findVisibleTweets();
    
    if (tweets.length === 0) {
      this.updateStatus('👀 NO TWEETS FOUND');
      return 0;
    }

    this.updateStatus(`🔍 FOUND ${tweets.length} TWEETS - PROCESSING ONE AT A TIME`);
    
    let processedCount = 0;
    
    // ВАЖЛИВО: Обробляємо ТІЛЬКИ 1 твіт за ітерацію щоб уникнути багів
    for (const tweet of tweets) {
      if (!this.isRunning) break;
      if (processedCount >= 1) break; // ТІЛЬКИ 1 ТВІТ!

      const data = engagement.extractTweetData(tweet);
      
      // Базова перевірка ID
      if (!data.tweetId) {
        continue;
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
      
      // ПЕРЕВІРКА ЧОРНОГО СПИСКУ: чи користувач нас заблокував
      if (data.author && await isUserBlocked(data.author)) {
        console.log(`🚫 BLOCKED USER @${data.author} - skipping entirely`);
        this.updateStatus(`🚫 SKIP BLOCKED: @${data.author}`);
        threadManager.markProcessed(data.tweetId);
        continue;
      }
      
      // Check if skipReplies is enabled and this is a reply
      if (this.settings.skipReplies && data.isReply) {
        console.log(`⏭️ Skipping reply tweet from @${data.author}`);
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
      
      console.log(`✅ Tweet @${data.author} NOT liked yet - will process`);
      
      // Check if verifiedOnly is enabled and author is not verified
      if (this.settings.verifiedOnly && !data.isVerified) {
        console.log(`✅ Skipping non-verified user @${data.author}`);
        threadManager.markProcessed(data.tweetId);
        continue;
      }
      
      // Mark as processed immediately
      threadManager.markProcessed(data.tweetId);
      processedCount++;

      // ADD VISUAL INDICATOR
      tweet.classList.add('pro-processing');

      // ЗАВЖДИ намагаємось відповісти (висока ймовірність)
      const shouldReply = Math.random() * 100 < this.settings.proReplyProbability;
      const shouldLike = Math.random() * 100 < this.settings.proLikeProbability;

      // Like
      if (shouldLike) {
        this.updateStatus(`❤️ LIKING @${data.author}...`);
        await engagement.likeTweet(tweet);
        this.updateStats();
        await antiDetect.wait(antiDetect.humanDelay(500, 0.3));
      }

      // Reply
      if (shouldReply) {
        const limit = this.settings.proMaxReplies;
        if (limit === 0 || engagement.replyCount < limit) {
          this.updateStatus(`💬 REPLYING TO @${data.author}...`);
          
          const reply = await engagement.generateReply(
            data.text,
            data.author,
            this.settings.proLanguage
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
              this.updateStatus(`✅ REPLIED TO @${data.author}`);
              this.updateStats();
              await antiDetect.wait(antiDetect.humanDelay(1500, 0.4));
            }
          }
        }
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
  
  console.log('✅ X Pro Autonomous Agent ready');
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
