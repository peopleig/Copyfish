/* Personal fork, 2026-12-28. GPL-2.0; see LICENSE. */
(function () {
  'use strict';
  const jobId = new URL(location.href).searchParams.get('job');
  const status = document.getElementById('quick-status');
  const cancel = document.getElementById('quick-cancel');
  let ended = false;
  const send = (evt, extra = {}) => chrome.runtime.sendMessage({ evt, jobId, ...extra });
  const error = text => {
    ended = true;
    status.textContent = text;
    cancel.textContent = 'Close';
  };
  cancel.addEventListener('click', async () => {
    if (ended) { window.close(); return; }
    ended = true;
    window.CopyfishQuickOCR.cancel();
    await send('quick-cancel').catch(() => {});
    error('Cancelled. Start another capture when ready.');
  });
  document.getElementById('quick-settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
  document.addEventListener('copyfish-quick-result', async event => {
    if (ended) return;
    if (event.detail.error) {
      error(event.detail.error);
      await send('quick-error').catch(() => {});
      return;
    }
    ended = true;
    status.textContent = 'Opening Google Translate…';
    try {
      const result = await send('quick-success', { text: event.detail.text });
      if (result?.error) error(result.error);
    } catch (_) { error('Connection to Copyfish ended. Start another capture.'); }
  });
  send('quick-ready').then(result => {
    if (ended) return;
    if (!result?.image || result.error) { error(result?.error || 'Capture unavailable. Start another capture.'); return; }
    window.CopyfishQuickOCR.read(result.image);
    result.image = null;
  }).catch(() => error('Connection to Copyfish ended. Start another capture.'));
})();
