# YouTube AudioDownload

A simple web app where users paste a YouTube URL and download the audio stream.

## Features

- URL input with one-click download
- Express backend endpoint to fetch audio stream
- Modern responsive frontend UI

## Requirements

- Node.js 18+
- npm

## Setup

```bash
npm install
npm run start
```

Then open `http://localhost:3000`.

## Development

```bash
npm run dev
```

## Notes

- Download only content you have rights to use.
- Depending on the source stream, downloaded audio format may be `m4a` or `webm`.
- The backend uses `yt-dlp` via `yt-dlp-exec` for more reliable YouTube extraction.
