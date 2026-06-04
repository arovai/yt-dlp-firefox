const HOST_NAME = "com.arovai.ytdlp_wrapper";

const statusEl = document.getElementById("status");
const formEl = document.getElementById("download-form");
const submitBtnEl = document.getElementById("submit-btn");
const useChannelArtistEl = document.getElementById("use-channel-artist");

const defaults = {
  artist: "Unknown Artist",
  channelArtist: "",
  album: "Playlist"
};

function setStatus(message, kind = "") {
  statusEl.textContent = message;
  statusEl.className = `status ${kind}`.trim();
}

function cleanPlaylistName(rawTitle) {
  let title = (rawTitle || "").trim();
  title = title.replace(/\s*-\s*YouTube\s*$/i, "");
  title = title.replace(/\s*\|\s*YouTube\s*$/i, "");
  title = title.replace(/[\\/]/g, "-");
  return title || "Playlist";
}

function cleanArtistName(rawArtist) {
  const artist = (rawArtist || "").trim().replace(/[\\/]/g, "-");
  return artist || "Unknown Artist";
}

function cleanOptionalArtistName(rawArtist) {
  return (rawArtist || "").trim().replace(/[\\/]/g, "-");
}

function stripDescriptorPrefix(value) {
  const text = (value || "").trim();
  if (!text) return "";

  // Remove leading descriptor + connector patterns like:
  // "Album de X", "Playlist of X", "Album by X", "Mix - X"
  const patterns = [
    /^(?:album|playlist|mix|compilation|collection)\s+(?:of|de|di|da|del|von|by)\s+(.+)$/i,
    /^(?:album|playlist|mix|compilation|collection)\s*[-:|]\s*(.+)$/i
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }

  return text;
}

function cleanAlbumName(rawAlbum) {
  const album = (rawAlbum || "").trim().replace(/[\\/]/g, "-");
  return album || "Playlist";
}

function isGenericValue(value) {
  const normalized = (value || "").trim().toLowerCase();
  return (
    !normalized ||
    normalized === "youtube" ||
    normalized === "music" ||
    normalized === "playlist" ||
    normalized === "unknown artist"
  );
}

function parseAlbumArtistFromTitle(rawTitle) {
  const title = (rawTitle || "").trim();
  if (!title) {
    return { album: "", artist: "" };
  }

  const patterns = [
    /^(.*?)\s+of\s+(.*?)$/i,
    /^(.*?)\s+-\s+(.*?)$/
  ];

  for (const pattern of patterns) {
    const match = title.match(pattern);
    if (!match) continue;
    const album = (match[1] || "").trim();
    const artist = (match[2] || "").trim();
    if (album && artist) {
      return { album, artist };
    }
  }

  return { album: "", artist: "" };
}

function applyArtistDefault() {
  const bestArtist =
    useChannelArtistEl.checked && defaults.channelArtist
      ? defaults.channelArtist
      : defaults.artist;
  document.getElementById("artist").value = cleanArtistName(bestArtist);
}

function samePageUrl(a, b) {
  try {
    const u1 = new URL(a);
    const u2 = new URL(b);
    return (
      u1.protocol === u2.protocol &&
      u1.host === u2.host &&
      u1.pathname === u2.pathname &&
      u1.search === u2.search
    );
  } catch (_err) {
    return false;
  }
}

async function getPageMetadata(tabId) {
  const [result] = await browser.tabs.executeScript(tabId, {
    code: `(() => {
      const pick = (selectors) => {
        for (const selector of selectors) {
          const el = document.querySelector(selector);
          if (!el) continue;
          const value = (el.content || el.textContent || "").trim();
          if (value) return value;
        }
        return "";
      };

      const title =
        pick([
          'meta[property="og:title"]',
          'meta[name="twitter:title"]',
          'meta[name="title"]'
        ]) ||
        document.title ||
        "";

      const artist =
        pick([
          'meta[property="music:musician"]',
          'meta[name="author"]',
          'meta[property="og:site_name"]'
        ]) ||
        pick([
          '[itemprop="author"]',
          '#channel-name a',
          'ytd-channel-name #text'
        ]) ||
        "";

      const channel =
        pick([
          'meta[itemprop="author"]',
          '#owner #channel-name a',
          '#channel-name a',
          'ytd-channel-name #text',
          'ytd-video-owner-renderer a'
        ]) ||
        "";

      return {
        title,
        artist,
        channel,
        pageUrl: location.href
      };
    })();`
  });

  return result || { title: "", artist: "", channel: "", pageUrl: "" };
}

async function initDefaults() {
  try {
    document.getElementById("url").value = "";
    document.getElementById("artist").value = "";
    document.getElementById("album").value = "";
    defaults.artist = "Unknown Artist";
    defaults.channelArtist = "";
    defaults.album = "Playlist";

    const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab || !tab.url) {
      setStatus("Could not detect the active tab URL.", "error");
      return;
    }

    document.getElementById("url").value = tab.url;

    const parsedFromTitle = parseAlbumArtistFromTitle(tab.title || "");
    let guessedAlbum = parsedFromTitle.album || tab.title || "";
    let guessedArtist = "Unknown Artist";
    if (parsedFromTitle.artist) {
      guessedArtist = parsedFromTitle.artist;
    }
    let guessedChannelArtist = "";

    try {
      const metadata = await getPageMetadata(tab.id);
      if (metadata?.pageUrl && samePageUrl(metadata.pageUrl, tab.url)) {
        if (metadata.title && !parsedFromTitle.album) {
          guessedAlbum = metadata.title;
        }
        if (metadata.artist && !isGenericValue(metadata.artist) && !parsedFromTitle.artist) {
          guessedArtist = stripDescriptorPrefix(metadata.artist);
        }
        if (metadata.channel && !isGenericValue(metadata.channel)) {
          guessedChannelArtist = stripDescriptorPrefix(metadata.channel);
        }
      }
    } catch (_err) {
      // Some pages (about:, addons.mozilla.org restrictions, etc.) disallow script injection.
    }

    guessedArtist = stripDescriptorPrefix(guessedArtist);

    defaults.artist = cleanArtistName(guessedArtist);
    defaults.channelArtist = cleanOptionalArtistName(guessedChannelArtist);
    defaults.album = cleanAlbumName(cleanPlaylistName(guessedAlbum));

    applyArtistDefault();
    document.getElementById("album").value = defaults.album;
    setStatus("Ready", "ok");
  } catch (err) {
    setStatus(`Failed to initialize popup: ${err.message}`, "error");
  }
}

async function submitForm(event) {
  event.preventDefault();

  const formData = new FormData(formEl);
  const payload = {
    action: "launch",
    url: String(formData.get("url") || "").trim(),
    artist: String(formData.get("artist") || "").trim(),
    album: String(formData.get("album") || "").trim(),
    output_dir: String(formData.get("outputDir") || "").trim() || "~/Music",
    format: String(formData.get("format") || "").trim() || "mp3",
    quality: String(formData.get("quality") || "").trim() || "0"
  };

  if (!payload.url || !payload.artist || !payload.album) {
    setStatus("URL, artist, and album are required.", "error");
    return;
  }

  submitBtnEl.disabled = true;
  setStatus("Sending command to native host...");

  try {
    const response = await browser.runtime.sendNativeMessage(HOST_NAME, payload);
    if (!response?.ok) {
      throw new Error(response?.error || "Unknown host error");
    }

    const details = response.pid
      ? `Started (PID ${response.pid}).`
      : "Started.";
    setStatus(details, "ok");
  } catch (err) {
    setStatus(
      `Launch failed. Check native host setup. ${err.message}`,
      "error"
    );
  } finally {
    submitBtnEl.disabled = false;
  }
}

formEl.addEventListener("submit", submitForm);
useChannelArtistEl.addEventListener("change", applyArtistDefault);
initDefaults();
