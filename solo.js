
// =====================================
// BOOTH PHOTOBOOTH - SOLO.JS
// 8 Photos / Choose 4 / Custom Strip
// Autofocus + Brightness + High Quality
// =====================================

import {
  $,
  sleep,
  today,
  cfg,
  toast,
  dialog,
  beep,
  shutterSound,
  chimeSound,
  printSound,
  openCamera,
  drawSquare,
  applyFilter,
  FILTERS,
  mem,
  download,
  share,
  canShare,
  tapToFocus,
  getCameraResolution,
  setCameraZoom,
  getCameraZoomRange,
  canvasToDataUrl
} from './core.js?v=49';

import {
  renderStrip,
  THEMES,
  FRAMES
} from './strip.js?v=49';

import {
  BACKDROPS,
  ensureSegmenter,
  isSegmenterReady,
  drawVideoWithBackdrop
} from './backdrop.js?v=49';

const POSE_PROMPTS = [
  'Strike a pose!',
  'Big smile!',
  'Make a funny face!',
  'Show a heart!',
  'Look candid!',
  'Peace sign!',
  'Blow a kiss!',
  'Grand finale!'
];

const ERR = {
  NotAllowedError: 'Camera access is blocked. Allow camera access in your browser settings.',
  NotFoundError: 'No camera was found on this device.',
  NotReadableError: 'The camera is busy in another app.',
  OverconstrainedError: 'This camera does not support the requested mode.'
};


// =====================================
// THEME SWATCH COLORS
// =====================================

const THEME_COLORS = {
  xmas: 'linear-gradient(135deg,#A8262E 0%,#6E141A 52%,#1D5E36 100%)',
  xmasGreen: 'linear-gradient(135deg,#1D5C38 0%,#0F2E1C 58%,#B8252E 100%)',
  xmasPlaid: 'repeating-linear-gradient(45deg,#F4EAD5 0 8px,rgba(166,34,42,.38) 8px 13px,rgba(28,94,54,.38) 13px 18px)',
  cream: '#F0E6D2',
  black: '#171513',
  red: '#762B38',
  sepia: '#B99468',
  web: '#4A0C15',
  pink: '#F4D6E0',
  blue: '#18243B',
  green: '#34483A',
  lavender: '#C7B4DC',
  white: '#F7F7F4',
  denim: 'linear-gradient(135deg,#294966,#53799A,#294966)',
  y2k: 'linear-gradient(135deg,#30354D,#A99BC8,#30354D)',
  botanical: 'linear-gradient(135deg,#DCE5D2,#829C76)',
  newspaper: '#E8E1D0',
  polaroid: '#F5F3EC',
  retro: 'linear-gradient(135deg,#E9A35C,#C96C51)'
};


export function solo(root) {
  const S = cfg.get();

  let stream = null;
  let raf = 0;
  let last = 0;

  let run = 0;
  let busy = false;
  let ready = false;
  let dead = false;
  let drawQ = 0;

  let facing = S.facing || 'user';
  let zoom = 1;
  let hardwareWideLens = false;
  let hardwareZoomApplied = false;
  let filter = S.filter || 'none';
  let backdrop = S.backdrop || 'none';
  let flash = true;

  // Brightness: -40 to +40.
  let brightness = 0;

  // Native exposure support.
  let exposureSupported = false;
  let exposureRequest = 0;

  // Autofocus status.
  let focusSupported = false;
  let focusRequest = 0;

  // Capture 8 photos, select 4.
  const count = 8;
  const stripCount = 4;

  let plan = [];
  let shots = Array(count).fill(null);
  let selected = [];
  let wasComplete = false;

  const o = {
    theme: 'xmas',
    frame: 'xmas',
    caption: '',
    date: today(),
    dateFmt: 'short',
    font: 'typewriter',
    hearts: false,
    snow: false
  };


  // =====================================
  // PAGE HTML
  // =====================================

  root.innerHTML = `
  <section class="page solo">
    <div class="booth" id="booth">

      <i class="cur l"></i>
      <i class="cur r"></i>

      <div class="booth-marquee">
        <span class="bulbs"><i></i><i></i><i></i></span>
        <b>SOLO BOOTH</b>
        <span class="status-lamp" id="statusLamp" data-state="ready"><i></i><em id="lampText">READY</em></span>
      </div>

      <div id="stage">

        <div class="vf" id="cameraArea">

          <canvas
            id="pv"
            width="480"
            height="480"
            aria-label="Live photobooth camera preview"
          ></canvas>

          <video id="v" playsinline muted hidden></video>

          <div class="vig"></div>

          <div class="ph" id="ph">
            <span id="phT">Camera's off. Start your photobooth!</span>
            <button class="btn" id="startBtn">Start camera</button>
          </div>

          <div class="dots" id="dots"></div>
          <div class="cd" id="cd" hidden></div>
          <div class="fl" id="fl"></div>
          <div class="tag" id="tag"></div>

          <div class="focus-ring" id="focusRing" hidden></div>

          <div class="tap-hint" id="tapHint">
            TAP TO FOCUS · TAP TO ADJUST LIGHTING
          </div>

          <div class="brightness-indicator" id="brightnessIndicator" hidden>
            LIGHTING ADJUSTED
          </div>

        </div>

        <div class="ctrl">

          <label>Photo session</label>

          <p class="hint">
            Take 8 photos, then choose your favorite 4 for one photobooth strip.
          </p>

          <label>Camera zoom</label>

          <div class="row">

            <div class="seg" id="zoomSeg">
              <button data-z="0.5" title="Ultra-wide">0.5×</button>
              <button data-z="1" class="on">1×</button>
              <button data-z="1.4">1.4×</button>
              <button data-z="2">2×</button>
            </div>

            <button class="ico" id="flip" title="Flip camera">⟲</button>

          </div>

          <p class="hint" id="zoomHint">
            Camera zoom depends on your device.
          </p>

          <label>Camera lighting</label>

          <div class="brightness-panel">

            <div class="brightness-heading">
              <span>Dark</span>
              <strong id="brightnessValue">0</strong>
              <span>Bright</span>
            </div>

            <input
              id="brightness"
              type="range"
              min="-40"
              max="40"
              step="1"
              value="0"
              aria-label="Camera brightness"
            >

            <div class="brightness-buttons">
              <button type="button" id="lightDown">−</button>
              <button type="button" id="lightReset">Reset lighting</button>
              <button type="button" id="lightUp">+</button>
            </div>

            <p class="hint" id="exposureHint">
              Tap the preview to focus and adjust lighting.
            </p>

          </div>

          <label>Booth backdrop</label>

          <div class="bg-picker" id="bgPicker">
            ${BACKDROPS.map(([k, n, bg]) => `
              <button
                type="button"
                class="bg-chip ${k === backdrop ? 'on' : ''}"
                data-bg="${k}"
                title="${n}"
              >
                <i class="bg-dot" style="background:${bg}"></i>
                <span>${n}</span>
              </button>
            `).join('')}
          </div>

          <p class="hint bg-status" id="bgStatus">
            Replace your room with a red studio, Christmas, or pastel backdrop.
          </p>

          <div class="row">

            <select id="filt" aria-label="Photo filter">
              ${Object.entries(FILTERS).map(([k, f]) =>
                `<option value="${k}">${f.n}</option>`
              ).join('')}
            </select>

            <button class="tog on" id="flashT">
              ⚡ Flash: On
            </button>

          </div>

          <label>Countdown timer</label>
          <div class="seg" id="cdSeg">
            <button type="button" data-c="3" class="${S.countdown === 3 ? 'on' : ''}">3 s</button>
            <button type="button" data-c="5" class="${S.countdown === 5 ? 'on' : ''}">5 s</button>
            <button type="button" data-c="10" class="${S.countdown === 10 ? 'on' : ''}">10 s</button>
          </div>

          <button class="shutter" id="shutter" disabled>
            ● START 8 PHOTOS
          </button>

          <p class="hint" id="cdHint">
            ${S.countdown}s countdown before every shot — plenty of time to pose!
          </p>

        </div>
      </div>


      <!-- REVIEW PAGE -->

      <div class="review" id="review" hidden>

        <div class="rv-prev">

          <div class="strip-preview-label">
            YOUR PHOTO STRIP
          </div>

          <div class="dispenser">
            <div class="dispenser-slot"></div>
            <div class="dispenser-body">
              <canvas id="sc" title="Click to view full size"></canvas>
            </div>
          </div>

          <p class="hint">
            Tap the strip to view full size.
          </p>

        </div>

        <div class="rv-ctl">

          <label>Choose your 4 strip photos</label>

          <p class="hint" id="selectionHint">
            Select 4 photos in the exact order you want them to appear.
            Your first selection becomes slot 1.
          </p>

          <div class="slot-list" id="slots"></div>

          <label>All 8 captured photos</label>

          <div class="thumbs" id="thumbs"></div>

          <label>Strip design collection</label>

          <p class="hint">
            Choose a design to completely change your strip's appearance.
          </p>

          <div class="sw" id="sw">
            ${THEMES.map(([k, n]) => `
              <button
                class="swatch s-${k}"
                data-t="${k}"
                title="${n}"
                aria-label="${n}"
                style="background:${THEME_COLORS[k] || '#ddd'}"
              >
                <span>${n}</span>
              </button>
            `).join('')}
          </div>

          <label>Photo frame</label>

          <div class="seg frame-options" id="frames">
            ${FRAMES.map(([k, n]) =>
              `<button data-f="${k}">${n}</button>`
            ).join('')}
          </div>

          <div class="two">

            <div>
              <label for="font">Font</label>

              <select id="font">
                <option value="typewriter">Typewriter</option>
                <option value="serif">Classic serif</option>
                <option value="script">Script</option>
                <option value="sans">Clean sans</option>
              </select>
            </div>

            <div>
              <label for="dfmt">Date format</label>

              <select id="dfmt">
                <option value="short">Short</option>
                <option value="long">Long</option>
                <option value="dot">MM.DD.YY</option>
              </select>
            </div>

          </div>

          <label for="date">Date</label>
          <input type="date" id="date">

          <label for="cap">Caption</label>
          <input
            id="cap"
            maxlength="40"
            placeholder="e.g. Us, forever"
          >

          <div class="two checks-row">
            <label class="chk">
              <input type="checkbox" id="hearts">
              Heart details
            </label>
            <label class="chk">
              <input type="checkbox" id="snow">
              Snowflakes &amp; holly
            </label>
          </div>

          <div class="actions wrap">

            <button class="btn ghost" id="again">
              Retake all
            </button>

            <button class="btn" id="save">
              Save to Memories
            </button>

            <button class="btn brass" id="dl">
              Download
            </button>

            ${canShare()
              ? '<button class="btn ghost" id="sh">Share</button>'
              : ''
            }

          </div>

        </div>
      </div>

    </div>
  </section>`;


  // =====================================
  // ELEMENT REFERENCES
  // =====================================

  const q = s => $(s, root);

  function setLamp(state, text) {
    const lamp = q('#statusLamp');
    const txt = q('#lampText');
    if (lamp) lamp.dataset.state = state;
    if (txt) txt.textContent = text;
  }

  const pv = q('#pv');

  const pctx = pv.getContext('2d', {
    willReadFrequently: true
  });

  const v = q('#v');
  const shutter = q('#shutter');
  const cd = q('#cd');

  const focusRing = q('#focusRing');


  // =====================================
  // PHOTO INDICATORS
  // =====================================

  function makeDots() {
    q('#dots').innerHTML = Array.from(
      { length: count },
      () => '<b></b>'
    ).join('');
  }

  makeDots();

  q('#filt').value = filter;


  function showPh(
    message,
    btn = true,
    label = 'Start camera'
  ) {
    q('#phT').textContent = message;

    const button = q('#startBtn');

    button.hidden = !btn;
    button.textContent = label;

    q('#ph').hidden = false;
  }


  function stop() {
    cancelAnimationFrame(raf);

    stream?.getTracks().forEach(track => track.stop());

    stream = null;
    v.srcObject = null;

    ready = false;
    exposureSupported = false;
    focusSupported = false;

    shutter.disabled = true;
  }


  function paintDots() {
    [...q('#dots').children].forEach((dot, i) => {
      dot.classList.toggle('done', !!shots[i]);
    });
  }


  // =====================================
  // SOFTWARE BRIGHTNESS
  // =====================================

  function applyBrightness(ctx, size) {
    if (!brightness || exposureSupported) return;

    ctx.save();

    if (brightness > 0) {
      ctx.globalCompositeOperation = 'screen';

      ctx.fillStyle =
        `rgba(255,255,255,${brightness / 150})`;

    } else {
      ctx.globalCompositeOperation = 'multiply';

      ctx.fillStyle =
        `rgba(0,0,0,${Math.abs(brightness) / 100})`;
    }

    ctx.fillRect(0, 0, size, size);

    ctx.restore();
  }


  function updateBrightnessUI() {
    q('#brightness').value = brightness;

    q('#brightnessValue').textContent =
      brightness > 0
        ? `+${brightness}`
        : String(brightness);

    q('#brightness').setAttribute(
      'aria-valuenow',
      String(brightness)
    );
  }


  // =====================================
  // REAL CAMERA EXPOSURE
  // =====================================

  async function applyCameraExposure() {
    const track = stream?.getVideoTracks?.()[0];

    const request = ++exposureRequest;

    if (
      !track ||
      typeof track.getCapabilities !== 'function'
    ) {
      exposureSupported = false;
      return false;
    }

    try {
      const capabilities = track.getCapabilities();

      const exposure =
        capabilities.exposureCompensation;

      if (
        !exposure ||
        typeof track.applyConstraints !== 'function'
      ) {
        exposureSupported = false;
        return false;
      }

      const min = Number(exposure.min);
      const max = Number(exposure.max);

      if (
        !Number.isFinite(min) ||
        !Number.isFinite(max)
      ) {
        exposureSupported = false;
        return false;
      }

      const normalized = brightness / 40;

      const value = normalized >= 0
        ? normalized * max
        : Math.abs(normalized) * min;

      await track.applyConstraints({
        advanced: [{
          exposureCompensation: Math.max(
            min,
            Math.min(max, value)
          )
        }]
      });

      if (request !== exposureRequest) {
        return false;
      }

      exposureSupported = true;

      updateExposureHint();

      return true;

    } catch {
      if (request === exposureRequest) {
        exposureSupported = false;
        updateExposureHint();
      }

      return false;
    }
  }


  function updateExposureHint() {
    const hint = q('#exposureHint');

    if (exposureSupported && focusSupported) {
      hint.textContent =
        'Autofocus and camera exposure supported. Tap to focus and adjust lighting.';

    } else if (focusSupported) {
      hint.textContent =
        'Autofocus supported. Software brightness is used for lighting.';

    } else if (exposureSupported) {
      hint.textContent =
        'Camera exposure supported. Tap the preview or use the slider.';

    } else {
      hint.textContent =
        'Software brightness is active. Tap the preview or use the slider.';
    }
  }


  // =====================================
  // SET BRIGHTNESS
  // =====================================

  function setBrightness(value) {
    brightness = Math.max(
      -40,
      Math.min(40, Number(value) || 0)
    );

    updateBrightnessUI();

    applyCameraExposure();

    if (ready) {
      q('#brightnessIndicator').hidden = false;

      clearTimeout(setBrightness.hideTimer);

      setBrightness.hideTimer = setTimeout(() => {
        if (!dead) {
          q('#brightnessIndicator').hidden = true;
        }
      }, 1100);
    }
  }


  updateBrightnessUI();


  q('#brightness').addEventListener('input', e => {
    setBrightness(e.target.value);
  });


  q('#lightDown').onclick = () => {
    setBrightness(brightness - 5);
  };


  q('#lightUp').onclick = () => {
    setBrightness(brightness + 5);
  };


  q('#lightReset').onclick = () => {
    setBrightness(0);
  };


  // =====================================
  // TAP-TO-FOCUS + TAP-TO-BRIGHTNESS
  // =====================================

  function showFocusRing(x, y) {
    focusRing.hidden = false;

    focusRing.style.left = `${x}px`;
    focusRing.style.top = `${y}px`;

    focusRing.style.animation = 'none';

    void focusRing.offsetWidth;

    focusRing.style.animation =
      'boothFocus .65s ease-out forwards';

    clearTimeout(showFocusRing.timer);

    showFocusRing.timer = setTimeout(() => {
      if (!dead) {
        focusRing.hidden = true;
      }
    }, 700);
  }


  pv.addEventListener('pointerdown', async e => {
    if (!ready || busy) return;

    const rect = pv.getBoundingClientRect();

    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Show visual focus target.
    showFocusRing(x, y);

    // Attempt camera autofocus.
    const request = ++focusRequest;

    if (focusSupported && stream) {
      const focused = await tapToFocus(stream);

      if (request !== focusRequest || dead) return;

      q('#tapHint').textContent = focused
        ? 'AUTOFOCUS ATTEMPTED'
        : 'USING CAMERA AUTOFOCUS';

    } else {
      q('#tapHint').textContent =
        'CAMERA AUTOFOCUS UNAVAILABLE';
    }

    // Higher tap = brighter.
    // Lower tap = darker.
    const normalizedY = Math.max(
      0,
      Math.min(1, y / rect.height)
    );

    const value = Math.round(
      40 - normalizedY * 80
    );

    setBrightness(value);

    q('#tapHint').textContent =
      `FOCUS · LIGHTING ${value > 0 ? '+' : ''}${value}`;

    clearTimeout(pv.hintTimer);

    pv.hintTimer = setTimeout(() => {
      if (!dead) {
        q('#tapHint').textContent =
          'TAP TO FOCUS · TAP TO ADJUST LIGHTING';
      }
    }, 1500);
  });


  // =====================================
  // PHOTO SELECTION SYSTEM
  // =====================================

  function selectedShots() {
    return selected
      .map(index => shots[index])
      .filter(Boolean);
  }


  function updateSelectionUI() {
    const hint = q('#selectionHint');
    const slots = q('#slots');

    if (!hint || !slots) return;

    hint.textContent = selected.length === stripCount
      ? 'All 4 slots are filled. Your strip is ready!'
      : `Selected ${selected.length} of 4. Choose ${stripCount - selected.length} more photo${stripCount - selected.length === 1 ? '' : 's'}.`;

    slots.innerHTML = Array.from(
      { length: stripCount },
      (_, slot) => {
        const photoIndex = selected[slot];
        const filled = photoIndex !== undefined;

        return `
          <div class="strip-slot ${filled ? 'filled' : ''}">
            <strong>Slot ${slot + 1}</strong>

            <span>
              ${filled ? `Photo ${photoIndex + 1}` : 'Choose a photo'}
            </span>

            ${
              filled
                ? `
                  <button
                    type="button"
                    class="slot-remove"
                    data-remove-slot="${slot}"
                    aria-label="Remove photo from slot ${slot + 1}"
                    title="Remove photo"
                  >×</button>
                `
                : ''
            }
          </div>
        `;
      }
    ).join('');

    [...q('#thumbs').children].forEach((figure, photoIndex) => {
      const order = selected.indexOf(photoIndex);

      figure.classList.toggle(
        'selected',
        order !== -1
      );

      const button =
        figure.querySelector('.choose-photo');

      if (button) {
        button.textContent = order === -1
          ? 'Add to strip'
          : `Slot ${order + 1} · Remove`;
      }
    });

    draw();
  }


  // Remove photo using X button.

  q('#slots').addEventListener('click', e => {
    const button =
      e.target.closest('[data-remove-slot]');

    if (!button) return;

    const slotIndex =
      Number(button.dataset.removeSlot);

    if (
      !Number.isInteger(slotIndex) ||
      slotIndex < 0 ||
      slotIndex >= selected.length
    ) return;

    selected.splice(slotIndex, 1);

    updateSelectionUI();

    toast('Photo removed from your strip.');
  });


  function togglePhotoSelection(photoIndex) {
    const existing =
      selected.indexOf(photoIndex);

    if (existing !== -1) {
      selected.splice(existing, 1);

    } else {
      if (selected.length >= stripCount) {
        toast(
          'Your strip has 4 slots. Remove one photo before adding another.'
        );

        return;
      }

      selected.push(photoIndex);
    }

    updateSelectionUI();
  }


  // =====================================
  // CAMERA START
  // =====================================

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      showPh(
        'Camera access requires HTTPS or localhost.',
        false
      );

      return;
    }

    stop();

    showPh(
      'Opening your photobooth...',
      false
    );

    try {
      stream = await openCamera(facing);

      if (dead) {
        stop();
        return;
      }

      v.srcObject = stream;

      await v.play();

      if (dead) {
        stop();
        return;
      }

      q('#ph').hidden = true;

      ready = true;
      shutter.disabled = false;

      if (backdrop !== 'none' && !isSegmenterReady()) {
        activateBackdrop(backdrop);
      }

      raf = requestAnimationFrame(loop);

      await applyCameraExposure();

      await detectCameraInfo();

    } catch (e) {
      stop();

      showPh(
        ERR[e.name] ||
        'Could not open your camera. Please try again.',
        true,
        'Try again'
      );
    }
  }


  // =====================================
  // CAMERA INFORMATION
  // =====================================

  async function detectCameraInfo() {
    try {
      const devices =
        await navigator.mediaDevices.enumerateDevices();

      const wideAvailable = devices.some(device =>
        device.kind === 'videoinput' &&
        /ultra.?wide|0\.5|wide.?angle/i.test(device.label)
      );

      const button =
        q('#zoomSeg [data-z="0.5"]');

      // Always keep 0.5x enabled on BOTH front & back cameras!
      button.disabled = false;

      const resolution =
        getCameraResolution(stream);

      const resolutionText =
        resolution.width && resolution.height
          ? `${resolution.width} × ${resolution.height}`
          : 'Automatic';

      const track =
        stream?.getVideoTracks?.()[0];

      const capabilities =
        track?.getCapabilities?.() || {};

      focusSupported =
        Array.isArray(capabilities.focusMode) &&
        capabilities.focusMode.length > 0;

      updateExposureHint();

      q('#zoomHint').textContent = wideAvailable
        ? `Ultra-wide lens available. Camera resolution: ${resolutionText}.`
        : `0.5× wide view works on both front & back cameras. (${resolutionText})`;

    } catch {
      q('#exposureHint').textContent =
        'Use the brightness slider or tap the camera preview.';
    }
  }


  // =====================================
  // ULTRA-WIDE CAMERA
  // =====================================

  async function openWideCamera() {
    const devices =
      await navigator.mediaDevices.enumerateDevices();

    const wide = devices.find(device =>
      device.kind === 'videoinput' &&
      /ultra.?wide|0\.5|wide.?angle/i.test(device.label)
    );

    if (!wide) {
      throw new Error(
        'Ultra-wide camera not found'
      );
    }

    stop();

    stream =
      await navigator.mediaDevices.getUserMedia({
        audio: false,

        video: {
          deviceId: {
            exact: wide.deviceId
          },

          width: {
            ideal: 3840
          },

          height: {
            ideal: 2160
          },

          frameRate: {
            ideal: 30,
            max: 30
          }
        }
      });

    v.srcObject = stream;

    await v.play();

    if (dead) {
      stop();
      return;
    }

    ready = true;
    shutter.disabled = false;

    q('#ph').hidden = true;

    await applyCameraExposure();

    await detectCameraInfo();

    raf = requestAnimationFrame(loop);
  }


  // =====================================
  // LIVE CAMERA PREVIEW
  // =====================================

  function loop(t) {
    if (dead || !ready) return;

    raf = requestAnimationFrame(loop);

    if (
      t - last < 40 ||
      !v.videoWidth
    ) return;

    last = t;

    const renderZoom = (zoom === 0.5 && (hardwareWideLens || hardwareZoomApplied)) ? 1 : zoom;

    if (backdrop !== 'none' && isSegmenterReady()) {
      drawVideoWithBackdrop(pctx, v, 0, 0, 480, 480, {
        backdrop,
        mirror: facing === 'user',
        zoom: renderZoom
      });
    } else {
      drawSquare(pctx, v, 480, {
        mirror: facing === 'user',
        zoom: renderZoom
      });
    }

    applyFilter(
      pctx,
      480,
      480,
      filter
    );

    applyBrightness(
      pctx,
      480
    );
  }


  // =====================================
  // HIGH-RESOLUTION PHOTO CAPTURE
  // =====================================

  function grab() {
    const maxSize = 3840;

    const availableSize = Math.min(
      v.videoWidth,
      v.videoHeight
    );

    // Use the actual camera resolution.
    // Never upscale a smaller camera feed.
    const n = Math.max(
      1,
      Math.min(maxSize, availableSize)
    );

    const canvas =
      document.createElement('canvas');

    canvas.width = n;
    canvas.height = n;

    const context = canvas.getContext('2d', {
      willReadFrequently: true
    });

    const renderZoom = (zoom === 0.5 && (hardwareWideLens || hardwareZoomApplied)) ? 1 : zoom;

    if (backdrop !== 'none' && isSegmenterReady()) {
      drawVideoWithBackdrop(context, v, 0, 0, n, n, {
        backdrop,
        mirror: facing === 'user',
        zoom: renderZoom,
        force: true
      });
    } else {
      drawSquare(context, v, n, {
        mirror: facing === 'user',
        zoom: renderZoom
      });
    }

    applyFilter(
      context,
      n,
      n,
      filter
    );

    applyBrightness(
      context,
      n
    );

    return canvas;
  }


  // =====================================
  // CAMERA FLASH EFFECT
  // =====================================

  function fire() {
    const flashElement = q('#fl');

    flashElement.classList.remove('go');

    void flashElement.offsetWidth;

    flashElement.classList.add('go');
  }


  // =====================================
  // PHOTO CAPTURE
  // =====================================

  async function capture(indices) {
    if (busy || !ready) return;

    busy = true;

    const my = ++run;

    const ok = () =>
      run === my && !dead;

    const isFullSession =
      indices.length === count;

    if (isFullSession) {
      shots = Array(count).fill(null);
      selected = [];

      paintDots();
    }

    shutter.textContent = 'CANCEL';
    setLamp('shooting', 'SHOOTING');
    chimeSound();

    try {
      for (const i of indices) {
        if (!ok()) return;

        const prompt = POSE_PROMPTS[i % POSE_PROMPTS.length];
        q('#tag').textContent =
          `PHOTO ${i + 1} OF ${count} · ${prompt}`;

        for (
          let n = cfg.get().countdown;
          n > 0;
          n--
        ) {
          cd.textContent = n;
          cd.hidden = false;

          cd.classList.remove('pop');

          void cd.offsetWidth;

          cd.classList.add('pop');

          beep(660);

          await sleep(1000);

          if (!ok()) return;
        }

        cd.hidden = true;

        if (flash) fire();

        shutterSound();

        shots[i] = grab();

        paintDots();

        await sleep(450);

        if (!ok()) return;
      }

      plan = Array.from(
        { length: count },
        (_, i) => i
      );

      review();

    } finally {
      if (!dead) {
        cd.hidden = true;

        q('#tag').textContent = '';

        shutter.textContent =
          '● START 8 PHOTOS';
        if (ready) setLamp('ready', 'READY');
      }

      busy = false;
    }
  }


  // =====================================
  // CAMERA CONTROLS
  // =====================================

  q('#startBtn').onclick = start;


  shutter.onclick = () => {
    if (busy) {
      run++;
      return;
    }

    capture(plan);
  };


  q('#flip').onclick = () => {
    facing = facing === 'user'
      ? 'environment'
      : 'user';

    zoom = 1;
    hardwareWideLens = false;
    hardwareZoomApplied = false;

    updateZoomButtons();

    if (stream) {
      start();
    }
  };


  function updateZoomButtons() {
    [...q('#zoomSeg').children].forEach(button => {
      button.classList.toggle(
        'on',
        Number(button.dataset.z) === zoom
      );
    });
  }


  q('#zoomSeg').onclick = async e => {
    const button =
      e.target.closest('button');

    if (!button || button.disabled) return;

    const value =
      Number(button.dataset.z);

    if (busy) {
      toast(
        'Wait until the current capture finishes.'
      );

      return;
    }

    if (value === 0.5) {
      // Priority 1: optical hardware ultra-wide zoom range if supported
      const range = stream ? getCameraZoomRange(stream) : null;
      if (range && Number(range.min) <= 0.75) {
        const applied = await setCameraZoom(stream, range.min);
        if (applied) {
          zoom = 0.5;
          hardwareZoomApplied = true;
          hardwareWideLens = false;
          updateZoomButtons();
          q('#zoomHint').textContent = 'Optical 0.5× wide lens active!';
          toast('Optical 0.5× wide lens active!');
          return;
        }
      }

      // Priority 2: dedicated rear ultra-wide camera lens if available
      if (facing === 'environment') {
        try {
          await openWideCamera();
          zoom = 0.5;
          hardwareWideLens = true;
          hardwareZoomApplied = false;
          updateZoomButtons();
          q('#zoomHint').textContent = 'Rear ultra-wide 0.5× lens active!';
          toast('Ultra-wide camera active!');
          return;
        } catch {}
      }

      // Priority 3: full-sensor wide-angle 0.5x (works on EVERY front & back camera!)
      zoom = 0.5;
      hardwareWideLens = false;
      hardwareZoomApplied = false;
      updateZoomButtons();
      q('#zoomHint').textContent = 'Wide-angle 0.5× active (full camera view).';
      toast('0.5× wide view active!');
      return;
    }

    if (hardwareWideLens && stream) {
      hardwareWideLens = false;
      hardwareZoomApplied = false;
      zoom = value;
      updateZoomButtons();
      await start();
      return;
    }

    if (hardwareZoomApplied && stream) {
      await setCameraZoom(stream, 1).catch(() => {});
      hardwareZoomApplied = false;
    }

    zoom = value;
    updateZoomButtons();
    q('#zoomHint').textContent = `Camera zoom: ${value}×`;
  };


  async function activateBackdrop(key) {
    backdrop = key;
    cfg.set({ backdrop });
    [...q('#bgPicker').children].forEach(b => {
      b.classList.toggle('on', b.dataset.bg === key);
    });

    const st = q('#bgStatus');
    if (key === 'none') {
      st.textContent = 'Showing your real camera room.';
      return;
    }

    if (isSegmenterReady()) {
      st.textContent = 'Studio backdrop active!';
      return;
    }

    st.textContent = 'Loading studio backdrop AI (first time only)…';
    try {
      await ensureSegmenter();
      if (dead) return;
      st.textContent = backdrop === 'none'
        ? 'Showing your real camera room.'
        : 'Studio backdrop active!';
    } catch {
      if (dead) return;
      backdrop = 'none';
      cfg.set({ backdrop: 'none' });
      [...q('#bgPicker').children].forEach(b => {
        b.classList.toggle('on', b.dataset.bg === 'none');
      });
      st.textContent = 'Backdrop AI could not load. Check your internet connection.';
      toast('Could not load backdrop AI right now.');
    }
  }

  q('#bgPicker').onclick = e => {
    const b = e.target.closest('button[data-bg]');
    if (!b) return;
    activateBackdrop(b.dataset.bg);
  };

  q('#cdSeg').onclick = e => {
    const b = e.target.closest('button[data-c]');
    if (!b) return;
    const sec = Number(b.dataset.c);
    cfg.set({ countdown: sec, countdownV: 2 });
    [...q('#cdSeg').children].forEach(x => x.classList.toggle('on', x === b));
    q('#cdHint').textContent = `${sec}s countdown before every shot — plenty of time to pose!`;
  };

  q('#filt').onchange = e => {
    filter = e.target.value;
    cfg.set({ filter });
  };


  q('#flashT').onclick = e => {
    flash = !flash;

    e.target.classList.toggle(
      'on',
      flash
    );

    e.target.textContent =
      `⚡ Flash: ${flash ? 'On' : 'Off'}`;
  };


  // =====================================
  // PAUSE CAMERA WHEN TAB IS HIDDEN
  // =====================================

  const vis = () => {
    if (
      document.hidden &&
      cfg.get().pauseHidden &&
      stream &&
      !busy
    ) {
      stop();

      showPh(
        'Camera paused while you were away.'
      );
    }
  };

  document.addEventListener(
    'visibilitychange',
    vis
  );


  // =====================================
  // PHOTO REVIEW
  // =====================================

  function review() {
    stop();

    q('#stage').hidden = true;
    q('#review').hidden = false;

    q('#booth').classList.add('wide');
    setLamp('developing', 'PICK 4');

    q('#thumbs').innerHTML = '';

    shots.forEach((photo, i) => {
      if (!photo) return;

      const figure =
        document.createElement('figure');

      figure.className = 'photo-choice';

      const thumb =
        document.createElement('canvas');

      thumb.width = 200;
      thumb.height = 200;

      thumb.getContext('2d').drawImage(
        photo,
        0,
        0,
        200,
        200
      );

      const title =
        document.createElement('figcaption');

      title.textContent =
        `Photo ${i + 1}`;

      const choose =
        document.createElement('button');

      choose.type = 'button';
      choose.className = 'choose-photo';
      choose.textContent = 'Add to strip';

      choose.onclick = () =>
        togglePhotoSelection(i);

      const retakeButton =
        document.createElement('button');

      retakeButton.type = 'button';
      retakeButton.className = 'retake-photo';
      retakeButton.textContent = 'Retake';

      retakeButton.onclick = () =>
        retake([i]);

      figure.append(
        thumb,
        title,
        choose,
        retakeButton
      );

      q('#thumbs').append(figure);
    });

    sync();

    updateSelectionUI();
  }


  // =====================================
  // RETAKE PHOTOS
  // =====================================

  async function retake(indices) {
    if (busy) return;

    plan = indices;

    selected = selected.filter(
      index => !indices.includes(index)
    );

    q('#review').hidden = true;
    q('#stage').hidden = false;

    q('#booth').classList.remove('wide');

    showPh(
      'Opening your camera...',
      false
    );

    await start();

    if (ready) {
      shutter.textContent =
        `● RETAKE PHOTO ${indices.map(i => i + 1).join(', ')}`;
    }
  }


  // =====================================
  // STRIP CUSTOMIZATION
  // =====================================

  function sync() {
    [...q('#sw').children].forEach(button => {
      button.classList.toggle(
        'on',
        button.dataset.t === o.theme
      );
    });

    [...q('#frames').children].forEach(button => {
      button.classList.toggle(
        'on',
        button.dataset.f === o.frame
      );
    });

    q('#font').value = o.font;
    q('#dfmt').value = o.dateFmt;
    q('#date').value = o.date;
    q('#cap').value = o.caption;
    q('#hearts').checked = o.hearts;
    q('#snow').checked = o.snow;
  }


  function draw() {
    if (drawQ) return;

    drawQ = requestAnimationFrame(() => {
      drawQ = 0;

      if (dead) return;

      const canvas = q('#sc');

      if (
        selected.length === stripCount &&
        selectedShots().length === stripCount
      ) {
        renderStrip(
          canvas,
          selectedShots(),
          o
        );

        if (!wasComplete) {
          wasComplete = true;
          setLamp('ready', 'PRINTED');
          canvas.classList.remove('dispensing');
          void canvas.offsetWidth;
          canvas.classList.add('dispensing');
          printSound();
        }

      } else {
        wasComplete = false;
        setLamp('developing', 'PICK 4');

        const context =
          canvas.getContext('2d');

        context.clearRect(
          0,
          0,
          canvas.width,
          canvas.height
        );

        canvas.width = 1;
        canvas.height = 1;
      }
    });
  }

  q('#sc').onclick = () => {
    const cv = q('#sc');
    if (cv.width < 10) return;
    const url = cv.toDataURL('image/jpeg', 0.92);
    const d = dialog(`<img class="big" alt="Photo strip" src="${url}"><div class="actions"><button class="btn ghost">Close</button></div>`);
    d.querySelector('button').onclick = () => d.close();
  };


  q('#sw').onclick = e => {
    const button =
      e.target.closest('button');

    if (!button) return;

    o.theme = button.dataset.t;

    sync();
    draw();
  };


  q('#frames').onclick = e => {
    const button =
      e.target.closest('button');

    if (!button) return;

    o.frame = button.dataset.f;

    sync();
    draw();
  };


  const bind = (
    id,
    key,
    prop = 'value'
  ) => {
    q(id).addEventListener('input', e => {
      o[key] = e.target[prop];

      draw();
    });
  };


  bind('#font', 'font');
  bind('#dfmt', 'dateFmt');
  bind('#date', 'date');
  bind('#cap', 'caption');
  bind('#hearts', 'hearts', 'checked');
  bind('#snow', 'snow', 'checked');


  q('#again').onclick = () => {
    retake(
      Array.from(
        { length: count },
        (_, i) => i
      )
    );
  };


  // =====================================
  // DOWNLOAD AND SAVE
  // =====================================

  const blob = () =>
    new Promise((resolve, reject) => {
      if (
        selected.length !== stripCount ||
        selectedShots().length !== stripCount
      ) {
        reject(
          new Error(
            'Please select exactly 4 photos for your strip.'
          )
        );

        return;
      }

      renderStrip(
        q('#sc'),
        selectedShots(),
        o
      );

      q('#sc').toBlob(
        result => result
          ? resolve(result)
          : reject(
              new Error('Image encoding failed')
            ),
        'image/jpeg',
        0.98
      );
    });


  const fname = () =>
    `photobooth-strip-${o.date || today()}.jpg`;


  q('#dl').onclick = async () => {
    try {
      download(
        await blob(),
        fname()
      );

    } catch (e) {
      toast(
        e.message ||
        'Could not create the image. Try again.'
      );
    }
  };


  if (q('#sh')) {
    q('#sh').onclick = async () => {
      try {
        await share(
          await blob(),
          fname()
        );

      } catch (e) {
        toast(
          e.message ||
          'Could not share the image.'
        );
      }
    };
  }


  q('#save').onclick = async () => {
    const button = q('#save');

    button.disabled = true;

    try {
      const stripBlob = await blob();
      const editData = {
        version: 1,
        options: { ...o, layout: 'vertical' },
        shots: selectedShots().map(c => canvasToDataUrl(c, 720, 0.85))
      };

      const res = await mem.add({
        id: crypto.randomUUID(),
        ts: Date.now(),
        kind: 'solo',
        caption: o.caption.trim(),
        date: o.date,
        blob: stripBlob,
        editData
      });

      toast(
        res?.cloud
          ? 'Encrypted & saved to Private Cloud Vault! 🔒♥'
          : 'Saved on this device! Unlock your Private Vault to back up.'
      );

      location.hash = '#/memories';

    } catch (e) {
      toast(
        e?.name === 'QuotaExceededError'
          ? 'Your browser storage is full.'
          : e?.message ||
            'Could not save this strip. Download it instead.'
      );

      button.disabled = false;
    }
  };


  // =====================================
  // INITIALIZE
  // =====================================

  plan = Array.from(
    { length: count },
    (_, i) => i
  );

  selected = [];

  start();


  // =====================================
  // CLEANUP
  // =====================================

  return () => {
    dead = true;

    run++;

    focusRequest++;
    exposureRequest++;

    cancelAnimationFrame(raf);
    cancelAnimationFrame(drawQ);

    clearTimeout(setBrightness.hideTimer);
    clearTimeout(pv.hintTimer);
    clearTimeout(showFocusRing.timer);

    stop();

    document.removeEventListener(
      'visibilitychange',
      vis
    );
  };
}
