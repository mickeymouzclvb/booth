// =============================================
// BOOTH PHOTOBOOTH - COUPLE.JS
// LDR Couple Booth: Supabase Realtime Rooms + Async .booth Packs
// Works reliably across Southern Leyte <-> Cebu, mobile data & iOS Messenger!
// =============================================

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
  canvasToDataUrl,
  dataUrlToImage
} from './core.js?v=45';

import {
  renderStrip,
  THEMES,
  FRAMES
} from './strip.js?v=45';

import {
  BACKDROPS,
  ensureSegmenter,
  isSegmenterReady,
  drawVideoWithBackdrop
} from './backdrop.js?v=45';

import {
  getVaultPassphrase,
  getRealtimeClient,
  uploadEncryptedRoomShot,
  downloadEncryptedRoomShot,
  deleteRoomShots
} from './cloud.js?v=45';

import {
  sha256Hex
} from './crypto.js?v=45';

const ERR = {
  NotAllowedError: 'Camera access is blocked. Allow camera access in your browser settings.',
  NotFoundError: 'No camera was found on this device.',
  NotReadableError: 'The camera is busy in another app.',
  OverconstrainedError: 'This camera does not support the requested mode.'
};

const POSE_PROMPTS = [
  'Smile together!',
  'Make a half-heart!',
  'Funny face together!',
  'Blow a kiss!'
];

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

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRoomCode() {
  let out = '';
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  for (let i = 0; i < 6; i++) {
    out += CODE_CHARS[arr[i] % CODE_CHARS.length];
  }
  return out;
}

function getHashRoom() {
  const parts = location.hash.split('?');
  if (parts.length < 2) return '';
  const params = new URLSearchParams(parts[1]);
  return (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function canvasToBlob(canvas, maxSize = 960, quality = 0.90) {
  return new Promise((resolve, reject) => {
    const w = canvas.width || 1;
    const h = canvas.height || 1;
    const scale = Math.min(1, maxSize / Math.max(w, h));
    const tw = Math.max(1, Math.round(w * scale));
    const th = Math.max(1, Math.round(h * scale));

    const tmp = document.createElement('canvas');
    tmp.width = tw;
    tmp.height = th;
    const tctx = tmp.getContext('2d');
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(canvas, 0, 0, tw, th);

    tmp.toBlob(
      b => b ? resolve(b) : reject(new Error('Could not encode photo.')),
      'image/jpeg',
      quality
    );
  });
}

const esc = s => String(s || '').replace(/[&<>"]/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;'
}[c]));

export function couple(root) {
  const S = cfg.get();
  const invitedCode = getHashRoom();

  // Camera & capture state
  let stream = null;
  let raf = 0;
  let last = 0;
  let lastFrameSent = 0;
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
  let brightness = 0;
  let exposureSupported = false;
  let focusSupported = false;
  let exposureRequest = 0;
  let focusRequest = 0;

  // Couple Realtime state
  const count = 4;
  const clientId = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random())).slice(0, 8);
  let mode = 'idle'; // 'live-host' | 'live-join' | 'pack-send' | 'pack-finish'
  let myName = S.partnerName || '';
  let partnerName = '';
  let roomCode = '';
  let rtClientRef = null;
  let channel = null;
  let helloTimer = null;
  let connected = false;
  let partnerPeerId = '';
  let roomPin = '';
  let roomPinHash = '';
  let pinVerified = true;
  let partnerProgress = 'Waiting for partner…';

  // Live video mirror over Supabase Broadcast (reliable on iOS Messenger & mobile CGNAT!)
  const liveSendCanvas = document.createElement('canvas');
  liveSendCanvas.width = 220;
  liveSendCanvas.height = 260;
  const liveSendCtx = liveSendCanvas.getContext('2d');
  const partnerLiveImg = new Image();
  let partnerLiveReady = false;
  let lastPartnerFrameAt = 0;
  let partnerFrameBusy = false;

  partnerLiveImg.onload = () => {
    partnerLiveReady = true;
    partnerFrameBusy = false;
  };
  partnerLiveImg.onerror = () => {
    partnerFrameBusy = false;
  };

  let myShots = Array(count).fill(null); // Canvas elements
  let myShotPaths = Array(count).fill(''); // Private encrypted Supabase paths
  let myDataUrls = []; // Used for Async .booth Pack mode
  let partnerImages = Array(count).fill(null); // HTMLImageElement[]
  let partnerObjectUrls = [];
  let partnerCount = 0;
  let plan = [0, 1, 2, 3];
  let hasDispensed = false;

  const o = {
    layout: 'duo',
    theme: 'xmas',
    frame: 'xmas',
    caption: 'Merry Christmas, my love',
    date: today(),
    dateFmt: 'short',
    font: 'typewriter',
    hearts: true,
    snow: false
  };

  const isLiveMode = () => mode === 'live-host' || mode === 'live-join';

  // =====================================
  // HTML TEMPLATE
  // =====================================

  root.innerHTML = `
  <section class="page couple-page">
    <!-- LOBBY VIEW -->
    <div id="cLobby" class="couple-lobby">
      <p class="eyebrow">Long-Distance Photobooth ♥</p>
      <h1 class="h1s">The Couple Booth</h1>
      <p class="lead">Four photos from you, four from your partner — pose side-by-side live across Cebu &amp; Southern Leyte and print one keepsake strip.</p>

      ${invitedCode ? `
        <div class="local-tip">
          <strong>Invited to Room ${esc(invitedCode)} ♥</strong> — Enter your name below and tap <strong>Join Partner’s Room</strong> to see each other live!
        </div>
      ` : ''}

      <div class="card name-card">
        <label for="myName">Your name (printed on the strip)</label>
        <input id="myName" maxlength="20" placeholder="e.g. Alex" value="${esc(myName)}">
        <label for="roomPin">Extra Room PIN (optional — leaves blank if using your shared account)</label>
        <input id="roomPin" type="password" maxlength="24" placeholder="Leave blank for instant connect">
      </div>

      <div class="mode-cards">
        <!-- MODE A: LIVE LDR ROOM -->
        <div class="card mode-card">
          <div class="mode-tag">Live Together</div>
          <h2>Private LDR Room</h2>
          <p class="muted">Create a room and share the link. Both of you appear live side-by-side over encrypted Supabase Realtime (works on mobile data &amp; Messenger!).</p>

          <div class="seg mode-tabs" id="liveTabs">
            <button type="button" data-tab="create" class="${invitedCode ? '' : 'on'}">Create room</button>
            <button type="button" data-tab="join" class="${invitedCode ? 'on' : ''}">Join room</button>
          </div>

          <div id="tabCreate" ${invitedCode ? 'hidden' : ''}>
            <button class="btn full-btn" type="button" id="createRoomBtn">Create Private Room</button>
            <div id="hostBox" class="room-box" hidden>
              <span class="muted">Room code</span>
              <div class="room-code" id="hostCode">------</div>
              <div class="room-actions">
                <button class="btn ghost" type="button" id="copyLinkBtn">Copy invite link</button>
                <button class="btn ghost" type="button" id="copyCodeBtn">Copy code</button>
              </div>
              <div class="partner-pill" id="hostStatus">
                <i class="status-dot wait"></i>
                <span>Waiting for partner to join…</span>
              </div>
              <button class="btn full-btn" type="button" id="hostStartBtn">Open Couple Camera ♥</button>
            </div>
          </div>

          <div id="tabJoin" ${invitedCode ? '' : 'hidden'}>
            <label for="joinCode">Partner’s 6-letter room code</label>
            <input id="joinCode" maxlength="6" placeholder="e.g. XMAS42" value="${esc(invitedCode)}" style="text-transform:uppercase;letter-spacing:3px;font-weight:700;text-align:center">
            <button class="btn full-btn" type="button" id="joinRoomBtn" style="margin-top:12px">Join Partner’s Room ♥</button>
            <div class="partner-pill" id="joinStatus" hidden>
              <i class="status-dot wait"></i>
              <span>Connecting…</span>
            </div>
          </div>
        </div>

        <!-- MODE B: ASYNC PACK -->
        <div class="card mode-card">
          <div class="mode-tag green">Any Time Zone</div>
          <h2>Send &amp; Finish Pack</h2>
          <p class="muted">Partner asleep or busy? Take your 4 photos now, send a tiny <code>.booth</code> file over chat, and they add theirs later.</p>

          <button class="btn full-btn" type="button" id="packSendBtn">1. Shoot &amp; Send My 4 Photos</button>

          <label class="pack-drop" for="packFile">
            <strong>2. Open Partner’s .booth Pack</strong>
            <span>Tap to choose the file your partner sent</span>
            <input id="packFile" type="file" accept=".booth,.json,application/json" hidden>
          </label>
        </div>
      </div>
    </div>

    <!-- BOOTH STAGE (4 PHOTOS) -->
    <div id="cBoothWrap" class="solo" hidden>
      <div class="booth" id="booth">
        <i class="cur l"></i>
        <i class="cur r"></i>

        <div class="booth-marquee">
          <span class="bulbs"><i></i><i></i><i></i></span>
          <b>COUPLE BOOTH</b>
          <span class="status-lamp" id="statusLamp" data-state="ready"><i></i><em id="lampText">READY</em></span>
        </div>

        <div class="room-bar" id="roomBar">
          <div class="rb-left">
            <i class="status-dot wait" id="rbDot"></i>
            <span id="rbText">Preparing room…</span>
          </div>
          <div class="rb-right">
            <button type="button" class="rb-btn" id="rbReconnect" hidden>Reconnect</button>
            <button type="button" class="rb-btn" id="rbCopy" hidden>Copy link</button>
            <button type="button" class="rb-btn" id="rbBack">Lobby</button>
          </div>
        </div>

        <!-- CAMERA STAGE -->
        <div id="stage">
          <div class="vf" id="cameraArea">
            <canvas id="pv" width="480" height="480" aria-label="Live couple booth camera preview"></canvas>
            <video id="v" playsinline muted hidden></video>
            <div class="vig"></div>

            <div class="ph" id="ph">
              <span id="phT">Camera’s off. Ready when you are!</span>
              <button class="btn" id="startBtn">Start camera</button>
            </div>

            <div class="dots" id="dots"></div>
            <div class="cd" id="cd" hidden></div>
            <div class="fl" id="fl"></div>
            <div class="tag" id="tag"></div>

            <div class="focus-ring" id="focusRing" hidden></div>
            <div class="tap-hint" id="tapHint">TAP TO FOCUS · TAP TO ADJUST LIGHTING</div>
            <div class="brightness-indicator" id="brightnessIndicator" hidden>LIGHTING ADJUSTED</div>
          </div>

          <div class="ctrl">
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
            <p class="hint" id="zoomHint">Camera zoom depends on your device.</p>

            <label>Camera lighting</label>
            <div class="brightness-panel">
              <div class="brightness-heading">
                <span>Dark</span>
                <strong id="brightnessValue">0</strong>
                <span>Bright</span>
              </div>
              <input id="brightness" type="range" min="-40" max="40" step="1" value="0" aria-label="Camera brightness">
              <div class="brightness-buttons">
                <button type="button" id="lightDown">−</button>
                <button type="button" id="lightReset">Reset lighting</button>
                <button type="button" id="lightUp">+</button>
              </div>
              <p class="hint" id="exposureHint">Tap the preview to focus and adjust lighting.</p>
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
            <p class="hint bg-status" id="bgStatus">Replace your room with a red studio, Christmas, or pastel backdrop.</p>

            <div class="row">
              <select id="filt" aria-label="Photo filter">
                ${Object.entries(FILTERS).map(([k, f]) => `<option value="${k}">${f.n}</option>`).join('')}
              </select>
              <button class="tog on" id="flashT">⚡ Flash: On</button>
            </div>

            <label>Countdown timer</label>
            <div class="seg" id="cdSeg">
              <button type="button" data-c="3" class="${S.countdown === 3 ? 'on' : ''}">3 s</button>
              <button type="button" data-c="5" class="${S.countdown === 5 ? 'on' : ''}">5 s</button>
              <button type="button" data-c="10" class="${S.countdown === 10 ? 'on' : ''}">10 s</button>
            </div>

            <button class="shutter" id="shutter" disabled>● START 4 PHOTOS</button>
            <p class="hint" id="cdHint">${S.countdown}s countdown before every shot — plenty of time to pose!</p>
          </div>
        </div>

        <!-- MY 4 SHOTS TRAY -->
        <div id="tray" class="couple-tray" hidden>
          <h2 id="trayTitle">Your 4 photos are ready!</h2>
          <p class="muted" id="traySub">You can retake any photo before finalizing your keepsake strip.</p>
          <div class="thumbs" id="myThumbs"></div>

          <div class="tray-actions" id="trayActions">
            <button class="btn" type="button" id="sendPackBtn" hidden>Send .booth Pack to Partner</button>
            <button class="btn ghost" type="button" id="exportBackupBtn">Export .booth Backup</button>
            <button class="btn ghost" type="button" id="retakeAllMyBtn">Retake all 4</button>
          </div>
        </div>

        <!-- COMBINED 8-PHOTO STRIP REVIEW -->
        <div class="review" id="review" hidden>
          <div class="rv-prev">
            <div class="strip-preview-label">YOUR COUPLE STRIP</div>
            <div class="dispenser">
              <div class="dispenser-slot"></div>
              <div class="dispenser-body">
                <canvas id="sc" title="Click to view full size"></canvas>
              </div>
            </div>
            <p class="hint">Tap the strip to inspect full size.</p>
          </div>

          <div class="rv-ctl">
            <label>Strip layout</label>
            <div class="seg layout-seg" id="layoutSeg">
              <button type="button" data-l="duo" class="on">Together (Side-by-Side)</button>
              <button type="button" data-l="grid">Double (2×4)</button>
              <button type="button" data-l="woven">Woven (1×8)</button>
            </div>

            <div class="two">
              <div>
                <label for="nameA">Left name (optional)</label>
                <input id="nameA" maxlength="20" placeholder="Leave blank for clean strip">
              </div>
              <div>
                <label for="nameB">Right name (optional)</label>
                <input id="nameB" maxlength="20" placeholder="Leave blank for clean strip">
              </div>
            </div>

            <label>Strip design collection</label>
            <p class="hint">Includes Christmas red &amp; green designs!</p>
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
              ${FRAMES.map(([k, n]) => `<button type="button" data-f="${k}">${n}</button>`).join('')}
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
            <input id="cap" maxlength="40" placeholder="e.g. Merry Christmas, my love">

            <div class="two checks-row">
              <label class="chk"><input type="checkbox" id="hearts"> Heart details</label>
              <label class="chk"><input type="checkbox" id="snow"> Snowflakes &amp; holly</label>
            </div>

            <div class="actions wrap">
              <button class="btn ghost" type="button" id="syncStyleBtn" hidden>Sync design with partner</button>
              <button class="btn ghost" type="button" id="again">Retake my photos</button>
              <button class="btn" type="button" id="save">Save to Memories</button>
              <button class="btn brass" type="button" id="dl">Download</button>
              ${canShare() ? '<button class="btn ghost" type="button" id="sh">Share</button>' : ''}
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>`;

  // =====================================
  // REFS & HELPERS
  // =====================================

  const q = s => $(s, root);
  const pv = q('#pv');
  const pctx = pv.getContext('2d', { willReadFrequently: true });
  const v = q('#v');
  const shutter = q('#shutter');
  const cd = q('#cd');
  const focusRing = q('#focusRing');

  function setLamp(state, text) {
    const lamp = q('#statusLamp');
    const txt = q('#lampText');
    if (lamp) lamp.dataset.state = state;
    if (txt) txt.textContent = text;
  }

  function refreshShutterLabel() {
    if (busy) return;
    shutter.textContent = (isLiveMode() && connected)
      ? '● SHOOT TOGETHER (4 PHOTOS)'
      : '● START 4 PHOTOS';
  }

  function makeDots() {
    q('#dots').innerHTML = Array.from({ length: count }, () => '<b></b>').join('');
  }
  makeDots();
  q('#filt').value = filter;

  function paintDots() {
    [...q('#dots').children].forEach((d, i) => d.classList.toggle('done', !!myShots[i]));
  }

  function showPh(msg, btn = true, label = 'Start camera') {
    q('#phT').textContent = msg;
    const b = q('#startBtn');
    b.hidden = !btn;
    b.textContent = label;
    q('#ph').hidden = false;
  }

  function stopCamera() {
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach(t => t.stop());
    stream = null;
    v.srcObject = null;
    ready = false;
    exposureSupported = false;
    focusSupported = false;
    shutter.disabled = true;
  }

  function freePartnerUrls() {
    partnerObjectUrls.forEach(URL.revokeObjectURL);
    partnerObjectUrls = [];
  }

  async function leaveChannel() {
    clearInterval(helloTimer);
    helloTimer = null;
    if (channel) {
      const ch = channel;
      channel = null;
      try { await ch.untrack(); } catch {}
      try {
        if (rtClientRef) await rtClientRef.removeChannel(ch);
        else await ch.unsubscribe();
      } catch {}
    }
    connected = false;
    partnerPeerId = '';
    partnerLiveReady = false;
    lastPartnerFrameAt = 0;
  }

  function getInviteUrl() {
    return `${location.origin}${location.pathname}?v=45#/couple?room=${roomCode}`;
  }

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg);
    } catch {
      const inp = document.createElement('input');
      inp.value = text;
      document.body.appendChild(inp);
      inp.select();
      try {
        document.execCommand('copy');
        toast(okMsg);
      } catch {
        toast('Copy failed — please copy manually.');
      }
      inp.remove();
    }
  }

  function bcast(event, payload = {}) {
    if (!channel) return;
    try {
      channel.send({
        type: 'broadcast',
        event,
        payload: { ...payload, from: clientId }
      });
    } catch {}
  }

  function updateStatusUI() {
    const dot = q('#rbDot');
    const txt = q('#rbText');
    const copyBtn = q('#rbCopy');
    const recBtn = q('#rbReconnect');
    const syncBtn = q('#syncStyleBtn');

    if (isLiveMode()) {
      copyBtn.hidden = !roomCode;
      recBtn.hidden = connected;
      if (connected) {
        dot.className = 'status-dot ok';
        txt.textContent = `Room ${roomCode} · ${partnerName || 'Partner'} · ${partnerProgress}`;
      } else {
        dot.className = 'status-dot wait';
        txt.textContent = `Room ${roomCode} · ${partnerProgress}`;
      }
      if (syncBtn) syncBtn.hidden = !connected;
      refreshShutterLabel();
    } else if (mode === 'pack-send') {
      copyBtn.hidden = true;
      recBtn.hidden = true;
      dot.className = 'status-dot pack';
      txt.textContent = 'Pack mode · Shoot 4 photos to send to your partner';
      if (syncBtn) syncBtn.hidden = true;
    } else if (mode === 'pack-finish') {
      copyBtn.hidden = true;
      recBtn.hidden = true;
      dot.className = 'status-dot ok';
      txt.textContent = `4 photos from ${partnerName || 'Partner'} loaded ♥`;
      if (syncBtn) syncBtn.hidden = true;
    }

    const hostStatus = q('#hostStatus');
    if (hostStatus && mode === 'live-host') {
      hostStatus.innerHTML = connected
        ? `<i class="status-dot ok"></i><span>Connected with ${esc(partnerName || 'Partner')} ♥</span>`
        : `<i class="status-dot wait"></i><span>${esc(partnerProgress)}</span>`;
    }

    const joinStatus = q('#joinStatus');
    if (joinStatus && mode === 'live-join') {
      joinStatus.hidden = false;
      joinStatus.innerHTML = connected
        ? `<i class="status-dot ok"></i><span>Connected with ${esc(partnerName || 'Partner')} ♥</span>`
        : `<i class="status-dot wait"></i><span>${esc(partnerProgress)}</span>`;
    }
  }

  // =====================================
  // SUPABASE REALTIME ROOM CONNECTION
  // =====================================

  async function downloadAndSetPartnerShot(index, storagePath) {
    if (!Number.isInteger(index) || index < 0 || index >= count || !storagePath) return;
    try {
      const secret = roomPin || getVaultPassphrase();
      const blob = await downloadEncryptedRoomShot(storagePath, secret);
      const url = URL.createObjectURL(blob);
      partnerObjectUrls.push(url);
      const img = await dataUrlToImage(url);
      if (dead) return;
      partnerImages[index] = img;
      partnerCount = partnerImages.filter(Boolean).length;
      partnerProgress = partnerCount === count
        ? '4 photos received ♥'
        : `Photo ${partnerCount} of ${count} received`;
      updateStatusUI();
      maybeShowCombinedReview();
    } catch (e) {
      console.warn('Could not download partner shot', index, e);
    }
  }

  function syncPresence() {
    if (!channel) return;
    const state = channel.presenceState() || {};
    let foundOther = false;

    for (const [key, metas] of Object.entries(state)) {
      if (key === clientId) continue;
      if (Array.isArray(metas) && metas.length > 0) {
        foundOther = true;
        partnerPeerId = key;
        const m = metas[metas.length - 1];
        if (m?.name) {
          partnerName = String(m.name).trim().slice(0, 20);
          if (q('#nameB')) q('#nameB').value = partnerName;
        }
        break;
      }
    }

    if (foundOther && !connected) {
      connected = true;
      clearInterval(helloTimer);
      helloTimer = null;
      partnerProgress = roomPin ? 'Verifying Room PIN…' : 'Live & connected! ♥';
      toast(`Connected with ${partnerName || 'your partner'}! ♥`);
      if (roomPin) {
        bcast('pin-auth', { proof: roomPinHash });
      }
      bcast('hello', { name: myName || 'Partner' });
      const existing = myShotPaths
        .map((path, index) => (path ? { index, path } : null))
        .filter(Boolean);
      if (existing.length) {
        bcast('shots-list', { name: myName || 'Partner', items: existing });
      }
      updateStatusUI();
      draw();
    } else if (!foundOther && connected) {
      connected = false;
      partnerPeerId = '';
      partnerLiveReady = false;
      lastPartnerFrameAt = 0;
      partnerProgress = 'Waiting for partner to join…';
      updateStatusUI();
    }
  }

  async function connectLiveRoom(code) {
    await leaveChannel();
    roomCode = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    roomPin = q('#roomPin')?.value?.trim() || '';
    pinVerified = !roomPin;
    roomPinHash = roomPin ? await sha256Hex(`booth-room:${roomCode}:${roomPin}`) : '';

    partnerProgress = 'Connecting to private room…';
    updateStatusUI();

    const { client, session } = await getRealtimeClient();
    rtClientRef = client;

    const chanName = `booth-ldr-${session.user.id.slice(0, 8)}-${roomCode}`;
    const ch = client.channel(chanName, {
      config: {
        broadcast: { self: false },
        presence: { key: clientId }
      }
    });
    channel = ch;

    ch.on('presence', { event: 'sync' }, syncPresence);
    ch.on('presence', { event: 'join' }, syncPresence);
    ch.on('presence', { event: 'leave' }, syncPresence);

    ch.on('broadcast', { event: 'pin-auth' }, ({ payload }) => {
      if (dead || !roomPin || !payload) return;
      if (payload.proof !== roomPinHash) {
        pinVerified = false;
        toast('Wrong Room PIN on partner’s device!');
        return;
      }
      pinVerified = true;
      partnerProgress = '🔒 Verified & connected! ♥';
      updateStatusUI();
    });

    ch.on('broadcast', { event: 'hello' }, ({ payload }) => {
      if (dead || !payload) return;
      if (payload.name) {
        partnerName = String(payload.name).trim().slice(0, 20);
        if (q('#nameB')) q('#nameB').value = partnerName;
      }
      if (!connected) {
        connected = true;
        clearInterval(helloTimer);
        helloTimer = null;
        toast(`Connected with ${partnerName || 'your partner'}! ♥`);
      }
      if (payload.needAck) {
        bcast('hello', { name: myName || 'Partner', needAck: false });
        const existing = myShotPaths
          .map((path, index) => (path ? { index, path } : null))
          .filter(Boolean);
        if (existing.length) {
          bcast('shots-list', { name: myName || 'Partner', items: existing });
        }
      }
      partnerProgress = partnerCount === count
        ? '4 photos ready ♥'
        : (Date.now() - lastPartnerFrameAt < 4000 ? 'Live camera connected ♥' : 'Live & connected! ♥');
      updateStatusUI();
      draw();
    });

    ch.on('broadcast', { event: 'frame' }, ({ payload }) => {
      if (dead || !pinVerified || !payload?.img) return;
      if (payload.name && !partnerName) {
        partnerName = String(payload.name).trim().slice(0, 20);
      }
      if (!connected) {
        connected = true;
        updateStatusUI();
      }
      lastPartnerFrameAt = Date.now();
      if (!partnerFrameBusy) {
        partnerFrameBusy = true;
        partnerLiveImg.src = payload.img;
      }
    });

    ch.on('broadcast', { event: 'sync-shoot' }, ({ payload }) => {
      if (dead || !pinVerified || !payload) return;
      if (ready && !busy) {
        const cdSec = Math.max(2, Math.min(15, Number(payload.countdown) || cfg.get().countdown));
        toast(`${partnerName || 'Your partner'} started the countdown! Pose together! ♥`);
        capture([0, 1, 2, 3], true, cdSec);
      } else if (!ready) {
        toast('Start your camera to shoot together! ♥');
      }
    });

    ch.on('broadcast', { event: 'sync-cancel' }, () => {
      if (dead || !busy) return;
      run++;
      toast('Countdown cancelled.');
    });

    ch.on('broadcast', { event: 'progress' }, ({ payload }) => {
      if (dead || !payload?.text) return;
      partnerProgress = String(payload.text);
      updateStatusUI();
    });

    ch.on('broadcast', { event: 'shot-ready' }, async ({ payload }) => {
      if (dead || !pinVerified || !payload) return;
      if (payload.name) {
        partnerName = String(payload.name).trim().slice(0, 20);
      }
      await downloadAndSetPartnerShot(Number(payload.index), payload.path);
    });

    ch.on('broadcast', { event: 'shots-list' }, async ({ payload }) => {
      if (dead || !pinVerified || !Array.isArray(payload?.items)) return;
      if (payload.name) {
        partnerName = String(payload.name).trim().slice(0, 20);
      }
      for (const it of payload.items) {
        if (!partnerImages[it.index] && it.path) {
          await downloadAndSetPartnerShot(Number(it.index), it.path);
        }
      }
    });

    ch.on('broadcast', { event: 'style' }, ({ payload }) => {
      if (dead || !pinVerified || !payload?.options) return;
      Object.assign(o, payload.options);
      syncReviewControls();
      draw();
      toast('Design synced with your partner ♥');
    });

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Room connection timed out. Check your internet and tap Reconnect.')), 12000);
      ch.subscribe(async (status) => {
        if (dead) {
          clearTimeout(timer);
          resolve();
          return;
        }
        if (status === 'SUBSCRIBED') {
          clearTimeout(timer);
          try {
            await ch.track({
              clientId,
              name: myName || 'Partner',
              ts: Date.now()
            });
          } catch {}
          partnerProgress = 'Waiting for partner to join…';
          updateStatusUI();
          syncPresence();
          bcast('hello', { name: myName || 'Partner', needAck: true });
          clearInterval(helloTimer);
          helloTimer = setInterval(() => {
            if (dead || connected || channel !== ch) {
              clearInterval(helloTimer);
              helloTimer = null;
              return;
            }
            syncPresence();
            bcast('hello', { name: myName || 'Partner', needAck: true });
          }, 2500);
          resolve();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          clearTimeout(timer);
          partnerProgress = 'Connection dropped — tap Reconnect';
          updateStatusUI();
          reject(new Error('Could not connect to private room. Tap Reconnect.'));
        }
      });
    });
  }

  async function createLiveRoom() {
    myName = q('#myName').value.trim();
    cfg.set({ partnerName: myName });

    const btn = q('#createRoomBtn');
    btn.disabled = true;
    btn.textContent = 'Creating private room…';

    try {
      mode = 'live-host';
      const code = makeRoomCode();
      q('#hostCode').textContent = code;
      await connectLiveRoom(code);
      if (dead) return;
      q('#hostBox').hidden = false;
      btn.hidden = true;
      toast(`Room ${code} ready! Send the link to your partner ♥`);
    } catch (e) {
      btn.disabled = false;
      btn.textContent = 'Create Private Room';
      toast(e?.message || 'Could not create room.');
    }
  }

  async function joinLiveRoom() {
    myName = q('#myName').value.trim();
    cfg.set({ partnerName: myName });

    const code = q('#joinCode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) {
      toast('Enter a valid 6-letter room code.');
      return;
    }

    const btn = q('#joinRoomBtn');
    const st = q('#joinStatus');
    btn.disabled = true;
    st.hidden = false;
    st.innerHTML = '<i class="status-dot wait"></i><span>Joining partner’s room…</span>';

    try {
      mode = 'live-join';
      await connectLiveRoom(code);
      if (dead) return;
      enterBoothStage();
    } catch (e) {
      btn.disabled = false;
      st.innerHTML = `<i class="status-dot wait"></i><span>${esc(e?.message || 'Could not join room.')}</span>`;
      toast(e?.message || 'Could not join room.');
    }
  }

  // =====================================
  // PACK EXPORT (ASYNC MODE)
  // =====================================

  async function shareOrDownloadPack() {
    const urls = myDataUrls.length === count
      ? myDataUrls
      : myShots.filter(Boolean).map(c => canvasToDataUrl(c, 960, 0.88));
    if (urls.length !== count) {
      toast('Finish all 4 photos first.');
      return;
    }
    const safeName = (myName || 'partner').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 16) || 'partner';
    const filename = `booth-couple-${safeName}-${today()}.booth`;
    const payload = { version: 1, name: (myName || 'Partner').trim(), date: today(), shots: urls };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });

    if (navigator.share) {
      try {
        const file = new File([blob], filename, { type: 'application/json' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'BOOTH Couple Pack',
            text: 'Open this in BOOTH Couple Booth to add your 4 photos! ♥'
          });
          return;
        }
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }

    download(blob, filename);
    toast('Downloaded .booth pack! Send it to your partner.');
  }

  // =====================================
  // LOBBY EVENTS
  // =====================================

  q('#myName').addEventListener('input', e => {
    myName = e.target.value;
    cfg.set({ partnerName: myName.trim() });
  });

  q('#liveTabs').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    [...q('#liveTabs').children].forEach(x => x.classList.toggle('on', x === b));
    q('#tabCreate').hidden = b.dataset.tab !== 'create';
    q('#tabJoin').hidden = b.dataset.tab !== 'join';
  };

  q('#createRoomBtn').onclick = createLiveRoom;
  q('#joinRoomBtn').onclick = joinLiveRoom;
  q('#copyLinkBtn').onclick = () => copyText(getInviteUrl(), 'Invite link copied! Send it to your partner.');
  q('#copyCodeBtn').onclick = () => copyText(roomCode, 'Room code copied!');
  q('#hostStartBtn').onclick = () => enterBoothStage();
  q('#rbCopy').onclick = () => copyText(getInviteUrl(), 'Invite link copied!');

  q('#rbReconnect').onclick = async () => {
    if (!roomCode) return;
    toast('Reconnecting…');
    try {
      await connectLiveRoom(roomCode);
      toast('Reconnected! ♥');
    } catch (e) {
      toast(e?.message || 'Reconnect failed.');
    }
  };

  q('#rbBack').onclick = async () => {
    stopCamera();
    await deleteRoomShots(myShotPaths);
    await leaveChannel();
    freePartnerUrls();
    q('#cBoothWrap').hidden = true;
    q('#cLobby').hidden = false;
    q('#booth').classList.remove('wide', 'booth-live');
    q('#cameraArea').classList.remove('split');
    const cBtn = q('#createRoomBtn');
    cBtn.hidden = false;
    cBtn.disabled = false;
    cBtn.textContent = 'Create Private Room';
    q('#hostBox').hidden = true;
    q('#joinRoomBtn').disabled = false;
    q('#joinStatus').hidden = true;
    mode = 'idle';
    myShots = Array(count).fill(null);
    myShotPaths = Array(count).fill('');
    myDataUrls = [];
    partnerImages = Array(count).fill(null);
    partnerCount = 0;
    hasDispensed = false;
    setLamp('ready', 'READY');
  };

  q('#packSendBtn').onclick = () => {
    myName = q('#myName').value.trim();
    cfg.set({ partnerName: myName });
    mode = 'pack-send';
    partnerImages = Array(count).fill(null);
    partnerCount = 0;
    enterBoothStage();
  };

  q('#packFile').onchange = async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      if (!json || !Array.isArray(json.shots) || json.shots.length !== count) {
        throw new Error('This file does not contain 4 valid couple booth photos.');
      }
      partnerImages = await Promise.all(json.shots.map(src => dataUrlToImage(src)));
      partnerCount = partnerImages.filter(Boolean).length;
      partnerName = String(json.name || 'Partner').trim().slice(0, 20);
      myName = q('#myName').value.trim();
      cfg.set({ partnerName: myName });
      mode = 'pack-finish';
      toast(`Loaded 4 photos from ${partnerName}! Now take yours ♥`);
      enterBoothStage();
    } catch (err) {
      toast(err.message || 'Could not open that .booth pack.');
    } finally {
      e.target.value = '';
    }
  };

  // =====================================
  // STAGE TRANSITIONS
  // =====================================

  function enterBoothStage() {
    q('#cLobby').hidden = true;
    q('#cBoothWrap').hidden = false;
    q('#stage').hidden = false;
    q('#tray').hidden = true;
    q('#review').hidden = true;
    q('#booth').classList.remove('wide');

    if (isLiveMode()) {
      q('#booth').classList.add('booth-live');
      q('#cameraArea').classList.add('split');
      pv.width = 640;
      pv.height = 380;
    } else {
      q('#booth').classList.remove('booth-live');
      q('#cameraArea').classList.remove('split');
      pv.width = 480;
      pv.height = 480;
    }

    paintDots();
    updateStatusUI();
    setLamp('ready', 'READY');
    startCamera();
  }

  function showTray() {
    stopCamera();
    q('#stage').hidden = true;
    q('#review').hidden = true;
    q('#tray').hidden = false;
    q('#booth').classList.remove('wide');
    setLamp('developing', 'WAITING');

    const thumbs = q('#myThumbs');
    thumbs.innerHTML = '';

    myShots.forEach((canvas, i) => {
      if (!canvas) return;
      const fig = document.createElement('figure');
      fig.className = 'photo-choice';
      const t = document.createElement('canvas');
      t.width = 200;
      t.height = 200;
      t.getContext('2d').drawImage(canvas, 0, 0, 200, 200);
      const cap = document.createElement('figcaption');
      cap.textContent = `Photo ${i + 1}`;
      const ret = document.createElement('button');
      ret.type = 'button';
      ret.className = 'retake-photo';
      ret.textContent = 'Retake';
      ret.onclick = () => retakeMy([i]);
      fig.append(t, cap, ret);
      thumbs.append(fig);
    });

    if (mode === 'pack-send') {
      q('#trayTitle').textContent = 'Your 4 photos are ready to send!';
      q('#traySub').textContent = 'Send this tiny .booth pack to your partner. When they open it and take their 4 photos, both sets combine into one strip.';
      q('#sendPackBtn').hidden = false;
      q('#exportBackupBtn').hidden = true;
    } else {
      q('#trayTitle').textContent = connected
        ? `Sent securely to ${partnerName || 'your partner'}!`
        : 'Your 4 photos are ready!';
      q('#traySub').textContent = connected
        ? 'Waiting for your partner to finish their 4 shots. Your combined strip prints automatically!'
        : 'Share the invite link so your partner can join — or export a .booth backup.';
      q('#sendPackBtn').hidden = true;
      q('#exportBackupBtn').hidden = false;
    }
  }

  function maybeShowCombinedReview() {
    if (
      myShots.every(Boolean) &&
      partnerImages.length === count &&
      partnerImages.every(Boolean)
    ) {
      showCombinedReview();
    }
  }

  function showCombinedReview() {
    stopCamera();
    q('#stage').hidden = true;
    q('#tray').hidden = true;
    q('#review').hidden = false;
    q('#booth').classList.add('wide');
    setLamp('ready', 'PRINTED');

    q('#nameA').value = myName || '';
    q('#nameB').value = partnerName || '';

    syncReviewControls();
    draw(true);

    if (!hasDispensed) {
      hasDispensed = true;
      printSound();
    }
  }

  // =====================================
  // CAMERA CONTROLS, BACKDROPS & PREVIEW
  // =====================================

  function applyBrightness(ctx, size) {
    if (!brightness || exposureSupported) return;
    ctx.save();
    if (brightness > 0) {
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = `rgba(255,255,255,${brightness / 150})`;
    } else {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgba(0,0,0,${Math.abs(brightness) / 100})`;
    }
    ctx.fillRect(0, 0, size, size);
    ctx.restore();
  }

  function updateBrightnessUI() {
    q('#brightness').value = brightness;
    q('#brightnessValue').textContent = brightness > 0 ? `+${brightness}` : String(brightness);
  }
  updateBrightnessUI();

  async function applyCameraExposure() {
    const track = stream?.getVideoTracks?.()[0];
    const req = ++exposureRequest;
    if (!track || typeof track.getCapabilities !== 'function') {
      exposureSupported = false;
      return;
    }
    try {
      const cap = track.getCapabilities().exposureCompensation;
      if (!cap || typeof track.applyConstraints !== 'function') {
        exposureSupported = false;
        return;
      }
      const norm = brightness / 40;
      const val = norm >= 0 ? norm * cap.max : Math.abs(norm) * cap.min;
      await track.applyConstraints({
        advanced: [{ exposureCompensation: Math.max(cap.min, Math.min(cap.max, val)) }]
      });
      if (req !== exposureRequest) return;
      exposureSupported = true;
      updateExposureHint();
    } catch {
      if (req === exposureRequest) {
        exposureSupported = false;
        updateExposureHint();
      }
    }
  }

  function updateExposureHint() {
    const h = q('#exposureHint');
    if (exposureSupported && focusSupported) {
      h.textContent = 'Autofocus and camera exposure supported.';
    } else if (focusSupported) {
      h.textContent = 'Autofocus supported. Software brightness active.';
    } else {
      h.textContent = 'Software brightness active. Tap preview or drag slider.';
    }
  }

  function setBrightness(val) {
    brightness = Math.max(-40, Math.min(40, Number(val) || 0));
    updateBrightnessUI();
    applyCameraExposure();
    if (ready) {
      q('#brightnessIndicator').hidden = false;
      clearTimeout(setBrightness.t);
      setBrightness.t = setTimeout(() => {
        if (!dead) q('#brightnessIndicator').hidden = true;
      }, 1100);
    }
  }

  q('#brightness').addEventListener('input', e => setBrightness(e.target.value));
  q('#lightDown').onclick = () => setBrightness(brightness - 5);
  q('#lightUp').onclick = () => setBrightness(brightness + 5);
  q('#lightReset').onclick = () => setBrightness(0);

  pv.addEventListener('pointerdown', async e => {
    if (!ready || busy) return;
    const rect = pv.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    focusRing.hidden = false;
    focusRing.style.left = `${x}px`;
    focusRing.style.top = `${y}px`;
    focusRing.style.animation = 'none';
    void focusRing.offsetWidth;
    focusRing.style.animation = 'boothFocus .65s ease-out forwards';
    clearTimeout(pv.ringT);
    pv.ringT = setTimeout(() => { if (!dead) focusRing.hidden = true; }, 700);

    const req = ++focusRequest;
    if (focusSupported && stream) {
      await tapToFocus(stream);
      if (req !== focusRequest || dead) return;
    }

    const normY = Math.max(0, Math.min(1, y / rect.height));
    const val = Math.round(40 - normY * 80);
    setBrightness(val);
    q('#tapHint').textContent = `FOCUS · LIGHTING ${val > 0 ? '+' : ''}${val}`;
    clearTimeout(pv.hintT);
    pv.hintT = setTimeout(() => {
      if (!dead) q('#tapHint').textContent = 'TAP TO FOCUS · TAP TO ADJUST LIGHTING';
    }, 1500);
  });

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      showPh('Camera access requires HTTPS or localhost.', false);
      return;
    }
    stopCamera();
    showPh('Opening your photobooth…', false);

    try {
      stream = await openCamera(facing);
      if (dead) { stopCamera(); return; }
      v.srcObject = stream;
      await v.play();
      if (dead) { stopCamera(); return; }

      q('#ph').hidden = true;
      ready = true;
      shutter.disabled = false;
      refreshShutterLabel();
      setLamp('ready', 'READY');

      if (backdrop !== 'none' && !isSegmenterReady()) {
        activateBackdrop(backdrop);
      }

      raf = requestAnimationFrame(loop);
      await applyCameraExposure();
      await detectCameraInfo();
    } catch (e) {
      stopCamera();
      showPh(ERR[e.name] || 'Could not open your camera.', true, 'Try again');
    }
  }

  async function detectCameraInfo() {
    try {
      // Keep 0.5x always enabled on BOTH front & back cameras!
      q('#zoomSeg [data-z="0.5"]').disabled = false;
      const res = getCameraResolution(stream);
      const track = stream?.getVideoTracks?.()[0];
      const caps = track?.getCapabilities?.() || {};
      focusSupported = Array.isArray(caps.focusMode) && caps.focusMode.length > 0;
      updateExposureHint();
      q('#zoomHint').textContent = res.width && res.height
        ? `0.5× works on front & back cameras. (${res.width} × ${res.height})`
        : '0.5× works on both front & back cameras.';
    } catch {}
  }

  async function openWideCamera() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const wide = devices.find(d => d.kind === 'videoinput' && /ultra.?wide|0\.5|wide.?angle/i.test(d.label));
    if (!wide) throw new Error('Ultra-wide lens not found');

    stopCamera();
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        deviceId: { exact: wide.deviceId },
        width: { ideal: 3840 },
        height: { ideal: 2160 },
        frameRate: { ideal: 30, max: 30 }
      }
    });
    v.srcObject = stream;
    await v.play();
    if (dead) { stopCamera(); return; }
    ready = true;
    shutter.disabled = false;
    q('#ph').hidden = true;
    await applyCameraExposure();
    await detectCameraInfo();
    raf = requestAnimationFrame(loop);
  }

  function drawCoverVideo(ctx, vid, dx, dy, dw, dh, { mirror = false, z = 1 } = {}) {
    const vw = vid.videoWidth;
    const vh = vid.videoHeight;
    if (!vw || !vh) return;

    const safeZ = Math.max(0.5, Math.min(z || 1, 4));

    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, dy, dw, dh);
    ctx.clip();

    if (safeZ < 1) {
      // Full-sensor wide 0.5x view with soft blurred ambient fill
      const cScale = Math.max(dw / vw, dh / vh);
      const csw = dw / cScale;
      const csh = dh / cScale;
      const csx = (vw - csw) / 2;
      const csy = (vh - csh) / 2;

      ctx.save();
      ctx.filter = 'blur(14px) brightness(0.75)';
      if (mirror) {
        ctx.translate(dx + dw, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(vid, csx, csy, csw, csh, -12, -12, dw + 24, dh + 24);
      } else {
        ctx.drawImage(vid, csx, csy, csw, csh, dx - 12, dy - 12, dw + 24, dh + 24);
      }
      ctx.filter = 'none';
      ctx.restore();

      const fitScale = Math.min(dw / vw, dh / vh);
      const fw = Math.round(vw * fitScale);
      const fh = Math.round(vh * fitScale);
      const fx = Math.round((dw - fw) / 2);
      const fy = Math.round((dh - fh) / 2);

      if (mirror) {
        ctx.translate(dx + dw, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(vid, 0, 0, vw, vh, fx, fy, fw, fh);
      } else {
        ctx.drawImage(vid, 0, 0, vw, vh, dx + fx, dy + fy, fw, fh);
      }
    } else {
      const scale = Math.max(dw / vw, dh / vh) * safeZ;
      const sw = dw / scale;
      const sh = dh / scale;
      const sx = (vw - sw) / 2;
      const sy = (vh - sh) / 2;

      if (mirror) {
        ctx.translate(dx + dw, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(vid, sx, sy, sw, sh, 0, 0, dw, dh);
      } else {
        ctx.drawImage(vid, sx, sy, sw, sh, dx, dy, dw, dh);
      }
    }
    ctx.restore();
  }

  function applyBrightnessRect(ctx, dx, dy, dw, dh) {
    if (!brightness || exposureSupported) return;
    ctx.save();
    if (brightness > 0) {
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = `rgba(255,255,255,${brightness / 150})`;
    } else {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgba(0,0,0,${Math.abs(brightness) / 100})`;
    }
    ctx.fillRect(dx, dy, dw, dh);
    ctx.restore();
  }

  function drawSplitPreview(now) {
    const w = 640;
    const h = 380;
    const half = 320;
    if (pv.width !== w || pv.height !== h) {
      pv.width = w;
      pv.height = h;
    }

    const renderZoom = (zoom === 0.5 && (hardwareWideLens || hardwareZoomApplied)) ? 1 : zoom;

    // Left half: YOU (with optional AI virtual booth backdrop)
    if (backdrop !== 'none' && isSegmenterReady()) {
      drawVideoWithBackdrop(pctx, v, 0, 0, half, h, {
        backdrop,
        mirror: facing === 'user',
        zoom: renderZoom
      });
    } else {
      drawCoverVideo(pctx, v, 0, 0, half, h, {
        mirror: facing === 'user',
        z: renderZoom
      });
    }
    if (filter !== 'none') {
      applyFilter(pctx, half, h, filter);
    }
    applyBrightnessRect(pctx, 0, 0, half, h);

    // Send live mirrored frame to partner over Supabase Realtime (~5.5 FPS, works on iOS Messenger!)
    if (connected && channel && pinVerified && now - lastFrameSent >= 180) {
      lastFrameSent = now;
      try {
        liveSendCtx.drawImage(pv, 0, 0, half, h, 0, 0, liveSendCanvas.width, liveSendCanvas.height);
        const frameUrl = liveSendCanvas.toDataURL('image/jpeg', 0.48);
        bcast('frame', { name: myName || 'Partner', img: frameUrl });
      } catch {}
    }

    // Right half: PARTNER LIVE (Cebu <-> Southern Leyte)
    const partnerFresh = partnerLiveReady && (Date.now() - lastPartnerFrameAt < 4500);
    // Subtle LIVE badge cleanly in top-right corner
    if (partnerFresh) {
      pctx.save();
      pctx.beginPath();
      pctx.rect(half, 0, half, h);
      pctx.clip();
      pctx.drawImage(partnerLiveImg, half, 0, half, h);
      pctx.restore();

      pctx.save();
      pctx.fillStyle = 'rgba(0,0,0,.64)';
      pctx.beginPath();
      pctx.roundRect(w - 72, 12, 60, 20, 10);
      pctx.fill();
      pctx.fillStyle = '#e63946';
      pctx.beginPath();
      pctx.arc(w - 58, 22, 3.5, 0, Math.PI * 2);
      pctx.fill();
      pctx.fillStyle = '#fff';
      pctx.font = 'bold 9.5px Georgia';
      pctx.textAlign = 'left';
      pctx.textBaseline = 'middle';
      pctx.fillText('LIVE', w - 50, 22.5);
      pctx.restore();
    } else {
      const bg = pctx.createLinearGradient(half, 0, w, h);
      bg.addColorStop(0, '#231812');
      bg.addColorStop(1, '#120c09');
      pctx.fillStyle = bg;
      pctx.fillRect(half, 0, half, h);

      pctx.save();
      pctx.fillStyle = 'rgba(217,164,65,.22)';
      pctx.beginPath();
      pctx.arc(half + half / 2, h / 2 - 22, 26, 0, Math.PI * 2);
      pctx.fill();
      pctx.fillStyle = '#D9A441';
      pctx.font = '22px Georgia';
      pctx.textAlign = 'center';
      pctx.textBaseline = 'middle';
      pctx.fillText('♥', half + half / 2, h / 2 - 20);

      pctx.fillStyle = '#F0E6D2';
      pctx.font = 'italic 15px Georgia';
      pctx.fillText(
        connected
          ? `Waiting for ${partnerName || 'partner'}’s camera…`
          : 'Waiting for partner to join…',
        half + half / 2,
        h / 2 + 24
      );
      pctx.fillStyle = '#9C8C74';
      pctx.font = '12px Georgia';
      pctx.fillText(
        connected ? 'They will appear here live' : 'Share the room link above',
        half + half / 2,
        h / 2 + 46
      );
      pctx.restore();
    }

    // Center brass divider + heart pill placed cleanly BELOW shot dots (y = 54)
    pctx.save();
    pctx.strokeStyle = 'rgba(217,164,65,.85)';
    pctx.lineWidth = 3;
    pctx.beginPath();
    pctx.moveTo(half, 0);
    pctx.lineTo(half, h);
    pctx.stroke();

    pctx.fillStyle = '#A6303A';
    pctx.beginPath();
    pctx.arc(half, 54, 13, 0, Math.PI * 2);
    pctx.fill();
    pctx.strokeStyle = '#D9A441';
    pctx.lineWidth = 2;
    pctx.stroke();
    pctx.fillStyle = '#FFF5E0';
    pctx.font = '13px Georgia';
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    pctx.fillText('♥', half, 55);
    pctx.restore();
  }

  function loop(t) {
    if (dead || !ready) return;
    raf = requestAnimationFrame(loop);
    if (t - last < 40 || !v.videoWidth) return;
    last = t;

    if (isLiveMode()) {
      drawSplitPreview(t);
      return;
    }

    if (pv.width !== 480 || pv.height !== 480) {
      pv.width = 480;
      pv.height = 480;
    }
    const renderZoom = (zoom === 0.5 && (hardwareWideLens || hardwareZoomApplied)) ? 1 : zoom;

    if (backdrop !== 'none' && isSegmenterReady()) {
      drawVideoWithBackdrop(pctx, v, 0, 0, 480, 480, {
        backdrop,
        mirror: facing === 'user',
        zoom: renderZoom
      });
    } else {
      drawSquare(pctx, v, 480, { mirror: facing === 'user', zoom: renderZoom });
    }
    applyFilter(pctx, 480, 480, filter);
    applyBrightness(pctx, 480);
  }

  function grab() {
    const avail = Math.min(v.videoWidth, v.videoHeight);
    const n = Math.max(1, Math.min(1600, avail));
    const c = document.createElement('canvas');
    c.width = n;
    c.height = n;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const renderZoom = (zoom === 0.5 && (hardwareWideLens || hardwareZoomApplied)) ? 1 : zoom;

    if (backdrop !== 'none' && isSegmenterReady()) {
      drawVideoWithBackdrop(ctx, v, 0, 0, n, n, {
        backdrop,
        mirror: facing === 'user',
        zoom: renderZoom,
        force: true
      });
    } else {
      drawSquare(ctx, v, n, { mirror: facing === 'user', zoom: renderZoom });
    }
    applyFilter(ctx, n, n, filter);
    applyBrightness(ctx, n);
    return c;
  }

  function fireFlash() {
    const f = q('#fl');
    f.classList.remove('go');
    void f.offsetWidth;
    f.classList.add('go');
  }

  async function uploadAndNotifyShot(index, canvas) {
    try {
      const blob = await canvasToBlob(canvas, 960, 0.90);
      const secret = roomPin || getVaultPassphrase();
      const { storagePath } = await uploadEncryptedRoomShot(
        roomCode,
        `${clientId}-${index}`,
        blob,
        secret
      );
      myShotPaths[index] = storagePath;
      bcast('shot-ready', { name: myName || 'Partner', index, path: storagePath });
    } catch (e) {
      console.warn('Encrypted shot upload error:', e);
      toast('Could not sync shot — check connection.');
    }
  }

  async function capture(indices, synced = false, countdownOverride = null) {
    if (busy || !ready) return;
    busy = true;
    const myRun = ++run;
    const ok = () => run === myRun && !dead;
    const cdSec = countdownOverride || cfg.get().countdown;

    if (indices.length === count) {
      myShots = Array(count).fill(null);
      myShotPaths = Array(count).fill('');
      myDataUrls = [];
      paintDots();
    }

    shutter.textContent = 'CANCEL';
    setLamp('shooting', 'SHOOTING');
    chimeSound();

    const uploadTasks = [];

    try {
      for (const i of indices) {
        if (!ok()) return;
        const prompt = POSE_PROMPTS[i % POSE_PROMPTS.length];
        q('#tag').textContent = `PHOTO ${i + 1} OF ${count} · ${prompt}`;
        bcast('progress', { text: `Taking photo ${i + 1} of ${count}…` });

        for (let n = cdSec; n > 0; n--) {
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
        if (flash) fireFlash();
        shutterSound();
        myShots[i] = grab();
        paintDots();

        if (isLiveMode()) {
          uploadTasks.push(uploadAndNotifyShot(i, myShots[i]));
        }

        await sleep(450);
        if (!ok()) return;
      }

      if (uploadTasks.length) {
        q('#tag').textContent = 'SYNCING ENCRYPTED PHOTOS…';
        await Promise.allSettled(uploadTasks);
      }

      myDataUrls = myShots.map(c => canvasToDataUrl(c, 960, 0.88));
      plan = [0, 1, 2, 3];

      if (isLiveMode()) {
        bcast('progress', { text: '4 photos finished! ♥' });
        const items = myShotPaths.map((path, index) => (path ? { index, path } : null)).filter(Boolean);
        bcast('shots-list', { name: myName || 'Partner', items });
      }

      if (
        myShots.every(Boolean) &&
        partnerImages.length === count &&
        partnerImages.every(Boolean)
      ) {
        showCombinedReview();
      } else {
        showTray();
      }
    } finally {
      if (!dead) {
        cd.hidden = true;
        q('#tag').textContent = '';
        refreshShutterLabel();
        if (ready) setLamp('ready', 'READY');
      }
      busy = false;
    }
  }

  function retakeMy(indices) {
    if (busy) return;
    plan = indices;
    q('#review').hidden = true;
    q('#tray').hidden = true;
    q('#stage').hidden = false;
    if (isLiveMode()) {
      q('#booth').classList.add('booth-live');
      q('#cameraArea').classList.add('split');
    }
    q('#booth').classList.remove('wide');
    startCamera().then(() => {
      if (ready && !dead) {
        shutter.textContent = `● RETAKE PHOTO ${indices.map(i => i + 1).join(', ')}`;
      }
    });
  }

  q('#startBtn').onclick = startCamera;
  shutter.onclick = () => {
    if (busy) {
      run++;
      if (isLiveMode() && connected) bcast('sync-cancel');
      return;
    }
    const cdSec = cfg.get().countdown;
    if (isLiveMode() && connected && plan.length === count) {
      bcast('sync-shoot', { countdown: cdSec });
      capture(plan, true, cdSec);
    } else {
      capture(plan, false, cdSec);
    }
  };

  q('#flip').onclick = () => {
    facing = facing === 'user' ? 'environment' : 'user';
    zoom = 1;
    hardwareWideLens = false;
    hardwareZoomApplied = false;
    updateZoomButtons();
    if (stream) startCamera();
  };

  function updateZoomButtons() {
    [...q('#zoomSeg').children].forEach(b => b.classList.toggle('on', Number(b.dataset.z) === zoom));
  }

  q('#zoomSeg').onclick = async e => {
    const b = e.target.closest('button');
    if (!b || b.disabled || busy) return;
    const z = Number(b.dataset.z);

    if (z === 0.5) {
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
      zoom = z;
      updateZoomButtons();
      await startCamera();
      return;
    }

    if (hardwareZoomApplied && stream) {
      await setCameraZoom(stream, 1).catch(() => {});
      hardwareZoomApplied = false;
    }

    zoom = z;
    updateZoomButtons();
    q('#zoomHint').textContent = `Camera zoom: ${z}×`;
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

  q('#filt').onchange = e => { filter = e.target.value; cfg.set({ filter }); };
  q('#flashT').onclick = e => {
    flash = !flash;
    e.target.classList.toggle('on', flash);
    e.target.textContent = `⚡ Flash: ${flash ? 'On' : 'Off'}`;
  };

  q('#sendPackBtn').onclick = shareOrDownloadPack;
  q('#exportBackupBtn').onclick = shareOrDownloadPack;
  q('#retakeAllMyBtn').onclick = () => retakeMy([0, 1, 2, 3]);

  // =====================================
  // COMBINED STRIP REVIEW & CUSTOMIZER
  // =====================================

  function getCombinedImgs() {
    return [...myShots, ...partnerImages];
  }

  function getStripOptions() {
    const a = (q('#nameA')?.value || '').trim();
    const b = (q('#nameB')?.value || '').trim();
    return {
      ...o,
      names: (a || b) ? [a, b] : []
    };
  }

  function syncReviewControls() {
    [...q('#layoutSeg').children].forEach(b => b.classList.toggle('on', b.dataset.l === o.layout));
    [...q('#sw').children].forEach(b => b.classList.toggle('on', b.dataset.t === o.theme));
    [...q('#frames').children].forEach(b => b.classList.toggle('on', b.dataset.f === o.frame));
    q('#font').value = o.font;
    q('#dfmt').value = o.dateFmt;
    q('#date').value = o.date;
    q('#cap').value = o.caption;
    q('#hearts').checked = o.hearts;
    q('#snow').checked = o.snow;
  }

  function draw(animate = false) {
    if (drawQ) return;
    drawQ = requestAnimationFrame(() => {
      drawQ = 0;
      if (dead) return;
      const imgs = getCombinedImgs();
      if (imgs.length !== 8 || imgs.some(x => !x)) return;
      const cv = q('#sc');
      renderStrip(cv, imgs, getStripOptions());
      if (animate) {
        cv.classList.remove('dispensing');
        void cv.offsetWidth;
        cv.classList.add('dispensing');
      }
    });
  }

  q('#sc').onclick = () => {
    const cv = q('#sc');
    if (cv.width < 10) return;
    const url = cv.toDataURL('image/jpeg', 0.92);
    const d = dialog(`<img class="big" alt="Couple photo strip" src="${url}"><div class="actions"><button class="btn ghost">Close</button></div>`);
    d.querySelector('button').onclick = () => d.close();
  };

  q('#layoutSeg').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    o.layout = b.dataset.l;
    syncReviewControls();
    draw(true);
  };

  q('#sw').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    o.theme = b.dataset.t;
    syncReviewControls();
    draw();
  };

  q('#frames').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    o.frame = b.dataset.f;
    syncReviewControls();
    draw();
  };

  ['#font', '#dfmt', '#date', '#cap'].forEach(id => {
    q(id).addEventListener('input', e => {
      const key = { '#font': 'font', '#dfmt': 'dateFmt', '#date': 'date', '#cap': 'caption' }[id];
      o[key] = e.target.value;
      draw();
    });
  });

  q('#hearts').addEventListener('input', e => { o.hearts = e.target.checked; draw(); });
  q('#snow').addEventListener('input', e => { o.snow = e.target.checked; draw(); });
  q('#nameA').addEventListener('input', e => { myName = e.target.value; cfg.set({ partnerName: myName.trim() }); draw(); });
  q('#nameB').addEventListener('input', e => { partnerName = e.target.value; draw(); });

  q('#syncStyleBtn').onclick = () => {
    if (connected && channel) {
      bcast('style', { options: { ...o } });
      toast('Synced design with your partner! ♥');
    } else {
      toast('Partner is not currently connected.');
    }
  };

  q('#again').onclick = () => retakeMy([0, 1, 2, 3]);

  const toBlob = () => new Promise((resolve, reject) => {
    const imgs = getCombinedImgs();
    if (imgs.length !== 8 || imgs.some(x => !x)) {
      reject(new Error('All 8 photos are needed to create the strip.'));
      return;
    }
    const cv = q('#sc');
    renderStrip(cv, imgs, getStripOptions());
    cv.toBlob(b => b ? resolve(b) : reject(new Error('Encoding failed')), 'image/jpeg', 0.96);
  });

  const fname = () => `booth-couple-${o.date || today()}.jpg`;

  q('#dl').onclick = async () => {
    try { download(await toBlob(), fname()); }
    catch (e) { toast(e.message || 'Could not download.'); }
  };

  if (q('#sh')) {
    q('#sh').onclick = async () => {
      try { await share(await toBlob(), fname(), 'Our BOOTH Couple Strip'); }
      catch (e) { toast(e.message || 'Could not share.'); }
    };
  }

  q('#save').onclick = async () => {
    const btn = q('#save');
    btn.disabled = true;
    try {
      const names = [
        (q('#nameA')?.value || myName || 'You').trim(),
        (q('#nameB')?.value || partnerName || 'Partner').trim()
      ];
      const res = await mem.add({
        id: crypto.randomUUID(),
        ts: Date.now(),
        kind: 'couple',
        names,
        caption: o.caption.trim(),
        date: o.date,
        blob: await toBlob()
      });
      toast(
        res?.cloud
          ? 'Encrypted & saved to Private Cloud Vault! 🔒♥'
          : 'Saved on this device! Unlock your Private Vault to back up.'
      );
      location.hash = '#/memories';
    } catch (e) {
      toast(e?.name === 'QuotaExceededError' ? 'Browser storage is full.' : (e?.message || 'Could not save.'));
      btn.disabled = false;
    }
  };

  const vis = () => {
    if (!document.hidden && isLiveMode() && channel) {
      try {
        channel.track({ clientId, name: myName || 'Partner', ts: Date.now() });
      } catch {}
      syncPresence();
    } else if (document.hidden && cfg.get().pauseHidden && stream && !busy) {
      stopCamera();
      showPh('Camera paused while you were away.');
    }
  };
  document.addEventListener('visibilitychange', vis);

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
    clearTimeout(setBrightness.t);
    clearTimeout(pv.ringT);
    clearTimeout(pv.hintT);
    stopCamera();
    deleteRoomShots(myShotPaths);
    leaveChannel();
    freePartnerUrls();
    document.removeEventListener('visibilitychange', vis);
  };
}
