# 🤖 X Pro Autonomous Mode - Документація

## 📋 Огляд

X Pro Autonomous Mode - це розширення базового функціоналу плагіна для **повністю автономної роботи на pro.x.com**. Режим створений для масштабної автоматизації активності з максимальним захистом від детекції.

---

## 🎯 Основні можливості

### 🚀 Повна автономність
- ✅ **Багатопотокова робота** - автоматичне перемикання між threads
- ✅ **Автоматичне гортання** - природна навігація по сторінці
- ✅ **Розумне реагування** - ймовірнісні відповіді та лайки
- ✅ **Нескінченний режим** - працює доки не зупините
- ✅ **Керування через панель** - drag & drop інтерфейс

### 🛡️ Anti-Detection System

#### 1. **Human-like Typing**
```javascript
// Імітує людське введення:
- Змінна швидкість друку (30-130ms на символ)
- Випадкові помилки та виправлення (5% ймовірність)
- Паузи на розділових знаках
- Природні затримки між словами
```

#### 2. **Behavioral Patterns**
- 📊 **Змінна активність за часом доби**
  - 2-6 ранку: мінімальна активність (×2.5 затримка)
  - 9-11 ранку: пікова активність (×0.7)
  - 14-16 дня: активний період (×0.8)
  - 19-22 вечора: висока активність (×0.75)

#### 3. **Session Management**
- ⏰ **Автоматичні перерви**: 2.5-7.5 хвилин кожні 45-90 хвилин
- 🔄 **Перемикання threads**: випадкова ротація між цільовими листами
- 📜 **Природне прокручування**: 3-5 кроків з мікро-коливаннями

#### 4. **Mouse & Interaction Simulation**
- 🖱️ Симуляція рухів миші
- 👁️ Випадкові "читання" пауз (1-3 секунди)
- 🎲 Імітація бездіяльності між діями

---

## 📦 Встановлення та налаштування

### 1. Оновлення плагіна

Після додавання Pro функціоналу:

```bash
# Перезавантажте розширення в Chrome
chrome://extensions/ -> Reload
```

### 2. Налаштування в Popup

Відкрийте налаштування плагіна і перейдіть до секції **🤖 X Pro Autonomous Mode**:

#### Основні параметри:
- **Enable Pro Autonomous Mode** - увімкнути Pro режим
- **Min/Max Delay** - інтервали між діями (рекомендовано 15-45 сек)
- **Reply Probability** - ймовірність відповіді на tweet (0-100%)
- **Like Probability** - ймовірність лайку (0-100%)
- **Max Replies** - ліміт відповідей за сесію (0 = безліміт)
- **Language** - мова AI відповідей

#### Додаткові опції:
- ✅ **Smart Scrolling** - розумне гортання з природними патернами
- ✅ **Session Breaks** - автоматичні перерви для імітації людини

---

## 🎮 Використання

### Спосіб 1: Автоматичне додавання поточного thread

1. Відкрийте будь-який thread на `pro.x.com/something/status/12345...`
2. Плагін **автоматично визначить і додасть** його до списку цільових threads
3. Відкриється панель управління в правому нижньому куті

### Спосіб 2: Ручне додавання threads

1. Відкрийте `pro.x.com`
2. Знайдіть панель **🤖 X Pro Autopilot** (drag & drop)
3. Вставте URL thread в поле вводу:
   ```
   https://pro.x.com/user/status/1234567890
   ```
4. Натисніть **+ Add**
5. Повторіть для інших threads

### Запуск автопілота

1. Переконайтесь що додано хоча б 1 thread
2. Натисніть **START AUTO**
3. Спостерігайте за статистикою:
   - 💬 Кількість відповідей
   - ❤️ Кількість лайків
   - 📍 Кількість активних threads

### Зупинка

- Натисніть **STOP** в панелі
- Або закрийте вкладку

---

## ⚙️ Рекомендовані налаштування

### 🛡️ Безпечний режим (мінімальна детекція)
```
Min Delay: 20 сек
Max Delay: 60 сек
Reply Probability: 30%
Like Probability: 50%
Max Replies: 50 на сесію
Smart Scrolling: ✅ ON
Session Breaks: ✅ ON
```

### ⚡ Агресивний режим (максимальна продуктивність)
```
Min Delay: 10 сек
Max Delay: 30 сек
Reply Probability: 60%
Like Probability: 80%
Max Replies: 0 (безліміт)
Smart Scrolling: ✅ ON
Session Breaks: ✅ ON
```

### 🎯 Вибірковий режим (якість > кількість)
```
Min Delay: 30 сек
Max Delay: 90 сек
Reply Probability: 20%
Like Probability: 40%
Max Replies: 20 на сесію
Smart Scrolling: ✅ ON
Session Breaks: ✅ ON
```

---

## 🔍 Моніторинг роботи

### Статуси панелі:
- `READY` - готовий до запуску
- `🚀 STARTING...` - ініціалізація
- `🔍 FOUND X TWEETS` - знайдено твіти для обробки
- `💬 GENERATING REPLY...` - генерація відповіді
- `⌨️ POSTING REPLY...` - публікація відповіді
- `❤️ LIKING...` - лайк твіту
- `📜 SCROLLING...` - прокручування сторінки
- `🔀 SWITCHING THREAD...` - перемикання на інший thread
- `☕ SESSION BREAK` - перерва в сесії
- `⏸️ STOPPED` - зупинено

### Console Logs:
Відкрийте Developer Console (F12) для детального логування:
```javascript
🎯 Added thread: https://pro.x.com/...
📍 Navigating to thread: ...
💬 Posting reply: Hey! Nice point...
✅ Reply sent successfully
❤️ Liked tweet
📊 @username reputation: { ethos: 1500, wallchain: 250 }
```

---

## 🚨 Важливі нюанси

### ⚠️ Безпека

1. **Не запускайте на своєму основному акаунті** без тестування
2. **Починайте з консервативних налаштувань**
3. **Моніторте активність** перші кілька годин
4. **Використовуйте VPN/проксі** для додаткової анонімності

### 🔧 Технічні обмеження

- ❌ Не працює на звичайному `x.com` (тільки `pro.x.com`)
- ⏱️ Мінімальна затримка між діями - 5 секунд
- 🔄 Перезапуск потрібен при оновленні плагіна
- 💾 Історія відповідей зберігається локально (IndexedDB)

### 🎯 Оптимізація роботи

1. **Додавайте 3-5 активних threads** для ротації
2. **Використовуйте Reputation Filters** для якісної аудиторії
3. **Налаштуйте свій Username** щоб не коментувати власні твіти
4. **Увімкніть Session Breaks** для довгих сесій (6+ годин)

---

## 🛠️ Troubleshooting

### Проблема: Плагін не відповідає на твіти

**Рішення:**
1. Перевірте що Ollama запущено: `ollama serve`
2. Відкрийте popup і натисніть "Check Ollama"
3. Переконайтесь що модель завантажена: `ollama pull qwen2.5:0.5b`

### Проблема: Не знаходить кнопку "Reply"

**Рішення:**
1. Перезавантажте сторінку `pro.x.com`
2. Перезавантажте розширення в `chrome://extensions/`
3. Очистіть кеш браузера

### Проблема: Панель не відображається

**Рішення:**
1. Перевірте що ви на `pro.x.com` (не на звичайному `x.com`)
2. Перезавантажте сторінку
3. Перевірте Console на помилки (F12)

### Проблема: Дублікати відповідей

**Рішення:**
1. Плагін автоматично відстежує вже оброблені твіти
2. Якщо проблема залишається - очистіть IndexedDB:
   ```javascript
   // В Console (F12):
   indexedDB.deleteDatabase('GeminiRepliedTweets')
   ```

---

## 📊 Архітектура Pro Mode

### Компоненти системи:

```
pro-content.js
├── AntiDetection
│   ├── humanDelay()
│   ├── thinkingPause()
│   ├── naturalScroll()
│   ├── simulateMouseMove()
│   └── getEngagementTiming()
├── ThreadManager
│   ├── addThread()
│   ├── navigateToThread()
│   ├── markProcessed()
│   └── getStats()
├── EngagementEngine
│   ├── findVisibleTweets()
│   ├── generateReply()
│   ├── postReply()
│   ├── humanTypeText()
│   └── likeTweet()
└── AutonomousPilot
    ├── mainLoop()
    ├── processCurrentPage()
    ├── createControlPanel()
    └── updateStats()
```

---

## 🎨 Кастомізація

### Додавання власних behavioral patterns:

Відредагуйте `pro-content.js`:

```javascript
// Ваш custom timing pattern
getEngagementTiming() {
  const hour = new Date().getHours();
  // Ваша логіка...
  return customMultiplier;
}
```

### Зміна typing simulation:

```javascript
randomizeTypingSpeed() {
  return this.humanDelay(50, 0.8); // швидше друкування
}
```

---

## 📈 Metrics та аналітика

Плагін відстежує:
- ✅ Кількість згенерованих відповідей
- ✅ Кількість лайків
- ✅ Активні threads
- ✅ Успішність постингу
- ✅ Час роботи сесії

Майбутні оновлення:
- 📊 Детальна статистика в popup
- 💾 Експорт даних
- 📉 Графіки активності

---

## 🔮 Roadmap

- [ ] Підтримка Retweets
- [ ] Bookmarks автоматизація
- [ ] Follow/Unfollow логіка
- [ ] Інтеграція з GPT-4/Claude
- [ ] Multi-account mode
- [ ] Webhook notifications
- [ ] Dashboard з аналітикою

---

## 💡 Best Practices

1. **Тестуйте на тестовому акаунті** перед production
2. **Починайте з малих значень** Reply/Like Probability
3. **Використовуйте Session Breaks** для довгих сесій
4. **Моніторте Console** на помилки
5. **Оновлюйте плагін** регулярно для нових захистів
6. **Не abuse** - дотримуйтесь розумних лімітів

---

## 🤝 Support

Для питань та багів:
- GitHub Issues
- Telegram: @your_support_bot
- Email: support@example.com

---

## ⚖️ Disclaimer

Цей плагін створений для **освітніх цілей**. Використовуйте на свій ризик. Автори не несуть відповідальності за бани, блокування або інші наслідки використання автоматизації на платформі X.

**Дотримуйтесь Terms of Service X/Twitter.**

---

## 📝 Changelog

### v3.0.0 - X Pro Autonomous Mode
- ✨ Повна автономна робота на pro.x.com
- 🛡️ Anti-detection система
- 🤖 Багатопотокове управління threads
- ⏱️ Session breaks та activity patterns
- 🎮 Drag & drop control panel

### v2.2.1 - Current Stable
- ✅ Базовий автопілот для x.com
- ✅ Reputation filters
- ✅ Ollama AI integration

---

**🚀 Готово! Запускайте Pro режим та насолоджуйтесь автоматизацією!**
