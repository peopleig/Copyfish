'use strict';

let dataUrls = [];

tabbis({
	tabActiveFallback: 0
});

var _activeTabId = 'tab-0-0';
var MARKDOWN_TAB_ID = 'tab-0-3';

function _renderMarkdownPane(sourceVal) {
	browser.storage.sync.get({ ocrEngine: '' }, function (opts) {
		if (opts.ocrEngine !== 'OcrSpaceThird') {
			$('#md-render-output').html(
				'<p class="md-engine-notice">Image to Markdown is a feature of the Ocr.Space Best engine (Engine 3)</p>'
			);
			return;
		}
		var text = (sourceVal !== undefined) ? sourceVal
			: ($('.ocrext-ocr-message.ocrext-result').first().val() || '');
		$('#md-render-output').html(window.renderMarkdown(text));
	});
}

document.addEventListener("tabbis", e => {
	let data = e.detail.tab;
	_activeTabId = $(data).attr('id');

	if (_activeTabId === 'tab-0-0') {
		$('#tabpanel-0-0').removeClass('canvas-hidden');
	} else {
		$('#tabpanel-0-0').addClass('canvas-hidden');
	}

	// Re-render Markdown pane whenever it becomes active.
	if (_activeTabId === MARKDOWN_TAB_ID) {
		_renderMarkdownPane();
	}
}, false);

// User types in any OCR textarea → sync siblings and live-update Markdown pane.
$(document).on('input', '.ocrext-ocr-message.ocrext-result', function () {
	var val = $(this).val();
	$('.ocrext-ocr-message.ocrext-result').not(this).val(val);
	if (_activeTabId === MARKDOWN_TAB_ID) {
		_renderMarkdownPane(val);
	}
});

// cs.js sets the textarea programmatically → update Markdown pane if open.
$(document).on('ocrResultChanged', '.ocrext-ocr-message', function () {
	if (_activeTabId === MARKDOWN_TAB_ID) {
		_renderMarkdownPane($(this).val());
	}
});


let ScreenCap = {

	sum: (...list) => {
		return list.reduce((x, y) => x + y, 0);
	},

	blobToDataURL: (blob, withBase64Prefix = false) => {
		return new Promise((resolve, reject) => {
			let reader = new FileReader()
			reader.onerror = reject
			reader.onload = (e) => {

				const str = reader.result

				const b64 = 'base64,'
				const i = str.indexOf(b64)
				const ret = str.substr(i + b64.length)

				$('.copyfish-image-view').attr('src', 'data:image/png;base64, ' + ret)
				resolve(ret)
			}
			reader.readAsDataURL(blob)
		})
	},

	dataURItoArrayBuffer: (dataURI) => {
		// convert base64 to raw binary data held in a string
		// doesn't handle URLEncoded DataURIs - see SO answer #6850276 for code that does this
		var byteString = atob(
			/^data:/.test(dataURI) ? dataURI.split(',')[ 1 ] : dataURI
			);

		// write the bytes of the string to an ArrayBuffer
		var ab = new ArrayBuffer(byteString.length);

		// create a view into the buffer
		var ia = new Uint8Array(ab);

		// set the bytes of the buffer to the correct values
		for (var i = 0; i < byteString.length; i++) {
			ia[ i ] = byteString.charCodeAt(i);
		}

		return ab
	},

	concatUint8Array: (...arrays) => {
		const totalLength = ScreenCap.sum(...arrays.map(arr => arr.length));
		const result = new Uint8Array(totalLength);
		for (let i = 0, offset = 0, len = arrays.length; i < len; i += 1) {
			result.set(arrays[ i ], offset);
			offset += arrays[ i ].length;
		}
		return result;
	},

	readFileAsArrayBuffer: (range) => {

		return new Promise((resolve, reject) => {
			const result = range.rangeEnd > range.rangeStart ? dataUrls.concat([ range.buffer ]) : dataUrls;

			console.log(dataUrls, 12312312);
			const arr = ScreenCap.concatUint8Array(...result.map(result => new Uint8Array(ScreenCap.dataURItoArrayBuffer(result))));
			console.log(arr.buffer, 12312312);
			resolve(arr.buffer);
		});
	},

	readFileAsBlob: (range) => {
		return new Promise((resolve, reject) => {
			resolve(ScreenCap.readFileAsArrayBuffer(range)
				.then(buffer => new Blob([ buffer ])));
		});

	},

	readFileAsDataURL: (range, withBase64Prefix = true) => {

		return ScreenCap.readFileAsBlob(range)
		.then(blob => ScreenCap.blobToDataURL(blob, withBase64Prefix));
	},

	// Ui.Vision-style area selection on a full-desktop capture: the shot
	// fills the viewport (letterboxed), the user drags a rectangle, and only
	// that region goes on to OCR. Resolves with the cropped base64 (no data:
	// prefix, same shape as result.buffer); rejects on Esc.
	selectAreaOnImage: (dataUrl) => new Promise((resolve, reject) => {
		const img = new Image();
		img.onerror = () => reject('bad capture image');
		img.onload = () => {
			const $overlay = $(
				'<div class="cf-select-overlay">' +
				'  <img class="cf-select-shot" alt="">' +
				'  <div class="cf-select-rect" style="display:none;"></div>' +
				'  <div class="cf-select-hint">Select the area to OCR &mdash; press Esc to cancel</div>' +
				'</div>'
			);
			$overlay.find('.cf-select-shot').attr('src', dataUrl);
			$('body').append($overlay);

			// displayed geometry of the letterboxed shot (recomputed per
			// mousedown - cheap, and correct after a window resize)
			const shotRect = () => {
				const vw = $overlay.width(), vh = $overlay.height();
				const scale = Math.min(vw / img.naturalWidth, vh / img.naturalHeight);
				const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
				return { x: (vw - w) / 2, y: (vh - h) / 2, w: w, h: h, scale: scale };
			};

			let start = null;
			const done = (ok, value) => {
				$(document).off('keydown.cfselect');
				$overlay.remove();
				ok ? resolve(value) : reject('cancelled');
			};

			$(document).on('keydown.cfselect', e => {
				if (e.key === 'Escape') done(false);
			});
			$overlay.on('mousedown', e => {
				e.preventDefault();
				start = { x: e.clientX, y: e.clientY, rect: shotRect() };
			});
			$overlay.on('mousemove', e => {
				if (!start) return;
				$overlay.find('.cf-select-rect').css({
					display: 'block',
					left: Math.min(start.x, e.clientX),
					top: Math.min(start.y, e.clientY),
					width: Math.abs(e.clientX - start.x),
					height: Math.abs(e.clientY - start.y)
				});
			});
			$overlay.on('mouseup', e => {
				if (!start) return;
				const r = start.rect;
				// selection in image pixels, clamped to the shot
				const toImg = (cx, cy) => ({
					x: Math.max(0, Math.min(img.naturalWidth, (cx - r.x) / r.scale)),
					y: Math.max(0, Math.min(img.naturalHeight, (cy - r.y) / r.scale))
				});
				const a = toImg(start.x, start.y), b = toImg(e.clientX, e.clientY);
				start = null;
				$overlay.find('.cf-select-rect').hide();
				const sx = Math.min(a.x, b.x), sy = Math.min(a.y, b.y);
				const sw = Math.abs(b.x - a.x), sh = Math.abs(b.y - a.y);
				if (sw < 5 || sh < 5) return; // a click, not a selection - keep waiting
				const canvas = document.createElement('canvas');
				canvas.width = Math.round(sw);
				canvas.height = Math.round(sh);
				canvas.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
				done(true, canvas.toDataURL('image/png').split(',')[ 1 ]);
			});
		};
		img.src = dataUrl;
	}),

	init: function () {
		this.title = browser.i18n.getMessage('appName') + ' - ' + browser.i18n.getMessage('screenCapture');
		$('title,.title').text(this.title);
		$('.placeholder').text(browser.i18n.getMessage('screenCaptureWaitMessage'));
		$('.settings-icon').click((e) => {
			e.stopPropagation();
			browser.runtime.sendMessage({
				evt: 'open-settings'
			});
		})

		function resizedataURL(datas) {
			var imageLoadDfd = $.Deferred();
			// We create an image to receive the Data URI
			var img = document.createElement('img');
			var devicePxRatio = devicePixelRatio;
			var scaleValue = 1 / devicePxRatio;
			// When the event "onload" is triggered we can resize the image.
			img.onload = function () {
				// We create a canvas and get its context.
				var canvas = document.createElement('canvas');
				var ctx = canvas.getContext('2d');
				var wantedWidth = img.width * scaleValue;
				var wantedHeight = img.height * scaleValue;
				// We set the dimensions at the wanted size.
				canvas.width = wantedWidth;
				canvas.height = wantedHeight;
				// We resize the image with the canvas method drawImage();
				ctx.drawImage(this, 0, 0, wantedWidth, wantedHeight);
				var dataURI = canvas.toDataURL();
				imageLoadDfd.resolve(dataURI);
				//return dataURI;
				/////////////////////////////////////////
				// Use and treat your Data URI here !! //
				/////////////////////////////////////////
			};
			img.src = datas;
			// We put the Data URI in the image's src attribute

			return imageLoadDfd;
		}
		function copyToClipboard(request, sendResponse) {
			browser.runtime.sendMessage({ evt: 'copy', text: request.data || '' })
				.then(sendResponse, () => sendResponse({ success: false }));
		}

		browser.runtime.onMessage.addListener(function (request, sender, sendResponse) {
			//console.log(request.evt, 8789)
			if (request.evt === 'desktopcaptureData') {
				console.log(request)

				// Full-desktop capture (built-in selector / Linux): show the
				// Ui.Vision-style drag-select overlay first, then OCR only
				// the selected area. Esc closes the tab, like cancelling the
				// OS selectors does.
				if (request.selectArea && request.result && request.result.buffer) {
					const req = request;
					ScreenCap.selectAreaOnImage('data:image/png;base64,' + req.result.buffer)
					.then(croppedBuffer => {
						req.result.buffer = croppedBuffer;
						req.selectArea = false;
						handleDesktopCaptureData(req);
					}, () => window.close());
					return;
				}
				handleDesktopCaptureData(request);
			} else if (request.evt === 'copyToClipboard') {
				copyToClipboard(request, sendResponse);
				return true;
			}
				// Only the clipboard branch answers asynchronously. Holding
				// the channel open for the other messages makes the
				// SENDER's promise reject later on Firefox ("Promised
				// response from onMessage listener went out of scope") —
				// which the background used to misread as a host failure.
			});

			function handleDesktopCaptureData(request) {

				if (request.ocrEngine == "OcrLocal") {

						// enable only if resources are loaded and available
						if (request.result.buffer) {
							resizedataURL(`data:application/octet-stream;base64,${request.result.buffer}`).done(function (resultDataUri) {
								request.result.buffer = resultDataUri;
								$('#copyfish-tab-image').attr('src', `${request.result.buffer}`)
								browser.runtime.sendMessage({ evt: "translateDesktopCapturedImage", data: `${request.result.buffer}`,imagepath: `${request.imagepath}`})
								const setImage = ScreenCap.readFileAsDataURL(request.result);
								$('.placeholder')
								.text(browser.i18n.getMessage('screenCaptureNotify'))
								.addClass('notify');
							});
						} else {
							$('#copyfish-tab-image').attr('src', request.result);
							browser.runtime.sendMessage({ 	evt: "translateDesktopCapturedImage",
								imagepath: request.imagepath,
								data: request.result,
								ocrText: request.ocrText || '',
								overlayInfo : request.overlayInfo || '',
								forExternalTab:request.forExternalTab || 0,
								translatedTextIfAny	: request.translatedTextIfAny || '',
								currentZoomLevel	: request.currentZoomLevel || 0,
							})
						}	

					}else{
				// enable only if resources are loaded and available
				if (request.result.buffer) {
					resizedataURL(`data:application/octet-stream;base64,${request.result.buffer}`).done(function (resultDataUri) {
						request.result.buffer = resultDataUri;
						$('#copyfish-tab-image').attr('src', `${request.result.buffer}`)
						browser.runtime.sendMessage({ evt: "translateDesktopCapturedImage", data: `${request.result.buffer}` })
						const setImage = ScreenCap.readFileAsDataURL(request.result);
						$('.placeholder')
						.text(browser.i18n.getMessage('screenCaptureNotify'))
						.addClass('notify');
					});
				} else {
					$('#copyfish-tab-image').attr('src', request.result);
					browser.runtime.sendMessage({ 	evt: "translateDesktopCapturedImage",
						imagepath: request.imagepath,
						data: request.result,
						ocrText: request.ocrText || '',
						overlayInfo : request.overlayInfo || '',
						forExternalTab:request.forExternalTab || 0,
						translatedTextIfAny	: request.translatedTextIfAny || '',
						currentZoomLevel	: request.currentZoomLevel || 0,
					})
				}
			}
		}
	}
};
$(function(){
	$(ScreenCap.init);
});


