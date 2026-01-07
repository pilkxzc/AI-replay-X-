document.addEventListener('DOMContentLoaded', () => {
  // Elements
  const ollamaUrlInput = document.getElementById('ollamaUrl');
  const ollamaModelInput = document.getElementById('ollamaModel');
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
  const saveBtn = document.getElementById('saveBtn');
  const checkOllamaBtn = document.getElementById('checkOllamaBtn');
  const ollamaStatusEl = document.getElementById('ollamaStatus');
  const ollamaInfoEl = document.getElementById('ollamaInfo');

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

  // Presets
  const presets = {
    trust: {
      name: 'Trust Only',
      ollamaModel: 'qwen2.5:0.5b',
      language: 'en',
      autoSend: false,
      autoLike: true,
      verifiedOnly: true,
      skipReplies: true,
      minDelay: 10,
      maxDelay: 25,
      likeProbability: 30,
      maxComments: 20,
      enableEthosFilter: true,
      minEthosScore: 1600,
      maxEthosScore: 2800,
      enableWallchainFilter: true,
      minWallchainScore: 150,
      maxWallchainScore: 1000,
      enableKaitoFilter: true,
      minKaitoYaps: 100,
      maxKaitoYaps: 0,
      enableMoniFilter: true,
      minMoniScore: 300,
      maxMoniScore: 0,
      reputationLogic: 'any',
      reputationMissingPolicy: 'skip'
    },
    builder: {
      name: 'Builder',
      ollamaModel: 'qwen2.5:0.5b',
      language: 'en',
      autoSend: true,
      autoLike: true,
      verifiedOnly: false,
      skipReplies: true,
      minDelay: 6,
      maxDelay: 14,
      likeProbability: 60,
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
    fast: {
      name: 'Fast Engage',
      ollamaModel: 'qwen2.5:0.5b',
      language: 'en',
      autoSend: true,
      autoLike: true,
      verifiedOnly: false,
      skipReplies: false,
      minDelay: 3,
      maxDelay: 8,
      likeProbability: 50,
      maxComments: 60,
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
    open: {
      name: 'Open',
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
    const filter = document.getElementById(filterId);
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

      // Apply preset
      ollamaModelInput.value = preset.ollamaModel;
      languageInput.value = preset.language;
      autoSendInput.checked = preset.autoSend;
      autoLikeInput.checked = preset.autoLike;
      verifiedOnlyInput.checked = preset.verifiedOnly;
      skipRepliesInput.checked = preset.skipReplies;
      minDelayInput.value = preset.minDelay;
      maxDelayInput.value = preset.maxDelay;
      likeProbabilityInput.value = preset.likeProbability;
      maxCommentsInput.value = preset.maxComments;

      // Reputation filters
      enableEthosFilter.checked = preset.enableEthosFilter;
      minEthosScore.value = preset.minEthosScore;
      maxEthosScore.value = preset.maxEthosScore;
      enableWallchainFilter.checked = preset.enableWallchainFilter;
      minWallchainScore.value = preset.minWallchainScore;
      maxWallchainScore.value = preset.maxWallchainScore;
      enableKaitoFilter.checked = preset.enableKaitoFilter;
      minKaitoYaps.value = preset.minKaitoYaps;
      maxKaitoYaps.value = preset.maxKaitoYaps;
      enableMoniFilter.checked = preset.enableMoniFilter;
      minMoniScore.value = preset.minMoniScore;
      maxMoniScore.value = preset.maxMoniScore;
      reputationLogicInput.value = preset.reputationLogic;
      reputationMissingPolicyInput.value = preset.reputationMissingPolicy;

      // Update UI
      [enableEthosFilter, enableWallchainFilter, enableKaitoFilter, enableMoniFilter].forEach(cb => {
        cb.dispatchEvent(new Event('change'));
      });

      // Visual feedback
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Load saved settings
  chrome.storage.sync.get([
    'ollamaUrl', 'ollamaModel', 'geminiLanguage', 'autoSend', 'autoLike',
    'verifiedOnly', 'skipReplies', 'minDelay', 'maxDelay', 'likeProbability',
    'maxComments', 'myUsername',
    'enableEthosFilter', 'minEthosScore', 'maxEthosScore',
    'enableWallchainFilter', 'minWallchainScore', 'maxWallchainScore',
    'enableKaitoFilter', 'minKaitoYaps', 'maxKaitoYaps',
    'enableMoniFilter', 'minMoniScore', 'maxMoniScore',
    'reputationLogic', 'reputationMissingPolicy'
  ], (data) => {
    if (data.ollamaUrl) ollamaUrlInput.value = data.ollamaUrl;
    if (data.ollamaModel) ollamaModelInput.value = data.ollamaModel;
    if (data.geminiLanguage) languageInput.value = data.geminiLanguage;
    if (data.autoSend !== undefined) autoSendInput.checked = data.autoSend;
    if (data.autoLike !== undefined) autoLikeInput.checked = data.autoLike;
    if (data.verifiedOnly !== undefined) verifiedOnlyInput.checked = data.verifiedOnly;
    if (data.skipReplies !== undefined) skipRepliesInput.checked = data.skipReplies;
    if (data.minDelay) minDelayInput.value = data.minDelay;
    if (data.maxDelay) maxDelayInput.value = data.maxDelay;
    if (data.likeProbability !== undefined) likeProbabilityInput.value = data.likeProbability;
    if (data.maxComments !== undefined) maxCommentsInput.value = data.maxComments;
    if (data.myUsername) myUsernameInput.value = data.myUsername;

    // Reputation filters
    if (data.enableEthosFilter !== undefined) enableEthosFilter.checked = data.enableEthosFilter;
    if (data.minEthosScore !== undefined) minEthosScore.value = data.minEthosScore;
    if (data.maxEthosScore !== undefined) maxEthosScore.value = data.maxEthosScore;
    if (data.enableWallchainFilter !== undefined) enableWallchainFilter.checked = data.enableWallchainFilter;
    if (data.minWallchainScore !== undefined) minWallchainScore.value = data.minWallchainScore;
    if (data.maxWallchainScore !== undefined) maxWallchainScore.value = data.maxWallchainScore;
    if (data.enableKaitoFilter !== undefined) enableKaitoFilter.checked = data.enableKaitoFilter;
    if (data.minKaitoYaps !== undefined) minKaitoYaps.value = data.minKaitoYaps;
    if (data.maxKaitoYaps !== undefined) maxKaitoYaps.value = data.maxKaitoYaps;
    if (data.enableMoniFilter !== undefined) enableMoniFilter.checked = data.enableMoniFilter;
    if (data.minMoniScore !== undefined) minMoniScore.value = data.minMoniScore;
    if (data.maxMoniScore !== undefined) maxMoniScore.value = data.maxMoniScore;
    if (data.reputationLogic) reputationLogicInput.value = data.reputationLogic;
    if (data.reputationMissingPolicy) reputationMissingPolicyInput.value = data.reputationMissingPolicy;

    // Update UI
    [enableEthosFilter, enableWallchainFilter, enableKaitoFilter, enableMoniFilter].forEach(cb => {
      cb.dispatchEvent(new Event('change'));
    });
  });

  // Check Ollama status on load
  checkOllamaStatus();

  // Check Ollama button
  checkOllamaBtn.addEventListener('click', checkOllamaStatus);

  // Save settings
  saveBtn.addEventListener('click', () => {
    const settings = {
      ollamaUrl: ollamaUrlInput.value.trim(),
      ollamaModel: ollamaModelInput.value.trim(),
      geminiLanguage: languageInput.value,
      autoSend: autoSendInput.checked,
      autoLike: autoLikeInput.checked,
      verifiedOnly: verifiedOnlyInput.checked,
      skipReplies: skipRepliesInput.checked,
      minDelay: parseInt(minDelayInput.value) || 5,
      maxDelay: parseInt(maxDelayInput.value) || 15,
      likeProbability: parseInt(likeProbabilityInput.value) || 50,
      maxComments: parseInt(maxCommentsInput.value) || 0,
      myUsername: myUsernameInput.value.trim().replace('@', ''),
      // Reputation filters
      enableEthosFilter: enableEthosFilter.checked,
      minEthosScore: parseInt(minEthosScore.value) || 0,
      maxEthosScore: parseInt(maxEthosScore.value) || 0,
      enableWallchainFilter: enableWallchainFilter.checked,
      minWallchainScore: parseInt(minWallchainScore.value) || 0,
      maxWallchainScore: parseInt(maxWallchainScore.value) || 0,
      enableKaitoFilter: enableKaitoFilter.checked,
      minKaitoYaps: parseInt(minKaitoYaps.value) || 0,
      maxKaitoYaps: parseInt(maxKaitoYaps.value) || 0,
      enableMoniFilter: enableMoniFilter.checked,
      minMoniScore: parseInt(minMoniScore.value) || 0,
      maxMoniScore: parseInt(maxMoniScore.value) || 0,
      reputationLogic: reputationLogicInput.value,
      reputationMissingPolicy: reputationMissingPolicyInput.value
    };

    chrome.storage.sync.set(settings, () => {
      saveBtn.textContent = '✅ Saved!';
      saveBtn.style.background = '#00aa33';
      setTimeout(() => {
        saveBtn.textContent = '💾 Save Settings';
        saveBtn.style.background = '';
      }, 2000);
    });
  });

  async function checkOllamaStatus() {
    const statusDot = ollamaStatusEl.querySelector('.status-dot');
    const statusText = ollamaStatusEl.querySelector('span');
    
    statusDot.className = 'status-dot checking';
    statusText.textContent = 'CHECKING...';
    ollamaInfoEl.textContent = 'Connecting to Ollama...';
    ollamaInfoEl.className = 'info';

    try {
      let url = ollamaUrlInput.value.trim();
      if (!url) {
        throw new Error('No URL configured');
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
        statusText.textContent = hasModel ? 'ONLINE' : 'MODEL MISSING';
        
        if (hasModel) {
          ollamaInfoEl.innerHTML = `✅ Connected to Ollama<br>Models: ${models.length} available<br>Current: ${ollamaModelInput.value}`;
          ollamaInfoEl.className = 'info';
        } else {
          ollamaInfoEl.innerHTML = `⚠️ Model "${ollamaModelInput.value}" not found<br>Available: ${modelNames.join(', ') || 'none'}<br>Run: ollama pull ${ollamaModelInput.value}`;
          ollamaInfoEl.className = 'info error';
        }
      } else {
        throw new Error('HTTP ' + response.status);
      }
    } catch (error) {
      statusDot.className = 'status-dot offline';
      statusText.textContent = 'OFFLINE';
      ollamaInfoEl.className = 'info error';
      
      if (error.name === 'TimeoutError' || error.message.includes('timeout')) {
        ollamaInfoEl.innerHTML = `❌ Connection timeout<br>Start Ollama:<br><code>set OLLAMA_ORIGINS=* && ollama serve</code>`;
      } else if (error.message.includes('Failed to fetch')) {
        ollamaInfoEl.innerHTML = `❌ Cannot connect to Ollama<br>Start Ollama:<br><code>set OLLAMA_ORIGINS=* && ollama serve</code>`;
      } else {
        ollamaInfoEl.innerHTML = `❌ Error: ${error.message}`;
      }
    }
  }
});
