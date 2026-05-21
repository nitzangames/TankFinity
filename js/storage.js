let _saveTimer = 0;
let _pendingSave = null;

function _toPersist(gameData) {
  return { currentLevel: gameData.currentLevel, currentShots: gameData.currentShots };
}

async function loadProgress() {
  try {
    if (window.PlaySDK && typeof window.PlaySDK.load === 'function') {
      const raw = await window.PlaySDK.load('tankfinity:progress');
      if (raw) {
        const data = JSON.parse(raw);
        if (data && typeof data.currentLevel === 'number' && typeof data.currentShots === 'number') {
          return { currentLevel: data.currentLevel, currentShots: data.currentShots };
        }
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
    const json = JSON.stringify(payload);
    try {
      if (window.PlaySDK && typeof window.PlaySDK.save === 'function') {
        window.PlaySDK.save('tankfinity:progress', json);
      }
    } catch (e) { /* ignore */ }
    try {
      localStorage.setItem('tankfinity_progress', json);
    } catch (e) { /* ignore */ }
  }, balance.SAVE_DEBOUNCE_MS);
}
