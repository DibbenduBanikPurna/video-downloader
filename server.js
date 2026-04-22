const express = require("express");
const sanitize = require("sanitize-filename");
const os = require("os");
const path = require("path");
const fs = require("fs");
const fsp = require("fs/promises");
const ytDlp = require("yt-dlp-exec");

const app = express();
const PORT = process.env.PORT || 3000;
const IS_VERCEL = Boolean(process.env.VERCEL);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function getDownloadsDir() {
  if (IS_VERCEL) {
    return path.join(os.tmpdir(), "youtube-audiodownload");
  }

  return path.join(__dirname, "tmp-downloads");
}

function normalizeYouTubeUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    let videoId = "";

    if (parsed.hostname.includes("youtu.be")) {
      videoId = parsed.pathname.replace("/", "").trim();
    } else {
      videoId = parsed.searchParams.get("v") || "";
    }

    if (!videoId) {
      return null;
    }

    return `https://www.youtube.com/watch?v=${videoId}`;
  } catch {
    return null;
  }
}

function extensionToMime(extension, mode) {
  const map = {
    m4a: "audio/mp4",
    mp4: "video/mp4",
    mkv: "video/x-matroska",
    mp3: "audio/mpeg",
    opus: "audio/ogg",
    ogg: "audio/ogg"
  };

  if ((extension || "").toLowerCase() === "webm") {
    return mode === "video" ? "video/webm" : "audio/webm";
  }

  return map[(extension || "").toLowerCase()] || "application/octet-stream";
}

function buildFormatSelector(mode, quality) {
  if (mode === "video") {
    if (quality === "best") {
      return "best[ext=mp4]/best";
    }

    const height = Number.parseInt(quality, 10);
    if (!Number.isNaN(height)) {
      return `best[height<=${height}][ext=mp4]/best[height<=${height}]/best`;
    }

    return "best[ext=mp4]/best";
  }

  if (quality === "low") {
    return "worstaudio/worst";
  }

  if (quality === "medium") {
    return "bestaudio[abr<=128]/bestaudio/best";
  }

  return "bestaudio/best";
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/download", async (req, res) => {
  const { url, mode, quality } = req.body || {};
  const safeMode = mode === "video" ? "video" : "audio";
  const safeQuality = typeof quality === "string" ? quality : "best";

  if (!url || typeof url !== "string") {
    return res.status(400).json({ error: "Please provide a YouTube URL." });
  }

  const normalizedUrl = normalizeYouTubeUrl(url);
  if (!normalizedUrl) {
    return res.status(400).json({ error: "Invalid YouTube URL." });
  }

  try {
    const videoId = new URL(normalizedUrl).searchParams.get("v") || Date.now().toString();
    const uniqueBase = `${videoId}-${Date.now()}-${safeMode}`;
    const downloadsDir = getDownloadsDir();
    const outputTemplate = path.join(downloadsDir, `${uniqueBase}.%(ext)s`);
    const selectedFormat = buildFormatSelector(safeMode, safeQuality);

    await fsp.mkdir(downloadsDir, { recursive: true });

    const metadataRaw = await ytDlp(normalizedUrl, {
      noPlaylist: true,
      dumpSingleJson: true,
      skipDownload: true
    });

    const metadata =
      typeof metadataRaw === "string" ? JSON.parse(metadataRaw) : metadataRaw;
    const rawTitle = metadata.title || "youtube-audio";
    const cleanTitle = sanitize(rawTitle) || "youtube-audio";
    await ytDlp(normalizedUrl, {
      noPlaylist: true,
      format: selectedFormat,
      output: outputTemplate
    });

    const files = await fsp.readdir(downloadsDir);
    const downloadedName = files.find((name) => name.startsWith(`${uniqueBase}.`));

    if (!downloadedName) {
      return res.status(500).json({ error: "Failed to download audio stream." });
    }

    const absoluteFile = path.join(downloadsDir, downloadedName);
    const extension = path.extname(downloadedName).replace(".", "") || "webm";
    const asciiTitle = cleanTitle.replace(/[^\x20-\x7E]+/g, "").trim() || "youtube-audio";
    const encodedFileName = encodeURIComponent(`${cleanTitle}.${extension}`);

    res.setHeader("Content-Type", extensionToMime(extension, safeMode));
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${asciiTitle}.${extension}"; filename*=UTF-8''${encodedFileName}`
    );

    const stream = fs.createReadStream(absoluteFile);

    stream.on("error", () => {
      if (!res.headersSent) {
        res.status(500).json({ error: "Failed to stream audio." });
      } else {
        res.end();
      }
    });

    stream.on("close", () => {
      fsp.unlink(absoluteFile).catch(() => {});
    });

    stream.pipe(res);
  } catch (error) {
    console.error("/api/download error:", error);
    const response = { error: "Unable to process this video right now. Try another URL." };
    if (!IS_VERCEL) {
      response.details = error && error.message ? error.message : "Unknown error";
    }
    res.status(500).json(response);
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
