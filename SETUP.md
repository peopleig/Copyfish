# Copyfish Quick Translate — personal Windows setup

1. Extract the ZIP into a permanent folder, for example
   `Documents\Copyfish-Quick-Translate`. Keep that folder after installation.
2. In Chrome, open `chrome://extensions`, enable **Developer mode**, choose
   **Load unpacked**, and select the folder containing `manifest.json`.
   It should show **Copyfish Quick Translate (Personal) 7.0.16.2**, ID
   `gcigfhklnchhkaocaohciphhlfijjbnf`.
3. Pin its toolbar fish. Keep the original Copyfish installed for rollback;
   disable its shortcut while testing so the two extensions do not compete.
4. Right-click the new fish → **Quick Translate settings** → **Local OCR**.
   Check the XModule2 version/test. The existing 2.1.43 helper supports the
   direct selector; no second helper installation should be needed.
5. Click the new fish, draw one rectangle around a short line, and wait for
   Google Translate in the small separate window. Try Hindi, Sanskrit and English.

If the helper test fails, copy the exact error and send it with the new extension
ID. “Host not found,” “forbidden,” and “host exited” need different fixes.
A working official extension does not prove that the new ID is allowed.

If Chrome specifically reports **forbidden**, the installed host manifest's
`allowed_origins` may need the additional entry
`chrome-extension://gcigfhklnchhkaocaohciphhlfijjbnf/`.
Find the actual manifest through the installed Chrome native-host registration
(`com.a9t9.copyfish.xmodule2`, or its `com.a9t9.uivision.xmodule2` fallback).
Back up that JSON first, add only this origin, preserve existing entries and
the executable path, then restart Chrome and retest. Do not replace the working
host registration or use a wildcard. If access still fails, send the error;
the helper might also validate callers itself. The backup-and-append script in `tools/Allow-Copyfish-Fork.ps1` has now been
run by the user on the laptop; the fork's helper test and OCR-to-Google flow passed.

## Everyday use

**Click the fish → drag a rectangle → read.** Each capture replaces the result
in the same window. Close it whenever you like; the next capture opens it again.
Move or resize it once and its normal bounds are remembered. A later capture
temporarily minimizes that window so it does not cover the text being selected.

Right-click the fish to choose **English** or **हिन्दी** for future captures.
Google's own language controls affect its current result; change the fish's
setting to keep your preference for future captures. English is the default.

For WPS, assign **Desktop Text Capture (Instant)** at
`chrome://extensions/shortcuts` and choose **Global** scope. Chrome must be running.
Choose a free shortcut there; none is imposed by the fork.
The user has confirmed that the global shortcut works with WPS in front.

Version 7.0.16.2 adds Chrome's `background` permission for Windows sign-in startup
and availability after the last Chrome window closes. In `chrome://settings/system`,
enable **Continue running background apps when Google Chrome is closed** if it is off.
Use the same Chrome profile that has the extension installed. Opening Chrome for
normal browsing uses that same instance. Explicitly choosing Exit (or ending the
process in Task Manager) still stops it; open Chrome again to restore the shortcut.

The user has confirmed that the shortcut works after restarting Windows, without
manually opening Chrome. The updated manifest also loaded and its permission was
recognized in an isolated Chromium test (OS background startup disabled there).
Closing the last normal Chrome window and trying again has not been separately
reported. This is Chrome background mode, not the
separate `--headless` browser mode. The extension remains browser-dependent;
OCR Engine 3 and Google's website remain online services.

The popup contains Google's full website and may need scrolling or a first-use
consent choice. It is movable, resizable and not always on top of WPS.
XModule2 captures locally; Engine 3 and Google Translate need internet access.
The screenshot goes to the existing OCR service, and recognized text goes in
Google's URL (which may be in browser history). There is no saved OCR history.
Select short passages; more than 4,000 characters prompts a smaller capture.

To use the original results screen, turn off **Translate automatically** in the
fork's settings. The original engine options and helper diagnostics remain there.

## Updating or undoing

For updates, replace files in the same folder and click **Reload** on this
extension at `chrome://extensions`. Keep the manifest's public `key` unchanged
so the ID stays stable. The fork has no official-store auto-update URL.

To undo, disable/remove the personal fork and re-enable the original Copyfish
and its shortcut. Restore the backed-up host JSON if you changed it, or remove
only the fork's origin entry. Keep the shared XModule2 helper installed.

## Verification so far

- Official store Copyfish **7.0.16** with XModule2 **2.1.43**: user reports
  successful helper test, one dragged rectangle and OCR on Windows.
- Personal fork: syntax/resource checks, six controller/URL tests, and a real
  Chromium browser fixture flow passed. Ten captures reused one popup; Engine 3,
  auto language, cancellation, empty OCR, closure/replacement and manual fallback
  were checked with simulated native/OCR responses. No OCR quota used.
- Real Google Translate opened with synthetic Hindi at a small viewport on Linux.
- Personal fork on Windows: user reports successful helper access after the
  allowlist update, actual OCR and automatic Google Translate opening.
- **Still needed:** repeated popup reuse, target switching/cancellation,
  Chrome PDF capture, last-window-close behavior, display scaling/readability,
  and three comfortable independent lookups by your mom.

For development checks: `node tests/quick-translate.test.cjs`. The optional
`tests/browser-smoke.cjs` uses an existing Playwright installation and an
extension-capable Chromium build; set `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH`
if needed. Browser plugin was unavailable here; Playwright used installed Brave
in a temporary profile because installed Chrome ignored automated extension loading.
