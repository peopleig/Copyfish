window.browser = (function () {
  return window.msBrowser ||
  window.browser ||
  window.chrome;
})();

$(function () {
  var configSetting = {};
  let dialogOverlay = window.__copyFishHtmlDialog__;
  let $readyMsgDialog = _bootStrapMessageDialog()
  $.ajaxSetup({ cache: false });
  'use strict';

  // Help links carry the extension version (like the RPA extension's
  // &version=...) so the go.ui.vision help report can group by version.
  var extVersion = browser.runtime.getManifest().version;
  function withVersion(url) {
    return url + (url.indexOf('?') > -1 ? '&' : '?') + 'version=' + encodeURIComponent(extVersion);
  }
  $('a[href^="https://go.ui.vision/copyfish?help="]').each(function () {
    this.href = withVersion(this.getAttribute('href'));
  });
  let engine, OPTIONS,ocrnameArrayForLOcal;

  function getOS() {
    var userAgent = window.navigator.userAgent,
    platform = window.navigator.platform,
    macosPlatforms = ['Macintosh', 'MacIntel', 'MacPPC', 'Mac68K'],
    windowsPlatforms = ['Win32', 'Win64', 'Windows', 'WinCE'],
    iosPlatforms = ['iPhone', 'iPad', 'iPod'],
    os = null;

    if (macosPlatforms.indexOf(platform) !== -1) {
      os = 'Mac OS';
    } else if (iosPlatforms.indexOf(platform) !== -1) {
      os = 'iOS';
    } else if (windowsPlatforms.indexOf(platform) !== -1) {
      os = 'Windows';
    } else if (/Android/.test(userAgent)) {
      os = 'Android';
    } else if (!os && /Linux/.test(platform)) {
      os = 'Linux';
    }

    return os;
  }
  function getScreenshotVersion() {
    // XModule2: one native app serves file access and desktop screenshots on Windows, Mac and Linux
    browser.runtime.sendMessage({ evt: "xmodule2GetVersion" });
  }
  function _bootStrapMessageDialog() {
    let $dfd = $.Deferred();
    if ($('#cfish-popup-message-dialog').length) {
      $dfd.resolve();
      return $dfd;
    }
    //dialogOverlay && dialogOverlay.init();
    $.when(
      $.get(browser.runtime.getURL('/message-dialog.html')),
      
      ).done(function (messageDialogHtml) {
        $('body').append(messageDialogHtml);
        $dfd.resolve();
      })
      .fail(function (err) {
        $dfd.reject();
        logError('Failed to initialize', err);
      });

      return $dfd;
    }
    function testScreenshot() {
      // XModule2 desktop screenshot test (capture_desktop) — works on Windows, Mac and Linux
      browser.runtime.sendMessage({ evt: "xmodule2TestScreenshot" });
    }
    $.getJSON(browser.runtime.getURL('config/config.json'))
    .done(function (appConfig) {
      var suppressSaves;
      var defaults = appConfig.defaults;
      var ocrnameArray = appConfig.ocr_languages;
      ocrnameArrayForLOcal=ocrnameArray;
      var statusTimeout;
      var checkBoxes = {
        visualCopySupportDicts: [ '.popup-dicts', defaults.visualCopySupportDicts ],
        useTableOcr: [ '.table-ocr', defaults.useTableOcr ],
        useDefaultDesktopOcr: [ '.usedesktop-ocr', defaults.useDefaultDesktopOcr ],
        copyAfterProcess: [ '.copy-auto', defaults.copyAfterProcess ],
        visualCopyTextOverlay: [ '.text-overlay', defaults.visualCopyTextOverlay ]
      };


      var setChromeSyncStorage = function (obj) {
        browser.storage.sync.set(obj, function () {
          // Update status to let user know options were saved.
          $('.status-text').addClass('visible');
          clearTimeout(statusTimeout);
          statusTimeout = setTimeout(function () {
            $('.status-text').removeClass('visible');
          }, 5000);
        });
      };
      // // render the Input Language select box
      // var htmlStrArr = $(ocrnameArray).map(function (i, val) {
      // 	return '<option value="' + val.lang + '">' + val.name + '</option>';
      // });
      //
      //
      //
      // $('#input-lang').html(htmlStrArr.toArray().join(' '));
      // htmlStrArr.splice(0, htmlStrArr.length);
      //
      // // render the quick select checkboxes
      // htmlStrArr = $(ocrnameArray).map(function (i, val) {
      // 	return '<option value="' + val.lang + '" data-shhort="' + val.short + '">' + val.name + '-' + val.short + '</option>';
      // });
      // htmlStrArr.splice(0, htmlStrArr.length);

      // fetch options while defaulting them when unavailable
      browser.storage.sync.get({
        visualCopyOCRLang: defaults.visualCopyOCRLang,
        visualCopyOCRFontSize: defaults.visualCopyOCRFontSize,
        visualCopySupportDicts: defaults.visualCopySupportDicts,
        useTableOcr: defaults.useTableOcr || '',
        useDefaultDesktopOcr: defaults.useDefaultDesktopOcr,
        copyAfterProcess: defaults.copyAfterProcess,
        autoHideDelay: defaults.autoHideDelay,
        desktopCaptureTool: defaults.desktopCaptureTool,
        copyType: defaults.copyType,
        visualCopyTextOverlay: 1, // make it default always on defaults.visualCopyTextOverlay,
        openGrabbingScreenHotkey: defaults.openGrabbingScreenHotkey,
        closePanelHotkey: defaults.closePanelHotkey,
        copyTextHotkey: defaults.copyTextHotkey,
        ocrEngine: defaults.ocrEngine,
      }, function (items) {

        items.visualCopyTextOverlay = 1;
        // Engine 1 (OcrSpace) was retired from the UI; migrate old settings to the default engine
        if (items.ocrEngine === "OcrSpace") {
          items.ocrEngine = "OcrSpaceSecond";
          browser.storage.sync.set({ ocrEngine: "OcrSpaceSecond" });
        }
        OPTIONS = items;
        console.log(items)
        engine = items.ocrEngine;
        // restore the stored engine choice; the click fires the engine's
        // change handler (e.g. the Local System language-list fetch). No
        // PRO gating anymore — all engines are available to everyone.
        if (items.ocrEngine) {
          $('#' + items.ocrEngine).click();
          setTimeout(() => {
            $('.status-text').removeClass('visible');
          }, 100)
        }
        //radio buttons values
        $(`#${items.ocrEngine}`).attr('checked', 'checked').parent().addClass('is-checked');

        //copy options
        $(`.copy-options[value=${items.copyType}]`).attr('checked', 'checked').closest('label').addClass('is-checked');

        if (!items.copyAfterProcess) $('.copy-options').each((i, el) => $(el).prop('disabled', true).closest('label').addClass('is-disabled'));

        // don't persist any triggered changes
        suppressSaves = true;

        if (items.ocrEngine === "OcrLocal") {
          $('#input-lang').val(items.visualCopyOCRLang);
        }

        $('#ocr-fontsize').val(items.visualCopyOCRFontSize);
        $('#auto-hide-delay').val(items.autoHideDelay || 'never');

        // screenshot selector choice, same wording as the Ui.Vision settings:
        // Windows = the XModule's own area picker (drag on the live screen,
        // host 2.1.27+), Mac = the OS selector, hidden on Linux (built-in only)
        var osType = getOS();
        if (osType === 'Windows') {
          $('#capture-tool-os-label').text('Screen area selector (drag a rectangle directly on the screen)');
        } else if (osType === 'Mac OS') {
          $('#capture-tool-os-label').text('macOS native screenshot selector (⌘⇧4 style)');
        } else {
          $('#capture-tool-row').hide();
        }
        $('#capture-tool-' + (items.desktopCaptureTool === 'builtin' ? 'builtin' : 'os'))
        .attr('checked', 'checked').parent().addClass('is-checked');
        /*set checkbox state(s)*/
        $.each(checkBoxes, function (key, value) {
          if ((!items[ key ] && $(value[ 0 ]).hasClass('is-checked')) ||
            (items[ key ] && !$(value[ 0 ]).hasClass('is-checked'))) {
            $('#switch-' + value[ 0 ].substr(1)).click();
        }
      });
        // hotkey
        $('#openHotkey').val(items.openGrabbingScreenHotkey);
        $('#closeHotkey').val(items.closePanelHotkey);
        $('#copyHotkey').val(items.copyTextHotkey);
        suppressSaves = false;
      });


$('body')
.on('change', function (e) {
  var $target = $(e.target);
  var localOcrLangs = [];

  if (suppressSaves) {
    return true;
  }
  if ($target.is('#input-lang')) {
    setChromeSyncStorage({
      visualCopyOCRLang: $('#input-lang').val()
    });
  } else if ($target.is('#ocr-fontsize')) {
    setChromeSyncStorage({
      visualCopyOCRFontSize: $target.val()
    });
  } else if ($target.is('#switch-popup-dicts')) {
    setChromeSyncStorage({
      visualCopySupportDicts: $target.parent().hasClass('is-checked')
    });
  } else if ($target.is('#switch-table-ocr')) {
    setChromeSyncStorage({
      useTableOcr: $target.parent().hasClass('is-checked')
    });
  }  else if ($target.is('#switch-usedesktop-ocr')) {
    setChromeSyncStorage({
      useDefaultDesktopOcr: $target.parent().hasClass('is-checked')
    });
  }else if ($target.is('#switch-copy-auto')) {
    let optionStatus = $target.parent().hasClass('is-checked')
    if (!optionStatus) $('.copy-options').each((i, el) => $(el).prop('disabled', true).closest('label').addClass('is-disabled'))
      else $('.copy-options').each((i, el) => $(el).prop('disabled', false).closest('label').removeClass('is-disabled'))

          setChromeSyncStorage({
            copyAfterProcess: optionStatus
          });
      } else if ($target.is('#auto-hide-delay')) {
        setChromeSyncStorage({
          autoHideDelay: $target.val()
        });
      } else if ($target.is('input[name=capturetool]')) {
        setChromeSyncStorage({
          desktopCaptureTool: $target.val()
        });
      } else if ($target.is('.copy-options')) {
        setChromeSyncStorage({
          copyType: $target.val()
        });
      } else if ($target.is('#switch-text-overlay')) {
        setChromeSyncStorage({
          visualCopyTextOverlay: $target.parent().hasClass('is-checked')
        });
      } else if ($target.is("#openHotkey")) {
        setChromeSyncStorage({
          openGrabbingScreenHotkey: +$target.val()
        });
      } else if ($target.is("#closeHotkey")) {
        setChromeSyncStorage({
          closePanelHotkey: +$target.val()
        });
      } else if ($target.is("#copyHotkey")) {
        setChromeSyncStorage({
          copyTextHotkey: +$target.val()
        });
      } else if ($target.is("#OcrLocal")) {
            // Local System: language packs come from the XModule2 host
            // (Windows.Media.Ocr / Apple Vision / ocrs on Linux)
            browser.runtime.sendMessage({
              evt: 'xmodule2GetOcrLanguages'
            }).then(function (response) {
              const resultLangs = response && response.result;
              if (!resultLangs || !resultLangs.length) {
                $("#OcrLocal").attr('LocalOcrFound','NO');
                var msg = 'Error 101: Local System OCR not found. -> Is the XModule2 (Ui.Vision Desktop Automation) app installed? Use the Test button in the Local OCR settings to check the connection.';

                let buttons = [
                {
                  label: 'Ok',
                  cb: () => { dialogOverlay.closeDialog(); }
                }
                ];
                dialogOverlay.hardClose();
                setTimeout(function () {
                  dialogOverlay.showDialog('Copyfish', msg, buttons);
                }, 500);

                return;
              }
              $("#OcrLocal").removeAttr('LocalOcrFound');
              $('.second-engine-text').remove();
              $('.input-language').removeClass('disabled-background')

              // language tags (en-US, de-DE, ...) with readable names
              var displayNames = null;
              try { displayNames = new Intl.DisplayNames([ 'en' ], { type: 'language' }); } catch (e) {}
              var htmlStrArr = resultLangs.map(function (tag) {
                var name = tag;
                try { name = (displayNames && displayNames.of(tag)) || tag; } catch (e) {}
                return '<option value="' + tag + '">' + name + '</option>';
              });
              setChromeSyncStorage({
                localOcrLangs: resultLangs
              });

              $('#input-lang').prop('disabled', false).html(htmlStrArr.join(' '));

              browser.storage.sync.get([ 'visualCopyOCRLang' ], function ({ visualCopyOCRLang }) {
                if (resultLangs.indexOf(visualCopyOCRLang) !== -1) {
                  $('#input-lang').val(visualCopyOCRLang);
                }
                setChromeSyncStorage({
                  ocrEngine: 'OcrLocal',
                  visualCopyOCRLang: $('#input-lang').val(),
                });
              });

          })
          }
          else if ($target.is("#OcrLocalFast")) {

            // Local Fast: the ocrs engine built into the XModule2 host — no language selection needed
            $('.second-engine-text').remove();
            $('#input-lang').text('');
            $('#input-lang').after("<span class='second-engine-text'>Autodetect Language</span>").prop('disabled', false);

            $('.input-language').addClass('disabled-background')

            engine = 'OcrLocalFast';

            setChromeSyncStorage({
              ocrEngine: $target.val()
            });

          } else if ($target.is("#OcrSpaceSecond")) {

            $('#input-lang').text('');
            $('#input-lang').after("<span class='second-engine-text'>Autodetect Language</span>").prop('disabled', false);

            $('.input-language').addClass('disabled-background')

            engine = 'OcrSpaceSecond';

            setChromeSyncStorage({
              ocrEngine: $target.val()
            });
          } else if ($target.is("#OcrSpaceThird")) {

            $('#input-lang').text('');
            $('#input-lang').after("<span class='second-engine-text'>Autodetect Language</span>").prop('disabled', false);

            $('.input-language').addClass('disabled-background')

            engine = 'OcrSpaceThird';

            setChromeSyncStorage({
              ocrEngine: $target.val()
            });
          } else if ($target.is("#OcrLocal")) {
            setChromeSyncStorage({
              ocrEngine: $target.val()
            });
            $('.second-engine-text').remove();
            $('.input-language').removeClass('disabled-background')
            engine = 'OcrLocal';
            var ocrnameArray = appConfig.ocr_google_languages;

            // render the Input Language select box
            var htmlStrArr = $(ocrnameArray).map(function (i, val) {
              return '<option value="' + val.lang + '">' + val.name + '</option>';
            });

            $('#input-lang').prop('disabled', false).html(htmlStrArr.toArray().join(' '));
            htmlStrArr.splice(0, htmlStrArr.length);

            // render the quick select checkboxes
            htmlStrArr = $(ocrnameArray).map(function (i, val) {
              return '<option value="' + val.lang + '" data-short="' + val.short + '">' + val.name + '-' + val.short + '</option>';
            });
            htmlStrArr.splice(0, htmlStrArr.length);

            // reset Input Language Quickselect if OcrIsChanged
            setChromeSyncStorage({
              visualCopyOCRLang: "auto",
            });
            // reset Input Language Quickselect if OcrIsChanged
          }
        })
        /*.on('click', '.btn-save', function() {
            var quickSelectLangs = [];
            browser.storage.sync.set({
                visualCopyOCRLang: $('#input-lang').val(),
                visualCopyOCRFontSize: $('#ocr-fontsize').val(),
                visualCopySupportDicts: $('.popup-dicts').hasClass('is-checked'),
                visualCopyQuickSelectLangs: quickSelectLangs,
                visualCopyTextOverlay: $('.text-overlay').hasClass('is-checked')
            }, function() {
                // Update status to let user know options were saved.
                $('.status-text').addClass('visible');
                setTimeout(function() {
                    $('.status-text').removeClass('visible');
                }, 5000);
            });
          })*/
          .on('click', '.btn-reset', function () {
            $('#input-lang').val(defaults.visualCopyOCRLang);
            $('#ocr-fontsize').val(defaults.visualCopyOCRFontSize);
            $.each(checkBoxes, function (key, value) {
              if ((!value[ 1 ] && $(value[ 0 ]).hasClass('is-checked')) ||
                (value[ 1 ] && !$(value[ 0 ]).hasClass('is-checked'))) {
                $('#switch-' + value[ 0 ].substr(1)).click();
            }
          });

          })
          .on('submit', 'form[name=mc-embedded-subscribe-form]', function (e) {
            var $this = $(this);
            var url = $this.attr('action') + "&" + $this.serialize();
            window.open(url);
            e.preventDefault();
          });
        });

  // check file access status
  browser.storage.sync.get([ 'fileAccessStatus' ], function (result) {
    const fileAccessStatus = result.fileAccessStatus;

    if (fileAccessStatus) {
      $('.file-access-status-done').css('display', 'block');
    } else if (!fileAccessStatus) {
      $('.file-access-status-error').css('display', 'block');
    }
  });
  // Install status + active line for the ONE XModule2 app, same style as the
  // Ui.Vision settings: "Status: Installed (v2.0.12) · Check for updates" and
  // a green "Active — native app v2.0.12: ..." line when both the file access
  // and the desktop screenshot test pass.
  var xm2TestResults = { file: null, shot: null };
  var xm2Version = '';
  // Minimum native app version per OS: the Windows snip flow needs the
  // clipboard methods added in 2.0.13; Mac and Linux only need 2.0.12.
  var xm2MinVersion = navigator.platform.indexOf('Win') > -1 ? '2.0.13' : '2.0.12';
  function xm2VersionAtLeast(actual, wanted) {
    var a = String(actual).split('.');
    var b = String(wanted).split('.');
    for (var i = 0; i < Math.max(a.length, b.length); i++) {
      var x = parseInt(a[i], 10) || 0;
      var y = parseInt(b[i], 10) || 0;
      if (x !== y) return x > y;
    }
    return true;
  }
  var xm2Installed = null; // null = still probing
  var xm2Preview = ''; // last test capture, shown only on button press
  function updateXm2CombinedStatus() {
    if (xm2TestResults.file === null || xm2TestResults.shot === null) return; // wait for both tests
    // not installed: the red "Status: Not installed" line says it all -
    // a "tests failed" line below it would be redundant noise
    if (xm2Installed === false) { $('.xmodule-active-line').hide(); return; }
    var ok = xm2TestResults.file && xm2TestResults.shot;
    var $line = $('.xmodule-active-line').empty().show().css({ color: ok ? '#008000' : 'red', opacity: 0 });
    if (ok) {
      $line.append(
        $('<b></b>').text('Active' + (xm2Version ? ' — native app v' + xm2Version : '') + ':'),
        ' the native app is installed and serving desktop capture, file access and the local OCR engines.'
      );
    } else {
      var failed = [];
      if (!xm2TestResults.file) failed.push('file access');
      if (!xm2TestResults.shot) failed.push('desktop screenshot');
      $line.append($('<b></b>').text('Not active:'), ' the ' + failed.join(' and ') + ' test failed.');
      // "Enable" fires the OS screen recording permission dialog (Mac/Wayland) -
      // only useful when the screenshot test is what failed
      if (!xm2TestResults.shot) {
        $line.append(' ', $('<a href="#" class="xm2-enable-link">Enable screen capture</a>'));
      }
    }
    $line.animate({ opacity: 1 }, 1000);
  }
  function runXm2Tests() {
    xm2TestResults = { file: null, shot: null };
    getScreenshotVersion();
    browser.runtime.sendMessage({ evt: "xmodule2TestFileAccess" });
    testScreenshot();
  }

  // macOS Screen Recording permission light, same look as the Ui.Vision
  // settings page. Copyfish only captures the screen (Desktop OCR), so of the
  // two Ui.Vision cards only the Screen Recording one applies here. macOS
  // hands fresh grants only to NEW host processes, so while the light is red
  // the background respawns the host on every poll — that is what makes the
  // live red->green flip possible (the reconnect logic lives in background.js).
  var xm2PermGranted = null; // null = unknown yet
  var xm2PermTimer = null;
  function xm2RefreshPerms() {
    browser.runtime.sendMessage({
      evt: 'xmodule2GetPermissionStatus',
      reconnect: xm2PermGranted !== true
    });
  }
  function xm2RenderPermCard() {
    var granted = xm2PermGranted;
    $('.xm2-perm-dot').css('background',
      granted === null ? '#d9d9d9' : granted ? '#52c41a' : '#f5222d');
    $('.xm2-perm-state')
      .text(granted === null ? 'unknown' : granted ? 'Granted' : 'Denied')
      .css('color', granted ? '#389e0d' : '#cf1322');
    $('.xm2-perm-actions').toggle(granted !== true);
    if (granted === true) $('.xm2-perm-note').remove();
  }
  function xm2PermsStart() {
    if (getOS() !== 'Mac OS' || xm2PermTimer !== null) return;
    $('.xm2-mac-permissions').show();
    xm2RefreshPerms();
    xm2PermTimer = window.setInterval(xm2RefreshPerms, 3000);
  }
  function xm2PermsStop() {
    if (xm2PermTimer !== null) { window.clearInterval(xm2PermTimer); xm2PermTimer = null; }
    $('.xm2-mac-permissions').hide();
  }

  // deep link from a failed OCR or from the engine-list note: show the Local
  // OCR tab and flash the XModule2 section
  function showLocalOcrTab() {
    window.cfSelectTab && window.cfSelectTab('local-ocr');
    var $target = $('#xmodule-item');
    $('html, body').stop().animate({
      'scrollTop': $target.offset().top - $(window).height() / 3
    }, 500, 'swing', function () {
      $target.css({ border: '0 solid #ff0000' }).animate({
        borderWidth: 3
      }, 1200, function () {
        $target.animate({
          borderWidth: 0
        }, 600);
      });
    });
  }

  // Local engines are served by the XModule2 app - grey them out while it is
  // not installed. On Linux, Local System stays greyed out even with the app:
  // the "platform engine" there IS ocrs, i.e. exactly Local Fast.
  function disableLinuxLocalSystem() {
    $('label[for=OcrLocal]').addClass('engine-unavailable');
    $('#OcrLocal').prop('disabled', true);
    $('.OcrEngine').append(
      '<div class="local-engines-note">On Linux, Local System and Local Fast use the same engine &mdash; use Local Fast.</div>'
    );
    // a stored Local System choice would now point at a greyed-out radio -
    // move it over to the identical Local Fast
    browser.storage.sync.get([ 'ocrEngine' ], function (items) {
      if (items.ocrEngine === 'OcrLocal') {
        browser.storage.sync.set({ ocrEngine: 'OcrLocalFast' });
        $('#OcrLocalFast').prop('checked', true);
      }
    });
  }
  // "!" badge on the Local OCR nav tab while the XModule2 app is missing
  function setLocalOcrTabBadge(show) {
    var $tab = $('.settings-nav-item[data-tab="local-ocr"]');
    $tab.find('.nav-warn-badge').remove();
    if (show) {
      $tab.append($('<span class="nav-warn-badge" title="XModule2 app not installed">!</span>'));
    }
  }
  function setLocalEnginesAvailable(available) {
    setLocalOcrTabBadge(!available);
    $('.local-engines-note').remove();
    $('label[for=OcrLocalFast], label[for=OcrLocal]').removeClass('engine-unavailable');
    $('#OcrLocalFast, #OcrLocal').prop('disabled', false);
    if (!available) {
      $('label[for=OcrLocalFast], label[for=OcrLocal]').addClass('engine-unavailable');
      $('#OcrLocalFast, #OcrLocal').prop('disabled', true);
      $('.OcrEngine').append(
        $('<div class="local-engines-note warn">The two local OCR engines need the free XModule2 app &mdash; </div>')
        .append($('<a href="#" class="open-local-ocr-tab">install it via the Local OCR tab</a>'))
      );
    } else if (getOS() === 'Linux') {
      disableLinuxLocalSystem();
    }
  }
  if (getOS() === 'Linux') disableLinuxLocalSystem();
  $(document).on('click', '.open-local-ocr-tab', function (e) {
    e.preventDefault();
    showLocalOcrTab();
  });

  //get xmodule2 version and run its tests (Windows, Mac and Linux)
  runXm2Tests();
  // NOTE: localOcrInstalled is NOT reset here - it only changes on real
  // probe answers (version handlers below and the dropdown's live check in
  // cs.js). Resetting it on every load hid the local engines until the
  // async probe answered.
  browser.runtime.sendMessage({ evt: "fileaccessGetVersionLocal" });


  browser.runtime.onMessage.addListener(
    function (request, sender, sendResponse) {

      if (request.evt === "xmodule2_version") {
        console.log(request.version)
        if (request.version) {
          $('.xmodule-connect-error').remove();
          xm2Installed = true;
          xm2Version = String(request.version);
          var xm2UpToDate = xm2VersionAtLeast(xm2Version, xm2MinVersion);
          $('.xm2-install-state').empty().append(
            $('<span></span>').text('Installed (v' + xm2Version + ')').css('color', xm2UpToDate ? '#008000' : 'red'),
            ' · ',
            $('<a target="_blank"></a>').text(xm2UpToDate ? 'Check for updates' : 'Update now')
            .attr('href', withVersion('https://go.ui.vision/copyfish?help=download&xversion=' + encodeURIComponent(xm2Version)))
          );
          if (!xm2UpToDate) {
            $('.xm2-install-state').append(
              $('<br>'),
              $('<span></span>')
                .text('This XModule2 version is too old — Copyfish needs v' + xm2MinVersion + ' or later on this system. Please update the app.')
                .css('color', 'red')
            );
          }
          // XModule2 present = the local OCR engines are available
          browser.storage.sync.set({ localOcrInstalled: true });
          setLocalEnginesAvailable(true);
          updateXm2CombinedStatus(); // re-render the active line with the version
          xm2PermsStart(); // macOS: show the Screen Recording permission light
        }
      } else if (request.evt === "xmodule2_version_error") {
        xm2Installed = false;
        xm2Version = '';
        xm2PermsStop(); // no host = no permission light to show
        $('.xm2-install-state').empty().append(
          $('<span></span>').text('Not installed').css('color', 'red'),
          ' — ',
          $('<a target="_blank">download the free XModule2 app</a>').attr('href', withVersion('https://go.ui.vision/copyfish?help=download')),
          $('<br>'),
          // the download page is branded Ui.Vision - reassure Copyfish users
          $('<span></span>')
            .text('(The link opens the Ui.Vision Desktop Automation (XModule2) download page. This is the right place, even though it does not say Copyfish.)')
            .css({ color: '#888', 'font-weight': 'normal' })
        );
        $('.xmodule-active-line').hide();
        browser.storage.sync.set({ localOcrInstalled: false });
        setLocalEnginesAvailable(false);
        // show the browser's real refusal reason ("host not found" / "forbidden" / ...)
        $('.xmodule-connect-error').remove();
        $('.xmodule-status').after(
          $('<div class="xmodule-connect-error"></div>').text('Connection error: ' + request.error)
        );
        // diagnostic: which permissions are actually GRANTED at runtime
        try {
          browser.permissions.getAll(function (perms) {
            $('.xmodule-connect-error').append(' [granted: ' + (((perms && perms.permissions) || []).join(', ') || 'none') + ']');
          });
        } catch (e) { }
        // diagnostic: the RUNTIME extension id - native messaging allowlists
        // match against THIS, and Firefox masks an allowlist mismatch as
        // "No such native application"
        try {
          $('.xmodule-connect-error').append(' [runtime id: ' + ((browser.runtime && browser.runtime.id) || '?') + ']');
        } catch (e) { }
        // diagnostic: also try connecting DIRECTLY from this page, once per
        // host name - separates a background-worker-context problem from an
        // extension-level refusal
        [ 'com.a9t9.copyfish.xmodule2', 'com.a9t9.uivision.xmodule2' ].forEach(function (hostName) {
          try {
            const probePort = browser.runtime.connectNative(hostName);
            let probeAnswered = false;
            probePort.onMessage.addListener(function (msg) {
              probeAnswered = true;
              $('.xmodule-connect-error').append(' [page probe ' + hostName + ': host answered v' + (msg && msg.result) + ']');
              probePort.disconnect();
            });
            probePort.onDisconnect.addListener(function () {
              if (!probeAnswered) {
                const why = (browser.runtime.lastError && browser.runtime.lastError.message) || 'disconnected without reason';
                $('.xmodule-connect-error').append(' [page probe ' + hostName + ': ' + why + ']');
              }
            });
            probePort.postMessage({ id: 1, method: 'get_version', params: {} });
          } catch (e) {
            $('.xmodule-connect-error').append(' [page probe ' + hostName + ' threw: ' + e.message + ']');
          }
        });
      } else if (request.evt === "xmodule2_permission_status") {
        xm2PermGranted = request.perms ? !!request.perms.screenRecording : null;
        xm2RenderPermCard();
      } else if (request.evt === "xmodule2_fileaccess_test") {
        xm2TestResults.file = !!request.result;
        updateXm2CombinedStatus();
      } else if (request.evt === "xmodule2_screenshot_test") {
        xm2TestResults.shot = !!request.result;
        updateXm2CombinedStatus();
        // keep the capture but show it only on demand ("Show test screenshot")
        $('.xmodule-preview-wrap').remove();
        xm2Preview = request.preview || '';
        $('#show-test-screenshot').toggle(!!xm2Preview)
        .find('span').text('Show test screenshot');
      }else if(request.evt === "fileaccess_module_version_local"){
        $('.status-box.local_fileaccess_module-span span:first-of-type').text(`Installed`).css({ color: "#008000" });
        $('.status-box.local_fileaccess_module-span a').text('Check for update');
        browser.storage.sync.set({ localOcrInstalled: true });
      }
      else if (request.evt === "fileaccess_module_test_local") {
        if (request.result) {
          $('.status-box.local_fileaccess_module-span span:nth-of-type(2)').text('Enabled').css({ color: "#008000", opacity: 0 }).
          animate({ opacity: 1 }, 1000);
        }
        else {
          $('.status-box.local_fileaccess_module-span span:nth-of-type(2)').text('Disabled').css({ color: "red", opacity: 0 }).
          animate({ opacity: 1 }, 1000);
        }
      } else if (request.evt === "not_installed") {

        alert(`status updated: not Installed`)

      } else if (request.message === 'showXmoduleOption') {
        // deep link from a failed desktop/local OCR: show the Local OCR tab first
        showLocalOcrTab();
      }

    });

  $('#check-update-xmodule').click(() => {
    $('.xmodule-active-line').empty().show().css({ color: '', opacity: 1 }).text('Testing...');
    runXm2Tests();
  });

  $(document).on('click', '.xm2-enable-link', e => {
    e.preventDefault();
    // ask XModule2 for the OS screen recording permission (macOS / Linux Wayland), then re-test
    browser.runtime.sendMessage({ evt: "xmodule2RequestScreenPermission" });
  });

  $('#xm2-perm-request').click(function () {
    browser.runtime.sendMessage({ evt: "xmodule2RequestScreenPermission" });
    // same guidance the Ui.Vision settings show after a request
    $('.xm2-perm-note').remove();
    $('.xm2-perm-card').append(
      $('<div class="xm2-perm-note"></div>').text(
        'If macOS showed an Allow prompt, approve it — the light turns green within a few seconds. ' +
        'No prompt? A stale entry may exist: open System Settings and remove the xmodule2 entry first, then request again.'
      )
    );
  });

  $('#xm2-perm-open-pane').click(function () {
    browser.runtime.sendMessage({ evt: "xmodule2OpenPermissionPane" });
  });

  $(document).on('click', '.xmodule-preview', function () {
    $(this).toggleClass('expanded');
  });

  // test capture is kept in memory and only rendered on demand
  $('#show-test-screenshot').click(function () {
    var $wrap = $('.xmodule-preview-wrap');
    if ($wrap.length) {
      $wrap.remove();
      $(this).find('span').text('Show test screenshot');
      return;
    }
    if (!xm2Preview) return;
    $('.xmodule-status').after(
      $('<div class="xmodule-preview-wrap"></div>')
      .append('<div class="xmodule-preview-note">Desktop screenshot test capture &mdash; this is exactly what Desktop OCR sees. Click to enlarge.</div>')
      .append($('<img class="xmodule-preview" alt="Desktop capture preview">').attr('src', xm2Preview))
    );
    $(this).find('span').text('Hide test screenshot');
  });

$(document).on('click', '#manage-shortcuts', function (e) {
  e.preventDefault();
  var newURL = "chrome://extensions/configureCommands";
  chrome.tabs.create({ url: newURL });``
});
    
});
