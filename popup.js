document.addEventListener('DOMContentLoaded', () => {
  // ==================== ELEMENTS ====================
  // Main controls
  const autoSendInput = document.getElementById('autoSend');
  const autoLikeInput = document.getElementById('autoLike');
  const verifiedOnlyInput = document.getElementById('verifiedOnly');
  const skipRepliesInput = document.getElementById('skipReplies');
  const languageInput = document.getElementById('language');
  const saveBtn = document.getElementById('saveBtn');

  // Ollama
  const ollamaUrlInput = document.getElementById('ollamaUrl');
  const ollamaModelInput = document.getElementById('ollamaModel');
  const ollamaVisionModelInput = document.getElementById('ollamaVisionModel');
  const checkOllamaBtn = document.getElementById('checkOllamaBtn');
  const ollamaStatusEl = document.getElementById('ollamaStatus');
  const ollamaInfoEl = document.getElementById('ollamaInfo');

  // AI settings
  const aiCreativityInput = document.getElementById('aiCreativity');
  const creativityValueEl = document.getElementById('creativityValue');
  const responseLengthInput = document.getElementById('responseLength');
  const lengthValueEl = document.getElementById('lengthValue');

  // Timing
  const minDelayInput = document.getElementById('minDelay');
  const maxDelayInput = document.getElementById('maxDelay');
  const likeProbabilityInput = document.getElementById('likeProbability');
  const likeProbValueEl = document.getElementById('likeProbValue');
  const maxCommentsInput = document.getElementById('maxComments');

  // Schedule
  const enableScheduleInput = document.getElementById('enableSchedule');
  const scheduleStartInput = document.getElementById('scheduleStart');
  const scheduleEndInput = document.getElementById('scheduleEnd');

  // Humanization
  const humanizationLevelInput = document.getElementById('humanizationLevel');
  const humanLevelValueEl = document.getElementById('humanLevelValue');
  const randomSkipInput = document.getElementById('randomSkip');
  const readingTimeInput = document.getElementById('readingTime');

  // User lists
  const myUsernameInput = document.getElementById('myUsername');
  const whitelistUsersInput = document.getElementById('whitelistUsers');
  const blacklistUsersInput = document.getElementById('blacklistUsers');
  const blacklistWordsInput = document.getElementById('blacklistWords');

  // Reputation filters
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

  // Pro Mode - New Settings
  const proAutoModeInput = document.getElementById('proAutoMode');
  const proColumnProfilesInput = document.getElementById('proColumnProfiles');
  const columnProfilesContainer = document.getElementById('columnProfilesContainer');
  const proOnePerColumnInput = document.getElementById('proOnePerColumn');
  const proAlwaysLikeInput = document.getElementById('proAlwaysLike');
  const proSkipRepliesInput = document.getElementById('proSkipReplies');
  const proMinDelayInput = document.getElementById('proMinDelay');
  const proMaxDelayInput = document.getElementById('proMaxDelay');
  const proMaxTweetAgeInput = document.getElementById('proMaxTweetAge');
  const proMaxRepliesInput = document.getElementById('proMaxReplies');
  const proCacheDaysInput = document.getElementById('proCacheDays');
  const proBlacklistInput = document.getElementById('proBlacklist');
  const proEnglishOnlyInput = document.getElementById('proEnglishOnly');
  const proMinWordsInput = document.getElementById('proMinWords');
  const proMaxWordsInput = document.getElementById('proMaxWords');
  const proHumanTypingInput = document.getElementById('proHumanTyping');
  const proMicroPausesInput = document.getElementById('proMicroPauses');
  const proSessionBreaksInput = document.getElementById('proSessionBreaks');
  const proAutoRefreshInput = document.getElementById('proAutoRefresh');
  const proRefreshIntervalInput = document.getElementById('proRefreshInterval');

  // Stats
  const statRepliesEl = document.getElementById('statReplies');
  const statLikesEl = document.getElementById('statLikes');
  const statSkippedEl = document.getElementById('statSkipped');
  const statSessionEl = document.getElementById('statSession');

  // Activity log
  const activityLogEl = document.getElementById('activityLog');
  const clearLogBtn = document.getElementById('clearLogBtn');

  // Data management
  const exportSettingsBtn = document.getElementById('exportSettingsBtn');
  const importSettingsBtn = document.getElementById('importSettingsBtn');
  const resetStatsBtn = document.getElementById('resetStatsBtn');
  const clearCacheBtn = document.getElementById('clearCacheBtn');
  const exportBtn = document.getElementById('exportBtn');
  const importBtn = document.getElementById('importBtn');
  const importFileInput = document.getElementById('importFile');

  // Debug
  const debugInfoEl = document.getElementById('debugInfo');

  // ==================== TABS ====================
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      // Remove active from all tabs
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

      // Add active to clicked tab
      tab.classList.add('active');
      const tabId = tab.dataset.tab;
      document.getElementById(`tab-${tabId}`).classList.add('active');
    });
  });

  // ==================== PRESETS ====================
  const presets = {
    trust: {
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
    fast: {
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

  // Preset buttons handler
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const presetName = btn.dataset.preset;
      const preset = presets[presetName];
      if (!preset) return;

      // Apply preset values
      if (ollamaModelInput) ollamaModelInput.value = preset.ollamaModel;
      if (languageInput) languageInput.value = preset.language;
      if (autoSendInput) autoSendInput.checked = preset.autoSend;
      if (autoLikeInput) autoLikeInput.checked = preset.autoLike;
      if (verifiedOnlyInput) verifiedOnlyInput.checked = preset.verifiedOnly;
      if (skipRepliesInput) skipRepliesInput.checked = preset.skipReplies;
      if (minDelayInput) minDelayInput.value = preset.minDelay;
      if (maxDelayInput) maxDelayInput.value = preset.maxDelay;
      if (likeProbabilityInput) {
        likeProbabilityInput.value = preset.likeProbability;
        updateSliderValue(likeProbabilityInput, likeProbValueEl, '%');
      }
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

      showNotification('Preset applied: ' + presetName);
    });
  });

  // ==================== COMMENT STYLE CARDS ====================
  document.querySelectorAll('.style-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.style-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
    });
  });

  // ==================== SCHEDULE DAYS ====================
  document.querySelectorAll('.schedule-day').forEach(day => {
    day.addEventListener('click', () => {
      day.classList.toggle('active');
    });
  });

  // ==================== SLIDER UPDATES ====================
  function updateSliderValue(input, display, suffix = '') {
    if (display) {
      display.textContent = input.value + suffix;
    }
  }

  function updateLengthValue(value) {
    const labels = { '1': 'Short', '2': 'Medium', '3': 'Long' };
    if (lengthValueEl) lengthValueEl.textContent = labels[value] || 'Short';
  }

  function updateHumanLevelValue(value) {
    const labels = { '1': 'Basic', '2': 'Medium', '3': 'High' };
    if (humanLevelValueEl) humanLevelValueEl.textContent = labels[value] || 'High';
  }

  if (aiCreativityInput) {
    aiCreativityInput.addEventListener('input', () => {
      updateSliderValue(aiCreativityInput, creativityValueEl, '%');
    });
  }

  if (responseLengthInput) {
    responseLengthInput.addEventListener('input', () => {
      updateLengthValue(responseLengthInput.value);
    });
  }

  if (likeProbabilityInput) {
    likeProbabilityInput.addEventListener('input', () => {
      updateSliderValue(likeProbabilityInput, likeProbValueEl, '%');
    });
  }

  if (humanizationLevelInput) {
    humanizationLevelInput.addEventListener('input', () => {
      updateHumanLevelValue(humanizationLevelInput.value);
    });
  }

  // ==================== REPUTATION FILTER TOGGLES ====================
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
    if (checkbox.checked) filter.classList.add('active');
  }

  setupRepFilterToggle(enableEthosFilter, 'ethosFilter');
  setupRepFilterToggle(enableWallchainFilter, 'wallchainFilter');
  setupRepFilterToggle(enableKaitoFilter, 'kaitoFilter');
  setupRepFilterToggle(enableMoniFilter, 'moniFilter');

  // ==================== COLUMN PROFILES TOGGLE ====================
  if (proColumnProfilesInput && columnProfilesContainer) {
    proColumnProfilesInput.addEventListener('change', () => {
      columnProfilesContainer.style.display = proColumnProfilesInput.checked ? 'block' : 'none';
    });
  }

  // Helper functions for column profiles
  function getColumnProfiles() {
    const profiles = [];
    for (let i = 1; i <= 6; i++) {
      const enabled = document.getElementById(`colEnabled${i}`);
      const priority = document.getElementById(`colPriority${i}`);
      const replyProb = document.getElementById(`colReplyProb${i}`);
      const likeProb = document.getElementById(`colLikeProb${i}`);
      const maxAge = document.getElementById(`colMaxAge${i}`);

      profiles.push({
        enabled: enabled ? enabled.checked : false,
        priority: priority ? parseInt(priority.value) || 1 : 1,
        replyProbability: replyProb ? parseInt(replyProb.value) || 50 : 50,
        likeProbability: likeProb ? parseInt(likeProb.value) || 50 : 50,
        maxTweetAge: maxAge ? parseInt(maxAge.value) || 60 : 60
      });
    }
    return profiles;
  }

  function setColumnProfiles(profiles) {
    if (!profiles || !Array.isArray(profiles)) return;
    profiles.forEach((profile, i) => {
      const idx = i + 1;
      const enabled = document.getElementById(`colEnabled${idx}`);
      const priority = document.getElementById(`colPriority${idx}`);
      const replyProb = document.getElementById(`colReplyProb${idx}`);
      const likeProb = document.getElementById(`colLikeProb${idx}`);
      const maxAge = document.getElementById(`colMaxAge${idx}`);

      if (enabled) enabled.checked = profile.enabled !== false;
      if (priority) priority.value = profile.priority || 1;
      if (replyProb) replyProb.value = profile.replyProbability || 50;
      if (likeProb) likeProb.value = profile.likeProbability || 50;
      if (maxAge) maxAge.value = profile.maxTweetAge || 60;
    });
  }

  // ==================== LOAD SETTINGS ====================
  chrome.storage.sync.get(null, (data) => {
    // Main
    if (data.autoSend !== undefined && autoSendInput) autoSendInput.checked = data.autoSend;
    if (data.autoLike !== undefined && autoLikeInput) autoLikeInput.checked = data.autoLike;
    if (data.verifiedOnly !== undefined && verifiedOnlyInput) verifiedOnlyInput.checked = data.verifiedOnly;
    if (data.skipReplies !== undefined && skipRepliesInput) skipRepliesInput.checked = data.skipReplies;
    if (data.geminiLanguage && languageInput) languageInput.value = data.geminiLanguage;

    // Ollama
    if (data.ollamaUrl && ollamaUrlInput) ollamaUrlInput.value = data.ollamaUrl;
    if (data.ollamaModel && ollamaModelInput) ollamaModelInput.value = data.ollamaModel;
    if (data.ollamaVisionModel && ollamaVisionModelInput) ollamaVisionModelInput.value = data.ollamaVisionModel;

    // AI
    if (data.aiCreativity !== undefined && aiCreativityInput) {
      aiCreativityInput.value = data.aiCreativity;
      updateSliderValue(aiCreativityInput, creativityValueEl, '%');
    }
    if (data.responseLength !== undefined && responseLengthInput) {
      responseLengthInput.value = data.responseLength;
      updateLengthValue(data.responseLength);
    }
    if (data.commentStyle) {
      document.querySelectorAll('.style-card').forEach(c => {
        c.classList.toggle('active', c.dataset.style === data.commentStyle);
      });
    }

    // Timing
    if (data.minDelay && minDelayInput) minDelayInput.value = data.minDelay;
    if (data.maxDelay && maxDelayInput) maxDelayInput.value = data.maxDelay;
    if (data.likeProbability !== undefined && likeProbabilityInput) {
      likeProbabilityInput.value = data.likeProbability;
      updateSliderValue(likeProbabilityInput, likeProbValueEl, '%');
    }
    if (data.maxComments !== undefined && maxCommentsInput) maxCommentsInput.value = data.maxComments;

    // Schedule
    if (data.enableSchedule !== undefined && enableScheduleInput) enableScheduleInput.checked = data.enableSchedule;
    if (data.scheduleStart !== undefined && scheduleStartInput) scheduleStartInput.value = data.scheduleStart;
    if (data.scheduleEnd !== undefined && scheduleEndInput) scheduleEndInput.value = data.scheduleEnd;
    if (data.scheduleDays) {
      document.querySelectorAll('.schedule-day').forEach(day => {
        day.classList.toggle('active', data.scheduleDays.includes(parseInt(day.dataset.day)));
      });
    }

    // Humanization
    if (data.humanizationLevel !== undefined && humanizationLevelInput) {
      humanizationLevelInput.value = data.humanizationLevel;
      updateHumanLevelValue(data.humanizationLevel);
    }
    if (data.randomSkip !== undefined && randomSkipInput) randomSkipInput.checked = data.randomSkip;
    if (data.readingTime !== undefined && readingTimeInput) readingTimeInput.checked = data.readingTime;

    // User lists
    if (data.myUsername && myUsernameInput) myUsernameInput.value = data.myUsername;
    if (data.whitelistUsers && whitelistUsersInput) whitelistUsersInput.value = data.whitelistUsers;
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

    // Pro Mode - New Settings
    if (data.proAutoMode !== undefined && proAutoModeInput) proAutoModeInput.checked = data.proAutoMode;
    if (data.proOnePerColumn !== undefined && proOnePerColumnInput) proOnePerColumnInput.checked = data.proOnePerColumn;
    if (data.proAlwaysLike !== undefined && proAlwaysLikeInput) proAlwaysLikeInput.checked = data.proAlwaysLike;
    if (data.proSkipReplies !== undefined && proSkipRepliesInput) proSkipRepliesInput.checked = data.proSkipReplies;
    if (data.proMinDelay !== undefined && proMinDelayInput) proMinDelayInput.value = data.proMinDelay;
    if (data.proMaxDelay !== undefined && proMaxDelayInput) proMaxDelayInput.value = data.proMaxDelay;
    if (data.proMaxTweetAge !== undefined && proMaxTweetAgeInput) proMaxTweetAgeInput.value = data.proMaxTweetAge;
    if (data.proMaxReplies !== undefined && proMaxRepliesInput) proMaxRepliesInput.value = data.proMaxReplies;
    if (data.proCacheDays !== undefined && proCacheDaysInput) proCacheDaysInput.value = data.proCacheDays;
    if (data.proBlacklist && proBlacklistInput) proBlacklistInput.value = data.proBlacklist;
    if (data.proEnglishOnly !== undefined && proEnglishOnlyInput) proEnglishOnlyInput.checked = data.proEnglishOnly;
    if (data.proMinWords !== undefined && proMinWordsInput) proMinWordsInput.value = data.proMinWords;
    if (data.proMaxWords !== undefined && proMaxWordsInput) proMaxWordsInput.value = data.proMaxWords;
    if (data.proHumanTyping !== undefined && proHumanTypingInput) proHumanTypingInput.checked = data.proHumanTyping;
    if (data.proMicroPauses !== undefined && proMicroPausesInput) proMicroPausesInput.checked = data.proMicroPauses;
    if (data.proSessionBreaks !== undefined && proSessionBreaksInput) proSessionBreaksInput.checked = data.proSessionBreaks;
    if (data.proAutoRefresh !== undefined && proAutoRefreshInput) proAutoRefreshInput.checked = data.proAutoRefresh;
    if (data.proRefreshInterval !== undefined && proRefreshIntervalInput) proRefreshIntervalInput.value = data.proRefreshInterval;

    // Column Profiles
    if (data.proColumnProfiles !== undefined && proColumnProfilesInput) {
      proColumnProfilesInput.checked = data.proColumnProfiles;
      if (columnProfilesContainer) {
        columnProfilesContainer.style.display = data.proColumnProfiles ? 'block' : 'none';
      }
    }
    if (data.columnProfiles) {
      setColumnProfiles(data.columnProfiles);
    }

    // Update UI toggles
    [enableEthosFilter, enableWallchainFilter, enableKaitoFilter, enableMoniFilter].forEach(cb => {
      if (cb) cb.dispatchEvent(new Event('change'));
    });

    // Load stats
    loadStats();

    // Load activity log
    loadActivityLog();

    // Update debug info
    updateDebugInfo(data);
  });

  // ==================== SAVE SETTINGS ====================
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      // Validate
      const minDelay = minDelayInput ? parseInt(minDelayInput.value) || 5 : 5;
      const maxDelay = maxDelayInput ? parseInt(maxDelayInput.value) || 15 : 15;

      if (maxDelay < minDelay) {
        showNotification('Max delay must be >= min delay', 'error');
        return;
      }

      // Get active schedule days
      const scheduleDays = [];
      document.querySelectorAll('.schedule-day.active').forEach(day => {
        scheduleDays.push(parseInt(day.dataset.day));
      });

      // Get active comment style
      const activeStyleCard = document.querySelector('.style-card.active');
      const commentStyle = activeStyleCard ? activeStyleCard.dataset.style : 'casual';

      const settings = {
        // Main
        autoSend: autoSendInput ? autoSendInput.checked : false,
        autoLike: autoLikeInput ? autoLikeInput.checked : false,
        verifiedOnly: verifiedOnlyInput ? verifiedOnlyInput.checked : false,
        skipReplies: skipRepliesInput ? skipRepliesInput.checked : false,
        geminiLanguage: languageInput ? languageInput.value : 'en',

        // Ollama
        ollamaUrl: ollamaUrlInput ? ollamaUrlInput.value.trim() : 'http://localhost:11434',
        ollamaModel: ollamaModelInput ? ollamaModelInput.value.trim() : 'qwen2.5:0.5b',
        ollamaVisionModel: ollamaVisionModelInput ? ollamaVisionModelInput.value.trim() : 'llava:7b',

        // AI
        aiCreativity: aiCreativityInput ? parseInt(aiCreativityInput.value) : 70,
        responseLength: responseLengthInput ? parseInt(responseLengthInput.value) : 1,
        commentStyle: commentStyle,

        // Timing
        minDelay: minDelay,
        maxDelay: maxDelay,
        likeProbability: likeProbabilityInput ? Math.max(0, Math.min(100, parseInt(likeProbabilityInput.value) || 50)) : 50,
        maxComments: maxCommentsInput ? Math.max(0, parseInt(maxCommentsInput.value) || 0) : 0,

        // Schedule
        enableSchedule: enableScheduleInput ? enableScheduleInput.checked : false,
        scheduleStart: scheduleStartInput ? parseInt(scheduleStartInput.value) || 9 : 9,
        scheduleEnd: scheduleEndInput ? parseInt(scheduleEndInput.value) || 22 : 22,
        scheduleDays: scheduleDays,

        // Humanization
        humanizationLevel: humanizationLevelInput ? parseInt(humanizationLevelInput.value) : 3,
        randomSkip: randomSkipInput ? randomSkipInput.checked : true,
        readingTime: readingTimeInput ? readingTimeInput.checked : true,

        // User lists
        myUsername: myUsernameInput ? myUsernameInput.value.trim().replace('@', '') : '',
        whitelistUsers: whitelistUsersInput ? whitelistUsersInput.value.trim() : '',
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

        // Pro Mode
        proAutoMode: proAutoModeInput ? proAutoModeInput.checked : false,
        proOnePerColumn: proOnePerColumnInput ? proOnePerColumnInput.checked : true,
        proAlwaysLike: proAlwaysLikeInput ? proAlwaysLikeInput.checked : true,
        proSkipReplies: proSkipRepliesInput ? proSkipRepliesInput.checked : true,
        proMinDelay: proMinDelayInput ? Math.max(5, parseInt(proMinDelayInput.value) || 15) : 15,
        proMaxDelay: proMaxDelayInput ? Math.max(10, parseInt(proMaxDelayInput.value) || 45) : 45,
        proMaxTweetAge: proMaxTweetAgeInput ? Math.max(5, parseInt(proMaxTweetAgeInput.value) || 120) : 120,
        proMaxReplies: proMaxRepliesInput ? Math.max(0, parseInt(proMaxRepliesInput.value) || 0) : 0,
        proCacheDays: proCacheDaysInput ? Math.max(1, Math.min(30, parseInt(proCacheDaysInput.value) || 14)) : 14,
        proBlacklist: proBlacklistInput ? proBlacklistInput.value.trim() : '',
        proEnglishOnly: proEnglishOnlyInput ? proEnglishOnlyInput.checked : true,
        proMinWords: proMinWordsInput ? Math.max(1, parseInt(proMinWordsInput.value) || 3) : 3,
        proMaxWords: proMaxWordsInput ? Math.max(3, parseInt(proMaxWordsInput.value) || 10) : 10,
        proHumanTyping: proHumanTypingInput ? proHumanTypingInput.checked : true,
        proMicroPauses: proMicroPausesInput ? proMicroPausesInput.checked : true,
        proSessionBreaks: proSessionBreaksInput ? proSessionBreaksInput.checked : true,
        proAutoRefresh: proAutoRefreshInput ? proAutoRefreshInput.checked : true,
        proRefreshInterval: proRefreshIntervalInput ? Math.max(2, Math.min(30, parseInt(proRefreshIntervalInput.value) || 5)) : 5,

        // Column Profiles
        proColumnProfiles: proColumnProfilesInput ? proColumnProfilesInput.checked : false,
        columnProfiles: getColumnProfiles(),

        // Metadata
        lastSave: new Date().toISOString()
      };

      chrome.storage.sync.set(settings, () => {
        showNotification('Settings saved!');
        updateDebugInfo(settings);
      });
    });
  }

  // ==================== OLLAMA STATUS ====================
  async function checkOllamaStatus() {
    const statusDot = ollamaStatusEl?.querySelector('.status-dot');
    const statusText = ollamaStatusEl?.querySelector('.status-text');

    if (!statusDot || !statusText) return;

    statusDot.className = 'status-dot checking';
    statusText.textContent = 'CHECKING';
    if (ollamaInfoEl) ollamaInfoEl.textContent = 'Connecting to Ollama...';

    try {
      let url = ollamaUrlInput?.value?.trim() || 'http://localhost:11434';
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
        const currentModel = (ollamaModelInput?.value || '').trim().split(':')[0];
        const hasModel = modelNames.some(n => n.includes(currentModel) || currentModel.includes(n));

        statusDot.className = 'status-dot';
        statusText.textContent = hasModel ? 'ONLINE' : 'NO MODEL';

        if (hasModel) {
          if (ollamaInfoEl) ollamaInfoEl.innerHTML = `Connected! ${models.length} models available.<br>Current: ${ollamaModelInput?.value}`;
          ollamaInfoEl?.classList.remove('error');
        } else {
          if (ollamaInfoEl) ollamaInfoEl.innerHTML = `Model "${ollamaModelInput?.value}" not found.<br>Available: ${modelNames.join(', ') || 'none'}<br>Run: ollama pull ${ollamaModelInput?.value}`;
          ollamaInfoEl?.classList.add('error');
        }
      } else {
        throw new Error('HTTP ' + response.status);
      }
    } catch (error) {
      statusDot.className = 'status-dot offline';
      statusText.textContent = 'OFFLINE';
      if (ollamaInfoEl) {
        ollamaInfoEl.className = 'info error';
        if (error.message.includes('timeout') || error.name === 'TimeoutError') {
          ollamaInfoEl.innerHTML = `Connection timeout.<br>Start Ollama: <code>set OLLAMA_ORIGINS=* && ollama serve</code>`;
        } else {
          ollamaInfoEl.innerHTML = `Cannot connect to Ollama.<br>Start Ollama: <code>set OLLAMA_ORIGINS=* && ollama serve</code>`;
        }
      }
    }
  }

  if (checkOllamaBtn) {
    checkOllamaBtn.addEventListener('click', checkOllamaStatus);
  }

  // Check on load
  checkOllamaStatus();

  // ==================== STATS ====================
  function loadStats() {
    chrome.storage.local.get(['stats', 'sessionStart'], (data) => {
      const stats = data.stats || { replies: 0, likes: 0, skipped: 0 };

      if (statRepliesEl) statRepliesEl.textContent = stats.replies || 0;
      if (statLikesEl) statLikesEl.textContent = stats.likes || 0;
      if (statSkippedEl) statSkippedEl.textContent = stats.skipped || 0;

      // Session time
      if (data.sessionStart && statSessionEl) {
        const sessionMs = Date.now() - new Date(data.sessionStart).getTime();
        const minutes = Math.floor(sessionMs / 60000);
        statSessionEl.textContent = minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
      }
    });
  }

  // Refresh stats every 10 seconds
  setInterval(loadStats, 10000);

  // ==================== ACTIVITY LOG ====================
  function loadActivityLog() {
    chrome.storage.local.get(['activityLog'], (data) => {
      const log = data.activityLog || [];
      if (activityLogEl && log.length > 0) {
        activityLogEl.innerHTML = log.slice(-50).reverse().map(entry => {
          const time = new Date(entry.time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
          return `<div class="log-entry ${entry.type || ''}">
            <span class="log-time">${time}</span>
            <span class="log-message">${entry.message}</span>
          </div>`;
        }).join('');
      }
    });
  }

  if (clearLogBtn) {
    clearLogBtn.addEventListener('click', () => {
      chrome.storage.local.set({ activityLog: [] }, () => {
        if (activityLogEl) {
          activityLogEl.innerHTML = '<div class="log-entry"><span class="log-time">--:--</span><span class="log-message">Log cleared</span></div>';
        }
        showNotification('Activity log cleared');
      });
    });
  }

  // ==================== DATA MANAGEMENT ====================
  function exportSettings() {
    chrome.storage.sync.get(null, (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `x-commenter-settings-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showNotification('Settings exported!');
    });
  }

  function importSettings(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const settings = JSON.parse(e.target.result);
        chrome.storage.sync.set(settings, () => {
          showNotification('Settings imported! Reloading...');
          setTimeout(() => location.reload(), 1000);
        });
      } catch (err) {
        showNotification('Invalid settings file', 'error');
      }
    };
    reader.readAsText(file);
  }

  if (exportBtn) exportBtn.addEventListener('click', exportSettings);
  if (exportSettingsBtn) exportSettingsBtn.addEventListener('click', exportSettings);

  if (importBtn) {
    importBtn.addEventListener('click', () => importFileInput?.click());
  }
  if (importSettingsBtn) {
    importSettingsBtn.addEventListener('click', () => importFileInput?.click());
  }

  if (importFileInput) {
    importFileInput.addEventListener('change', (e) => {
      if (e.target.files[0]) {
        importSettings(e.target.files[0]);
      }
    });
  }

  if (resetStatsBtn) {
    resetStatsBtn.addEventListener('click', () => {
      chrome.storage.local.set({
        stats: { replies: 0, likes: 0, skipped: 0 },
        sessionStart: new Date().toISOString()
      }, () => {
        loadStats();
        showNotification('Statistics reset!');
      });
    });
  }

  if (clearCacheBtn) {
    clearCacheBtn.addEventListener('click', () => {
      // Clear IndexedDB replied tweets cache
      const request = indexedDB.deleteDatabase('XCommenterDB');
      request.onsuccess = () => {
        showNotification('Reply cache cleared!');
      };
      request.onerror = () => {
        showNotification('Failed to clear cache', 'error');
      };
    });
  }

  // ==================== DEBUG INFO ====================
  function updateDebugInfo(data) {
    if (debugInfoEl) {
      const lastSave = data.lastSave ? new Date(data.lastSave).toLocaleString() : '--';
      debugInfoEl.innerHTML = `
        Extension Version: 3.5.0<br>
        Storage: Chrome Sync<br>
        Last Save: ${lastSave}<br>
        Pro Mode: ${data.proAutoMode ? 'Enabled' : 'Disabled'}
      `;
    }
  }

  // ==================== NOTIFICATIONS ====================
  function showNotification(message, type = 'success') {
    // Update save button temporarily
    if (saveBtn && type === 'success') {
      const originalText = saveBtn.textContent;
      saveBtn.textContent = message;
      saveBtn.style.background = type === 'error' ? 'rgba(255, 0, 85, 0.2)' : 'rgba(0, 255, 65, 0.2)';
      setTimeout(() => {
        saveBtn.textContent = originalText;
        saveBtn.style.background = '';
      }, 2000);
    }
    console.log(`[X Commenter] ${message}`);
  }
});
