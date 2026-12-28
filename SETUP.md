# Copyfish Quick Translate setup

1. Download the ZIP from the `quick-translate` branch on GitHub.
2. Extract it into a permanent folder, such as `Documents\Copyfish-Quick-Translate`. Do not delete this folder after setup.
3. Install the Ui.Vision XModule2 helper if it is not already installed.
4. Open `chrome://extensions`, turn on **Developer mode**, and click **Load unpacked**. Select the folder containing `manifest.json`.
5. Find **Copyfish Quick Translate (Personal)** and pin its toolbar icon.
6. Open the extension's settings, select **Local OCR**, and click **Test it**.
7. If access is **forbidden**, run `tools\Allow-Copyfish-Fork.cmd` from the extracted folder. It backs up the helper settings and adds this extension. Restart Chrome and test again. If the script fails, keep the error message for help.
8. [OPTIONAL] Only do it if you want to use it globally with a shortcut. Open `chrome://extensions/shortcuts`. Set **Desktop Text Capture (Instant)** to whatever key combination shortcut you want and select **Global**.
9. [OPTIONAL] Only do it if you want to use it everywhere without keeping a Chrome window open. Open `chrome://settings/system` and turn on **Continue running background apps when Google Chrome is closed**.
10. Restart Windows. Go crazy. 

## Daily use

- Press the shortcut you've set, draw a rectangle around the text, and read the Google Translate popup.
- Right-click the extension icon to choose **English** or **Hindi**.
- Move or resize the popup as needed. The extension remembers its position and size.
- Internet is required. Screenshots go to the OCR service, and the recognized text goes to Google Translate.
- If you explicitly exit Chrome, open it again to restore the shortcut.

## Updates

1. Replace the files in the same extension folder with the new version.
2. Open `chrome://extensions` and click **Reload** on the extension.
