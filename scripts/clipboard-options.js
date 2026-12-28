// Show the XModule connection status in Clipboard settings.
// Clipboard access is a required extension permission; no runtime prompt.
(function () {
	'use strict';
	const api = window.browser || window.chrome;
	const xmoduleStatus = document.getElementById('clipboard-xmodule-status');
	const xmoduleHelp = document.getElementById('clipboard-xmodule-help');
	// Reuse the connection checks made by the Local OCR settings page.
	api.runtime.onMessage.addListener(function (message) {
		if (message.evt !== 'xmodule2_version' && message.evt !== 'xmodule2_version_error') return;
		const installed = message.evt === 'xmodule2_version' && !!message.version;
		xmoduleStatus.textContent = installed ? '✓ XModule installed' : 'XModule is not connected yet';
		xmoduleStatus.classList.toggle('is-complete', installed);
		xmoduleHelp.hidden = installed;
	});
	function checkNative() {
		if (window.location.hash === '#clipboard') {
			api.runtime.sendMessage({ evt: 'xmodule2GetVersion' }).catch(() => {});
		}
	}
	window.addEventListener('hashchange', checkNative);
	window.addEventListener('focus', checkNative);
})();
