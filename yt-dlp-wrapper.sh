#!/usr/bin/env bash
set -euo pipefail

# Defaults
DEFAULT_OUTPUT_DIR="$HOME/Downloads/yt-dlp"
DEFAULT_LOG_DIR="$DEFAULT_OUTPUT_DIR/logs"
DEFAULT_ARCHIVE_FILE="$DEFAULT_OUTPUT_DIR/archive.txt"
AUDIO_FORMAT="mp3"
AUDIO_QUALITY="0"
ARTIST=""
ALBUM=""
URL=""
SHOW_HELP=false
POSITIONAL=()

# Expand leading ~ to HOME for path-like arguments passed as variables.
expand_home() {
    local path="$1"
    if [[ "$path" == "~" ]]; then
        echo "$HOME"
    elif [[ "$path" == ~/* ]]; then
        echo "$HOME/${path#~/}"
    else
        echo "$path"
    fi
}

# Avoid accidental nested paths or invalid filenames from page metadata.
sanitize_name() {
    local name="$1"
    name="${name//\//-}"
    name="${name//:/ -}"
    name="${name//$'\n'/ }"
    name="${name//$'\r'/ }"
    name="${name#${name%%[![:space:]]*}}"
    name="${name%${name##*[![:space:]]}}"
    if [[ -z "$name" ]]; then
        echo "Playlist"
    else
        echo "$name"
    fi
}

# Help message
show_help() {
    cat <<EOF
Usage: $0 [OPTIONS] PLAYLIST_NAME URL
    $0 [OPTIONS] ARTIST ALBUM URL

Download a playlist as audio files with metadata and thumbnails.

Options:
  -o, --output-dir DIR    Output directory (default: $DEFAULT_OUTPUT_DIR)
  -f, --format FORMAT     Audio format (default: $AUDIO_FORMAT)
  -q, --quality QUALITY   Audio quality (0=best, 1-9=VBR, default: $AUDIO_QUALITY)
  -h, --help              Show this help message

Arguments:
    ARTIST           Artist name (directory level 1)
    ALBUM            Album or playlist name (directory level 2)
    PLAYLIST_NAME    Backward-compatible single name (stored as Unknown Artist/PLAYLIST_NAME)
  URL              URL of the playlist or video

Example:
    $0 -o ~/Music -f mp3 -q 0 "Daft Punk" "Discovery" "https://youtube.com/playlist?list=..."
    $0 -o ~/Music -f mp3 -q 0 "MyPlaylist" "https://youtube.com/playlist?list=..."
EOF
}

# Argument parsing
while [[ $# -gt 0 ]]; do
    case "$1" in
        -o|--output-dir)
            DEFAULT_OUTPUT_DIR="$2"
            shift 2
            ;;
        -f|--format)
            AUDIO_FORMAT="$2"
            shift 2
            ;;
        -q|--quality)
            AUDIO_QUALITY="$2"
            shift 2
            ;;
        -h|--help)
            SHOW_HELP=true
            shift
            ;;
        *)
            POSITIONAL+=("$1")
            shift
            ;;
    esac
done

# Show help if requested or required args missing
if [[ "$SHOW_HELP" = true ]]; then
    show_help
    exit 0
fi

if [[ ${#POSITIONAL[@]} -eq 3 ]]; then
    ARTIST="${POSITIONAL[0]}"
    ALBUM="${POSITIONAL[1]}"
    URL="${POSITIONAL[2]}"
elif [[ ${#POSITIONAL[@]} -eq 2 ]]; then
    # Backward-compat mode: PLAYLIST_NAME URL
    ARTIST="Unknown Artist"
    ALBUM="${POSITIONAL[0]}"
    URL="${POSITIONAL[1]}"
else
    show_help
    exit 1
fi

DEFAULT_OUTPUT_DIR="$(expand_home "$DEFAULT_OUTPUT_DIR")"
ARTIST="$(sanitize_name "$ARTIST")"
ALBUM="$(sanitize_name "$ALBUM")"

# Configuration
OUTPUT_DIR="$DEFAULT_OUTPUT_DIR/$ARTIST/$ALBUM"
LOG_FILE="$OUTPUT_DIR/yt-dlp.log"
ARCHIVE_FILE="$OUTPUT_DIR/archive.txt"

# Create output directory if it doesn't exist
mkdir -p "$OUTPUT_DIR"

# Log function
log() {
    echo "[$(date +'%Y-%m-%d %H:%M:%S')] $*" | tee -a "$LOG_FILE"
}

# Error handling function
error_exit() {
    log "ERROR: $1"
    exit 1
}

log "OUTPUT_DIR: $OUTPUT_DIR"
log "ARTIST: $ARTIST"
log "ALBUM: $ALBUM"
log "URL: $URL"
log "Starting yt-dlp..."

# Run yt-dlp
yt-dlp \
    --download-archive "$ARCHIVE_FILE" \
    --embed-metadata \
    --embed-thumbnail \
    --add-metadata \
    --parse-metadata "artist:%(uploader)s" \
    --parse-metadata "track:%(playlist_index)s" \
    --paths "$OUTPUT_DIR" \
    -i \
    -x \
    --audio-format "$AUDIO_FORMAT" \
    --audio-quality "$AUDIO_QUALITY" \
    --playlist-reverse \
    --yes-playlist \
    -o "%(track)s - %(title)s.%(ext)s" \
    "$URL" || error_exit "yt-dlp failed."

log "Download completed."
log "Number of items in output dir: $(ls "$OUTPUT_DIR" | wc -l)"
log "Log saved to: $LOG_FILE"
