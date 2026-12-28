/* Personal fork, 2026-12-28. GPL-2.0; see LICENSE. */
(function (root) {
  'use strict';

  function googleURL(text, target = 'en') {
    if (typeof text !== 'string' || !text.trim()) throw new Error('No text found. Select a clearer passage.');
    text = text.trim();
    if (text.length > 4000) throw new Error('Select a shorter passage (up to 4,000 characters).');
    const url = new URL('https://translate.google.com/');
    url.search = new URLSearchParams({ sl: 'auto', tl: target === 'hi' ? 'hi' : 'en', text, op: 'translate' });
    return url.href;
  }

  function popupBounds(area, saved) {
    const width = Math.min(area.width, Math.max(320, Math.round(saved?.width || 480)));
    const height = Math.min(area.height, Math.max(300, Math.round(saved?.height || 500)));
    return {
      width, height,
      left: Math.max(area.left, Math.min(area.left + area.width - width, Math.round(saved?.left ?? area.left + area.width - width - 16))),
      top: Math.max(area.top, Math.min(area.top + area.height - height, Math.round(saved?.top ?? area.top + area.height - height - 16)))
    };
  }

  function createController(api, capture) {
    let owner = null;
    let job = null;
    let opening = Promise.resolve();
    const ready = api.storage.session.get('quickTranslateOwner').then(data => {
      owner = data.quickTranslateOwner || null;
      // Image/text stay in memory only. A restarted worker must discard its old job.
    });
    const saveOwner = () => api.storage.session.set({ quickTranslateOwner: owner });
    const prefs = () => api.storage.local.get({ quickTranslateEnabled: true, quickTranslateTarget: 'en', quickTranslateBounds: null });
    const badge = text => api.action.setBadgeText({ text });
    const notify = message => api.notifications.create({ type: 'basic', iconUrl: 'images/copyfish-48.png', title: 'Quick Translate', message });
    const isCurrent = id => job && job.id === id;

    async function ownedWindow() {
      await ready;
      if (!owner) return null;
      try {
        const [win, tab] = await Promise.all([api.windows.get(owner.windowId), api.tabs.get(owner.tabId)]);
        if (win.type === 'popup' && tab.windowId === win.id) return win;
      } catch (_) { /* closed since last lookup */ }
      owner = null;
      await saveOwner();
      return null;
    }

    async function bounds(saved) {
      const displays = await api.system.display.getInfo();
      const area = (displays.find(d => d.isPrimary) || displays[0]).workArea;
      return popupBounds(area, saved);
    }

    async function showPage(id) {
      const win = await ownedWindow();
      const url = api.runtime.getURL('quick-translate.html') + '?job=' + encodeURIComponent(id);
      if (win) {
        await api.windows.update(win.id, { state: 'normal', focused: true });
        await api.tabs.update(owner.tabId, { url });
      } else {
        const p = await prefs();
        const created = await api.windows.create({ type: 'popup', url, focused: true, ...await bounds(p.quickTranslateBounds) });
        owner = { windowId: created.id, tabId: created.tabs[0].id };
        await saveOwner();
      }
    }

    async function finish(id) {
      if (!isCurrent(id)) return;
      job = null;
      await badge('');
    }

    async function start() {
      await ready;
      if (job) {
        await notify('Already reading a selection. Wait, or cancel in the popup.');
        return;
      }
      const id = crypto.randomUUID();
      job = { id, phase: 'capture', data: null, error: null };
      await badge('…');
      let previous;
      try {
        const win = await ownedWindow();
        if (win) {
          previous = win.state;
          await api.windows.update(win.id, { state: 'minimized' });
        }
        const image = await capture();
        if (!isCurrent(id)) return;
        if (job.cancelled) { await finish(id); return; }
        job.data = image;
        job.phase = 'reading';
        opening = showPage(id);
        await opening;
      } catch (err) {
        if (!isCurrent(id)) return;
        if (job.cancelled) { await finish(id); return; }
        if (err === 'cancelled' || err?.message === 'cancelled') {
          if (previous && await ownedWindow()) await api.windows.update(owner.windowId, { state: previous, focused: false });
          await finish(id);
          return;
        }
        job.data = null;
        job.phase = 'error';
        job.error = 'Capture failed: ' + (err?.message || String(err)) + '. Check XModule2 in Settings → Local OCR.';
        try { opening = showPage(id); await opening; }
        catch (_) { await notify(job.error); await finish(id); }
      }
    }

    async function message(request, sender) {
      await ready;
      await opening.catch(() => {});
      const page = api.runtime.getURL('quick-translate.html');
      if (sender.id !== api.runtime.id || sender.url?.split('?')[0] !== page || sender.tab?.id !== owner?.tabId) {
        return { error: 'Unrecognized processing page.' };
      }
      if (!isCurrent(request.jobId)) return { error: 'This lookup ended. Start another capture.' };
      const id = request.jobId;
      if (request.evt === 'quick-ready') {
        if (job.delivered) return { error: 'This selection has already been delivered. Start another capture.' };
        job.delivered = true;
        const response = { image: job.data, error: job.error };
        job.data = null;
        if (job.error) await finish(id);
        return response;
      }
      if (request.evt === 'quick-cancel') {
        await finish(id);
        return { ok: true };
      }
      if (request.evt === 'quick-error') {
        await finish(id);
        return { ok: true };
      }
      if (request.evt === 'quick-success') {
        if (job.phase !== 'reading' || !job.delivered) return { error: 'Selection is not ready.' };
        let url;
        try { url = googleURL(request.text, (await prefs()).quickTranslateTarget); }
        catch (err) { await finish(id); return { error: err.message }; }
        // Validate ownership again: closing the popup must never reopen it.
        if (!await ownedWindow() || !isCurrent(id)) return { error: 'Popup closed.' };
        await finish(id); // release the job before destroying the processing document
        try { await api.tabs.update(owner.tabId, { url }); return { ok: true }; }
        catch (_) { return { error: 'Could not open Google Translate. Check your connection and capture again.' }; }
      }
      return { error: 'Unknown request.' };
    }

    async function allowsOCR(request, sender) {
      await ready;
      return !!(sender.id === api.runtime.id && sender.tab?.id === owner?.tabId &&
        sender.url?.split('?')[0] === api.runtime.getURL('quick-translate.html') &&
        isCurrent(request.quickJobId) && job.phase === 'reading' && job.delivered);
    }

    async function removed(windowId) {
      await ready;
      if (owner?.windowId !== windowId) return;
      if (job?.phase === 'capture') job.cancelled = true;
      else if (job) await finish(job.id);
      owner = null;
      await saveOwner();
    }

    async function remember(win) {
      await ready;
      if (owner?.windowId !== win.id || win.state !== 'normal') return;
      const { left, top, width, height } = win;
      await api.storage.local.set({ quickTranslateBounds: { left, top, width, height } });
    }

    async function reset() {
      await api.storage.local.remove('quickTranslateBounds');
      if (await ownedWindow()) {
        await api.windows.update(owner.windowId, { state: 'normal' });
        await api.windows.update(owner.windowId, await bounds(null));
      }
    }
    return { start, message, removed, remember, reset, prefs, allowsOCR };
  }

  root.CopyfishQuickTranslate = { googleURL, popupBounds, createController };
  if (typeof module !== 'undefined') module.exports = root.CopyfishQuickTranslate;
})(globalThis);
