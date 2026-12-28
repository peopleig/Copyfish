let messageDialog = (function () {
    let funBlock = {
        init: function () {
            let self = this;
            $(function () {
                $('#downloadHelper').on('click', function () {
                    self.downloadHelperApp();
                });
                $('#downloadReadMore,#readMoreLink').on('click', function () {
                    self.readMore();
                });
                $('body').on('click', '#takeDesktopScreenshot', function () {
                    self.desktopScreenshot();
                });
                $('body').on('click', '#tryWebScreenshot', function () {
                    self.webScreenshot();
                });
                $('body').on('click', '#cancelPopup', function () {
                    self.closePopup();
                });
                $('body').on('click', '#openSettingsPage', function () {
                    self.openSettingsPage();
                });
                self.notLoadedDialog();
                self.helperCheck();
            });
        },
        helperCheck: function () {
            // when the XModule2 helper app is already installed, offer the
            // desktop screenshot directly instead of asking to install it
            try {
                (window.browser || window.chrome).runtime.sendMessage({ evt: 'checkDesktopCaptureSoftware' }, function (available) {
                    if (!available) return;
                    $('#helperRequiredNote').text('The helper app is installed on this computer.');
                    $('#helperActionButton').html(
                        '<button id="takeDesktopScreenshot" class="cp-show-dialog-button ocrext-btn mdl-button mdl-js-button mdl-button--raised mdl-js-ripple-effect mdl-button--accent">Take Desktop Screenshot</button>'
                    );
                });
            } catch (err) { }
        },
        desktopScreenshot: function () {
            (window.browser || window.chrome).runtime.sendMessage({ evt: 'captureScreen' });
            setTimeout(this.closePopup, 300);
        },
        webScreenshot: function () {
           
        },
        notLoadedDialog: function () {
            let param = this.parseUrlParam('forLoadingPopup');
            if (param == 'on') {
                let message = `
                If this message does not disappear, try reloading the page. Or use the desktop screenshot feature.
                <div class="button-row btn-center">
                <span>
                    <button id='takeDesktopScreenshot'
                        class="cp-show-dialog-button ocrext-btn mdl-button mdl-js-button mdl-button--raised mdl-js-ripple-effect mdl-button--accent"
                        title="">
                        Take Desktop Screenshot
                    </button>
                </span>
                <span>
                    <button id='openSettingsPage'
                        class="cp-show-dialog-button ocrext-btn mdl-button mdl-js-button mdl-button--raised mdl-js-ripple-effect mdl-button--accent"
                        title="">
                        Open Settings
                    </button>
                </span>
                <span>
                    <button id='cancelPopup'
                        class="cp-show-dialog-button ocrext-btn mdl-button mdl-js-button mdl-button--raised mdl-js-ripple-effect mdl-button--accent"
                        title="">
                        Close
                    </button>
                </span>
                </div>
                `;
                $('#cp-dialog-description').html(message);
            }
        },
        openSettingsPage: function () {
            try {
                (window.browser || window.chrome).runtime.sendMessage({ evt: 'openXmoduleSettings' });
            } catch (err) { }
            setTimeout(this.closePopup, 300);
        },
        parseUrlParam: function (param) {
            try {
                let url = new URL(window.location.href);
                return url.searchParams.get(param);
            }
            catch (err) {
                return '';
            }
        },
        downloadHelperApp: function () {
            // open the extension's own settings page on the Local OCR tab,
            // where the helper app install lives (hash selects the tab)
            let url = (window.browser || window.chrome).runtime.getURL('options.html#local-ocr');
            window.open(url, '_blank');
            this.closePopup();
        },
        readMore: function () {
            this.closePopup();
            let version = (window.browser || window.chrome).runtime.getManifest().version;
            window.open('https://go.ui.vision/copyfish?help=desktop&version=' + encodeURIComponent(version), '_blank');
        },
        closePopup: function () {
            window.close();
        }
    }
    funBlock.init();
    return funBlock;
})();
