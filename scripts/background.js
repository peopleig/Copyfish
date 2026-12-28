/* Personal fork: Quick Translate routing, 2026-12-28; GPL-2.0. */
var TAB_AVAILABILITY_TIMEOUT = 150;
const isFirefox = typeof InstallTrigger !== 'undefined';
const isFirefoxBrowser = chrome.runtime.getURL('').startsWith('moz-extension://');
const isChromeBrowser = chrome.runtime.getURL('').startsWith('chrome-extension://');
let intialTab = 0;
var appConfigSettings = {};
function decodeBase64(s) {
	return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/[^A-Za-z0-9+/=]/g, '')), c => c.charCodeAt(0)));
}


function deferred() {
	let thens = []
	let catches = []

	let status
	let resolvedValue
	let rejectedError

	return {
		resolve: value => {
			status = 'resolved'
			resolvedValue = value
			thens.forEach(t => t(value))
      thens = [] // Avoid memleaks.
  },
  reject: error => {
  	status = 'rejected'
  	rejectedError = error
  	catches.forEach(c => c(error))
      catches = [] // Avoid memleaks.
  },
  then: cb => {
  	if (status === 'resolved') {
  		cb(resolvedValue)
  	} else {
  		thens.unshift(cb)
  	}
  },
  catch: cb => {
  	if (status === 'rejected') {
  		cb(rejectedError)
  	} else {
  		catches.unshift(cb)
  	}
  },
}
}

if (typeof browser != 'object') {
	browser = chrome;
}
if (typeof importScripts === 'function') {
	importScripts("crossbrowser.js", "genlib.js", "chromereload.js", "quick-translate.js");
}

/*
 * how does the enable/disable icon work?
 * Ans: website:document.ready -> 'ready' message to background -> enables icon
 *
 * how does clicking on the extension icon work?
 * Ans: action:onclick -> 'enableselection' event to specific tab -> selection enabled in that tab
 */
 var activeOnTab = {};
 // "Just updated" flag. The MV3 service worker is killed after ~30s idle, so an
 // in-memory boolean set in onInstalled(UPDATE) was gone long before the user's
 // next icon click and the What's New page was almost never shown. The flag is
 // persisted in storage.local and re-read on each click via openWhatsNewIfPending().
 var isUpdated = false;
 const WHATSNEW_FLAG = 'showWhatsNew';
 browser.storage.local.get({ [WHATSNEW_FLAG]: false }, function (r) {
 	if (r && r[WHATSNEW_FLAG]) isUpdated = true;
 });
 const screenshotDelay = 3000;
 let nextInvocationId = 0;
 let port = null;
 let portResolveList = {};
 let fileaccessPort = null;
 let params;
 let totalSize;
 let optionsTabId;
 let imageURI = '';
 let imagepath;
 let errorConnect = false;
 let fileaccessConnectError = false;

 const setBadge = function (textLabel, tabId) {
 	browser.action.setBadgeText({ text: textLabel, tabId: tabId });
 	if (textLabel) {
 		browser.action.setBadgeBackgroundColor({ color: "#0366d6" });
		browser.action.setBadgeTextColor && browser.action.setBadgeTextColor({ color: "white" }); // Probably not supported in chrome
	}
}


const getFileAccessVersion = () => {
	invokeAsync('get_version').
	then(result => {
		browser.runtime.sendMessage({ evt: 'fileaccess_module_version', version: result });
	}).catch(err => {});
}
const checkOsisMac= () => {
	if (navigator.platform.indexOf('Mac') > -1) {
		return true;
	}else{
		return false;
	}
}

const fileaccessGetVersionLocal = () => {
	getLocalOcrPath().then(path => {
		const isMac =checkOsisMac();
		if (isMac) {
			var filepath =  path+'/ocr3';
		}else{
			var filepath = path+'\\ocrexe\\ocrcl1.exe';	
		}
		
		invokeAsync('get_version', { fileName: filepath}).
		then(result => browser.runtime.sendMessage({ evt: 'fileaccess_module_version_local', version: result }));
	})
}
const fetchLocalFiles = (fileUrl) => {
	return new Promise(resolve => {
		fetch(fileUrl)
		.then(response => response.text())
		.then(data => {
			resolve(data);
		});

	});
}
const getLocalOcrPath = () => {
	return new Promise((resolve, reject) => {
		invokeAsync('get_special_folder_path', 'UserProfile').
		then(folder => {
			if (navigator.platform.indexOf('Mac') > -1) {
				resolve('/Library/uivision-xmodules/2.2.2/xmodules');
				///Mac
			}else{
				resolve(folder+'\\AppData\\Roaming\\UI.Vision\\XModules\\ocr');
				///Windows
			}
		}).catch(reject);
	});

}
const testFileAccess = () => {
	var file;
	invokeAsync('get_special_folder_path', 'UserProfile').
	then(folder => {
		file = folder + (folder[ 0 ] === '/' ? '/' : '\\') + 'a9t9fileaccesstest';
		return invokeAsync('write_all_text', { path: file, content: '' });
	}).
	then(writeOk => {
		if (writeOk)
			return invokeAsync('delete_file', { path: file });
		return Promise.reject('can not create file');
	}).
	then(deleteOk => {
		if (deleteOk)
			browser.runtime.sendMessage({ evt: 'fileaccess_module_test', result: true });
		else
			return Promise.reject('can not delete file');
	}).
	catch(() => browser.runtime.sendMessage({ evt: 'fileaccess_module_test', result: false }));
}

const testFileAccessOcrLocal = () => {
	var file;

	getLocalOcrPath().then(path => {
		const isMac = checkOsisMac();
		const filepath   = isMac ? path+'/ocr3'                    : path+'\\ocrexe\\ocrcl1.exe';
		const targetpath = isMac ? path+'/localfileaccesstest.txt' : path+'\\localfileaccesstest.txt';
		params = { fileName: filepath, path: targetpath, content: '', waitForExit: true };
		invokeAsync('write_all_text', params).
		then(writeOk => {
			if (writeOk)
				return invokeAsync('delete_file', isMac ? { path: targetpath } : { fileName: filepath, path: targetpath });
			return Promise.reject('can not create file');
		}).
		then(deleteOk => {
			if (deleteOk)
				browser.runtime.sendMessage({ evt: 'fileaccess_module_test_local', result: true });
			else
				return Promise.reject('can not delete file');
		}).
		catch(() => browser.runtime.sendMessage({ evt: 'fileaccess_module_test_local', result: false }));
	}).
	catch(() => browser.runtime.sendMessage({ evt: 'fileaccess_module_test_local', result: false }));
}

const onMessageReceiveFromDesktopCapture = (message) => {
	if (!message.result) {
		return;
	}
};
const connectAsync = () => {
	errorConnect = false;
	port = browser.runtime.connectNative("com.a9t9.kantu.file_access");
	port.onMessage.addListener(function (msg) {

		var id = msg.id;
		if (portResolveList[ id ]) {
			portResolveList[ id ](msg.result);
			delete portResolveList[ id ];
		}
		if ( msg.result.exitCode == undefined) {

			try {


				if (typeof msg.result === "object") {
					browser.storage.sync.get({
						ocrEngine: 'OcrSpaceSecond'
					}, function (items) {


						imageURI = btoa(atob(imageURI) + atob(msg.result.buffer))
						if (msg.result.rangeEnd >= totalSize || msg.result.rangeEnd <= msg.result.rangeStart) {
							msg.result.buffer = imageURI;
							browser.tabs.sendMessage(optionsTabId, {
								evt: 'desktopcaptureData',
								imagepath:imagepath,
								ocrEngine:items.ocrEngine,
								result: msg.result
							});
							if (items.ocrEngine !== "OcrLocal") {
								invokeAsync("delete_file", { path: imagepath });
							}

						} else {
							params = {
								path: imagepath,
								rangeStart: msg.result.rangeEnd
							}
							invokeAsync("read_file_range", params);
						}      	
					})

				} else if (typeof msg.result === "number") {

					totalSize = msg.result;
					invokeAsync("read_file_range", params);
				}	

			} catch (e) {
				return false
			}

		}

	});
	port.onDisconnect.addListener(function () {
		errorConnect = true;
		//
	});
}
function isLetter(str) {
	try {
		return str.match(/[a-z]/i);
	} catch (e) {
		return false
	}
}
const invokeAsync = (method, params) => {
	try {
		const id = nextInvocationId++;
		const requestObject = {
			id: id,
			method: method,
			params: params
		};
		return new Promise(resolve => {
			portResolveList[ id ] = resolve;
			port.postMessage(requestObject);
		});
	}
	catch (err) {
		console.log('error occured', err);
		return Promise.reject(err);
	}
};
connectAsync();

/*
 * XModule2 (Ui.Vision Desktop Automation): ONE native app that serves file
 * access, desktop screenshots and local OCR on Windows, Mac and Linux.
 * Same wire shape as the old modules ({id, method, params} -> {id, result}),
 * but errors come back as responses ({id, error: {message}}) and the
 * connection stays usable - no reconnect dance needed.
 */
// Copyfish first tries its OWN host registration, then falls back to the
// shared Ui.Vision one (same exe; machines with only the standard install
// keep working)
const XMODULE2_HOSTS = [ 'com.a9t9.copyfish.xmodule2', 'com.a9t9.uivision.xmodule2' ];
let xmodule2HostIndex = 0;
let xmodule2EverConnected = false;
let xmodule2Port = null;
let xmodule2ResolveList = {};
let xmodule2NextId = 0;

const xmodule2Connect = () => {
	const port = browser.runtime.connectNative(XMODULE2_HOSTS[ xmodule2HostIndex ]);
	xmodule2Port = port;
	xmodule2Port.onMessage.addListener(function (msg) {
		xmodule2EverConnected = true;
		const pending = xmodule2ResolveList[ msg.id ];
		if (!pending) {
			return;
		}
		delete xmodule2ResolveList[ msg.id ];
		if (msg.error) {
			pending.reject(new Error(msg.error.message || 'XModule2 error'));
		} else {
			pending.resolve(msg.result);
		}
	});
	xmodule2Port.onDisconnect.addListener(function () {
		// A deliberate respawn (permission-status poll) may already have
		// created a NEW port by the time the OLD port's disconnect event
		// arrives - never let the stale event clobber the live connection
		// or reject its pending calls.
		if (xmodule2Port !== port) return;
		// host not installed or crashed - fail all pending calls with the
		// browser's real reason ("host not found" / "forbidden" / "exited")
		var why = (browser.runtime.lastError && browser.runtime.lastError.message) ||
			(port && port.error && port.error.message) ||
			'XModule2 not connected';
		xmodule2Port = null;
		// this host name never answered - try the next registration on the
		// following call
		if (!xmodule2EverConnected && xmodule2HostIndex < XMODULE2_HOSTS.length - 1) {
			xmodule2HostIndex++;
		}
		Object.keys(xmodule2ResolveList).forEach(id => {
			xmodule2ResolveList[ id ].reject(new Error(why));
			delete xmodule2ResolveList[ id ];
		});
	});
};

const xmodule2Invoke = (method, params) => {
	try {
		if (!xmodule2Port) {
			xmodule2Connect();
		}
		// remember which host name this call went out on: if it fails because
		// THAT registration is missing (onDisconnect advanced the index), the
		// same call deserves one silent retry on the fallback host — without
		// this, the options page shows "Not installed" on first load and only
		// a manual "Test it" (= second attempt) reaches the Ui.Vision host
		const hostAtCall = xmodule2HostIndex;
		const id = 'xm2_' + (xmodule2NextId++);
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				const pending = xmodule2ResolveList[id];
				delete xmodule2ResolveList[id];
				if (pending) pending.reject(new Error('XModule2 timed out: ' + method));
				// Release a stuck selector/host before another capture can start.
				const stuck = xmodule2Port;
				xmodule2Port = null;
				Object.keys(xmodule2ResolveList).forEach(key => {
					xmodule2ResolveList[key].reject(new Error('XModule2 disconnected after timeout'));
					delete xmodule2ResolveList[key];
				});
				if (stuck) stuck.disconnect();
			}, method === 'select_region' ? 120000 : 30000);
			xmodule2ResolveList[ id ] = {
				resolve: value => { clearTimeout(timer); resolve(value); },
				reject: err => { clearTimeout(timer); reject(err); }
			};
			try { xmodule2Port.postMessage({ id: id, method: method, params: params || {} }); }
			catch (err) { delete xmodule2ResolveList[id]; clearTimeout(timer); reject(err); }
		}).catch(err => {
			if (!xmodule2EverConnected && xmodule2HostIndex > hostAtCall) {
				return xmodule2Invoke(method, params);
			}
			throw err;
		});
	}
	catch (err) {
		return Promise.reject(err);
	}
};

// Fire-and-forget broadcast to the extension pages. sendMessage returns a
// promise that can REJECT long after the fact (Firefox: "Promised response
// from onMessage listener went out of scope" when a receiver page held the
// channel open and went away) — swallow it here so a delivery problem is
// never mistaken for a native-host failure by a caller's catch().
const xm2Notify = (msg) => {
	try { browser.runtime.sendMessage(msg).catch(() => {}); } catch (e) { }
};

const xmodule2GetVersion = () => {
	// then(ok, err) instead of then().catch(): the error branch must fire
	// ONLY for a failed get_version, never for a failed broadcast
	xmodule2Invoke('get_version').then(
		version => xm2Notify({ evt: 'xmodule2_version', version: version }),
		err => xm2Notify({
			evt: 'xmodule2_version_error',
			error: (err && err.message) || String(err)
		})
	);
};

// round-trip a test file through the user profile folder, like the old FileAccess test
const xmodule2TestFileAccess = () => {
	var file;
	xmodule2Invoke('get_special_folder_path', { folder: 0 }).
	then(folder => {
		file = folder + (folder[ 0 ] === '/' ? '/' : '\\') + 'a9t9fileaccesstest';
		return xmodule2Invoke('write_all_text', { path: file, content: '' });
	}).
	then(writeOk => {
		if (writeOk)
			return xmodule2Invoke('delete_file', { path: file });
		return Promise.reject('can not create file');
	}).
	then(deleteOk => {
		if (deleteOk)
			xm2Notify({ evt: 'xmodule2_fileaccess_test', result: true });
		else
			return Promise.reject('can not delete file');
	}).
	catch(() => xm2Notify({ evt: 'xmodule2_fileaccess_test', result: false }));
};

// Local OCR: one in-process ocr_image call on the XModule2 host.
// Two engines, both served by the host:
//  - Local Fast (OcrLocalFast): engine 'ocrs' - the cross-platform ocrs
//    engine built into the host, identical recognition on every OS.
//    Latin script only; no language selection.
//  - Local System (OcrLocal): the host's platform engine (Windows =
//    Windows.Media.Ocr, Mac = Apple Vision, Linux = ocrs) with the
//    user-selected language.
// Maps the host's {text, lines[{text, words[{text, rect}]}]} result to the
// OCR.space shape ({ParsedResults[0].ParsedText/.TextOverlay}) that the
// result window and text overlay already consume.
// legacy 3-letter OCR language codes (stored settings) -> BCP-47 tags the host understands
const XM2_LANG_MAP = {
	eng: 'en', ger: 'de', fre: 'fr', spa: 'es', ita: 'it', por: 'pt', dut: 'nl',
	pol: 'pl', rus: 'ru', jpn: 'ja', kor: 'ko', chs: 'zh-Hans', cht: 'zh-Hant',
	ara: 'ar', dan: 'da', fin: 'fi', gre: 'el', hun: 'hu', nor: 'no', swe: 'sv',
	tur: 'tr', ce: 'cs'
};

const xmodule2OcrImage = (dataURI, language, engine) => {
	const base64Image = (dataURI || '').split(',')[ 1 ] || '';
	const ocrParams = { content: base64Image };
	if (engine) {
		ocrParams.engine = engine;
	}
	const tag = XM2_LANG_MAP[ language ] || language;
	if (tag && tag !== 'auto') {
		ocrParams.language = tag;
	}
	return xmodule2Invoke('ocr_image', ocrParams).then(ocr => {
		const lines = ((ocr && ocr.lines) || []).map(line => {
			const words = (line.words || []).map(w => ({
				WordText: w.text,
				Left: w.rect.x,
				Top: w.rect.y,
				Width: w.rect.width,
				Height: w.rect.height
			}));
			return {
				LineText: line.text,
				Words: words,
				MaxHeight: words.length ? Math.max(...words.map(w => w.Height)) : 0,
				MinTop: words.length ? Math.min(...words.map(w => w.Top)) : 0
			};
		});
		// use the host's flat text VERBATIM - same as Ui.Vision does, so
		// Copyfish doubles as a live test of the host's OCR contract
		// (text = line texts joined with \n, host >= 2.0.7)
		const parsedText = (ocr && ocr.text) || '';
		return {
			IsErroredOnProcessing: false,
			OCRExitCode: 0,
			ParsedResults: [ {
				ParsedText: parsedText,
				TextOverlay: { HasOverlay: lines.length > 0, Lines: lines }
			} ]
		};
	});
};

// The ocrs engine loads its two .rten model files from disk; the host ships
// without them and has no HTTP client. On the first Local Fast OCR the host
// answers 'ocr_models_missing...' - then the extension downloads the models
// once (~12MB total) and hands the bytes over via ocr_install_models. The
// mirror sends Access-Control-Allow-Origin: *, so no host_permissions entry
// is needed. Native messaging extension->host takes multi-MB payloads fine
// (the ~1MB frame limit is host->extension only).
const OCRS_MODELS_CDN = 'https://download.ui.vision/x2/ocrs/';

const arrayBufferToBase64 = (buf) => {
	const bytes = new Uint8Array(buf);
	const CHUNK = 0x8000; // String.fromCharCode chokes on multi-MB argument lists
	let bin = '';
	for (let i = 0; i < bytes.length; i += CHUNK) {
		bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
	}
	return btoa(bin);
};

let xmodule2OcrsModelInstall = null; // in-flight install, shared by parallel OCR calls

const xmodule2InstallOcrsModels = () => {
	if (xmodule2OcrsModelInstall) return xmodule2OcrsModelInstall;
	const fetchModel = (name) => fetch(OCRS_MODELS_CDN + name).then(r => {
		if (!r.ok) return Promise.reject(new Error('ocrs model download failed: ' + name + ' (HTTP ' + r.status + ')'));
		return r.arrayBuffer();
	}).then(arrayBufferToBase64);
	xmodule2OcrsModelInstall =
		Promise.all([ fetchModel('text-detection.rten'), fetchModel('text-recognition.rten') ]).
		then(([ detection, recognition ]) => xmodule2Invoke('ocr_install_models', {
			detection: detection,
			recognition: recognition
		})).
		finally(() => { xmodule2OcrsModelInstall = null; });
	return xmodule2OcrsModelInstall;
};

// Local Fast = ocrs on the host; installs the models on first use, then retries
const xmodule2OcrImageLocalFast = (dataURI) => {
	return xmodule2OcrImage(dataURI, null, 'ocrs').catch(err => {
		const msg = String((err && err.message) || err);
		if (msg.indexOf('ocr_models_missing') === -1) return Promise.reject(err);
		return xmodule2InstallOcrsModels().then(() => xmodule2OcrImage(dataURI, null, 'ocrs'));
	});
};

// read a captured file back in 512KB ranges (single host responses stay under
// the browser's ~1MB native messaging frame limit); rangeEnd <= rangeStart = EOF
const xmodule2ReadFileAsDataUrl = (path) => {
	return xmodule2Invoke('get_file_size', { path: path }).then(size => {
		if (!size || size > 16 * 1024 * 1024) return null; // skip absurdly large captures
		let bin = '';
		const loop = (start) => xmodule2Invoke('read_file_range', { path: path, rangeStart: start }).then(r => {
			if (!r || !r.buffer || r.rangeEnd <= start) return;
			bin += atob(r.buffer);
			if (r.rangeEnd >= size) return;
			return loop(r.rangeEnd);
		});
		return loop(0).then(() => bin ? 'data:image/png;base64,' + btoa(bin) : null);
	}).catch(() => null);
};

// capture_desktop saves a real screenshot and answers with its path;
// the preview shows the user WHAT was captured, like the Ui.Vision settings do
const xmodule2TestScreenshot = () => {
	xmodule2Invoke('capture_desktop', {}).
	then(path => {
		if (!path) {
			xm2Notify({ evt: 'xmodule2_screenshot_test', result: false });
			return;
		}
		xmodule2ReadFileAsDataUrl(path).then(preview => {
			xm2Notify({ evt: 'xmodule2_screenshot_test', result: true, preview: preview || '' });
			xmodule2Invoke('delete_file', { path: path }).catch(() => {});
		});
	}).
	catch(() => xm2Notify({ evt: 'xmodule2_screenshot_test', result: false }));
};
function updateIcons() {
	for (var tabId in activeOnTab) {
		if (activeOnTab.hasOwnProperty(tabId)) {
			// if (activeOnTab[tabId]) {
			// 	disableIcon(+tabId);
			// } else {
				enableIcon(+tabId);
			//}
		}
	}
	browser.tabs.query({}, function (tabs) {
		for (var i = 0; i < tabs.length; i++) {
			var tab = tabs[ i ];
			//if (/^chrome:/.test(tab.url)) {
			//	disableIcon(tab.id);
			// else {
				enableIcon(tab.id);
			//	}
		}
	});
}

function onInstallActiveTab() {
	browser.tabs.query({}, function (tabs) {
		for (var i = 0; i < tabs.length; i++) {
			var tab = tabs[ i ];
			if (tab && tab.active && tab.id) {
				intialTab = tab.id;
			}
		}
	});
}


function enableIcon(tabId) {
	activeOnTab[ tabId ] = true;
	browser.action.enable(tabId);
	// if (isUpdated) {
	// 	browser.action.setIcon({
	// 		'path': {	// new text icon
	// 				"16": "images/copyfish-16.png",
	// 				"32": "images/copyfish-32.png",
	// 				"48": "images/copyfish-48.png",
	// 				"128": "images/copyfish-128.png"
	// 		},
	// 		tabId: tabId
	// 	});
	// 	setBadge('New',tabId);
	// } 
	// else {
	// 	browser.action.setIcon({
	// 		'path': {
	// 				"16": "images/copyfish-16.png",
	// 				"32": "images/copyfish-32.png",
	// 				"48": "images/copyfish-48.png",
	// 				"128": "images/copyfish-128.png"
	// 		},
	// 		tabId: tabId
	// 	});
	// 	setBadge('',tabId);
	// }
}
function disableIcon(tabId) {
	activeOnTab[ tabId ] = false;
	browser.action.disable(tabId);
	browser.action.setIcon({
		'path': {	// disabled icon here need to add text
			"16": "images/copyfish-16.png",
			"32": "images/copyfish-32.png",
			"48": "images/copyfish-48.png",
			"128": "images/copyfish-128.png"
		},
		tabId: tabId
	});
}
// The PRO/PRO+ license system was removed (2026-08-31): there is no more
// paid plan, every feature is available to everyone. Clear the leftovers a
// paid install may still have in sync storage - a stored 'key' used to
// trigger a daily online check that could reset the OCR engine choice.
browser.storage.sync.remove([ 'key', 'status', 'lastPlanCheck', 'google_ocr_api_url', 'google_ocr_api_key' ]);


// Share one offscreen document between the toolbar theme watcher and the
// browser clipboard fallback. Never copy through the originating web page.
let offscreenCreation = null;
const ensureOffscreenDocument = () => {
	if (offscreenCreation) return offscreenCreation;
	offscreenCreation = (async () => {
		const offscreenUrl = browser.runtime.getURL('offscreen.html');
		if (chrome.runtime.getContexts) {
			const contexts = await chrome.runtime.getContexts({
				contextTypes: [ 'OFFSCREEN_DOCUMENT' ], documentUrls: [ offscreenUrl ]
			});
			if (contexts.length) return;
		} else {
			const clients = await self.clients.matchAll({ includeUncontrolled: true });
			if (clients.some(client => client.url === offscreenUrl)) return;
		}
		await chrome.offscreen.createDocument({
			url: 'offscreen.html',
			reasons: [ 'MATCH_MEDIA', 'CLIPBOARD' ],
			justification: 'Detect the toolbar color scheme and copy OCR text to the clipboard'
		});
	})().finally(() => { offscreenCreation = null; });
	return offscreenCreation;
};

// Serialize writes and readbacks so two Copyfish dialogs cannot verify each
// other's text. XModule works independently of page focus and copy handlers.
let clipboardQueue = Promise.resolve();
const copyTextToClipboard = (text) => {
	if (typeof text !== 'string') return Promise.resolve({ success: false });
	const copy = async () => {
		try {
			const written = await xmodule2Invoke('write_clipboard_text', { text: text });
			if (written === true && await xmodule2Invoke('read_clipboard_text') === text) {
				return { success: true, method: 'xmodule' };
			}
		} catch (e) { /* missing, older or unavailable host: try the browser */ }
		try {
			if (isFirefoxBrowser) {
				await navigator.clipboard.writeText(text);
				if (await navigator.clipboard.readText() !== text) throw new Error('Clipboard mismatch');
			} else {
				await ensureOffscreenDocument();
				const result = await browser.runtime.sendMessage({
					target: 'copyfish-offscreen', evt: 'writeClipboard', text: text
				});
				if (!result || !result.success) throw new Error('Clipboard write failed');
			}
			return { success: true, method: 'browser' };
		} catch (e) {
			return { success: false };
		}
	};
	const result = clipboardQueue.then(copy);
	clipboardQueue = result.catch(() => {});
	return result;
};

// dark-mode toolbar icon: light fish on dark browser themes. The scheme comes
// from the offscreen document (Chrome; no matchMedia in the service worker)
// or directly from the background event page (Firefox).
const setToolbarIcon = (dark) => {
	const name = dark ? 'copyfish-dark' : 'copyfish';
	try {
		browser.action.setIcon({
			path: {
				16: `images/${name}-16.png`,
				32: `images/${name}-32.png`,
				48: `images/${name}-48.png`,
				128: `images/${name}-128.png`
			}
		});
	} catch (e) { }
};

if (typeof window !== 'undefined' && window.matchMedia) {
	// Firefox event page: detect and follow the scheme directly
	try {
		const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
		setToolbarIcon(darkMq.matches);
		darkMq.addEventListener('change', e => setToolbarIcon(e.matches));
	} catch (e) { }
} else {
	// Chrome: the offscreen document reports colorSchemeChanged on load and
	// on every change - make sure it exists whenever the worker starts
	ensureOffscreenDocument().catch(() => {});
}

// Windows: the SYSTEM snipping overlay (the Win+Shift+S UI) via ms-screenclip.
// The snipped region lands on the clipboard; the host (2.0.13+) does the
// clipboard work - poll its cheap sequence counter and read the image once it
// moves (no more offscreen-document paste hack). The read answers a PNG file
// path, same contract as capture_desktop. No selection within the timeout =
// cancel; a pre-2.0.13 host rejects on the first call and captureDesktopFile
// degrades to the built-in full-desktop capture.
const captureViaWindowsSnip = () => {
	return xmodule2Invoke('get_clipboard_sequence', {}).then(seqBefore =>
		xmodule2Invoke('run_process', {
			fileName: 'explorer.exe',
			arguments: 'ms-screenclip:',
			waitForExit: false
		}).then(() => new Promise((resolve, reject) => {
			let waited = 0;
			let done = false;
			const finish = (fn) => { if (done) return; done = true; clearInterval(iv); fn(); };
			const iv = setInterval(() => {
				waited += 800;
				xmodule2Invoke('get_clipboard_sequence', {}).then(seq => {
					if (seq !== seqBefore) {
						// any copy bumps the counter - only an actual image ends
						// the wait; a stray text copy just moves the baseline
						return xmodule2Invoke('read_clipboard_image', {}).then(
							path => finish(() => resolve(path)),
							() => { seqBefore = seq; }
						);
					}
				}).catch(() => { /* transient host hiccup - keep polling */ }).then(() => {
					if (waited >= 60000) {
						finish(() => reject('cancelled'));
					}
				});
			}, 800);
		}))
	);
};

// Windows, host 2.1.27+: the host's OWN area picker. select_region dims the
// screen, the user drags a rectangle over the live desktop (Esc cancels),
// and capture_desktop crops the capture to the answered rect - no OS tool
// involved. This replaced ms-screenclip: Windows 11's modern Snipping Tool
// auto-saves every snip to Pictures\Screenshots (Joshua's report, 2026-09)
// and the legacy tool Copyfish 6 used is gone from Windows 11. An older host
// answers "Unknown method" and captureViaWindowsSelector falls back to the
// snip flow above.
// captureVisible: the picker must stay a normal, capturable window - a
// remote-desktop viewer (AnyDesk, RDP, TeamViewer) only ever shows a screen
// capture, and a capture-excluded picker is invisible there (field report
// 2026-09-16). Hosts 2.1.27-2.1.33 exclude it unless asked; 2.1.34+ always show it.
const captureViaHostSelector = () => {
	return xmodule2Invoke('select_region', { captureVisible: true }).then(sel => {
		if (!sel || sel.cancelled) {
			return Promise.reject('cancelled');
		}
		return xmodule2Invoke('capture_desktop', {
			rect: { x: sel.x, y: sel.y, width: sel.width, height: sel.height }
		});
	});
};

const captureViaWindowsSelector = () => {
	return captureViaHostSelector().catch(err => {
		if (err === 'cancelled') {
			return Promise.reject(err);
		}
		return captureViaWindowsSnip();
	});
};

// Mac: the OS's own region selector (the Cmd+Shift+4 UI) via the built-in
// screencapture CLI, spawned through the XModule2 host. It runs under the
// host's existing Screen Recording grant, so no new permission is needed.
// Esc leaves no file behind -> 'cancelled'; a failed spawn falls back to a
// full-desktop XModule2 capture.
const captureViaMacSelector = () => {
	const file = '/tmp/copyfish_capture_' + Date.now() + '.png';
	return xmodule2Invoke('run_process', {
		fileName: '/usr/sbin/screencapture',
		arguments: '-i -x ' + file,
		waitForExit: true
	}).
	then(() => xmodule2Invoke('file_exists', { path: file })).
	then(exists => {
		if (!exists) {
			return Promise.reject('cancelled');
		}
		return file;
	}, () => xmodule2Invoke('capture_desktop', {}));
};

// Native region selector on every desktop OS, all via XModule2 - the classic
// modules are NOT used: Windows = the host's own area picker (select_region,
// 2.1.27+; the system snipping overlay on older hosts), Mac = the OS's
// Cmd+Shift+4 selector, Linux = full-desktop capture. The "Screenshot
// selector" setting (like the
// Ui.Vision one) can force the built-in full-screen capture on Windows/Mac.
// Resolves to {path}; selectArea:true marks a FULL-desktop capture that
// still needs the in-extension area selection step (the Ui.Vision-style
// drag-select overlay in screencapture.js) before OCR.
const captureDesktopFile = (tabId) => {
	const isWin = navigator.platform.indexOf('Win') > -1;
	const isMac = navigator.platform.indexOf('Mac') > -1;
	if (!isWin && !isMac) {
		return xmodule2Invoke('capture_desktop', {}).then(path => ({ path: path, selectArea: true }));
	}
	return new Promise(resolve => {
		browser.storage.sync.get({ desktopCaptureTool: 'os' }, items => resolve(items.desktopCaptureTool));
	}).then(tool => {
		if (tool === 'builtin') {
			return xmodule2Invoke('capture_desktop', {}).then(path => ({ path: path, selectArea: true }));
		}
		return (isMac ? captureViaMacSelector() : captureViaWindowsSelector()).
		then(capture => ({ path: capture })).
		catch(err => {
			if (err === 'cancelled') {
				return Promise.reject(err);
			}
			// host without the clipboard methods (pre-2.0.13) - degrade to the
			// built-in full-desktop capture + in-extension area selection
			return xmodule2Invoke('capture_desktop', {}).then(path => ({ path: path, selectArea: true }));
		});
	});
};

const quickOcrRequests = new Map();
const quickTranslate = CopyfishQuickTranslate.createController(chrome, async () => {
	// Use v7's direct picker. Report unsupported hosts rather than silently adding a second crop.
	let file;
	let received = false;
	try {
		file = await captureViaHostSelector();
		if (typeof file !== 'string' || !file) throw new Error('The helper returned no capture file');
		const data = await xmodule2ReadFileAsDataUrl(file);
		if (!data) throw new Error('Could not read the capture file');
		received = true;
		return data;
	} finally {
		if (received) {
			const deleted = await xmodule2Invoke('delete_file', { path: file });
			if (!deleted) throw new Error('The helper could not delete its temporary capture file');
		}
	}
});
chrome.windows.onRemoved.addListener(id => {
	const pending = quickOcrRequests.get(id);
	if (pending) pending.abort();
	quickOcrRequests.delete(id);
	quickTranslate.removed(id).catch(() => {});
});
chrome.windows.onBoundsChanged.addListener(win => quickTranslate.remember(win).catch(() => {}));
function startQuickTranslate() {
	quickTranslate.start().catch(() => {});
}
async function quickOrLegacy(tab) {
	if ((await quickTranslate.prefs()).quickTranslateEnabled) startQuickTranslate();
	else openWhatsNewIfPending().then(opened => { if (!opened) onActionClcik(tab); });
}

function captureScreen(beforeCb, afterCb, tabId) {

	// Native selection UI per OS (see captureDesktopFile); every capture is a
	// file now (the Windows snip lands in one via the host's clipboard read),
	// read back and cleaned up through XModule2.
	beforeCb && typeof beforeCb == 'function' && beforeCb();
	captureDesktopFile(tabId).
	then(capture => {
		if (!capture || !capture.path) {
			return Promise.reject('capture failed');
		}
		const file = capture.path;
		return xmodule2ReadFileAsDataUrl(file).then(dataUrl => {
			if (!dataUrl) {
				return Promise.reject('could not read the capture back');
			}
			browser.tabs.create({
				url: browser.runtime.getURL('/screencapture.html')
			}, function (destTab) {
				setTimeout(() => {
					optionsTabId = destTab.id;
					imagepath = file;
					browser.storage.sync.get({ ocrEngine: 'OcrSpaceSecond' }, function (items) {
						browser.tabs.sendMessage(destTab.id, {
							evt: 'desktopcaptureData',
							imagepath: file,
							ocrEngine: items.ocrEngine,
							// full-desktop capture: let the user drag-select
							// the area to OCR first (Ui.Vision-style overlay)
							selectArea: !!capture.selectArea,
							result: { buffer: dataUrl.split(',')[ 1 ] }
						});
						if (file) {
							xmodule2Invoke('delete_file', { path: file }).catch(() => {});
						}
					});
				}, 1000);
			});
			afterCb && typeof afterCb == 'function' && afterCb();
		});
	}).
	catch(err => {
		afterCb && typeof afterCb == 'function' && afterCb();
		if (err === 'cancelled') {
			return; // user closed the Windows selection UI - not an error
		}
		browser.notifications.create({
			type: 'basic',
			iconUrl: 'images/copyfish-48.png',
			title: "Desktop capture",
			message: `Please install the XModule2 (Ui.Vision Desktop Automation) app first`
		});
		tabId ? openNativeAppNotSupprotedDialog(tabId) : openXmoduleInstallOption();
	});

}

function loadDialogFile(tabId) {
	return new Promise((resolve, reject) => {
		isTabAvailable(tabId)
		.then(function () {
			resolve();
		})
		.catch((err) => {
			loadFiles(tabId)
			.then(function () {
				resolve();
			})
			.catch(() => {
				reject();
			});


		});


	});
}

function openNativeAppNotSupprotedDialog(tabId) {
	loadDialogFile(tabId).then(function (response) {
		setTimeout(function () {
			browser.tabs.sendMessage(tabId, {
				evt: 'show-message-dialog-native-app'
			}, {}, (response) => {
				if (!response) {
					openExternalDialogNotSupported();
				}
			});
		}, 1000);
	}, function (err) {
		//openXmoduleInstallOption();
		openExternalDialogNotSupported();
	});
}

function openExternalDialogNotSupported(forLoadingPopup, popupProp) {
	let url = "/message-dialog-special-page.html?forLoadingPopup=" + forLoadingPopup || '';
	let left;
	let top;
	let w = popupProp && popupProp.width || 520;
	let h = popupProp && popupProp.height || 360;
	try {
		left = (screen.width / 2) - (w / 2);
		top = (screen.height / 2) - (h / 2);
	}
	catch (err) {

	}
	let windowCrt = browser.windows.create({
		url: url,
		type: "popup",
		height: parseInt(h),
		width: parseInt(w),
		top: parseInt(top) || 200,
		left: parseInt(left) || 430,
		//allowScriptsToClose: true,
	});
	if (windowCrt && windowCrt.then) {
		windowCrt.then(function (info) {
		}, (err) => {
			openXmoduleInstallOption();
		});
	}
}

function openXmoduleInstallOption() {
	setTimeout(function () {
		browser.runtime.openOptionsPage(function () {
			setTimeout(function () {
				browser.runtime.sendMessage({ message: "showXmoduleOption" });
			}, 300)
		})
	}, 500)
}

// supports autotimeout
function isTabAvailable(tabId) {
	return new Promise(function (resolve, reject) {
		var _tabId = tabId;
		
		let isDefered=false;
		if (isFirefox) {
			browser.tabs.sendMessage(_tabId, {
				evt: 'isavailable'
			}).then(function (resp) {
				if (resp && resp.farewell === 'isavailable:OK') {
					isDefered=true;
					resolve();
				} else if (resp && resp.farewell === 'isavailable:FAIL') {
					isDefered=true;
					reject();
				}
				
			});
		} else {
			browser.tabs.sendMessage(_tabId, {
				evt: 'isavailable'
			}, function (resp) {
				
				if (resp && resp.farewell === 'isavailable:OK') {
					isDefered=true;
					resolve();
				} else if (resp && resp.farewell === 'isavailable:FAIL') {
					isDefered=true;
					reject();
				}
				
			});
		}
		setTimeout(function () {
			if (!isDefered) {
				reject();
			}
		}, TAB_AVAILABILITY_TIMEOUT);
		
	})
	
}
// These must be registered synchronously at the top level so Firefox's non-persistent
// background page catches action clicks even when the page was idle and just restarted.
// (Listeners registered inside the async fetch→initConfigJson chain are missed on restart.)
function openWhatsNew() {
	isUpdated = false;
	browser.storage.local.remove(WHATSNEW_FLAG);
	browser.tabs.create({
		url: "https://ocr.space/copyfish/whatsnew?b=chrome"
	});
	updateIcons();
}

// Resolves true (and opens the page) if an update is pending, else false.
function openWhatsNewIfPending() {
	return new Promise(function (resolve) {
		browser.storage.local.get({ [WHATSNEW_FLAG]: false }, function (r) {
			if (isUpdated || (r && r[WHATSNEW_FLAG])) {
				openWhatsNew();
				resolve(true);
			} else {
				resolve(false);
			}
		});
	});
}

function activate(tab, callback) {
	if (callback === undefined) callback = false;
	browser.tabs.sendMessage(tab.id, {
		evt: 'disableselection'
	});
	if (isUpdated && !callback) {
		openWhatsNew();
		return;
	}

	isTabAvailable(tab.id)
	.then(function () {
		browser.tabs.sendMessage(tab.id, {
			evt: 'enableselection'
		});
		if (typeof callback === 'function') callback(tab.id);
	})
	.catch((err) => {
		loadFiles(tab.id)
		.then(function () {
			isTabAvailable(tab.id)
			.then(function () {
				browser.tabs.sendMessage(tab.id, {
					evt: 'enableselection'
				});
				if (typeof callback === 'function') callback(tab.id);
			})
			.catch((e) => {
				console.log(e)
				openExternalDialogNotSupported('on', { height: 286 });
				enableIcon(tab.id);
			});
		})
		.catch(() => {
			let wantScreenCapture = confirm(browser.i18n.getMessage('captureError'));
			if (wantScreenCapture === true) {
				captureScreen();
			}
			enableIcon(tab.id);
		});
	});
}

const activeTabInfo = () => {
	return new Promise(function (resolve, reject) {
		chrome.tabs.query({currentWindow: true, active: true}, function(tabs){
			resolve(tabs[0]);
		})
	})
}

const onActionClcik = (tab) => {
	const url = tab.url || !1;
	if (url && (/^moz\-extension\/\//.test(url) || /^about:/.test(url) || /^https:\/\/addons\.mozilla\.org\//.test(url)) || (/^chrome\-extension:\/\//.test(url) || /^chrome:\/\//.test(url) || /^https:\/\/chrome\.google\.com\/webstore\//.test(url))) {
		if (isUpdated) {
			activate(tab);
			return;
		}
		captureScreen(() => {
			setBadge('Desk', tab.id);
		}, () => {
			setBadge('', tab.id);
		}, tab.id || '');
	} else {
		if (isUpdated) {
			activate(tab);
			return;
		}
		browser.storage.sync.get({ ocrEngine: '',useDefaultDesktopOcr: false }, function (result) {
			try {
				if (result && result.useDefaultDesktopOcr ) {
					captureScreen(() => {
						setBadge('Desk', tab.id);
					}, () => {
						setBadge('', tab.id);
					}, tab.id || '');
				} else {
					activate(tab);
				}
			}
			catch (err) {
				activate(tab);
			}
		});
	}
}

browser.action.onClicked.addListener(function (tab) {
	quickOrLegacy(tab);
});

// ensure the config is available before doing anything else



const url = browser.runtime.getURL('config/config.json');

// MV3: when an event WAKES the service worker, Chrome only delivers it to
// listeners registered synchronously during the first script evaluation.
// The real handlers live inside initConfigJson() (they need the fetched
// config), which runs a tick later - so a message, hotkey or menu click that
// woke a cold worker was silently dropped (settings page stuck on
// "checking...", dead shortcut on first press). These thin forwarders are
// registered in time and queue anything that arrives before init finishes.
let bgMessageHandler = null;
const bgPendingMessages = [];
browser.runtime.onMessage.addListener(function (request, sender, sendResponse) {
	if (sender.id !== chrome.runtime.id) return;
	if (request.evt === 'quick-reset-popup' && sender.url?.split('#')[0] === chrome.runtime.getURL('options.html')) {
		quickTranslate.reset().then(() => sendResponse({ ok: true }), () => sendResponse({ error: 'Could not reset popup.' }));
		return true;
	}
	if (request.evt?.startsWith('quick-')) {
		if (request.evt === 'quick-cancel') {
			quickTranslate.allowsOCR({ quickJobId: request.jobId }, sender).then(ok => { if (ok) quickOcrRequests.get(sender.tab?.windowId)?.abort(); });
		}
		quickTranslate.message(request, sender).then(sendResponse, () => sendResponse({ error: 'Lookup ended. Start another capture.' }));
		return true;
	}
	if (request.target === 'copyfish-offscreen') return;
	if (request.evt === 'copy') {
		copyTextToClipboard(request.text).then(sendResponse, () => sendResponse({ success: false }));
		return true;
	}
	if (bgMessageHandler) return bgMessageHandler(request, sender, sendResponse);
	bgPendingMessages.push([ request, sender, sendResponse ]);
	return true; // keep sendResponse usable until the replay below
});
let bgCommandHandler = null;
const bgPendingCommands = [];
chrome.commands.onCommand.addListener(function (command, tab) {
	if (command === 'desktop-text-capture-instant') {
		quickTranslate.prefs().then(p => {
			if (p.quickTranslateEnabled) startQuickTranslate();
			else if (bgCommandHandler) bgCommandHandler(command, tab);
			else bgPendingCommands.push([command, tab]);
		});
		return;
	}
	if (bgCommandHandler) return bgCommandHandler(command, tab);
	bgPendingCommands.push([ command, tab ]);
});
let bgMenuHandler = null;
const bgPendingMenuClicks = [];
browser.contextMenus.onClicked.addListener(function (info, tab) {
	if (info.menuItemId === 'quick-settings') { chrome.runtime.openOptionsPage(); return; }
	if (info.menuItemId === 'quick-reset') { quickTranslate.reset().catch(() => {}); return; }
	if (info.menuItemId === 'quick-en' || info.menuItemId === 'quick-hi') {
		chrome.storage.local.set({ quickTranslateTarget: info.menuItemId === 'quick-hi' ? 'hi' : 'en' });
		return;
	}
	if (info.menuItemId === 'capture-desktop') {
		quickTranslate.prefs().then(p => {
			if (p.quickTranslateEnabled) startQuickTranslate();
			else if (bgMenuHandler) bgMenuHandler(info, tab);
			else bgPendingMenuClicks.push([info, tab]);
		});
		return;
	}
	if (bgMenuHandler) return bgMenuHandler(info, tab);
	bgPendingMenuClicks.push([ info, tab ]);
});

fetch(url)
    .then((response) => response.json()) //assuming file contains json
    .then((json) => initConfigJson(json));

    function initConfigJson(appConfig){
		/*
		 * Should ideally be a BST, but a tree for 3 nodes is overkill.
		 * The underlying structure can be converted to a BST in future if required. Since the methods exposed remain the
		 * same, side effects should be near zero
		 */
		 appConfigSettings = appConfig;
		 var OcrDS = (function () {
		 	var _maxResponseTime = 99;
		 	// Pick a random server from serverList whose id differs from currentId.
		 	var _randNotEqual = function (serverList, currentId) {
		 		var candidates = serverList.filter(function (s) { return s.id !== currentId; });
		 		if (candidates.length === 0) return serverList[0];
		 		return candidates[Math.floor(Math.random() * candidates.length)];
		 	};
		 	var _ocrDSAPI = {
		 		resetTime: appConfig.ocr_server_reset_time * 1000, // convert s → ms
		 		currentBest: {},
		 		reset: function () {
		 			var self = this;
		 			this.getAll().then(function (items) {
		 				if (Date.now() - items.ocrServerLastReset > self.resetTime) {
		 					items.ocrServerList.forEach(function (server) {
		 						server.responseTime = 0;
		 					});
		 					browser.storage.sync.set({
		 						ocrServerList: items.ocrServerList,
		 						ocrServerLastReset: Date.now()
		 					});
		 				}
		 			});
		 		},
		 		getAll: function () {
		 			var $dfd = deferred();
		 			browser.storage.sync.get({
		 				ocrServerLastReset: -1,
		 				ocrServerList: []
		 			}, function (items) {
		 				$dfd.resolve(items);
		 			});
		 			return $dfd;
		 		},
		 		getBest: function () {
		 			var $dfd = deferred();
		 			var self = this;
		 			this.getAll().then(function (items) {
		 				var serverList = items.ocrServerList;
		 				var best = serverList[0];
		 				var allValuesSame = serverList.every(function (s) {
		 					return s.responseTime === serverList[0].responseTime;
		 				});
		 				if (allValuesSame) {
		 					// All equal: rotate randomly (when all 0, this distributes
		 					// initial load; when all equal non-zero, avoids hot-spotting)
		 					self.currentBest = _randNotEqual(serverList, self.currentBest.id);
		 					return $dfd.resolve(self.currentBest);
		 				}
		 				// Pick server with lowest response time
		 				serverList.forEach(function (server) {
		 					if (server.responseTime < best.responseTime) {
		 						best = server;
		 					}
		 				});
		 				self.currentBest = best;
		 				$dfd.resolve(self.currentBest);
		 			});
		 			return $dfd;
		 		},
		 		set: function (id, responseTime) {
		 			var $dfd = deferred();
		 			this.getAll().then(function (items) {
		 				var serverList = items.ocrServerList;
		 				if (responseTime === -1) {
		 					responseTime = _maxResponseTime;
		 				}
		 				serverList.forEach(function (server) {
		 					if (id === server.id) {
		 						server.responseTime = responseTime;
		 					}
		 				});
		 				browser.storage.sync.set({
		 					ocrServerList: serverList
		 				}, function () {
		 					$dfd.resolve();
		 				});
		 			});
		 			return $dfd;
		 		}
		 	};
			// Init: always reconcile stored server list with current config so that
			// adding or removing endpoints in config.json takes effect immediately.
			browser.storage.sync.get({
				ocrServerLastReset: -1,
				ocrServerList: []
			}, function (items) {
				var stored = items.ocrServerList;
				var serverList = appConfig.ocr_api_list.map(function (api) {
					var existing = stored.find(function (s) { return s.id === api.id; });
					return existing || { id: api.id, responseTime: 0 };
				});
				browser.storage.sync.set({
					ocrServerList: serverList,
					ocrServerLastReset: items.ocrServerLastReset === -1 ? Date.now() : items.ocrServerLastReset
				});
				_ocrDSAPI.reset();
			});
			return _ocrDSAPI;
		}());




		 browser.contextMenus.create({
		 	contexts: [ 'action' ],
		 	title: 'Desktop Text Capture (Instant)',
		 	id: 'capture-desktop'
		 }, () => chrome.runtime.lastError);

		 browser.contextMenus.create({
		 	contexts: [ 'action' ],
		 	title: 'Desktop Text Capture (3s delay)',
		 	id: 'capture-desktop-delay'
		 }, () => chrome.runtime.lastError);

		 browser.contextMenus.create({
		 	contexts: [ 'action' ],
		 	title: 'Get image from clipboard',
		 	id: 'clipboard_image'
		 }, () => chrome.runtime.lastError);


		 bgMenuHandler = function (info, tab) {
		 	if (info.menuItemId === "clipboard_image") {
		 		captureClipboardImage(info, tab)
		 	}
		 	if (info.menuItemId === "get-txt-from-img") {
		 		activate(tab, (tabId) => getTextFromImage(info.srcUrl, tabId))
		 	}
		 	if (info.menuItemId === "capture-desktop") {
		 		captureScreen(() => {
		 			setBadge('Desk', tab.id);
		 		}, () => {
		 			setBadge('', tab.id);
		 		}, tab.id || '')
		 	}
		 	if (info.menuItemId === "capture-desktop-delay") {
		 		let interval = 0;
		 		let intr;
		 		intr = setInterval(function () {
		 			interval++;
		 			setBadge(interval.toString(), tab.id);
		 			if (interval >= 4) {
						// cancel interval
						setBadge('', tab.id);
						clearInterval(intr);
						captureScreen(() => {
							setBadge('Desk', tab.id);
						}, () => {
							setBadge('', tab.id);
						}, tab.id || '');
					}
				}, 1000);

		 	}
		 }

		 function checkValidImgBase64(s) {
		 	let regex = /^\s*data:([a-z]+\/[a-z]+(;[a-z\-]+\=[a-z\-]+)?)?(;base64)?,[a-z0-9\!\$\&\'\,\(\)\*\+\,\;\=\-\.\_\~\:\@\/\?\%\s]*\s*$/i;
		 	return s.match(regex);
		 }

		 function toDataURL(url) {
		 	return new Promise(function (resolve, reject) {
		 		(async () => {
		 			const response = await fetch(url)
		 			const imageBlob = await response.blob()
		 			const reader = new FileReader();
		 			reader.readAsDataURL(imageBlob);
		 			reader.onloadend = () => {
		 				const base64data = reader.result;
		 				resolve(base64data);
		 			}
		 		})()

		 	})
		 }

		 function captureClipboardImage(info, tab) {
		 	try {
		 		if (isFirefoxBrowser) {
		 			var sendClipboardMsg = function (tabId) {
		 				browser.tabs.sendMessage(tabId, { evt: 'captureClipboard' });
		 			};
		 			isTabAvailable(tab.id)
		 			.then(function () {
		 				sendClipboardMsg(tab.id);
		 			})
		 			.catch(function () {
		 				loadFiles(tab.id).then(function () {
		 					sendClipboardMsg(tab.id);
		 				});
		 			});
		 			return;
		 		}

					isTabAvailable(tab.id)
					.then(function () {
						getImage(tab.id);
						return;
					})
					.catch((err) => {
						loadFiles(tab.id)
						.then(function () {
							getImage(tab.id);
							return;

						})
						.catch(() => {

						});


					});


					let createTabCallback = function (destTab, dataUri) {
						setTimeout(() => {
							optionsTabId = destTab.id;
							browser.tabs.sendMessage(optionsTabId, {
								evt: 'desktopcaptureData',
								result: dataUri,
								ocrText: '',
								overlayInfo: '',
								forExternalTab: 0,
								translatedTextIfAny: '',
								currentZoomLevel: 0,
							});
						}, 1000);
					};



					function getImage(tabId){
						browser.tabs.sendMessage(tabId, {
							evt: 'captureClipboardChrome',
							data:''	
						},function (src) {
							if (!src || !src[ 1 ]) {
								showWarningMessge(tabId, 'No image in clipboard');
								return;
							}
							let checkValidImage = checkValidImgBase64(src[ 1 ]);
							if (!checkValidImage && src[ 1 ]) {
								toDataURL(src[ 1 ]).then((res) => {
									browser.tabs.create({
										url: browser.runtime.getURL('/screencapture.html')
									}, (destTab) => createTabCallback(destTab, res));
								}, (err) => {
									showWarningMessge(tabId, 'No image in clipboard');
								});
								return;
							}
							else if (!checkValidImage) {
							//alert('No image in clipboard');
							showWarningMessge(tabId, 'No image in clipboard');
							return;
						}
						browser.tabs.create({
							url: browser.runtime.getURL('/screencapture.html')
						}, (destTab) => createTabCallback(destTab, src[ 1 ]));


					});


					}

					

				}catch (err) {
					console.log(err)
				}

			}



			function showWarningMessge(tabId, message) {
				if (!tabId) {
					alert(message);
					return;
				}
				loadDialogFile(tabId).then(function (response) {
					let promiseSendMsg = browser.tabs.sendMessage(tabId, {
						evt: 'show-warning',
						data: message || ''
					}, {}, function (response) {
						console.log(response);
						if (!response) {
							function warningAlert(message) {
								alert(message);
							}

							chrome.scripting.executeScript({
								target: {tabId: tabId},
								func: warningAlert,
								args: [message],
							});
						}
					});
				}, function (err) {
				});
			}

		// disableIcon();
		// browser.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
		// 	if(changeInfo && changeInfo.status && changeInfo.status=='complete')
		// 		enableIcon(tabId);
		// });
		browser.storage.sync.get({
			visualCopyOCRLang: '',
			visualCopyAutoTranslate: '',
			visualCopyOCRFontSize: '',
			visualCopySupportDicts: '',
			useTableOcr: '',
			copyAfterProcess: '',
			copyType: '',
			visualCopyQuickSelectLangs: [],
			visualCopyTextOverlay: ''
		}, function (items) {
			var itemsToBeSet;
			if (!items.visualCopyOCRLang) {
				// first run of the extension, set everything
				browser.storage.sync.set(appConfig.defaults, function () { });
			} else {
				// if any of these fields return '', they have not been set yet.
				itemsToBeSet = {};

				Object.entries(items).forEach(entry => {
					const [k, item] = entry;
					if (item === '') {
						itemsToBeSet[ k ] = appConfig.defaults[ k ];
					}

				});

				
				if (Object.keys(itemsToBeSet).length) {
					browser.storage.sync.set(itemsToBeSet, function () { });
				}
			}
		});

		//if browser action on click is desktop capture set green icon
		const changeIcon = (url, tabId) => {
			if (isUpdated) {
				return setBadge('New', tabId);
			}
			if (url && (/^moz\-extension\/\//.test(url) || /^about:/.test(url) || /^https:\/\/addons\.mozilla\.org\//.test(url)) || (/^chrome\-extension:\/\//.test(url) || /^chrome:\/\//.test(url) || /^https:\/\/chrome\.google\.com\/webstore\//.test(url))) {
				browser.action.setIcon({
					'path': {
						"16": "images/copyfish-16.png",
						"32": "images/copyfish-32.png",
						"48": "images/copyfish-48.png",
						"128": "images/copyfish-128.png"
					},
					tabId
				});
				//setBadge('Desk',tabId);
			}
			else {
				setBadge('', tabId);
			}
		};
		browser.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
			if (changeInfo && changeInfo.status && changeInfo.status == 'complete') {
				// if ((!tab || !tab.url) && intialTab == tabId) {
				// 	return setBadge('Desk', tabId);
				// }
				changeIcon(tab.url, tab.id);
				enableIcon(tabId);
			}
		});

		browser.tabs.onActivated.addListener(function (activeInfo) {
			// how to fetch tab url using activeInfo.tabid
			browser.tabs.get(activeInfo.tabId, function (tab) {
				// if (!tab.url && intialTab == activeInfo.tabId) {
				// 	return setBadge('Desk', activeInfo.tabId);
				// }
				tab && changeIcon(tab.url || '', activeInfo.tabId);
			});
		});
		bgCommandHandler = async (command, tab) => {
			console.log(`Command "${command}" triggered`);
			if (tab == null) {
				tab = await activeTabInfo(); 
			}
			if (command =="desktop-text-capture-instant") {
				captureScreen(() => {
					setBadge('Desk', tab.id);
				}, () => {
					setBadge('', tab.id);
				}, tab.id || '')
			}
			if (command =="desktop-text-capture-3s-delay") {
				let interval = 0;
				let intr;
				intr = setInterval(function () {
					interval++;
					setBadge(interval.toString(), tab.id);
					if (interval >= 4) {
						// cancel interval
						setBadge('', tab.id);
						clearInterval(intr);
						captureScreen(() => {
							setBadge('Desk', tab.id);
						}, () => {
							setBadge('', tab.id);
						}, tab.id || '');
					}
				}, 1000);

			}
			if (command =="get-image-from-clipboard") {
				captureClipboardImage(tab, tab);
			}
		};

		const toDataUrl = (url, callback) => {
			(async () => {
				const response = await fetch(url)
				const imageBlob = await response.blob()
				const reader = new FileReader();
				reader.readAsDataURL(imageBlob);
				reader.onloadend = () => {
					const base64data = reader.result;
					callback(base64data);
				}
			})()
		}
		browser.contextMenus.create({
			"title": "Copyfish Get Text From Image",
			"contexts": [ "image" ],
			"id":"get-txt-from-img"
			
		}, () => chrome.runtime.lastError); // exists already after a worker restart - same swallow as the action menu items
		const getTextFromImage = (srcUrl, tabId) => {
			if (srcUrl.indexOf('http://') !== -1 || srcUrl.indexOf('https://') !== -1) {
				toDataUrl('https://cors-anywhere.herokuapp.com/' + srcUrl, function (myBase64) {
					srcUrl = myBase64
				});
			}
			browser.tabs.sendMessage(tabId, {
				evt: 'image_for_parse',
				data: srcUrl
			});
		}


		bgMessageHandler = function (request, sender, sendResponse) {
			var tab = sender.tab;
			var copyDiv;
			var overlayInfo;
			var imgDataURI;
			if (request.evt === 'colorSchemeChanged') {
				setToolbarIcon(!!request.dark);
				return;
			} else if (request.evt === 'fileaccessGetVersion') {
				getFileAccessVersion();
				return;
			} else if (request.evt === 'fileaccessTest') {
				testFileAccess();
				return;
			} else if (request.evt === 'xmodule2GetVersion') {
				xmodule2GetVersion();
				return;
			} else if (request.evt === 'xmodule2TestFileAccess') {
				xmodule2TestFileAccess();
				return;
			} else if (request.evt === 'xmodule2TestScreenshot') {
				xmodule2TestScreenshot();
				return;
			} else if (request.evt === 'openXmoduleSettings') {
				// open the settings page scrolled to the Desktop OCR / XModule2 section
				openXmoduleInstallOption();
				return;
			} else if (request.evt === 'xmodule2RequestScreenPermission') {
				// macOS / Linux Wayland: fire the OS permission dialog, then re-test
				xmodule2Invoke('request_permission', { kind: 'screenRecording' }).
				then(() => xmodule2TestScreenshot()).
				catch(() => {});
				return;
			} else if (request.evt === 'xmodule2GetPermissionStatus') {
				// macOS permission light. Fresh grants only reach NEW host
				// processes, so while the light is red each poll respawns the
				// host for a truthful read — that is what makes the live
				// red->green flip possible. Never drop the port while other
				// calls (e.g. the screenshot test) are still in flight.
				if (request.reconnect && xmodule2Port &&
					Object.keys(xmodule2ResolveList).length === 0) {
					try { xmodule2Port.disconnect(); } catch (e) { }
					xmodule2Port = null;
				}
				xmodule2Invoke('get_permission_status').then(
					perms => xm2Notify({ evt: 'xmodule2_permission_status', perms: perms }),
					() => xm2Notify({ evt: 'xmodule2_permission_status', perms: null })
				);
				return;
			} else if (request.evt === 'xmodule2OpenPermissionPane') {
				// jump straight to the right System Settings pane
				xmodule2Invoke('open_permission_pane', { kind: 'screenRecording' }).catch(() => {});
				return;
			} else if (request.evt === 'xmodule2CheckInstalled') {
				// live install check for the in-page engine dropdown: keeps the
				// stored flag truthful so the local engines appear right after
				// the XModule2 app is installed - no settings visit needed
				xmodule2Invoke('get_version').
				then(version => {
					browser.storage.sync.set({ localOcrInstalled: true });
					sendResponse({ installed: true, version: version });
				}).
				catch(() => {
					browser.storage.sync.set({ localOcrInstalled: false });
					sendResponse({ installed: false });
				});
				return true;
			} else if (request.evt === 'xmodule2GetOcrLanguages') {
				xmodule2Invoke('ocr_language_list').
				then(langs => sendResponse({ result: langs })).
				catch(() => sendResponse({ result: false }));
				return true;
			} else if (request.evt === 'fileaccessGetVersionLocal') {
				fileaccessGetVersionLocal();
				return;
			} else if (request.evt === 'fileaccessTestOcrLocal') {
				testFileAccessOcrLocal();
				return;
			}
			if (!tab) {
				return false;
			}
			if (request.evt === 'checkDesktopCaptureSoftware') {
				// live probe: Desktop OCR is available ONLY when the XModule2 app answers
				xmodule2Invoke('get_version').
				then(() => sendResponse(true)).
				catch(() => sendResponse(false));
				return true;
			} else if (request.evt === 'captureScreen') {
				if (tab && tab.id) {
					captureScreen(() => {
						setBadge('Desk', tab.id);
					}, () => {
						setBadge('', tab.id);
					}, tab.id || '')
				}
				else {
					captureScreen();
				}
			}else if (request.evt === 'captureScreenLocalFastOcr') {
			// ocrs engine on the XModule2 host (auto-installs the model files on first use)
			xmodule2OcrImageLocalFast(request.imagepath).
			then(result => sendResponse({ result: result })).
			catch(err => {
				const errMsg = String((err && err.message) || err);
				sendResponse({
					result: errMsg.indexOf('model') !== -1
						? 'Local Fast OCR setup failed: ' + errMsg
						: 'Local Fast OCR could not reach the XModule2 (Ui.Vision Desktop Automation) app. ' +
							'Is it installed? (Error message: ' + JSON.stringify(errMsg) + ')'
				});
			});
			return true
		}else if (request.evt === 'captureScreenLocalOcr') {
				// Local System: the XModule2 host's platform engine (Windows.Media.Ocr /
				// Apple Vision / ocrs on Linux) with the user-selected language
				// (replaces the old temp-file + ocrcl1.exe/ocr3 flow)
				xmodule2OcrImage(request.imagepath, request.ocrLang).
				then(result => sendResponse({ result: result })).
				catch(err => sendResponse({
					result: 'Local System OCR could not reach the XModule2 (Ui.Vision Desktop Automation) app. ' +
						'Is it installed? (Error message: ' + JSON.stringify(String((err && err.message) || err)) + ')'
				}));
				return true

			} else if (request.evt === '_bootStrapResources') {
				(async()=>{
					let config = await fetchLocalFiles(browser.runtime.getURL('config/config.json'));
					let html = await fetchLocalFiles(browser.runtime.getURL('/dialog.html'));
					sendResponse({'config':config,'htmlStr':html});
				})();
				return true
			}
			else if (request.evt === '_bootStrapMessageDialog') {
				(async()=>{
					let html = await fetchLocalFiles(browser.runtime.getURL('/message-dialog.html'));
					sendResponse({'htmlStr':html});
				})();
				return true
			}
			else if (request.evt === 'getLocalOCRLangauges') {
				getLocalOcrPath().then(path => {
					const isMac =checkOsisMac();
					if (isMac) {
						var filepath =  path+'/ocr3';
						var arguments = " --in get-installed-lng --out "+path+"/ocrlang.json";
						var ocrOutputJson = path+"/ocrlang.json";

						
					}else{
						var filepath = path+'\\ocrexe\\ocrcl1.exe';	
						var arguments = "get-installed-lng"+" "+path+"\\ocrlang.json";
						var ocrOutputJson = path+"\\ocrlang.json";
					}

					var file;
					params={
						arguments: arguments,
						fileName: filepath,
						waitForExit: true
					}
					invokeAsync('run_process', params).
					then(res => {
						if (res != undefined && res.exitCode > 0) {

							params={
								path: ocrOutputJson,
								waitForExit: true
							}
							return invokeAsync("read_all_bytes", params)
						}else{
							sendResponse({result: false})
						}
					}).
					then(json => {
						if (json){
							if ( json.errorCode == 0 ) {
								let ocrLang = decodeBase64(json.content);
								let langJson = JSON.parse(ocrLang);
								sendResponse({result: langJson})
							}else{
								sendResponse({result: false})
							}
						}
					}).
					catch(() => sendResponse({result: false}));

				}).catch(() => sendResponse({result: false}));
				return true

			} else if (request.evt === 'ready') {
				enableIcon(tab.id);
				sendResponse({
					farewell: 'ready:OK'
				});
				return true;
			} else if (request.evt === 'activate') {
				activate(tab);
			} else if (request.evt === 'capture-screen') {
				browser.tabs.captureVisibleTab(function (dataURL) {
					if (chrome.runtime.lastError || !dataURL) {
						sendResponse({ error: chrome.runtime.lastError ? chrome.runtime.lastError.message : 'capture failed' });
						return;
					}
					browser.tabs.getZoom(tab.id, function (zf) {
						sendResponse({
							dataURL: dataURL,
							zf: zf
						});
					});
				});
				return true;
			} else if (request.evt === 'capture-done') {
				enableIcon(tab.id);
				sendResponse({
					farewell: 'capture-done:OK'
				});
			} else if (request.evt === 'open-settings') {
				browser.tabs.create({
					'url': browser.runtime.getURL('options.html')
				});
				sendResponse({
					farewell: 'open-settings:OK'
				});
			} else if (request.evt === 'get-best-server') {
				OcrDS.getBest().then(function (server) {
					sendResponse({
						server: server
					});
				});
				return true;
			} else if (request.evt === 'set-server-responsetime') {
				OcrDS.set(request.serverId, request.serverResponseTime).then(function () {
					sendResponse({
						farewell: 'set-server-responsetime:OK'
					});
				});
				return true;
			} else if (request.evt === 'fetch-ocr') {
				(async () => {
				if (request.quickJobId && !await quickTranslate.allowsOCR(request, sender)) { sendResponse({ type: 'error' }); return; }
				if (!appConfig.ocr_api_list.some(server => server.ocr_api_url === request.url)) {
					sendResponse({ type: 'error' }); return;
				}
				if (request.quickJobId && (sender.url?.split('?')[0] !== chrome.runtime.getURL('quick-translate.html') ||
					new URL(sender.url).searchParams.get('job') !== request.quickJobId)) {
					sendResponse({ type: 'error' }); return;
				}
				// OCR HTTP request made here (service worker) so the Origin header is the
				// extension origin, not the page origin — avoids CORS rejection from OCR servers.
				var controller = new AbortController();
				if (request.quickJobId) quickOcrRequests.set(tab.windowId, controller);
				var timeoutId = setTimeout(function() { controller.abort(); }, request.timeout || 15000);
				var parts = request.base64image.split(',');
				var mimeType = parts[0].split(':')[1].split(';')[0];
				var byteStr = atob(parts[1]);
				var buf = new ArrayBuffer(byteStr.length);
				var view = new Uint8Array(buf);
				for (var i = 0; i < byteStr.length; i++) { view[i] = byteStr.charCodeAt(i); }
				var blob = new Blob([buf], { type: mimeType });
				var fd = new FormData();
				if (request.language) fd.append('language', request.language);
				fd.append('file', blob, request.fileName);
				fd.append('OCREngine', request.OCREngine);
				if (request.isTable) fd.append('isTable', true);
				if (request.isOverlayRequired) fd.append('isOverlayRequired', true);
				fetch(request.url, { method: 'POST', body: fd, headers: { 'apikey': request.apikey }, signal: controller.signal })
					.then(function(r) {
						clearTimeout(timeoutId);
						if (quickOcrRequests.get(tab.windowId) === controller) quickOcrRequests.delete(tab.windowId);
						if (!r.ok) {
							r.json().then(function(body) {
								sendResponse({ type: 'http-error', status: r.status, body: body });
							}).catch(function() {
								sendResponse({ type: 'http-error', status: r.status });
							});
							return;
						}
						return r.json().then(function(data) { sendResponse({ type: 'success', data: data }); });
					})
					.catch(function(err) {
						clearTimeout(timeoutId);
						if (quickOcrRequests.get(tab.windowId) === controller) quickOcrRequests.delete(tab.windowId);
						sendResponse({ type: err.name === 'AbortError' ? 'timeout' : 'error' });
					});
				})().catch(() => sendResponse({ type: 'error' }));
				return true;
			} else if (request.evt === 'translateDesktopCapturedImage') {
				browser.tabs.sendMessage(sender.tab.id, {
					evt: "translateCapturedImage",
					data: request.data || null,
					imagepath: request.imagepath || null,
					ocrText: request.ocrText || '',
					overlayInfo: request.overlayInfo || '',
					forExternalTab: request.forExternalTab || 0,
					translatedTextIfAny: request.translatedTextIfAny || '',
					currentZoomLevel: request.currentZoomLevel || 0,
				});
			} else if (request.evt === 'imageOcrInTab') {
				let tabCreated = browser.tabs.create({
					url: browser.runtime.getURL('/screencapture.html')
				}, function (destTab) {
					setTimeout(() => {
						optionsTabId = destTab.id;
						browser.tabs.sendMessage(optionsTabId, {
							evt: 'desktopcaptureData',
							result: request.data,
							ocrText: request.ocrText || '',
							overlayInfo: request.overlayInfo || '',
							forExternalTab: 1,
							translatedTextIfAny: request.translatedTextIfAny || '',
							currentZoomLevel: request.currentZoomLevel || 0,
						});
					}, 3000);
				});

			} else if (request.evt === 'show-overlay-tab') {
				// trap them props
				overlayInfo = request.overlayInfo;
				imgDataURI = request.imgDataURI;
				browser.tabs.create({
					url: browser.runtime.getURL('/overlay.html')
				}, function (destTab) {
					setTimeout(function () {
						if (isFirefox) {
							browser.tabs.sendMessage(destTab.id, {
								evt: 'init-overlay-tab',
								overlayInfo: overlayInfo,
								imgDataURI: imgDataURI,
								canWidth: request.canWidth,
								canHeight: request.canHeight
							}).then(function () {
								sendResponse({
									farewell: 'show-overlay-tab:OK'
								});
							});
						} else {
							browser.tabs.sendMessage(destTab.id, {
								evt: 'init-overlay-tab',
								overlayInfo: overlayInfo,
								imgDataURI: imgDataURI,
								canWidth: request.canWidth,
								canHeight: request.canHeight
							}, function () {
								sendResponse({
									farewell: 'show-overlay-tab:OK'
								});
							});
						}
					}, 300);
				});
				return true;
			} else if (request.evt == 'show-warning') {
				if (request.message) {
					if (isFirefoxBrowser) {
						let alertWarning = `alert('${request.message}');`
						browser.tabs.executeScript({ code: alertWarning });
					} else {
						alert(request.message);
					}
				}
			}
			else if (request.evt == 'open-window') {
				request.url && browser.tabs.create({ url: request.url });
			}
			else if (request.evt == "runContentScript") {
				let sendRes = () => {
					sendResponse({
						success: true
					})
				};
				loadFiles(tab.id).then(function () {
					sendRes();
				}, function (err) {

				});
			}
			else if (request.evt == "show-warning-message") {
				showWarningMessge(tab.id, request.data && request.data.message);
			}
		};

		// replay whatever the top-level forwarders queued while the config
		// was still loading (typically the very message that woke the worker)
		bgPendingMessages.splice(0).forEach(function (args) {
			var keepOpen;
			try { keepOpen = bgMessageHandler.apply(null, args); } catch (e) { }
			// the forwarder returned true for these - close the channel like
			// Chrome does for a plain listener, unless the handler kept it
			// open for a real sendResponse
			if (keepOpen !== true) { try { args[ 2 ](); } catch (e) { } }
		});
		bgPendingCommands.splice(0).forEach(function (args) {
			bgCommandHandler.apply(null, args);
		});
		bgPendingMenuClicks.splice(0).forEach(function (args) {
			bgMenuHandler.apply(null, args);
		});
}


function loadFiles(tabId) {
	var files = [ "styles/material.min.css", "styles/cs.css", "scripts/jquery.min.js", "scripts/material.min.js", "scripts/overlay.js", "scripts/cs.js" ];
	var result = Promise.resolve();
	files.forEach(function (file) {
		result = result.then(function () {
			if (/css$/.test(file)) {
				return insertCSS(tabId, file);
			} else {
				return executeScript(tabId, file);
			}
		});
	});
	return result;
}

function insertCSS(tabId, file) {
	return new Promise(function (resolve, reject) {
		browser.scripting.insertCSS({
			target: { tabId },
			files: [file]
		},function () {
			resolve();
		});
	});
}
function executeScript(tabId, file, initLoading) {
	return new Promise(function (resolve, reject) {
		browser.scripting.executeScript({
			files: [file],
			target: {
				allFrames: true,
				tabId: tabId
			}
		}, function () {
			resolve();
		});

	});
}


const invertSlashes = str => {
	let res = '';
	for(let i = 0; i < str.length; i++){
		if(str[i] !== '/'){
			res += str[i];
			continue;
		};
		res += '\\';
	};
	return res;
};


browser.runtime.onInstalled.addListener(function () {
	browser.storage.local.remove(WHATSNEW_FLAG);
	isUpdated = false;
	updateIcons();
});

//detect file access status
browser.extension.isAllowedFileSchemeAccess((status) => {
	browser.storage.sync.set({ fileAccessStatus: isFirefox ? true : status });
})
// Open page after uninstall
browser.runtime.setUninstallURL('');



// Small personal-fork controls, independent of the legacy OCR menus.
quickTranslate.prefs().then(p => {
	for (const [id, title] of [['quick-settings', 'Quick Translate settings'], ['quick-reset', 'Reset translation popup']]) {
		chrome.contextMenus.create({ id, title, contexts: ['action'] }, () => chrome.runtime.lastError);
	}
	for (const [lang, title] of [['en', 'Translate to English'], ['hi', 'Translate to हिन्दी']]) {
		chrome.contextMenus.create({ id: 'quick-' + lang, title, type: 'radio', checked: p.quickTranslateTarget === lang, contexts: ['action'] }, () => chrome.runtime.lastError);
	}
});
chrome.storage.onChanged.addListener((changes, area) => {
	if (area === 'local' && changes.quickTranslateTarget) {
		for (const lang of ['en', 'hi']) chrome.contextMenus.update('quick-' + lang, { checked: changes.quickTranslateTarget.newValue === lang }, () => chrome.runtime.lastError);
	}
});
