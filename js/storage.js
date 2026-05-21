let _saveTimer = 0;
let _pendingSave = null;

function _toPersist(gameData) {
  return { currentLevel: gameData.currentLevel, currentShots: gameData.currentShots };
}

async function loadProgress() {
  try {
    if (window.PlaySDK && typeof window.PlaySDK.load === 'function') {
      const data = await window.PlaySDK.load();
      if (data && typeof data.currentLevel === 'number' && typeof data.currentShots === 'number') {
        return { currentLevel: data.currentLevel, currentShots: data.currentShots };
      }
    }
  } catch (e) { /* fall through */ }
  try {
    const raw = localStorage.getItem('tankfinity_progress');
    if (raw) {
      const data = JSON.parse(raw);
      if (typeof data.currentLevel === 'number' && typeof data.currentShots === 'number') {
        return { currentLevel: data.currentLevel, currentShots: data.currentShots };
      }
    }
  } catch (e) { /* fall through */ }
  return { currentLevel: 0, currentShots: 0 };
}

function saveProgress(gameData) {
  _pendingSave = _toPersist(gameData);
  if (_saveTimer) return;
  _saveTimer = setTimeout(() => {
    const payload = _pendingSave;
    _pendingSave = null;
    _saveTimer = 0;
    try {
      localStorage.setItem('tankfinity_progress', JSON.stringify(payload));
    } catch (e) { /* ignore */ }
    try {
      if (window.PlaySDK && typeof window.PlaySDK.save === 'function') {
        window.PlaySDK.save(payload);
      }
    } catch (e) { /* ignore */ }
  }, balance.SAVE_DEBOUNCE_MS);
}
