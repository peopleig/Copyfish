// Chrome's service worker has no clipboard DOM. Copy in this extension-owned
// document so page listeners and background-tab selection cannot interfere.
chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
	if (request.target !== 'copyfish-offscreen' || request.evt !== 'writeClipboard') return;
	const field = document.createElement('textarea');
	let success = false;
	try {
		if (typeof request.text !== 'string') throw new Error('Expected text');
		document.body.appendChild(field);
		field.value = request.text;
		field.select();
		if (document.execCommand('copy')) {
			// A successful command alone is not proof that the clipboard changed.
			field.value = '';
			field.select();
			success = document.execCommand('paste') &&
				field.value === request.text.replace(/\r\n?/g, '\n');
		}
	} catch (e) { }
	finally { field.remove(); }
	sendResponse({ success: success });
});

// Detect the browser color scheme for the dark-mode toolbar icon.

try {
	var darkMq = window.matchMedia('(prefers-color-scheme: dark)');
	var reportScheme = function () {
		chrome.runtime.sendMessage({ evt: 'colorSchemeChanged', dark: darkMq.matches });
	};
	reportScheme();
	darkMq.addEventListener('change', reportScheme);
} catch (e) { }
