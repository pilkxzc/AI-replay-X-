document.addEventListener('DOMContentLoaded', () => {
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

  // Load saved settings
  chrome.storage.sync.get([
    'ollamaUrl', 'ollamaModel', 'geminiLanguage', 'autoSend', 'autoLike',
    'verifiedOnly', 'skipReplies', 'minDelay', 'maxDelay', 'likeProbability',
    'maxComments', 'myUsername'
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
      myUsername: myUsernameInput.value.trim().replace('@', '')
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
