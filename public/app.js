const form = document.getElementById("downloadForm");
const input = document.getElementById("urlInput");
const modeSelect = document.getElementById("modeSelect");
const qualitySelect = document.getElementById("qualitySelect");
const statusEl = document.getElementById("status");
const submitBtn = document.getElementById("submitBtn");
const loadingEl = document.getElementById("loading");

const qualityOptions = {
  audio: [
    { value: "best", label: "Best" },
    { value: "medium", label: "Medium" },
    { value: "low", label: "Low" }
  ],
  video: [
    { value: "best", label: "Best Available" },
    { value: "1080", label: "1080p" },
    { value: "720", label: "720p" },
    { value: "480", label: "480p" },
    { value: "360", label: "360p" },
    { value: "240", label: "240p" }
  ]
};

function setStatus(message, type = "") {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`.trim();
}

function setLoading(loading) {
  loadingEl.classList.toggle("hidden", !loading);
  submitBtn.disabled = loading;
  input.disabled = loading;
  modeSelect.disabled = loading;
  qualitySelect.disabled = loading;
}

function populateQualityOptions() {
  const mode = modeSelect.value;
  const options = qualityOptions[mode] || qualityOptions.audio;

  qualitySelect.innerHTML = "";
  options.forEach((option) => {
    const optionEl = document.createElement("option");
    optionEl.value = option.value;
    optionEl.textContent = option.label;
    qualitySelect.appendChild(optionEl);
  });

  submitBtn.textContent = mode === "video" ? "Download Video" : "Download Audio";
}

modeSelect.addEventListener("change", populateQualityOptions);
populateQualityOptions();

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const url = input.value.trim();
  const mode = modeSelect.value;
  const quality = qualitySelect.value;

  if (!url) {
    setStatus("Please enter a YouTube URL.", "error");
    return;
  }

  setLoading(true);
  setStatus(
    mode === "video"
      ? "Preparing your video download..."
      : "Preparing your audio download..."
  );

  try {
    const response = await fetch("/api/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, mode, quality })
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Failed to download audio.");
    }

    const blob = await response.blob();
    const disposition = response.headers.get("content-disposition") || "";
    const utfName = disposition.match(/filename\*=UTF-8''([^;]+)/i);
    const simpleName = disposition.match(/filename="?([^";]+)"?/i);
    const filename = utfName
      ? decodeURIComponent(utfName[1])
      : simpleName
        ? simpleName[1]
        : mode === "video"
          ? "youtube-video.mp4"
          : "youtube-audio.webm";

    const blobUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(blobUrl);

    setStatus("Download started successfully.", "success");
  } catch (error) {
    setStatus(error.message || "Something went wrong.", "error");
  } finally {
    setLoading(false);
  }
});
