
// =============================================
// BOOTH PHOTOBOOTH - CORE.JS
// Camera, settings, filters, storage and helpers
// =============================================


// ---------------------------------------------
// BASIC HELPERS
// ---------------------------------------------

import {
  isCloudConfigured,
  isSignedIn,
  uploadStripToCloud,
  fetchCloudMemories,
  deleteCloudMemory,
  fetchEncryptedEditData,
  updateCloudMemoryMeta
} from './cloud.js?v=49';

export const $ = (s, r = document) =>
  r.querySelector(s);

export const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

export const today = () =>
  new Date(
    Date.now() - new Date().getTimezoneOffset() * 60000
  ).toISOString().slice(0, 10);


// ---------------------------------------------
// SETTINGS
// ---------------------------------------------

const DEF = {
  facing: 'user',
  countdown: 10,
  countdownV: 2,
  filter: 'vintage',
  backdrop: 'none',
  sound: true,
  pauseHidden: true,
  partnerName: '',

  brightness: 100,
  contrast: 100,
  exposure: 0,
  zoom: 1
};

export const cfg = {
  get() {
    try {
      const saved = JSON.parse(
        localStorage.getItem('booth.settings') || '{}'
      ) || {};
      const merged = { ...DEF, ...saved };
      if ((Number(saved.countdownV) || 0) < 2) {
        merged.countdown = 10;
        merged.countdownV = 2;
        try {
          localStorage.setItem('booth.settings', JSON.stringify(merged));
        } catch {}
      }
      return merged;
    } catch {
      return { ...DEF };
    }
  },

  set(p) {
    try {
      localStorage.setItem(
        'booth.settings',
        JSON.stringify({
          ...this.get(),
          ...p
        })
      );
    } catch {}
  },

  reset() {
    try {
      localStorage.removeItem('booth.settings');
    } catch {}
  }
};


// ---------------------------------------------
// UI HELPERS
// ---------------------------------------------

export function toast(message) {
  const element = $('#toast');

  if (!element) return;

  element.textContent = message;
  element.classList.add('show');

  clearTimeout(toast.timer);

  toast.timer = setTimeout(() => {
    element.classList.remove('show');
  }, 3400);
}

export function dialog(html) {
  const element = $('#dlg');

  if (!element) {
    throw new Error('Dialog element #dlg was not found.');
  }

  element.innerHTML = html;
  element.oncancel = null;
  element.showModal();

  return element;
}

export function confirmDlg(
  title,
  body,
  ok = 'Confirm'
) {
  return new Promise(resolve => {
    const element = dialog(`
      <h3>${title}</h3>
      <p>${body}</p>

      <div class="actions">
        <button class="btn ghost" value="no">
          Cancel
        </button>

        <button class="btn" value="yes">
          ${ok}
        </button>
      </div>
    `);

    let finished = false;

    const finish = value => {
      if (finished) return;

      finished = true;

      if (element.open) {
        element.close();
      }

      resolve(value);
    };

    element.oncancel = () => finish(false);

    element.querySelectorAll('button').forEach(button => {
      button.onclick = () => {
        finish(button.value === 'yes');
      };
    });

    element.addEventListener(
      'close',
      () => finish(false),
      { once: true }
    );
  });
}


// ---------------------------------------------
// DOWNLOAD
// ---------------------------------------------

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = name;

  document.body.appendChild(link);

  link.click();
  link.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 4000);
}


// ---------------------------------------------
// SHARE
// ---------------------------------------------

export async function share(
  blob,
  name,
  title = 'BOOTH strip'
) {
  if (!navigator.share) {
    toast('Sharing is not supported on this device.');
    return false;
  }

  try {
    const file = new File(
      [blob],
      name,
      { type: blob.type || 'image/jpeg' }
    );

    if (
      navigator.canShare &&
      !navigator.canShare({ files: [file] })
    ) {
      toast('File sharing is not supported here. Use Download instead.');
      return false;
    }

    await navigator.share({
      files: [file],
      title
    });

    return true;

  } catch (error) {
    if (error.name === 'AbortError') {
      return false;
    }

    toast('Could not share the image.');
    return false;
  }
}

export const canShare = () =>
  !!navigator.share;


// ---------------------------------------------
// SOUND
// ---------------------------------------------

let audioContext;

export function beep(
  frequency = 880,
  duration = 0.08
) {
  if (!cfg.get().sound) return;

  try {
    const AudioContextClass =
      window.AudioContext ||
      window.webkitAudioContext;

    if (!AudioContextClass) return;

    audioContext =
      audioContext || new AudioContextClass();

    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }

    const oscillator =
      audioContext.createOscillator();

    const gain =
      audioContext.createGain();

    oscillator.frequency.value = frequency;
    oscillator.type = 'sine';

    gain.gain.setValueAtTime(
      0.07,
      audioContext.currentTime
    );

    gain.gain.exponentialRampToValueAtTime(
      0.001,
      audioContext.currentTime + duration
    );

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    oscillator.start();

    oscillator.stop(
      audioContext.currentTime + duration
    );

  } catch {}
}

function getAudioCtx() {
  if (!cfg.get().sound) return null;

  try {
    const AudioContextClass =
      window.AudioContext ||
      window.webkitAudioContext;

    if (!AudioContextClass) return null;

    audioContext =
      audioContext || new AudioContextClass();

    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }

    return audioContext;
  } catch {
    return null;
  }
}

export function shutterSound() {
  const ctx = getAudioCtx();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // Bandpass-filtered noise burst for mechanical shutter curtain
    const length = Math.floor(ctx.sampleRate * 0.06);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.28));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.Q.setValueAtTime(0.9, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.26, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.065);

    // Crisp low-frequency mechanical click
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.045);

    oGain.gain.setValueAtTime(0.2, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  } catch {}
}

export function chimeSound() {
  const ctx = getAudioCtx();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25];

    notes.forEach((freq, i) => {
      const start = now + i * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  } catch {}
}

export function printSound() {
  const ctx = getAudioCtx();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const dur = 0.62;
    const length = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate;
      const motor = 0.65 + 0.35 * Math.sin(t * 2 * Math.PI * 22);
      const env = Math.min(1, t / 0.05) * Math.min(1, (dur - t) / 0.08);
      data[i] = (Math.random() * 2 - 1) * motor * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.linearRampToValueAtTime(0.06, now + dur * 0.8);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + dur + 0.02);
  } catch {}
}


// ---------------------------------------------
// IMAGE TRANSFER HELPERS
// ---------------------------------------------

export function canvasToDataUrl(
  source,
  maxSize = 960,
  quality = 0.88
) {
  if (!source) {
    throw new Error('Image source is required.');
  }

  const w = source.naturalWidth || source.width || 1;
  const h = source.naturalHeight || source.height || 1;
  const scale = Math.min(1, maxSize / Math.max(w, h));
  const tw = Math.max(1, Math.round(w * scale));
  const th = Math.max(1, Math.round(h * scale));

  const tmp = document.createElement('canvas');
  tmp.width = tw;
  tmp.height = th;

  const tctx = tmp.getContext('2d');
  tctx.imageSmoothingEnabled = true;
  tctx.imageSmoothingQuality = 'high';
  tctx.drawImage(source, 0, 0, tw, th);

  return tmp.toDataURL('image/jpeg', quality);
}

export function dataUrlToImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image data.'));
    img.src = src;
  });
}


// =============================================
// CAMERA SYSTEM
// =============================================


// ---------------------------------------------
// CAMERA QUALITY SETTINGS
// ---------------------------------------------

export const CAMERA_QUALITY = {
  preview: {
    width: 1920,
    height: 1080
  },

  capture: {
    width: 3840,
    height: 2160
  },

  frameRate: 30
};


// ---------------------------------------------
// CAMERA SUPPORT CHECK
// ---------------------------------------------

export function cameraSupported() {
  return !!(
    navigator.mediaDevices &&
    navigator.mediaDevices.getUserMedia
  );
}


// ---------------------------------------------
// OPEN CAMERA
// ---------------------------------------------

export async function openCamera(
  facing = 'user',
  options = {}
) {
  if (!cameraSupported()) {
    throw new Error(
      'Camera access requires HTTPS or localhost.'
    );
  }

  const {
    width = CAMERA_QUALITY.capture.width,
    height = CAMERA_QUALITY.capture.height,
    frameRate = CAMERA_QUALITY.frameRate,
    deviceId = null
  } = options;

  const video = {
    width: {
      ideal: width
    },

    height: {
      ideal: height
    },

    frameRate: {
      ideal: frameRate,
      max: 30
    }
  };

  if (deviceId) {
    video.deviceId = {
      exact: deviceId
    };
  } else {
    video.facingMode = {
      ideal: facing
    };
  }

  const stream =
    await navigator.mediaDevices.getUserMedia({
      video,
      audio: false
    });

  try {
    await applyCameraSettings(stream);
  } catch {}

  return stream;
}


// ---------------------------------------------
// GET CAMERA TRACK
// ---------------------------------------------

export function getCameraTrack(stream) {
  return stream?.getVideoTracks?.()[0] || null;
}


// ---------------------------------------------
// GET CAMERA CAPABILITIES
// ---------------------------------------------

export function getCameraCapabilities(stream) {
  const track = getCameraTrack(stream);

  if (!track || !track.getCapabilities) {
    return {};
  }

  try {
    return track.getCapabilities();
  } catch {
    return {};
  }
}


// ---------------------------------------------
// GET CAMERA SETTINGS
// ---------------------------------------------

export function getCameraSettings(stream) {
  const track = getCameraTrack(stream);

  if (!track || !track.getSettings) {
    return {};
  }

  try {
    return track.getSettings();
  } catch {
    return {};
  }
}


// ---------------------------------------------
// CAMERA INFORMATION
// ---------------------------------------------

export function getCameraInfo(stream) {
  const track = getCameraTrack(stream);

  if (!track) return null;

  return {
    label: track.label || 'Camera',
    settings: getCameraSettings(stream),
    capabilities: getCameraCapabilities(stream)
  };
}


// ---------------------------------------------
// APPLY DEFAULT CAMERA SETTINGS
// ---------------------------------------------

export async function applyCameraSettings(stream) {
  const track = getCameraTrack(stream);

  if (!track || !track.applyConstraints) {
    return false;
  }

  const capabilities =
    getCameraCapabilities(stream);

  const advanced = [];

  // Continuous autofocus
  if (
    capabilities.focusMode?.includes('continuous')
  ) {
    advanced.push({
      focusMode: 'continuous'
    });
  }

  // Continuous exposure
  if (
    capabilities.exposureMode?.includes('continuous')
  ) {
    advanced.push({
      exposureMode: 'continuous'
    });
  }

  // Continuous white balance
  if (
    capabilities.whiteBalanceMode?.includes('continuous')
  ) {
    advanced.push({
      whiteBalanceMode: 'continuous'
    });
  }

  if (advanced.length) {
    try {
      await track.applyConstraints({
        advanced
      });
    } catch {}
  }

  return true;
}


// =============================================
// CAMERA EXPOSURE
// =============================================


// ---------------------------------------------
// SET REAL CAMERA EXPOSURE
// ---------------------------------------------

export async function setCameraExposure(
  stream,
  value = 0
) {
  const track = getCameraTrack(stream);

  if (!track || !track.applyConstraints) {
    return false;
  }

  const capabilities =
    getCameraCapabilities(stream);

  const range = capabilities.exposureCompensation;

  if (!range) {
    return false;
  }

  const exposure = Math.max(
    range.min,
    Math.min(range.max, Number(value))
  );

  try {
    await track.applyConstraints({
      advanced: [
        {
          exposureCompensation: exposure
        }
      ]
    });

    return true;

  } catch {
    return false;
  }
}


// ---------------------------------------------
// RESET CAMERA EXPOSURE
// ---------------------------------------------

export async function resetCameraExposure(stream) {
  return setCameraExposure(stream, 0);
}


// =============================================
// CAMERA ZOOM
// =============================================


// ---------------------------------------------
// SET CAMERA ZOOM
// ---------------------------------------------

export async function setCameraZoom(
  stream,
  value = 1
) {
  const track = getCameraTrack(stream);

  if (!track || !track.applyConstraints) {
    return false;
  }

  const capabilities =
    getCameraCapabilities(stream);

  const range = capabilities.zoom;

  if (!range) {
    return false;
  }

  const zoom = Math.max(
    range.min,
    Math.min(range.max, Number(value))
  );

  try {
    await track.applyConstraints({
      advanced: [
        {
          zoom
        }
      ]
    });

    return true;

  } catch {
    return false;
  }
}


// ---------------------------------------------
// GET CAMERA ZOOM RANGE
// ---------------------------------------------

export function getCameraZoomRange(stream) {
  const capabilities =
    getCameraCapabilities(stream);

  return capabilities.zoom || null;
}


// =============================================
// CAMERA AUTOFOCUS
// =============================================


// ---------------------------------------------
// SET CAMERA FOCUS MODE
// ---------------------------------------------

export async function setCameraFocus(
  stream,
  value = 'continuous'
) {
  const track = getCameraTrack(stream);

  if (!track || !track.applyConstraints) {
    return false;
  }

  const capabilities =
    getCameraCapabilities(stream);

  const modes = capabilities.focusMode;

  if (!Array.isArray(modes) || !modes.includes(value)) {
    return false;
  }

  try {
    await track.applyConstraints({
      advanced: [
        {
          focusMode: value
        }
      ]
    });

    return true;

  } catch {
    return false;
  }
}


// ---------------------------------------------
// TAP-TO-FOCUS
// ---------------------------------------------

export async function tapToFocus(stream) {
  const track = getCameraTrack(stream);

  if (!track) return false;

  const capabilities =
    getCameraCapabilities(stream);

  const modes = capabilities.focusMode;

  if (!Array.isArray(modes)) {
    return false;
  }

  // Prefer single-shot autofocus.
  if (modes.includes('single-shot')) {
    const focused = await setCameraFocus(
      stream,
      'single-shot'
    );

    if (focused) return true;
  }

  // Otherwise keep continuous autofocus.
  if (modes.includes('continuous')) {
    return await setCameraFocus(
      stream,
      'continuous'
    );
  }

  return false;
}


// ---------------------------------------------
// CHECK AUTOFOCUS SUPPORT
// ---------------------------------------------

export function supportsAutofocus(stream) {
  const capabilities =
    getCameraCapabilities(stream);

  return Array.isArray(capabilities.focusMode) &&
    capabilities.focusMode.length > 0;
}


// =============================================
// CAMERA TORCH / FLASH
// =============================================


// ---------------------------------------------
// SET CAMERA TORCH
// ---------------------------------------------

export async function setCameraTorch(
  stream,
  enabled = false
) {
  const track = getCameraTrack(stream);

  if (!track || !track.applyConstraints) {
    return false;
  }

  const capabilities =
    getCameraCapabilities(stream);

  if (!capabilities.torch) {
    return false;
  }

  try {
    await track.applyConstraints({
      advanced: [
        {
          torch: !!enabled
        }
      ]
    });

    return true;

  } catch {
    return false;
  }
}


// ---------------------------------------------
// CHECK TORCH SUPPORT
// ---------------------------------------------

export function supportsTorch(stream) {
  const capabilities =
    getCameraCapabilities(stream);

  return !!capabilities.torch;
}


// =============================================
// CAMERA DEVICE LIST
// =============================================


// ---------------------------------------------
// GET AVAILABLE CAMERAS
// ---------------------------------------------

export async function getCameraDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) {
    return [];
  }

  try {
    const devices =
      await navigator.mediaDevices.enumerateDevices();

    return devices
      .filter(device => device.kind === 'videoinput')
      .map((device, index) => ({
        id: device.deviceId,
        label: device.label || `Camera ${index + 1}`,
        groupId: device.groupId
      }));

  } catch {
    return [];
  }
}


// ---------------------------------------------
// GET BEST AVAILABLE RESOLUTION
// ---------------------------------------------

export function getCameraResolution(stream) {
  const settings = getCameraSettings(stream);

  return {
    width: settings.width || 0,
    height: settings.height || 0,
    frameRate: settings.frameRate || 0,
    aspectRatio: settings.aspectRatio || 0
  };
}


// =============================================
// IMAGE DRAWING
// =============================================


// ---------------------------------------------
// SQUARE CAMERA CROP
// ---------------------------------------------

export function drawSquare(
  ctx,
  video,
  size,
  {
    mirror = false,
    zoom = 1,
    brightness = 100,
    contrast = 100
  } = {}
) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;

  if (!vw || !vh) return;

  const safeZoom = Math.max(
    0.5,
    Math.min(zoom || 1, 4)
  );

  ctx.save();

  if (safeZoom < 1) {
    // Full-sensor wide 0.5x framing with soft blurred ambient fill (no harsh black bars!)
    const coverScale = Math.max(size / vw, size / vh);
    const csw = size / coverScale;
    const csh = size / coverScale;
    const csx = (vw - csw) / 2;
    const csy = (vh - csh) / 2;

    ctx.save();
    ctx.filter = 'blur(16px) brightness(0.75)';
    if (mirror) {
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, csx, csy, csw, csh, -14, -14, size + 28, size + 28);
    ctx.filter = 'none';
    ctx.restore();

    const fitScale = Math.min(size / vw, size / vh);
    const dw = Math.round(vw * fitScale);
    const dh = Math.round(vh * fitScale);
    const dx = Math.round((size - dw) / 2);
    const dy = Math.round((size - dh) / 2);

    if (mirror) {
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, vw, vh, dx, dy, dw, dh);
  } else {
    const cropSize = Math.min(vw, vh) / safeZoom;
    const sx = (vw - cropSize) / 2;
    const sy = (vh - cropSize) / 2;

    if (mirror) {
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(
      video,
      sx,
      sy,
      cropSize,
      cropSize,
      0,
      0,
      size,
      size
    );
  }

  ctx.restore();

  if (
    brightness !== 100 ||
    contrast !== 100
  ) {
    adjustImage(
      ctx,
      size,
      size,
      {
        brightness,
        contrast
      }
    );
  }
}


// =============================================
// SOFTWARE IMAGE ADJUSTMENTS
// =============================================

export function adjustImage(
  ctx,
  width,
  height,
  {
    brightness = 100,
    contrast = 100
  } = {}
) {
  const image = ctx.getImageData(
    0,
    0,
    width,
    height
  );

  const pixels = image.data;

  const b = Number(brightness) / 100;
  const con = Number(contrast) / 100;

  for (let i = 0; i < pixels.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) {
      const original = pixels[i + channel];

      const adjusted =
        ((original - 128) * con + 128) * b;

      pixels[i + channel] = Math.max(
        0,
        Math.min(255, adjusted)
      );
    }
  }

  ctx.putImageData(image, 0, 0);

  return ctx;
}


// =============================================
// FILTERS
// =============================================

export const FILTERS = {
  none: {
    n: 'Natural'
  },

  vintage: {
    n: 'Vintage',
    sep: 0.35,
    con: 1.05,
    bri: 1.02,
    sat: 0.85,
    t: [6, 0, -8]
  },

  bw: {
    n: 'Black & white',
    gray: 1,
    con: 1.12
  },

  warm: {
    n: 'Warm',
    sep: 0.2,
    sat: 1.35,
    bri: 1.05,
    t: [10, 2, -10]
  },

  cool: {
    n: 'Cool',
    sat: 1.1,
    bri: 1.02,
    con: 1.05,
    t: [-8, 0, 12]
  },

  vivid: {
    n: 'Vivid',
    sat: 1.55,
    con: 1.15,
    bri: 1.03
  },

  fade: {
    n: 'Film fade',
    con: 0.88,
    bri: 1.08,
    sat: 0.8,
    lift: 26,
    t: [4, 2, 0]
  },

  noir: {
    n: 'Noir',
    gray: 1,
    con: 1.35,
    bri: 0.95
  },

  rose: {
    n: 'Rosé',
    sat: 1.1,
    bri: 1.04,
    t: [14, -4, 6]
  }
};


// ---------------------------------------------
// APPLY FILTER
// ---------------------------------------------

export function applyFilter(
  ctx,
  width,
  height,
  key
) {
  const filter = FILTERS[key];

  if (!filter || key === 'none') {
    return;
  }

  const image = ctx.getImageData(
    0,
    0,
    width,
    height
  );

  const pixels = image.data;

  const {
    sep = 0,
    gray = 0,
    con = 1,
    bri = 1,
    sat = 1,
    lift = 0,
    t = [0, 0, 0]
  } = filter;

  for (let i = 0; i < pixels.length; i += 4) {
    let r = pixels[i];
    let g = pixels[i + 1];
    let b = pixels[i + 2];

    let l;

    // Grayscale
    if (gray) {
      l = 0.299 * r + 0.587 * g + 0.114 * b;

      r += (l - r) * gray;
      g += (l - g) * gray;
      b += (l - b) * gray;
    }

    // Sepia
    if (sep) {
      const R =
        0.393 * r + 0.769 * g + 0.189 * b;

      const G =
        0.349 * r + 0.686 * g + 0.168 * b;

      const B =
        0.272 * r + 0.534 * g + 0.131 * b;

      r += (R - r) * sep;
      g += (G - g) * sep;
      b += (B - b) * sep;
    }

    // Saturation
    if (sat !== 1) {
      l = 0.299 * r + 0.587 * g + 0.114 * b;

      r = l + (r - l) * sat;
      g = l + (g - l) * sat;
      b = l + (b - l) * sat;
    }

    // Contrast, brightness and color tone
    pixels[i] =
      ((r - 128) * con + 128) * bri +
      lift +
      t[0];

    pixels[i + 1] =
      ((g - 128) * con + 128) * bri +
      lift +
      t[1];

    pixels[i + 2] =
      ((b - 128) * con + 128) * bri +
      lift +
      t[2];

    // Clamp colors
    pixels[i] = Math.max(
      0,
      Math.min(255, pixels[i])
    );

    pixels[i + 1] = Math.max(
      0,
      Math.min(255, pixels[i + 1])
    );

    pixels[i + 2] = Math.max(
      0,
      Math.min(255, pixels[i + 2])
    );
  }

  ctx.putImageData(image, 0, 0);

  return ctx;
}


// =============================================
// INDEXEDDB - MEMORIES
// =============================================


// ---------------------------------------------
// OPEN DATABASE
// ---------------------------------------------

const openDB = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(
      'booth',
      1
    );

    request.onupgradeneeded = () => {
      const database = request.result;

      if (
        !database.objectStoreNames.contains('memories')
      ) {
        database.createObjectStore(
          'memories',
          {
            keyPath: 'id'
          }
        );
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });


// ---------------------------------------------
// DATABASE TRANSACTIONS
// ---------------------------------------------

const transaction = async (
  mode,
  action
) => {
  const database = await openDB();

  return new Promise((resolve, reject) => {
    let result;

    const tx = database.transaction(
      'memories',
      mode
    );

    const store = tx.objectStore('memories');

    let request;

    try {
      request = action(store);
    } catch (error) {
      database.close();
      reject(error);
      return;
    }

    if (request) {
      request.onsuccess = () => {
        result = request.result;
      };

      request.onerror = () => {
        reject(request.error);
      };
    }

    tx.oncomplete = () => {
      database.close();
      resolve(result);
    };

    tx.onerror = () => {
      database.close();
      reject(tx.error);
    };

    tx.onabort = () => {
      database.close();
      reject(tx.error);
    };
  });
};


// ---------------------------------------------
// MEMORIES API (Hybrid Local IndexedDB + Shared Cloud)
// ---------------------------------------------

const localAdd = item =>
  transaction('readwrite', store => store.put(item));

const localGet = id =>
  transaction('readonly', store => store.get(id));

const localAll = () =>
  transaction('readonly', store => store.getAll());

const localDel = id =>
  transaction('readwrite', store => store.delete(id));

const localClear = () =>
  transaction('readwrite', store => store.clear());

export const mem = {
  localAll,

  async add(item) {
    const cloudReady = isCloudConfigured() && isSignedIn();
    let local = false;
    try {
      await localAdd(item);
      local = true;
    } catch (e) {
      if (!cloudReady) throw e;
    }

    let cloud = false;
    let encrypted = false;
    let cloudError = '';

    if (cloudReady) {
      try {
        const res = await uploadStripToCloud(item);
        cloud = true;
        encrypted = Boolean(res?.encrypted);
      } catch (e) {
        cloudError = e?.message || 'Cloud upload failed.';
        console.warn('BOOTH encrypted cloud upload failed:', e);
      }
    }

    return { local, cloud, encrypted, cloudError };
  },

  async all() {
    const cloudReady = isCloudConfigured() && isSignedIn();
    const [locRes, cldRes] = await Promise.allSettled([
      localAll(),
      cloudReady ? fetchCloudMemories() : Promise.resolve([])
    ]);

    const localItems = locRes.status === 'fulfilled' && Array.isArray(locRes.value)
      ? locRes.value
      : [];
    const cloudItems = cldRes.status === 'fulfilled' && Array.isArray(cldRes.value)
      ? cldRes.value
      : [];

    if (locRes.status === 'rejected' && !cloudReady) {
      throw locRes.reason;
    }

    const byId = new Map();

    for (const m of localItems) {
      if (!m?.id) continue;
      byId.set(m.id, { ...m, source: 'local' });
    }

    for (const m of cloudItems) {
      if (!m?.id) continue;
      const existing = byId.get(m.id);
      byId.set(m.id, {
        ...existing,
        ...m,
        blob: m.blob || existing?.blob || null,
        source: 'cloud'
      });
    }

    return [...byId.values()].sort((a, b) => (b.ts || 0) - (a.ts || 0));
  },

  async del(id, storagePath = '') {
    try { await localDel(id); } catch {}
    if (isCloudConfigured() && isSignedIn()) {
      await deleteCloudMemory(id, storagePath);
    }
  },

  async getEditData(item) {
    if (!item?.id) return null;
    if (item.editData?.shots?.length) return item.editData;

    try {
      const loc = await localGet(item.id);
      if (loc?.editData?.shots?.length) return loc.editData;
    } catch {}

    if (isCloudConfigured() && isSignedIn()) {
      try {
        const cld = await fetchEncryptedEditData(item.id);
        if (cld?.shots?.length) return cld;
      } catch {}
    }

    return null;
  },

  async updateMeta(item) {
    if (!item?.id) throw new Error('Memory ID is required.');
    const patch = {
      caption: String(item.caption || '').trim(),
      date: String(item.date || ''),
      names: Array.isArray(item.names) ? item.names.filter(Boolean) : []
    };

    let local = false;
    try {
      const existing = await localGet(item.id);
      if (existing) {
        await localAdd({ ...existing, ...patch });
        local = true;
      }
    } catch {}

    let cloud = false;
    if (isCloudConfigured() && isSignedIn()) {
      await updateCloudMemoryMeta({ id: item.id, ...patch });
      cloud = true;
    }

    return { local, cloud };
  },

  clear: () => localClear(),

  async syncLocalToCloud() {
    if (!isCloudConfigured() || !isSignedIn()) {
      throw new Error('Sign in to your Private Vault first.');
    }

    const [locals, clouds] = await Promise.all([
      localAll().catch(() => []),
      fetchCloudMemories()
    ]);

    const cloudIds = new Set(clouds.map(c => c.id));
    let uploaded = 0;
    let failed = 0;

    for (const item of locals) {
      if (!item?.id || !item?.blob || cloudIds.has(item.id)) continue;
      try {
        await uploadStripToCloud(item);
        uploaded++;
      } catch (e) {
        failed++;
        console.warn('Sync failed for', item.id, e);
      }
    }

    return { uploaded, failed };
  }
};
