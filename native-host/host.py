#!/usr/bin/env python3
"""Firefox native messaging host to launch yt-dlp wrapper."""

import json
import os
import struct
import subprocess
import sys
from pathlib import Path

HOST_NAME = "com.arovai.ytdlp_wrapper"
DEFAULT_OUTPUT_DIR = "~/Music"
DEFAULT_FORMAT = "mp3"
DEFAULT_QUALITY = "0"


def send_message(message: dict) -> None:
    encoded = json.dumps(message).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("=I", len(encoded)))
    sys.stdout.buffer.write(encoded)
    sys.stdout.buffer.flush()


def read_message() -> dict | None:
    raw_length = sys.stdin.buffer.read(4)
    if not raw_length:
        return None

    message_length = struct.unpack("=I", raw_length)[0]
    data = sys.stdin.buffer.read(message_length)
    if not data:
        return None

    return json.loads(data.decode("utf-8"))


def expand_home(path: str) -> str:
    return os.path.expanduser(path)


def resolve_wrapper_path() -> str:
    env_path = os.environ.get("YTDLP_WRAPPER_PATH")
    if env_path:
        return expand_home(env_path)

    script_dir = Path(__file__).resolve().parent
    repo_wrapper = (script_dir.parent / "yt-dlp-wrapper.sh").resolve()
    return str(repo_wrapper)


def validate_message(message: dict) -> tuple[str, str, str, str, str, str]:
    url = str(message.get("url", "")).strip()
    artist = str(message.get("artist", "")).strip()
    album = str(message.get("album", "")).strip()
    playlist_name = str(message.get("playlist_name", "")).strip()
    output_dir = str(message.get("output_dir", DEFAULT_OUTPUT_DIR)).strip() or DEFAULT_OUTPUT_DIR
    audio_format = str(message.get("format", DEFAULT_FORMAT)).strip() or DEFAULT_FORMAT
    quality = str(message.get("quality", DEFAULT_QUALITY)).strip() or DEFAULT_QUALITY

    if not url:
        raise ValueError("Missing URL")

    if not artist or not album:
        # Backward compatibility for earlier popup payload.
        if playlist_name:
            artist = "Unknown Artist"
            album = playlist_name
        else:
            raise ValueError("Missing artist or album")

    return url, artist, album, expand_home(output_dir), audio_format, quality


def launch_wrapper(
    url: str, artist: str, album: str, output_dir: str, audio_format: str, quality: str
) -> int:
    wrapper_path = resolve_wrapper_path()
    if not os.path.isfile(wrapper_path):
        raise FileNotFoundError(f"Wrapper not found at: {wrapper_path}")
    if not os.access(wrapper_path, os.X_OK):
        raise PermissionError(f"Wrapper is not executable: {wrapper_path}")

    command = [
        wrapper_path,
        "-o",
        output_dir,
        "-f",
        audio_format,
        "-q",
        quality,
        artist,
        album,
        url,
    ]

    process = subprocess.Popen(
        command,
        start_new_session=True,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return process.pid


def main() -> int:
    try:
        message = read_message()
        if message is None:
            return 0

        action = str(message.get("action", "launch"))
        if action != "launch":
            raise ValueError(f"Unsupported action: {action}")

        url, artist, album, output_dir, audio_format, quality = validate_message(message)
        pid = launch_wrapper(url, artist, album, output_dir, audio_format, quality)
        send_message({"ok": True, "pid": pid})
        return 0
    except Exception as err:
        send_message({"ok": False, "error": str(err)})
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
