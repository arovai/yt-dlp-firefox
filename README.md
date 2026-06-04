# yt-dlp Firefox Launcher

This repository now includes:

- `yt-dlp-wrapper.sh`: shell wrapper around `yt-dlp`
- `extension/`: Firefox extension (popup button in toolbar)
- `native-host/`: Firefox native messaging host that launches the wrapper

## Why native messaging?

A Firefox extension cannot execute local shell scripts directly. The extension sends a message to a trusted local native host, and the host launches `yt-dlp-wrapper.sh`.

## 1) Prerequisites

- Linux
- `yt-dlp` installed and available in `PATH`
- `ffmpeg` installed (needed for audio extraction and metadata embedding)

## 2) Make scripts executable

From repo root:

```bash
chmod +x yt-dlp-wrapper.sh native-host/host.py
```

## 3) Register native host in Firefox

Create host manifest directory (if missing):

```bash
mkdir -p ~/.mozilla/native-messaging-hosts
```

Copy the host manifest:

```bash
cp native-host/com.arovai.ytdlp_wrapper.json ~/.mozilla/native-messaging-hosts/
```

Important:
- The `path` inside `com.arovai.ytdlp_wrapper.json` must be an absolute path to `native-host/host.py`.
- If your repo is in a different directory, update that `path` first.

Optional override:
- Set `YTDLP_WRAPPER_PATH` in the environment used by Firefox if `yt-dlp-wrapper.sh` is not in this repo root.

## 4) Load the extension

1. Open Firefox: `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on...**
3. Select `extension/manifest.json`

You should now see the toolbar button for the extension.

## 5) Usage

1. Open a page (playlist/video)
2. Click the extension button
3. Popup auto-fills:
   - URL: current tab URL
   - Artist: guessed from page metadata when available
   - Album / Playlist: guessed from page metadata/title
   - Optional toggle (enabled by default): **Use channel as artist (YouTube)**
   - Output folder: `~/Music`
   - Format: `mp3`
   - Quality: `0`
4. Adjust fields if needed, then click **Start download**

The wrapper logs to:

```text
<output_dir>/<artist>/<album>/yt-dlp.log
```

Archive file is:

```text
<output_dir>/<artist>/<album>/archive.txt
```

## Notes

- This setup launches downloads in the background.
- If popup says native host setup failed, verify:
  - host manifest location: `~/.mozilla/native-messaging-hosts/com.arovai.ytdlp_wrapper.json`
  - host manifest `name` matches extension code (`com.arovai.ytdlp_wrapper`)
  - extension ID matches host `allowed_extensions`
  - `host.py` and `yt-dlp-wrapper.sh` are executable
