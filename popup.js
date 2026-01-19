document.addEventListener('DOMContentLoaded', () => {
  // Elements
  const ollamaUrlInput = document.getElementById('ollamaUrl');
  const ollamaModelInput = document.getElementById('ollamaModel');
  const ollamaVisionModelInput = document.getElementById('ollamaVisionModel');
  const customPromptInput = document.getElementById('customPrompt');
  const languageInput = document.getElementById('language');
  const autoSendInput = document.getElementById('autoSend');
  const autoLikeInput = document.getElementById('autoLike');
  const verifiedOnlyInput = document.getElementById('verifiedOnly');
  const skipRepliesInput = document.getElementById('skipReplies');
  const minDelayInput = document.getElementById('minDelay');
  const maxDelayInput = document.getElementById('maxDelay');
  const likeProbabilityInput = document.getElementById('likeProbability');
  const maxCommentsInput = document.getElementById('maxComments');
  const myUsernameInput = document.getElementById('myUsername');
  const blacklistUsersInput = document.getElementById('blacklistUsers');
  const blacklistWordsInput = document.getElementById('blacklistWords');
  const saveBtn = document.getElementById('saveBtn');
  const checkOllamaBtn = document.getElementById('checkOllamaBtn');
  const ollamaStatusEl = document.getElementById('ollamaStatus');
  const ollamaInfoEl = document.getElementById('ollamaInfo');

  // Pro Mode Elements
  const proAutoModeInput = document.getElementById('proAutoMode');
  const proMinDelayInput = document.getElementById('proMinDelay');
  const proMaxDelayInput = document.getElementById('proMaxDelay');
  const proReplyProbabilityInput = document.getElementById('proReplyProbability');
  const proLikeProbabilityInput = document.getElementById('proLikeProbability');
  const proMaxRepliesInput = document.getElementById('proMaxReplies');
  const proLanguageInput = document.getElementById('proLanguage');
  const proSmartScrollInput = document.getElementById('proSmartScroll');
  const proSessionBreaksInput = document.getElementById('proSessionBreaks');
  const proReplyToMentionsInput = document.getElementById('proReplyToMentions');
  const proOnlyNewTweetsInput = document.getElementById('proOnlyNewTweets');
  const proMaxTweetAgeInput = document.getElementById('proMaxTweetAge');

  // Reputation filter elements
  const enableEthosFilter = document.getElementById('enableEthosFilter');
  const minEthosScore = document.getElementById('minEthosScore');
  const maxEthosScore = document.getElementById('maxEthosScore');
  const enableWallchainFilter = document.getElementById('enableWallchainFilter');
  const minWallchainScore = document.getElementById('minWallchainScore');
  const maxWallchainScore = document.getElementById('maxWallchainScore');
  const enableKaitoFilter = document.getElementById('enableKaitoFilter');
  const minKaitoYaps = document.getElementById('minKaitoYaps');
  const maxKaitoYaps = document.getElementById('maxKaitoYaps');
  const enableMoniFilter = document.getElementById('enableMoniFilter');
  const minMoniScore = document.getElementById('minMoniScore');
  const maxMoniScore = document.getElementById('maxMoniScore');
  const reputationLogicInput = document.getElementById('reputationLogic');
  const reputationMissingPolicyInput = document.getElementById('reputationMissingPolicy');

  // Check if required elements exist
  if (!ollamaUrlInput || !ollamaModelInput || !saveBtn) {
    console.error('Required popup elements not found!');
    return;
  }

  // Розширені пресети
  const presets = {
    trust: {
      name: '🛡️ Тільки перевірені',
      ollamaModel: 'qwen2.5:0.5b',
      language: 'uk',
      autoSend: false,
      autoLike: true,
      verifiedOnly: true,
      skipReplies: true,
      minDelay: 12,
      maxDelay: 25,
      likeProbability: 35,
      maxComments: 15,
      enableEthosFilter: true,
      minEthosScore: 1800,
      maxEthosScore: 2800,
      enableWallchainFilter: true,
      minWallchainScore: 200,
      maxWallchainScore: 1000,
      enableKaitoFilter: true,
      minKaitoYaps: 150,
      maxKaitoYaps: 0,
      enableMoniFilter: true,
      minMoniScore: 400,
      maxMoniScore: 0,
      reputationLogic: 'all',
      reputationMissingPolicy: 'skip'
    },
    builder: {
      name: '🏗️ Білдери',
      ollamaModel: 'qwen2.5:0.5b',
      language: 'en',
      autoSend: true,
      autoLike: true,
      verifiedOnly: false,
      skipReplies: true,
      minDelay: 8,
      maxDelay: 18,
      likeProbability: 60,
      maxComments: 30,
      enableEthosFilter: true,
      minEthosScore: 1500,
      maxEthosScore: 2800,
      enableWallchainFilter: true,
      minWallchainScore: 120,
      maxWallchainScore: 1000,
      enableKaitoFilter: true,
      minKaitoYaps: 80,
      maxKaitoYaps: 0,
      enableMoniFilter: false,
      minMoniScore: 200,
      maxMoniScore: 0,
      reputationLogic: 'any',
      reputationMissingPolicy: 'allow'
    },
    influencer: {
      name: '💎 Інфлюенсери',
      ollamaModel: 'llama3.2',
      language: 'en',
      autoSend: true,
      autoLike: true,
      verifiedOnly: true,
      skipReplies: true,
      minDelay: 15,
      maxDelay: 30,
      likeProbability: 80,
      maxComments: 10,
      enableEthosFilter: true,
      minEthosScore: 2000,
      maxEthosScore: 2800,
      enableWallchainFilter: true,
      minWallchainScore: 300,
      maxWallchainScore: 1000,
      enableKaitoFilter: true,
      minKaitoYaps: 200,
      maxKaitoYaps: 0,
      enableMoniFilter: true,
      minMoniScore: 500,
      maxMoniScore: 0,
      reputationLogic: 'all',
      reputationMissingPolicy: 'skip'
    },
    active: {
      name: '⚡ Активні',
      ollamaModel: 'qwen2.5:0.5b',
      language: 'uk',
      autoSend: true,
      autoLike: true,
      verifiedOnly: false,
      skipReplies: false,
      minDelay: 5,
      maxDelay: 12,
      likeProbability: 55,
      maxComments: 50,
      enableEthosFilter: true,
      minEthosScore: 1300,
      maxEthosScore: 2800,
      enableWallchainFilter: false,
      minWallchainScore: 80,
      maxWallchainScore: 1000,
      enableKaitoFilter: true,
      minKaitoYaps: 100,
      maxKaitoYaps: 0,
      enableMoniFilter: false,
      minMoniScore: 150,
      maxMoniScore: 0,
      reputationLogic: 'any',
      reputationMissingPolicy: 'allow'
    },
    fast: {
      name: '🚀 Швидкий',
      ollamaModel: 'qwen2.5:0.5b',
      language: 'en',
      autoSend: true,
      autoLike: true,
      verifiedOnly: false,
      skipReplies: false,
      minDelay: 3,
      maxDelay: 8,
      likeProbability: 50,
      maxComments: 80,
      enableEthosFilter: true,
      minEthosScore: 1200,
      maxEthosScore: 2800,
      enableWallchainFilter: false,
      minWallchainScore: 50,
      maxWallchainScore: 1000,
      enableKaitoFilter: false,
      minKaitoYaps: 0,
      maxKaitoYaps: 0,
      enableMoniFilter: false,
      minMoniScore: 0,
      maxMoniScore: 0,
      reputationLogic: 'any',
      reputationMissingPolicy: 'allow'
    },
    balanced: {
      name: '⚖️ Збалансований',
      ollamaModel: 'llama3.2',
      language: 'uk',
      autoSend: true,
      autoLike: true,
      verifiedOnly: false,
      skipReplies: true,
      minDelay: 7,
      maxDelay: 15,
      likeProbability: 50,
      maxComments: 40,
      enableEthosFilter: true,
      minEthosScore: 1400,
      maxEthosScore: 2800,
      enableWallchainFilter: true,
      minWallchainScore: 100,
      maxWallchainScore: 1000,
      enableKaitoFilter: false,
      minKaitoYaps: 50,
      maxKaitoYaps: 0,
      enableMoniFilter: false,
      minMoniScore: 200,
      maxMoniScore: 0,
      reputationLogic: 'any',
      reputationMissingPolicy: 'allow'
    },
    open: {
      name: '🌐 Відкритий',
      ollamaModel: 'llama3.2',
      language: 'en',
      autoSend: false,
      autoLike: true,
      verifiedOnly: false,
      skipReplies: false,
      minDelay: 4,
      maxDelay: 10,
      likeProbability: 40,
      maxComments: 0,
      enableEthosFilter: false,
      minEthosScore: 0,
      maxEthosScore: 0,
      enableWallchainFilter: false,
      minWallchainScore: 0,
      maxWallchainScore: 0,
      enableKaitoFilter: false,
      minKaitoYaps: 0,
      maxKaitoYaps: 0,
      enableMoniFilter: false,
      minMoniScore: 0,
      maxMoniScore: 0,
      reputationLogic: 'any',
      reputationMissingPolicy: 'allow'
    }
  };

  // Toggle reputation filter UI
  function setupRepFilterToggle(checkbox, filterId) {
    if (!checkbox) return;
    const filter = document.getElementById(filterId);
    if (!filter) return;
    
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) {
        filter.classList.add('active');
      } else {
        filter.classList.remove('active');
      }
    });
    // Initial state
    if (checkbox.checked) {
      filter.classList.add('active');
    }
  }

  setupRepFilterToggle(enableEthosFilter, 'ethosFilter');
  setupRepFilterToggle(enableWallchainFilter, 'wallchainFilter');
  setupRepFilterToggle(enableKaitoFilter, 'kaitoFilter');
  setupRepFilterToggle(enableMoniFilter, 'moniFilter');

  // Preset buttons
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const presetName = btn.dataset.preset;
      const preset = presets[presetName];
      if (!preset) return;

      // Apply preset (with null checks)
      if (ollamaModelInput) ollamaModelInput.value = preset.ollamaModel;
      if (languageInput) languageInput.value = preset.language;
      if (autoSendInput) autoSendInput.checked = preset.autoSend;
      if (autoLikeInput) autoLikeInput.checked = preset.autoLike;
      if (verifiedOnlyInput) verifiedOnlyInput.checked = preset.verifiedOnly;
      if (skipRepliesInput) skipRepliesInput.checked = preset.skipReplies;
      if (minDelayInput) minDelayInput.value = preset.minDelay;
      if (maxDelayInput) maxDelayInput.value = preset.maxDelay;
      if (likeProbabilityInput) likeProbabilityInput.value = preset.likeProbability;
      if (maxCommentsInput) maxCommentsInput.value = preset.maxComments;

      // Reputation filters
      if (enableEthosFilter) enableEthosFilter.checked = preset.enableEthosFilter;
      if (minEthosScore) minEthosScore.value = preset.minEthosScore;
      if (maxEthosScore) maxEthosScore.value = preset.maxEthosScore;
      if (enableWallchainFilter) enableWallchainFilter.checked = preset.enableWallchainFilter;
      if (minWallchainScore) minWallchainScore.value = preset.minWallchainScore;
      if (maxWallchainScore) maxWallchainScore.value = preset.maxWallchainScore;
      if (enableKaitoFilter) enableKaitoFilter.checked = preset.enableKaitoFilter;
      if (minKaitoYaps) minKaitoYaps.value = preset.minKaitoYaps;
      if (maxKaitoYaps) maxKaitoYaps.value = preset.maxKaitoYaps;
      if (enableMoniFilter) enableMoniFilter.checked = preset.enableMoniFilter;
      if (minMoniScore) minMoniScore.value = preset.minMoniScore;
      if (maxMoniScore) maxMoniScore.value = preset.maxMoniScore;
      if (reputationLogicInput) reputationLogicInput.value = preset.reputationLogic;
      if (reputationMissingPolicyInput) reputationMissingPolicyInput.value = preset.reputationMissingPolicy;

      // Update UI
      [enableEthosFilter, enableWallchainFilter, enableKaitoFilter, enableMoniFilter].forEach(cb => {
        if (cb) cb.dispatchEvent(new Event('change'));
      });

      // Visual feedback
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Load saved settings
  chrome.storage.sync.get([
    'ollamaUrl', 'ollamaModel', 'ollamaVisionModel', 'geminiLanguage', 'autoSend', 'autoLike',
    'verifiedOnly', 'skipReplies', 'minDelay', 'maxDelay', 'likeProbability',
    'maxComments', 'myUsername', 'customPrompt', 'blacklistUsers', 'blacklistWords',
    'enableEthosFilter', 'minEthosScore', 'maxEthosScore',
    'enableWallchainFilter', 'minWallchainScore', 'maxWallchainScore',
    'enableKaitoFilter', 'minKaitoYaps', 'maxKaitoYaps',
    'enableMoniFilter', 'minMoniScore', 'maxMoniScore',
    'reputationLogic', 'reputationMissingPolicy',
    // Pro Mode settings
    'proAutoMode', 'proMinDelay', 'proMaxDelay', 'proReplyProbability',
    'proLikeProbability', 'proMaxReplies', 'proLanguage', 'proSmartScroll',
    'proSessionBreaks', 'proReplyToMentions', 'proOnlyNewTweets', 'proMaxTweetAge'
  ], (data) => {
    if (data.ollamaUrl && ollamaUrlInput) ollamaUrlInput.value = data.ollamaUrl;
    if (data.ollamaModel && ollamaModelInput) ollamaModelInput.value = data.ollamaModel;
    if (data.ollamaVisionModel && ollamaVisionModelInput) ollamaVisionModelInput.value = data.ollamaVisionModel;
    if (data.geminiLanguage && languageInput) languageInput.value = data.geminiLanguage;
    if (data.customPrompt && customPromptInput) customPromptInput.value = data.customPrompt;
    if (data.autoSend !== undefined && autoSendInput) autoSendInput.checked = data.autoSend;
    if (data.autoLike !== undefined && autoLikeInput) autoLikeInput.checked = data.autoLike;
    if (data.verifiedOnly !== undefined && verifiedOnlyInput) verifiedOnlyInput.checked = data.verifiedOnly;
    if (data.skipReplies !== undefined && skipRepliesInput) skipRepliesInput.checked = data.skipReplies;
    if (data.minDelay && minDelayInput) minDelayInput.value = data.minDelay;
    if (data.maxDelay && maxDelayInput) maxDelayInput.value = data.maxDelay;
    if (data.likeProbability !== undefined && likeProbabilityInput) likeProbabilityInput.value = data.likeProbability;
    if (data.maxComments !== undefined && maxCommentsInput) maxCommentsInput.value = data.maxComments;
    if (data.myUsername && myUsernameInput) myUsernameInput.value = data.myUsername;
    if (data.blacklistUsers && blacklistUsersInput) blacklistUsersInput.value = data.blacklistUsers;
    if (data.blacklistWords && blacklistWordsInput) blacklistWordsInput.value = data.blacklistWords;

    // Reputation filters
    if (data.enableEthosFilter !== undefined && enableEthosFilter) enableEthosFilter.checked = data.enableEthosFilter;
    if (data.minEthosScore !== undefined && minEthosScore) minEthosScore.value = data.minEthosScore;
    if (data.maxEthosScore !== undefined && maxEthosScore) maxEthosScore.value = data.maxEthosScore;
    if (data.enableWallchainFilter !== undefined && enableWallchainFilter) enableWallchainFilter.checked = data.enableWallchainFilter;
    if (data.minWallchainScore !== undefined && minWallchainScore) minWallchainScore.value = data.minWallchainScore;
    if (data.maxWallchainScore !== undefined && maxWallchainScore) maxWallchainScore.value = data.maxWallchainScore;
    if (data.enableKaitoFilter !== undefined && enableKaitoFilter) enableKaitoFilter.checked = data.enableKaitoFilter;
    if (data.minKaitoYaps !== undefined && minKaitoYaps) minKaitoYaps.value = data.minKaitoYaps;
    if (data.maxKaitoYaps !== undefined && maxKaitoYaps) maxKaitoYaps.value = data.maxKaitoYaps;
    if (data.enableMoniFilter !== undefined && enableMoniFilter) enableMoniFilter.checked = data.enableMoniFilter;
    if (data.minMoniScore !== undefined && minMoniScore) minMoniScore.value = data.minMoniScore;
    if (data.maxMoniScore !== undefined && maxMoniScore) maxMoniScore.value = data.maxMoniScore;
    if (data.reputationLogic && reputationLogicInput) reputationLogicInput.value = data.reputationLogic;
    if (data.reputationMissingPolicy && reputationMissingPolicyInput) reputationMissingPolicyInput.value = data.reputationMissingPolicy;

    // Pro Mode settings
    if (data.proAutoMode !== undefined && proAutoModeInput) proAutoModeInput.checked = data.proAutoMode;
    if (data.proMinDelay !== undefined && proMinDelayInput) proMinDelayInput.value = data.proMinDelay;
    if (data.proMaxDelay !== undefined && proMaxDelayInput) proMaxDelayInput.value = data.proMaxDelay;
    if (data.proReplyProbability !== undefined && proReplyProbabilityInput) proReplyProbabilityInput.value = data.proReplyProbability;
    if (data.proLikeProbability !== undefined && proLikeProbabilityInput) proLikeProbabilityInput.value = data.proLikeProbability;
    if (data.proMaxReplies !== undefined && proMaxRepliesInput) proMaxRepliesInput.value = data.proMaxReplies;
    if (data.proLanguage && proLanguageInput) proLanguageInput.value = data.proLanguage;
    if (data.proSmartScroll !== undefined && proSmartScrollInput) proSmartScrollInput.checked = data.proSmartScroll;
    if (data.proSessionBreaks !== undefined && proSessionBreaksInput) proSessionBreaksInput.checked = data.proSessionBreaks;
    if (data.proReplyToMentions !== undefined && proReplyToMentionsInput) proReplyToMentionsInput.checked = data.proReplyToMentions;
    if (data.proOnlyNewTweets !== undefined && proOnlyNewTweetsInput) proOnlyNewTweetsInput.checked = data.proOnlyNewTweets;
    if (data.proMaxTweetAge !== undefined && proMaxTweetAgeInput) proMaxTweetAgeInput.value = data.proMaxTweetAge;

    // Update UI
    [enableEthosFilter, enableWallchainFilter, enableKaitoFilter, enableMoniFilter].forEach(cb => {
      if (cb) cb.dispatchEvent(new Event('change'));
    });
  });

  // Save settings
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      // Validate inputs
      const minDelay = minDelayInput ? parseInt(minDelayInput.value) || 5 : 5;
      const maxDelay = maxDelayInput ? parseInt(maxDelayInput.value) || 15 : 15;
      const likeProbability = likeProbabilityInput ? Math.max(0, Math.min(100, parseInt(likeProbabilityInput.value) || 50)) : 50;
      const maxComments = maxCommentsInput ? Math.max(0, parseInt(maxCommentsInput.value) || 0) : 0;
      
      // Ensure maxDelay >= minDelay
      if (maxDelay < minDelay) {
        alert('Max delay must be greater than or equal to min delay');
        return;
      }
      
      const settings = {
        ollamaUrl: ollamaUrlInput ? ollamaUrlInput.value.trim() : 'http://localhost:11434',
        ollamaModel: ollamaModelInput ? ollamaModelInput.value.trim() : 'qwen2.5:0.5b',
        ollamaVisionModel: ollamaVisionModelInput ? ollamaVisionModelInput.value.trim() : 'llava:7b',
        geminiLanguage: languageInput ? languageInput.value : 'en',
        customPrompt: customPromptInput ? customPromptInput.value.trim() : '',
        autoSend: autoSendInput ? autoSendInput.checked : false,
        autoLike: autoLikeInput ? autoLikeInput.checked : false,
        verifiedOnly: verifiedOnlyInput ? verifiedOnlyInput.checked : false,
        skipReplies: skipRepliesInput ? skipRepliesInput.checked : false,
        minDelay: minDelay,
        maxDelay: maxDelay,
        likeProbability: likeProbability,
        maxComments: maxComments,
        myUsername: myUsernameInput ? myUsernameInput.value.trim().replace('@', '') : '',
        blacklistUsers: blacklistUsersInput ? blacklistUsersInput.value.trim() : '',
        blacklistWords: blacklistWordsInput ? blacklistWordsInput.value.trim() : '',
        // Reputation filters
        enableEthosFilter: enableEthosFilter ? enableEthosFilter.checked : false,
        minEthosScore: minEthosScore ? Math.max(0, parseInt(minEthosScore.value) || 0) : 0,
        maxEthosScore: maxEthosScore ? Math.max(0, parseInt(maxEthosScore.value) || 0) : 0,
        enableWallchainFilter: enableWallchainFilter ? enableWallchainFilter.checked : false,
        minWallchainScore: minWallchainScore ? Math.max(0, parseInt(minWallchainScore.value) || 0) : 0,
        maxWallchainScore: maxWallchainScore ? Math.max(0, parseInt(maxWallchainScore.value) || 0) : 0,
        enableKaitoFilter: enableKaitoFilter ? enableKaitoFilter.checked : false,
        minKaitoYaps: minKaitoYaps ? Math.max(0, parseInt(minKaitoYaps.value) || 0) : 0,
        maxKaitoYaps: maxKaitoYaps ? Math.max(0, parseInt(maxKaitoYaps.value) || 0) : 0,
        enableMoniFilter: enableMoniFilter ? enableMoniFilter.checked : false,
        minMoniScore: minMoniScore ? Math.max(0, parseInt(minMoniScore.value) || 0) : 0,
        maxMoniScore: maxMoniScore ? Math.max(0, parseInt(maxMoniScore.value) || 0) : 0,
        reputationLogic: reputationLogicInput ? reputationLogicInput.value : 'any',
        reputationMissingPolicy: reputationMissingPolicyInput ? reputationMissingPolicyInput.value : 'skip',
        // Pro Mode settings
        proAutoMode: proAutoModeInput ? proAutoModeInput.checked : false,
        proMinDelay: proMinDelayInput ? Math.max(5, parseInt(proMinDelayInput.value) || 15) : 15,
        proMaxDelay: proMaxDelayInput ? Math.max(10, parseInt(proMaxDelayInput.value) || 45) : 45,
        proReplyProbability: proReplyProbabilityInput ? Math.max(0, Math.min(100, parseInt(proReplyProbabilityInput.value) || 40)) : 40,
        proLikeProbability: proLikeProbabilityInput ? Math.max(0, Math.min(100, parseInt(proLikeProbabilityInput.value) || 60)) : 60,
        proMaxReplies: proMaxRepliesInput ? Math.max(0, parseInt(proMaxRepliesInput.value) || 0) : 0,
        proLanguage: proLanguageInput ? proLanguageInput.value : 'en',
        proSmartScroll: proSmartScrollInput ? proSmartScrollInput.checked : true,
        proSessionBreaks: proSessionBreaksInput ? proSessionBreaksInput.checked : true,
        proReplyToMentions: proReplyToMentionsInput ? proReplyToMentionsInput.checked : true,
        proOnlyNewTweets: proOnlyNewTweetsInput ? proOnlyNewTweetsInput.checked : false,
        proMaxTweetAge: proMaxTweetAgeInput ? Math.max(5, parseInt(proMaxTweetAgeInput.value) || 60) : 60
      };

      chrome.storage.sync.set(settings, () => {
        saveBtn.textContent = '✅ Збережено!';
        saveBtn.style.background = '#34d399';
        setTimeout(() => {
          saveBtn.textContent = '💾 Зберегти';
          saveBtn.style.background = '';
        }, 2000);
      });
    });
  }

  // Check Ollama status function
  async function checkOllamaStatus() {
    if (!ollamaStatusEl || !ollamaInfoEl || !ollamaUrlInput || !ollamaModelInput) {
      console.warn('Ollama status elements not found');
      return;
    }
    
    const statusDot = ollamaStatusEl.querySelector('.status-dot');
    const statusText = ollamaStatusEl.querySelector('span');
    
    if (!statusDot || !statusText) {
      console.warn('Status dot or text not found');
      return;
    }
    
    statusDot.className = 'status-dot checking';
    statusText.textContent = 'ПЕРЕВІРКА...';
    ollamaInfoEl.textContent = 'Підключення до Ollama...';
    ollamaInfoEl.className = 'info';

    try {
      let url = ollamaUrlInput.value.trim();
      if (!url) {
        throw new Error('URL не налаштовано');
      }
      
      // Normalize URL
      if (url.startsWith('https://127.') || url.startsWith('https://localhost')) {
        url = url.replace('https://', 'http://');
      }
      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        url = 'http://' + url;
      }
      
      const response = await fetch(`${url}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(5000)
      });

      if (response.ok) {
        const data = await response.json();
        const models = data.models || [];
        const modelNames = models.map(m => m.name.split(':')[0]);
        const currentModel = ollamaModelInput.value.trim().split(':')[0];
        const hasModel = modelNames.some(n => n.includes(currentModel) || currentModel.includes(n));
        
        statusDot.className = 'status-dot';
        statusText.textContent = hasModel ? 'ОНЛАЙН' : 'МОДЕЛЬ НЕ ЗНАЙДЕНА';
        
        if (hasModel) {
          ollamaInfoEl.innerHTML = `✅ Підключено до Ollama<br>Моделей: ${models.length} доступно<br>Поточна: ${ollamaModelInput.value}`;
          ollamaInfoEl.className = 'info';
        } else {
          ollamaInfoEl.innerHTML = `⚠️ Модель "${ollamaModelInput.value}" не знайдена<br>Доступні: ${modelNames.join(', ') || 'немає'}<br>Команда: ollama pull ${ollamaModelInput.value}`;
          ollamaInfoEl.className = 'info error';
        }
      } else {
        throw new Error('HTTP ' + response.status);
      }
    } catch (error) {
      statusDot.className = 'status-dot offline';
      statusText.textContent = 'ОФЛАЙН';
      ollamaInfoEl.className = 'info error';
      
      if (error.name === 'TimeoutError' || error.message.includes('timeout')) {
        ollamaInfoEl.innerHTML = `❌ Час очікування вичерпано<br>Запустіть Ollama:<br><code>set OLLAMA_ORIGINS=* && ollama serve</code>`;
      } else if (error.message.includes('Failed to fetch')) {
        ollamaInfoEl.innerHTML = `❌ Не вдалося підключитися до Ollama<br>Запустіть Ollama:<br><code>set OLLAMA_ORIGINS=* && ollama serve</code>`;
      } else {
        ollamaInfoEl.innerHTML = `❌ Помилка: ${error.message}`;
      }
    }
  }

  // Check Ollama status on load and setup button
  if (checkOllamaBtn) {
    checkOllamaStatus();
    checkOllamaBtn.addEventListener('click', checkOllamaStatus);
  }
});
