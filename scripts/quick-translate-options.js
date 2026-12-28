/* Personal fork, 2026-12-28. GPL-2.0; see LICENSE. */
(async function () {
  const enabled = document.getElementById('quick-enabled');
  const target = document.getElementById('quick-target');
  const prefs = await chrome.storage.local.get({ quickTranslateEnabled: true, quickTranslateTarget: 'en' });
  enabled.checked = prefs.quickTranslateEnabled;
  target.value = prefs.quickTranslateTarget;
  enabled.addEventListener('change', () => chrome.storage.local.set({ quickTranslateEnabled: enabled.checked }));
  target.addEventListener('change', () => chrome.storage.local.set({ quickTranslateTarget: target.value }));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.quickTranslateTarget) target.value = changes.quickTranslateTarget.newValue;
  });
  document.getElementById('quick-reset').addEventListener('click', async () => {
    const result = await chrome.runtime.sendMessage({ evt: 'quick-reset-popup' });
    document.getElementById('quick-reset-status').textContent = result?.error || 'Popup reset to bottom-right.';
  });
})();
