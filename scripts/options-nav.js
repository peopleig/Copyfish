/* Personal fork: Quick Translate tab, 2026-12-28; GPL-2.0. */
// Settings page shell: sticky left nav + one section at a time, driven by
// the location hash (#ocr, #local-ocr, #clipboard, #misc) — same pattern as the
// Ui.Vision settings page, so sections are deep-linkable.
(function () {
	'use strict';
	var TABS = [ 'quick', 'ocr', 'local-ocr', 'clipboard', 'misc' ];
	var DEFAULT_TAB = 'quick';

	function currentFromHash() {
		var key = (window.location.hash || '').replace(/^#/, '');
		return TABS.indexOf(key) !== -1 ? key : DEFAULT_TAB;
	}

	function select(key) {
		if (TABS.indexOf(key) === -1) key = DEFAULT_TAB;
		document.querySelectorAll('.settings-nav-item').forEach(function (a) {
			a.classList.toggle('active', a.getAttribute('data-tab') === key);
		});
		document.querySelectorAll('[data-tab-pane]').forEach(function (pane) {
			pane.style.display = pane.getAttribute('data-tab-pane') === key ? '' : 'none';
		});
	}

	// switch tabs programmatically (used by the "showXmoduleOption" deep link)
	window.cfSelectTab = function (key) {
		if (window.location.hash !== '#' + key) window.location.hash = key;
		select(key);
	};

	window.addEventListener('hashchange', function () {
		select(currentFromHash());
	});

	select(currentFromHash());

	// brand line: "Settings · v6.3.17" (like the Ui.Vision settings nav)
	try {
		var version = (window.browser || window.chrome).runtime.getManifest().version;
		var sub = document.querySelector('.settings-brand-sub');
		if (version && sub) sub.textContent = 'Settings · v' + version;
	} catch (e) {}
})();
