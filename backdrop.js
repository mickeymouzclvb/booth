// =============================================
// BOOTH - BACKDROP.JS
// Real-time AI selfie segmentation & virtual backdrops
// Replaces your real room with studio & Christmas backdrops
// =============================================

export const BACKDROPS = [
  ['none', 'Real Room', 'linear-gradient(135deg,#3b332d,#1e1916)'],
  ['red', 'Booth Red', 'radial-gradient(circle at 50% 35%,#c92a34,#6c1017)'],
  ['curtain', 'Red Curtain', 'repeating-linear-gradient(90deg,#7a161d 0 6px,#a8232d 6px 12px,#590f15 12px 16px)'],
  ['xmas', 'Christmas', 'linear-gradient(135deg,#a8262e 0%,#6c1319 52%,#1c5c36 100%)'],
  ['green', 'Evergreen', 'radial-gradient(circle at 50% 35%,#296c45,#0f2d1c)'],
  ['cream', 'Cream', 'radial-gradient(circle at 50% 35%,#f6eedc,#d6c4a4)'],
  ['pink', 'Blush Pink', 'radial-gradient(circle at 50% 35%,#f8dce6,#d59cb2)'],
  ['blue', 'Sky Blue', 'radial-gradient(circle at 50% 35%,#b5d7ef,#6d98bc)'],
  ['lavender', 'Lavender', 'radial-gradient(circle at 50% 35%,#dfd0f2,#9c82be)'],
  ['black', 'Midnight', 'radial-gradient(circle at 50% 35%,#352f2c,#0c0a09)'],
  ['blur', 'Soft Blur', 'linear-gradient(135deg,#7a6f66,#3d352f)']
];

const STUDIO_PALETTES = {
  red: ['#d12e39', '#8f1820', '#4d0a10'],
  green: ['#2e784c', '#184b2e', '#0c2416'],
  cream: ['#faf3e3', '#e8d8bc', '#c7b28f'],
  pink: ['#fae2eb', '#e4b3c5', '#be8198'],
  blue: ['#c2dff4', '#86b2d4', '#567fa3'],
  lavender: ['#e6d9f7', '#b69cd4', '#7f64a1'],
  black: ['#3d3632', '#1c1815', '#090807']
};

function rand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// =====================================
// BACKDROP RENDERERS
// =====================================

export function drawBackdrop(ctx, key, dx, dy, dw, dh) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();

  const cx = dx + dw * 0.5;
  const cy = dy + dh * 0.38;
  const radius = Math.max(dw, dh) * 0.78;

  if (key === 'curtain') {
    // Rich crimson pleated velvet photobooth curtain
    const base = ctx.createLinearGradient(dx, dy, dx, dy + dh);
    base.addColorStop(0, '#a8222b');
    base.addColorStop(0.55, '#7e141b');
    base.addColorStop(1, '#3b080c');
    ctx.fillStyle = base;
    ctx.fillRect(dx, dy, dw, dh);

    const pleats = Math.max(8, Math.round(dw / 38));
    const pw = dw / pleats;
    for (let i = 0; i < pleats; i++) {
      const px = dx + i * pw;
      const g = ctx.createLinearGradient(px, dy, px + pw, dy);
      g.addColorStop(0, 'rgba(20,2,4,.58)');
      g.addColorStop(0.32, 'rgba(255,140,140,.14)');
      g.addColorStop(0.55, 'rgba(180,35,45,.08)');
      g.addColorStop(0.85, 'rgba(20,2,4,.48)');
      g.addColorStop(1, 'rgba(20,2,4,.62)');
      ctx.fillStyle = g;
      ctx.fillRect(px, dy, pw + 1, dh);
    }

    // Soft overhead booth spotlight
    const spot = ctx.createRadialGradient(cx, dy + dh * 0.22, dw * 0.05, cx, dy + dh * 0.4, radius);
    spot.addColorStop(0, 'rgba(255,215,175,.22)');
    spot.addColorStop(1, 'rgba(0,0,0,.38)');
    ctx.fillStyle = spot;
    ctx.fillRect(dx, dy, dw, dh);
    ctx.restore();
    return;
  }

  if (key === 'xmas') {
    // Festive red-to-evergreen Christmas bokeh backdrop
    const bg = ctx.createRadialGradient(cx, cy, dw * 0.05, cx, dy + dh * 0.55, radius);
    bg.addColorStop(0, '#b52a33');
    bg.addColorStop(0.5, '#6d131a');
    bg.addColorStop(1, '#123823');
    ctx.fillStyle = bg;
    ctx.fillRect(dx, dy, dw, dh);

    const bokehColors = [
      'rgba(244, 201, 93, 0.34)',
      'rgba(255, 240, 200, 0.26)',
      'rgba(45, 158, 91, 0.30)',
      'rgba(230, 57, 70, 0.26)'
    ];

    const count = 22;
    for (let i = 0; i < count; i++) {
      const bx = dx + rand(i + 11) * dw;
      const by = dy + rand(i + 47) * dh;
      const br = (0.045 + rand(i + 83) * 0.095) * Math.min(dw, dh);
      const col = bokehColors[i % bokehColors.length];
      const g = ctx.createRadialGradient(bx, by, br * 0.1, bx, by, br);
      g.addColorStop(0, col);
      g.addColorStop(0.75, col.replace(/[\d.]+\)$/, '0.08)'));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle crisp falling snow specks
    ctx.fillStyle = 'rgba(255,250,240,.58)';
    for (let i = 0; i < 36; i++) {
      const sx = dx + rand(i + 131) * dw;
      const sy = dy + rand(i + 193) * dh;
      const sr = 1 + rand(i + 229) * 2.4;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return;
  }

  // Classic studio paper roll spotlight gradient
  const pal = STUDIO_PALETTES[key] || STUDIO_PALETTES.red;
  const g = ctx.createRadialGradient(cx, cy, dw * 0.04, cx, cy, radius);
  g.addColorStop(0, pal[0]);
  g.addColorStop(0.55, pal[1]);
  g.addColorStop(1, pal[2]);
  ctx.fillStyle = g;
  ctx.fillRect(dx, dy, dw, dh);

  // Subtle vignette for depth
  const vig = ctx.createRadialGradient(cx, cy, dw * 0.28, cx, dy + dh * 0.5, radius * 1.05);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,.22)');
  ctx.fillStyle = vig;
  ctx.fillRect(dx, dy, dw, dh);

  ctx.restore();
}

// =====================================
// MEDIAPIPE SELFIE SEGMENTER (LAZY CDN)
// =====================================

const MP_BUNDLES = [
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/vision_bundle.mjs'
];
const MP_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MP_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

let segmenter = null;
let loadPromise = null;
let status = 'idle'; // 'idle' | 'loading' | 'ready' | 'error'

export function isSegmenterReady() {
  return status === 'ready' && Boolean(segmenter);
}

export function getSegmenterStatus() {
  return status;
}

async function importVision() {
  let lastErr;
  for (const url of MP_BUNDLES) {
    try {
      return await import(url);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Could not load MediaPipe Tasks Vision.');
}

export function ensureSegmenter(onStatus) {
  if (segmenter) {
    status = 'ready';
    onStatus?.('ready');
    return Promise.resolve(segmenter);
  }
  if (loadPromise) {
    onStatus?.(status);
    return loadPromise;
  }

  status = 'loading';
  onStatus?.('loading');

  loadPromise = (async () => {
    const mod = await importVision();
    const { FilesetResolver, ImageSegmenter } = mod;
    const vision = await FilesetResolver.forVisionTasks(MP_WASM);

    const makeOpts = (delegate) => ({
      baseOptions: {
        modelAssetPath: MP_MODEL,
        delegate
      },
      runningMode: 'VIDEO',
      outputCategoryMask: false,
      outputConfidenceMasks: true
    });

    try {
      segmenter = await ImageSegmenter.createFromOptions(vision, makeOpts('GPU'));
    } catch {
      segmenter = await ImageSegmenter.createFromOptions(vision, makeOpts('CPU'));
    }

    status = 'ready';
    onStatus?.('ready');
    return segmenter;
  })().catch(err => {
    status = 'error';
    loadPromise = null;
    onStatus?.('error', err);
    throw err;
  });

  return loadPromise;
}

// =====================================
// MASK EXTRACTION & COMPOSITING
// =====================================

const maskCanvas = document.createElement('canvas');
const maskCtx = maskCanvas.getContext('2d');
const personCanvas = document.createElement('canvas');
const personCtx = personCanvas.getContext('2d');
let maskImgData = null;

let lastVideoTime = -1;
let lastTs = 0;

function updateMaskFromVideo(video, force = false) {
  if (!segmenter || !video || !video.videoWidth) return false;
  if (!force && video.currentTime === lastVideoTime && maskImgData) {
    return true;
  }

  const ts = Math.max(performance.now(), lastTs + 1);
  lastTs = ts;
  lastVideoTime = video.currentTime;

  let result = null;
  try {
    result = segmenter.segmentForVideo(video, ts);
    const masks = result?.confidenceMasks;
    if (!masks || masks.length === 0) return false;

    // Class 1 is person when 2 masks are returned; single-mask selfie_segmenter outputs person probability.
    const personMask = masks.length >= 2 ? masks[1] : masks[0];
    const mw = personMask.width;
    const mh = personMask.height;
    const data = personMask.getAsFloat32Array();

    if (maskCanvas.width !== mw || maskCanvas.height !== mh || !maskImgData) {
      maskCanvas.width = mw;
      maskCanvas.height = mh;
      maskImgData = maskCtx.createImageData(mw, mh);
    }

    const px = maskImgData.data;
    const len = mw * mh;

    for (let i = 0; i < len; i++) {
      const p = data[i];
      // Smoothstep feathering for soft hair & shoulder edges
      const t = Math.max(0, Math.min(1, (p - 0.30) / 0.40));
      const alpha = Math.round(t * t * (3 - 2 * t) * 255);
      const idx = i * 4;
      px[idx] = 255;
      px[idx + 1] = 255;
      px[idx + 2] = 255;
      px[idx + 3] = alpha;
    }

    maskCtx.putImageData(maskImgData, 0, 0);
    return true;
  } catch {
    return false;
  } finally {
    try { result?.close?.(); } catch {}
  }
}

export function drawVideoWithBackdrop(
  ctx,
  video,
  dx,
  dy,
  dw,
  dh,
  {
    backdrop = 'none',
    mirror = false,
    zoom = 1,
    force = false
  } = {}
) {
  const vw = video?.videoWidth;
  const vh = video?.videoHeight;
  if (!vw || !vh) return false;

  const safeZ = Math.max(0.5, Math.min(zoom || 1, 4));
  const isWide = safeZ < 1;

  const coverScale = Math.max(dw / vw, dh / vh) * (isWide ? 1 : safeZ);
  const sw = dw / coverScale;
  const sh = dh / coverScale;
  const sx = (vw - sw) / 2;
  const sy = (vh - sh) / 2;

  const drawRaw = (targetCtx, tx, ty) => {
    targetCtx.save();
    targetCtx.beginPath();
    targetCtx.rect(tx, ty, dw, dh);
    targetCtx.clip();

    if (isWide) {
      // Soft blurred ambient fill + full uncropped wide sensor view
      targetCtx.save();
      targetCtx.filter = 'blur(16px) brightness(0.75)';
      if (mirror) {
        targetCtx.translate(tx + dw, ty);
        targetCtx.scale(-1, 1);
        targetCtx.drawImage(video, sx, sy, sw, sh, -14, -14, dw + 28, dh + 28);
      } else {
        targetCtx.drawImage(video, sx, sy, sw, sh, tx - 14, ty - 14, dw + 28, dh + 28);
      }
      targetCtx.filter = 'none';
      targetCtx.restore();

      const fitScale = Math.min(dw / vw, dh / vh);
      const fw = Math.round(vw * fitScale);
      const fh = Math.round(vh * fitScale);
      const fx = Math.round((dw - fw) / 2);
      const fy = Math.round((dh - fh) / 2);

      if (mirror) {
        targetCtx.translate(tx + dw, ty);
        targetCtx.scale(-1, 1);
        targetCtx.drawImage(video, 0, 0, vw, vh, fx, fy, fw, fh);
      } else {
        targetCtx.drawImage(video, 0, 0, vw, vh, tx + fx, ty + fy, fw, fh);
      }
    } else if (mirror) {
      targetCtx.translate(tx + dw, ty);
      targetCtx.scale(-1, 1);
      targetCtx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
    } else {
      targetCtx.drawImage(video, sx, sy, sw, sh, tx, ty, dw, dh);
    }
    targetCtx.restore();
  };

  if (backdrop === 'none' || !isSegmenterReady()) {
    drawRaw(ctx, dx, dy);
    return false;
  }

  const ok = updateMaskFromVideo(video, force);
  if (!ok) {
    drawRaw(ctx, dx, dy);
    return false;
  }

  // 1. Draw chosen studio / Christmas backdrop (or blurred real room)
  if (backdrop === 'blur') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, dy, dw, dh);
    ctx.clip();
    ctx.filter = 'blur(14px)';
    if (mirror) {
      ctx.translate(dx + dw, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(video, sx, sy, sw, sh, -12, -12, dw + 24, dh + 24);
    } else {
      ctx.drawImage(video, sx, sy, sw, sh, dx - 12, dy - 12, dw + 24, dh + 24);
    }
    ctx.filter = 'none';
    ctx.restore();
  } else {
    drawBackdrop(ctx, backdrop, dx, dy, dw, dh);
  }

  // 2. Cut out the person cleanly on an offscreen canvas with matching crop & mirror
  if (personCanvas.width !== dw || personCanvas.height !== dh) {
    personCanvas.width = dw;
    personCanvas.height = dh;
  }

  personCtx.save();
  personCtx.setTransform(1, 0, 0, 1, 0, 0);
  personCtx.globalCompositeOperation = 'source-over';
  personCtx.filter = 'none';
  personCtx.clearRect(0, 0, dw, dh);

  if (mirror) {
    personCtx.translate(dw, 0);
    personCtx.scale(-1, 1);
  }

  const mw = maskCanvas.width;
  const mh = maskCanvas.height;

  if (isWide) {
    // Pull the person back inside the virtual backdrop like a real 0.5x wide lens (zero black bars!)
    const fitScale = Math.min(dw / vw, dh / vh) * 0.90;
    const fw = Math.round(vw * fitScale);
    const fh = Math.round(vh * fitScale);
    const fx = Math.round((dw - fw) / 2);
    // Anchor slightly toward bottom edge so shoulders stay grounded in the booth
    const fy = Math.round(dh - fh);

    personCtx.drawImage(video, 0, 0, vw, vh, fx, fy, fw, fh);
    personCtx.globalCompositeOperation = 'destination-in';
    personCtx.filter = 'blur(1.4px)';
    personCtx.drawImage(maskCanvas, 0, 0, mw, mh, fx, fy, fw, fh);
  } else {
    personCtx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
    personCtx.globalCompositeOperation = 'destination-in';
    personCtx.filter = 'blur(1.4px)';
    const msx = sx * (mw / vw);
    const msy = sy * (mh / vh);
    const msw = sw * (mw / vw);
    const msh = sh * (mh / vh);
    personCtx.drawImage(maskCanvas, msx, msy, msw, msh, 0, 0, dw, dh);
  }

  personCtx.filter = 'none';
  personCtx.globalCompositeOperation = 'source-over';
  personCtx.restore();

  // 3. Composite person cleanly onto the backdrop
  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  ctx.drawImage(personCanvas, dx, dy, dw, dh);
  ctx.restore();

  return true;
}
