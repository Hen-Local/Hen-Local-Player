# Player guide

## Open a file

Download the DMG for Apple Silicon on macOS 14 or later. Open it, drag **Hen Local Player** to **Applications**, then choose **Open File / Open Folder**. On macOS you can select a media file or a folder in the same window. Open **Settings → About** to visit the project’s GitHub page. [Download the latest release](https://github.com/Hen-Local/Hen-Local-Player/releases/latest)

- Opening a folder puts its playable files in **Playlist**. Opening a single file also lists other media from its folder. **Change Folder** replaces the queue and opens the first playable file. It leaves your files in place.
- **Open URL** (⌘L) previews a video link before downloading it. The player offers to install the URL tools on first use.
- The opening window shows the four most recent items with their durations. When there are more, choose **Show More** to browse the full history. Select its name to resume playback. On macOS, hover over a row or focus it with the keyboard and choose **Open in Finder** to locate the file. **⌘W** closes the window. Click the Dock icon to open the player again, or press **⌘Q** to quit.

Use the globe next to Settings on the welcome screen. During playback, open **Settings → General → Interface Language** (⌘, on Mac). Choose English, 简体中文, 繁體中文, 日本語, 한국어, Deutsch, Español, Français, Norsk bokmål or Русский. The interface changes immediately and works offline. Your subtitle languages stay the same.

**System** follows the first supported language in your device’s list and falls back to English. The two Chinese options are **简体中文** (Simplified) and **繁體中文** (Traditional). Select **Norsk bokmål** for Norwegian.

## Generate bilingual subtitles

1. Open **Settings → General → Model Setup**. On Apple Silicon the recommended components include Qwen3-ASR 1.7B for speech recognition and Hy-MT2 1.8B for translation. Choose **Download Missing Components**. Once installed, the models work offline. You can play local files and use existing subtitles before downloading any models.
2. Open a video or audio file and click **CC Generate Subtitles** on the playback bar. The percentage beside CC shows progress. By default, the player detects the spoken language from the audio and sets **Translate To** to the first supported language in your system preferences.
3. Click the gear on the playback bar and select **Subtitles → Languages** to change either language. **Display Language** initially shows the translation. You can also show the original or both languages.
4. Select the **List** tab to read the transcript. Click a line to jump to it. During audio playback, you can also scroll the lyrics in the main view and choose **Now Playing** to return to the current line.

The player remembers generated subtitles for each file and audio track. Both **Subtitles** and **List** offer the same actions. **Regenerate** processes the track again. **Delete** clears its saved transcript and translations. To save a separate subtitle file, select **List** and choose **Export Subtitles…** (⌘E). The default format is SRT. You can also choose VTT or ASS.

### Download sources

**Model Download Source** defaults to **Automatic**. It uses the system region and connection speed to choose a source. Choose **Mainland China** to prefer ModelScope and domestic mirrors, or **International** to prefer Hugging Face. Expand **Manual Download Links** to see the files.

### Existing subtitles

In **List**, the **Subtitle Track** menu lists embedded text tracks and nearby SRT or WebVTT files. Choose **Import File…** to select another local subtitle file. To search online, choose **Find Online…** (⇧⌘D), enter the movie or episode title, select a language, then choose **Use Subtitle**. Guest search has a daily download allowance.

### Appearance and timing

In **Subtitles → Appearance**, drag a slider or use the minus and plus buttons to adjust text size, vertical position and video subtitle background opacity. The defaults are 100% text size, 5% above the bottom of the picture and 70% background opacity. The reset arrow beside each slider restores its default. **Languages → Language Order** sets which line appears on top.

Use **Playback → Synchronization** to adjust audio and subtitle delays independently. **Playback** also offers speed controls and video rotation in 90° steps.

For context across lines, **Settings → Processing → Use Previous Dialogue for Translation** lets the model read preceding dialogue. This is enabled by default.

## Playback controls

In windowed playback, the picture sets the window’s proportions. Drag any edge or corner to resize it. Switching between landscape, square and portrait videos adjusts the window to the next picture. Returning to the opening screen or playing an audio file restores free resizing. In fullscreen, space around the picture depends on the shape of the display.

Move the pointer over the picture to show the controls. Drag the volume slider to adjust the sound, or click the speaker to mute. Hover over the current speed to show presets from 0.5× to 4× and a slider from 0.25× to 5×. The buttons on either side of Play move to the previous or next file in the playlist. Drag the timeline to seek, or use the left and right arrow keys to jump five seconds. Hover over or click **…** at the right end of the bar for available playback outputs. **Picture in Picture** opens a floating window for supported videos. On macOS, **AirPlay** opens the system picker when a compatible receiver is available. Double-click the picture or press **F** for fullscreen and **Esc** to return.

New installations default to **Electric Blue**. The player remembers your choice under **Settings → General → Accent Color**. The welcome logo, the current playlist item’s icon and the check marks for installed models use this color. On macOS, **Follow System** tracks changes in **System Settings → Appearance**. The elapsed part of the timeline stays white.

Ahead of the playhead, light gray shows media already buffered for playback and dark gray shows intervals still to be read. While subtitles are being prepared, hover over or focus the timeline to see their progress on a separate thin strip underneath.

The **Playlist** icon and the **Player Settings** gear on the right of the playback bar open side panels. Click the arrow in a panel to collapse it or press **Esc** to close the panel you used last. Click the exposed picture to dismiss all open panels, or drag it to move the window with the panels open. Both gestures preserve the current playback state.

In **Playlist**, video files show frame previews when available. A waveform marks audio files. Each row shows the media type and duration when known. **Sort** lets you restore the original order, sort by name in either direction, or sort by the file’s modification date. Sorting keeps the current file playing. Previous and Next follow the order shown.

## Update the app

The welcome screen shows the installed version beside **Hen Local Player**. Choose **Check for Updates** beside the language menu or in **Settings → General**. If an update is available, the same button shows the new version. Click it again to download, verify and install the update and restart the player.

**Release History** in General lets you read release notes or choose another compatible newer version. If you enable **Download Updates Automatically**, the player checks while idle and waits for you to choose **Restart and Install**.
