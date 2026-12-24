// =============================================
// BOOTH PHOTOBOOTH - COUPLE.JS
// LDR Couple Booth: Live WebRTC Rooms + Async .booth Packs
// 4 photos each -> Combined 8-photo keepsake strip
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
  canvasToDataUrl,
  dataUrlToImage
} from './core.js';

import {
  renderStrip,
  THEMES,
  FRAMES
} from './strip.js';

import {
  BACKDROPS,
  ensureSegmenter,
  isSegmenterReady,
  drawVideoWithBackdrop
} from './backdrop.js';

import {
  getVaultPassphrase
} from './cloud.js';

import {
  encryptText,
  decryptText,
  sha256Hex
} from './crypto.js';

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
const PEER_PREFIX = 'booth-ldr-v1-';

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

function loadPeerJS() {
  if (window.Peer) return Promise.resolve(window.Peer);

  const urls = [
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'
  ];

  const tryLoad = (idx) => new Promise((resolve, reject) => {
    if (idx >= urls.length) {
      reject(new Error('Could not load live room service. Try the Send & Finish Pack mode instead.'));
      return;
    }

    const script = document.createElement('script');
    script.src = urls[idx];
    script.async = true;

    const timer = setTimeout(() => {
      script.remove();
      tryLoad(idx + 1).then(resolve, reject);
    }, 10000);

    script.onload = () => {
      clearTimeout(timer);
      if (window.Peer) resolve(window.Peer);
      else tryLoad(idx + 1).then(resolve, reject);
    };

    script.onerror = () => {
      clearTimeout(timer);
      script.remove();
      tryLoad(idx + 1).then(resolve, reject);
    };

    document.head.appendChild(script);
  });

  return tryLoad(0);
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
  const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';

  // Camera & capture state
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
  let filter = S.filter || 'none';
  let backdrop = S.backdrop || 'none';
  let flash = true;
  let brightness = 0;
  let exposureSupported = false;
  let focusSupported = false;
  let exposureRequest = 0;
  let focusRequest = 0;

  // Couple state
  const count = 4;
  let mode = 'idle'; // 'live-host' | 'live-join' | 'pack-send' | 'pack-finish'
  let myName = S.partnerName || '';
  let partnerName = '';
  let roomCode = '';
  let peer = null;
  let conn = null;
  let mediaCall = null;
  let pendingCall = null;
  let remoteStream = null;
  let outCanvas = null;
  let outCtx = null;
  let outStream = null;
  let connected = false;
  let roomSecret = getVaultPassphrase() || '';
  let peerAuthed = false;
  let authTimer = null;
  let partnerProgress = 'Waiting for partner…';

  let myShots = Array(count).fill(null); // Canvas elements
  let myDataUrls = []; // Compressed JPEG data URLs
  let partnerImages = Array(count).fill(null); // HTMLImageElement[]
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

  // =====================================
  // HTML TEMPLATE
  // =====================================

  root.innerHTML = `
  <section class="page couple-page">
    <!-- LOBBY VIEW -->
    <div id="cLobby" class="couple-lobby">
      <p class="eyebrow">Long-Distance Photobooth ♥</p>
      <h1 class="h1s">The Couple Booth</h1>
      <p class="lead">Four photos from you, four from your partner — combined into one keepsake strip, no matter how far apart you are.</p>

      ${isLocal ? `
        <div class="local-tip">
          <strong>Testing locally?</strong> You can test Live Rooms right now by opening the invite link in a second browser tab.
          To use Live Rooms across two phones, host this folder free over HTTPS (Netlify Drop, Vercel, or GitHub Pages) — or use <em>Send &amp; Finish Pack</em> anytime!
        </div>
      ` : ''}

      <div class="card name-card">
        <label for="myName">Your name (printed on the strip)</label>
        <input id="myName" maxlength="20" placeholder="e.g. Alex" value="${esc(myName)}">
        <label for="roomSecret">Room Secret / PIN (optional — blocks strangers &amp; encrypts photos)</label>
        <input id="roomSecret" type="password" maxlength="40" placeholder="${roomSecret ? 'Using your Vault passphrase automatically' : 'e.g. 1224 or a secret word'}">
      </div>

      <div class="mode-cards">
        <!-- MODE A: LIVE LDR ROOM -->
        <div class="card mode-card">
          <div class="mode-tag">Live Together</div>
          <h2>Private LDR Room</h2>
          <p class="muted">Create a room and share the link. Both of you shoot 4 photos online and your strips sync automatically.</p>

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
              <button class="btn full-btn" type="button" id="hostStartBtn">Start my 4 photos</button>
            </div>
          </div>

          <div id="tabJoin" ${invitedCode ? '' : 'hidden'}>
            <label for="joinCode">Partner’s 6-letter room code</label>
            <input id="joinCode" maxlength="6" placeholder="e.g. XMAS42" value="${esc(invitedCode)}" style="text-transform:uppercase;letter-spacing:3px;font-weight:700;text-align:center">
            <button class="btn full-btn" type="button" id="joinRoomBtn" style="margin-top:12px">Join Partner’s Room</button>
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
            <button type="button" class="rb-btn" id="rbCopy" hidden>Copy link</button>
            <button type="button" class="rb-btn" id="rbBack">Lobby</button>
          </div>
        </div>

        <!-- CAMERA STAGE -->
        <div id="stage">
          <div class="vf" id="cameraArea">
            <canvas id="pv" width="480" height="480" aria-label="Live couple booth camera preview"></canvas>
            <video id="v" playsinline muted hidden></video>
            <video id="rv" playsinline autoplay muted hidden></video>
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

            <button class="shutter" id="shutter" disabled>● START 4 PHOTOS</button>
            <p class="hint">${S.countdown}s countdown before each shot. Smile for your partner!</p>
          </div>
        </div>

        <!-- MY 4 SHOTS TRAY (Waiting for partner / Export Pack) -->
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
                <label for="nameA">Left / First name</label>
                <input id="nameA" maxlength="20" placeholder="You">
              </div>
              <div>
                <label for="nameB">Right / Second name</label>
                <input id="nameB" maxlength="20" placeholder="Partner">
              </div>
            </div>

            <label>Strip design collection</label>
            <p class="hint">Includes new Christmas red &amp; green designs!</p>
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
  const rv = q('#rv');
  const shutter = q('#shutter');
  const cd = q('#cd');
  const focusRing = q('#focusRing');

  const isLiveMode = () => mode === 'live-host' || mode === 'live-join';

  function refreshShutterLabel() {
    if (busy) return;
    shutter.textContent = (isLiveMode() && connected)
      ? '● SHOOT TOGETHER (4 PHOTOS)'
      : '● START 4 PHOTOS';
  }

  function setLamp(state, text) {
    const lamp = q('#statusLamp');
    const txt = q('#lampText');
    if (lamp) lamp.dataset.state = state;
    if (txt) txt.textContent = text;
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

  function destroyPeer() {
    clearTimeout(authTimer);
    authTimer = null;
    peerAuthed = false;
    try { mediaCall?.close(); } catch {}
    try { pendingCall?.close(); } catch {}
    try { conn?.close(); } catch {}
    try { peer?.destroy(); } catch {}
    mediaCall = null;
    pendingCall = null;
    remoteStream = null;
    if (rv) rv.srcObject = null;
    conn = null;
    peer = null;
    connected = false;
  }

  function bindMediaCall(call) {
    if (mediaCall && mediaCall !== call) {
      try { mediaCall.close(); } catch {}
    }
    mediaCall = call;

    call.on('stream', s => {
      if (dead) return;
      remoteStream = s;
      rv.srcObject = s;
      rv.play().catch(() => {});
      partnerProgress = partnerCount === count ? '4 photos received ♥' : 'Live camera connected ♥';
      updateStatusUI();
    });

    call.on('close', () => {
      if (dead) return;
      if (mediaCall === call) {
        mediaCall = null;
        remoteStream = null;
        rv.srcObject = null;
        updateStatusUI();
      }
    });

    call.on('error', () => {
      if (dead) return;
      if (mediaCall === call) {
        mediaCall = null;
        remoteStream = null;
        rv.srcObject = null;
      }
    });
  }

  function stopOutStream() {
    try { outStream?.getTracks().forEach(t => t.stop()); } catch {}
    outStream = null;
  }

  function ensureOutStream() {
    if (!outCanvas) {
      outCanvas = document.createElement('canvas');
      outCanvas.width = 480;
      outCanvas.height = 480;
      outCtx = outCanvas.getContext('2d');
    }
    if (!outStream && typeof outCanvas.captureStream === 'function') {
      outStream = outCanvas.captureStream(20);
    }
    return outStream;
  }

  function getOutgoingStream() {
    if (backdrop !== 'none' && isSegmenterReady()) {
      const s = ensureOutStream();
      if (s && s.getVideoTracks().length) return s;
    }
    return stream;
  }

  function syncOutgoingVideoTrack() {
    const pc = mediaCall?.peerConnection;
    if (!pc || typeof pc.getSenders !== 'function') return;
    const desired = getOutgoingStream()?.getVideoTracks?.()[0];
    if (!desired) return;
    const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
    if (sender && sender.track !== desired) {
      sender.replaceTrack(desired).catch(() => {});
    }
  }

  function startMediaCall() {
    if (!peer || !conn || !conn.peer || !stream || !isLiveMode()) return;
    try {
      const call = peer.call(conn.peer, getOutgoingStream());
      if (call) bindMediaCall(call);
    } catch {}
  }

  function answerPendingCall() {
    if (!pendingCall || !stream) return;
    const call = pendingCall;
    pendingCall = null;
    try {
      call.answer(getOutgoingStream());
      bindMediaCall(call);
    } catch {}
  }

  function getInviteUrl() {
    return `${location.origin}${location.pathname}#/couple?room=${roomCode}`;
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

  function sendMsg(msg) {
    if (conn && conn.open) {
      try {
        conn.send(msg);
        return true;
      } catch {}
    }
    return false;
  }

  function updateStatusUI() {
    const dot = q('#rbDot');
    const txt = q('#rbText');
    const copyBtn = q('#rbCopy');
    const syncBtn = q('#syncStyleBtn');

    if (mode === 'live-host' || mode === 'live-join') {
      copyBtn.hidden = !roomCode;
      const encTag = roomSecret ? '🔒 Encrypted · ' : '';
      if (connected) {
        dot.className = 'status-dot ok';
        txt.textContent = `${encTag}Room ${roomCode} · ${partnerName || 'Partner'} · ${partnerProgress}`;
      } else {
        dot.className = 'status-dot wait';
        txt.textContent = `${encTag}Room ${roomCode} · ${partnerProgress}`;
      }
      if (syncBtn) syncBtn.hidden = !connected;
      refreshShutterLabel();
    } else if (mode === 'pack-send') {
      copyBtn.hidden = true;
      dot.className = 'status-dot pack';
      txt.textContent = 'Pack mode · Shoot 4 photos to send to your partner';
      if (syncBtn) syncBtn.hidden = true;
    } else if (mode === 'pack-finish') {
      copyBtn.hidden = true;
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
  }

  function buildPackPayload() {
    return {
      version: 1,
      name: (myName || 'Partner').trim(),
      date: today(),
      shots: myDataUrls
    };
  }

  async function shareOrDownloadPack() {
    if (myDataUrls.length !== count) {
      toast('Finish all 4 photos first.');
      return;
    }
    const safeName = (myName || 'partner').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 16) || 'partner';
    const filename = `booth-couple-${safeName}-${today()}.booth`;
    const blob = new Blob([JSON.stringify(buildPackPayload())], { type: 'application/json' });

    if (navigator.share) {
      try {
        const file = new File([blob], filename, { type: 'application/json' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'BOOTH Couple Pack',
            text: `Open this in BOOTH Couple Booth to add your 4 photos! ♥`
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
  // PEERJS LIVE ROOM CONNECTION
  // =====================================

  async function encodeShotForWire(dataUrl) {
    if (!roomSecret) return dataUrl;
    return encryptText(dataUrl, roomSecret);
  }

  async function decodeShotFromWire(payload) {
    if (typeof payload !== 'string') throw new Error('Invalid photo payload');
    if (!payload.startsWith('enc:')) return payload;
    if (!roomSecret) throw new Error('Room Secret required to decrypt partner photo.');
    return decryptText(payload, roomSecret);
  }

  async function sendEncryptedShots(dataUrls) {
    const encoded = await Promise.all(dataUrls.map(u => encodeShotForWire(u)));
    sendMsg({ type: 'shots', name: myName || 'Partner', shots: encoded });
  }

  function bindConnection(c) {
    conn = c;
    peerAuthed = !roomSecret;

    c.on('open', async () => {
      if (dead) return;
      connected = true;
      partnerProgress = roomSecret ? 'Verifying secret PIN…' : (remoteStream ? 'Live camera connected ♥' : 'Connected!');
      updateStatusUI();

      if (roomSecret) {
        const proof = await sha256Hex(`booth-room:${roomCode}:${roomSecret}`);
        sendMsg({ type: 'auth', proof });
        clearTimeout(authTimer);
        authTimer = setTimeout(() => {
          if (!dead && !peerAuthed && conn === c) {
            toast('Blocked unauthorized room connection.');
            try { c.close(); } catch {}
          }
        }, 6000);
        return;
      }

      toast('Partner connected! ♥');
      sendMsg({ type: 'hello', name: myName || 'Partner' });

      if (stream) {
        answerPendingCall();
        if (!remoteStream) startMediaCall();
        sendMsg({ type: 'cam-ready' });
      }

      if (myDataUrls.length === count) {
        sendEncryptedShots(myDataUrls);
      }
    });

    c.on('data', async (data) => {
      if (dead || !data || typeof data !== 'object') return;

      if (data.type === 'auth' && roomSecret) {
        const expected = await sha256Hex(`booth-room:${roomCode}:${roomSecret}`);
        if (data.proof !== expected) {
          toast('Blocked connection with wrong Room Secret!');
          try { c.close(); } catch {}
          return;
        }
        clearTimeout(authTimer);
        peerAuthed = true;
        partnerProgress = '🔒 Verified & connected!';
        updateStatusUI();
        toast('Encrypted room verified! ♥');
        sendMsg({ type: 'hello', name: myName || 'Partner' });
        if (stream) {
          answerPendingCall();
          if (!remoteStream) startMediaCall();
          sendMsg({ type: 'cam-ready' });
        }
        if (myDataUrls.length === count) {
          sendEncryptedShots(myDataUrls);
        }
        return;
      }

      // Drop all unauthenticated messages when Room Secret is enabled
      if (!peerAuthed) return;

      if (data.type === 'hello') {
        partnerName = String(data.name || 'Partner').trim().slice(0, 20);
        if (q('#nameB')) q('#nameB').value = partnerName;
        partnerProgress = partnerCount === count
          ? '4 photos ready ♥'
          : (remoteStream ? 'Live camera connected ♥' : 'In the booth');
        updateStatusUI();
        draw();
      }

      if (data.type === 'cam-ready') {
        if (stream && !remoteStream) {
          startMediaCall();
        }
      }

      if (data.type === 'sync-shoot') {
        if (ready && !busy) {
          const cdSec = Math.max(2, Math.min(10, Number(data.countdown) || cfg.get().countdown));
          toast(`${partnerName || 'Your partner'} started the countdown! Pose together! ♥`);
          capture([0, 1, 2, 3], true, cdSec);
        } else if (!ready) {
          toast('Start your camera to shoot together! ♥');
        }
      }

      if (data.type === 'sync-cancel') {
        if (busy) {
          run++;
          toast('Countdown cancelled.');
        }
      }

      if (data.type === 'progress') {
        partnerProgress = String(data.text || 'Shooting…');
        updateStatusUI();
      }

      if (data.type === 'shot-single' && Number.isInteger(data.index) && data.index >= 0 && data.index < count && data.dataUrl) {
        try {
          const decUrl = await decodeShotFromWire(data.dataUrl);
          const img = await dataUrlToImage(decUrl);
          if (dead) return;
          partnerImages[data.index] = img;
          partnerCount = partnerImages.filter(Boolean).length;
          partnerProgress = partnerCount === count ? '4 photos received ♥' : `Photo ${partnerCount} of ${count} received`;
          updateStatusUI();
          maybeShowCombinedReview();
        } catch {}
      }

      if (data.type === 'shots' && Array.isArray(data.shots) && data.shots.length === count) {
        partnerName = String(data.name || partnerName || 'Partner').trim().slice(0, 20);
        partnerProgress = '4 photos received ♥';
        updateStatusUI();

        try {
          const decoded = await Promise.all(data.shots.map(src => decodeShotFromWire(src)));
          partnerImages = await Promise.all(decoded.map(src => dataUrlToImage(src)));
          partnerCount = partnerImages.filter(Boolean).length;
          if (dead) return;
          toast(`Received 4 photos from ${partnerName || 'Partner'}! ♥`);
          maybeShowCombinedReview();
        } catch {
          toast('Could not decrypt partner’s photos (check Room Secret).');
        }
      }

      if (data.type === 'style' && data.options) {
        Object.assign(o, data.options);
        syncReviewControls();
        draw();
        toast('Design synced with your partner ♥');
      }
    });

    c.on('close', () => {
      if (dead) return;
      connected = false;
      remoteStream = null;
      if (rv) rv.srcObject = null;
      partnerProgress = 'Disconnected';
      updateStatusUI();
      toast('Partner disconnected.');
    });

    c.on('error', () => {
      if (dead) return;
      connected = false;
      partnerProgress = 'Connection error';
      updateStatusUI();
    });
  }

  async function createLiveRoom() {
    myName = q('#myName').value.trim();
    roomSecret = q('#roomSecret').value.trim() || getVaultPassphrase() || '';
    cfg.set({ partnerName: myName });

    const btn = q('#createRoomBtn');
    btn.disabled = true;
    btn.textContent = 'Starting room…';

    try {
      const Peer = await loadPeerJS();
      if (dead) return;

      destroyPeer();
      roomCode = makeRoomCode();
      mode = 'live-host';
      partnerProgress = 'Connecting to room server…';

      peer = new Peer(PEER_PREFIX + roomCode, {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun.cloudflare.com:3478' }
          ]
        }
      });

      peer.on('open', () => {
        if (dead) return;
        q('#hostCode').textContent = roomCode;
        q('#hostBox').hidden = false;
        btn.hidden = true;
        partnerProgress = 'Waiting for partner to join…';
        updateStatusUI();
        toast(`Room ${roomCode} created!`);
      });

      peer.on('connection', (incoming) => {
        if (dead) return;
        bindConnection(incoming);
      });

      peer.on('call', (incomingCall) => {
        if (dead) return;
        if (stream) {
          try {
            incomingCall.answer(getOutgoingStream());
            bindMediaCall(incomingCall);
          } catch {}
        } else {
          pendingCall = incomingCall;
        }
      });

      peer.on('error', (err) => {
        if (dead) return;
        btn.disabled = false;
        btn.textContent = 'Create Private Room';
        btn.hidden = false;
        toast(`Room error: ${err?.type || 'offline'}. Try Send & Finish Pack.`);
      });
    } catch (e) {
      btn.disabled = false;
      btn.textContent = 'Create Private Room';
      toast(e.message || 'Could not start live room.');
    }
  }

  async function joinLiveRoom() {
    myName = q('#myName').value.trim();
    roomSecret = q('#roomSecret').value.trim() || getVaultPassphrase() || '';
    cfg.set({ partnerName: myName });

    const code = q('#joinCode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) {
      toast('Enter a valid 6-character room code.');
      return;
    }

    const btn = q('#joinRoomBtn');
    const st = q('#joinStatus');
    btn.disabled = true;
    st.hidden = false;
    st.innerHTML = '<i class="status-dot wait"></i><span>Connecting to partner…</span>';

    try {
      const Peer = await loadPeerJS();
      if (dead) return;

      destroyPeer();
      roomCode = code;
      mode = 'live-join';

      peer = new Peer(undefined, {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun.cloudflare.com:3478' }
          ]
        }
      });

      peer.on('open', () => {
        if (dead) return;
        const outgoing = peer.connect(PEER_PREFIX + roomCode, { reliable: true });
        bindConnection(outgoing);
        enterBoothStage();
      });

      peer.on('call', (incomingCall) => {
        if (dead) return;
        if (stream) {
          try {
            incomingCall.answer(getOutgoingStream());
            bindMediaCall(incomingCall);
          } catch {}
        } else {
          pendingCall = incomingCall;
        }
      });

      peer.on('error', (err) => {
        if (dead) return;
        btn.disabled = false;
        st.innerHTML = `<i class="status-dot wait"></i><span>Could not reach room ${esc(code)}. Check the code or use a .booth Pack.</span>`;
        toast(`Could not connect (${err?.type || 'error'}).`);
      });
    } catch (e) {
      btn.disabled = false;
      st.innerHTML = `<i class="status-dot wait"></i><span>${esc(e.message)}</span>`;
    }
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

  q('#rbBack').onclick = () => {
    stopCamera();
    stopOutStream();
    destroyPeer();
    q('#cBoothWrap').hidden = true;
    q('#cLobby').hidden = false;
    q('#booth').classList.remove('wide');
    const cBtn = q('#createRoomBtn');
    cBtn.hidden = false;
    cBtn.disabled = false;
    cBtn.textContent = 'Create Private Room';
    q('#hostBox').hidden = true;
    q('#joinRoomBtn').disabled = false;
    q('#joinStatus').hidden = true;
    mode = 'idle';
    myShots = Array(count).fill(null);
    myDataUrls = [];
    partnerImages = Array(count).fill(null);
    partnerCount = 0;
    hasDispensed = false;
    q('#booth').classList.remove('booth-live');
    q('#cameraArea').classList.remove('split');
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
        ? `Sent to ${partnerName || 'your partner'}!`
        : 'Your 4 photos are ready!';
      q('#traySub').textContent = connected
        ? 'Waiting for your partner to finish their 4 shots. As soon as they do, your strip prints automatically!'
        : 'Keep this tab open and share the invite link so your partner can join — or export a .booth backup.';
      q('#sendPackBtn').hidden = true;
      q('#exportBackupBtn').hidden = false;
    }
  }

  function maybeShowCombinedReview() {
    if (
      myDataUrls.length === count &&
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

    q('#nameA').value = myName || 'You';
    q('#nameB').value = partnerName || 'Partner';

    syncReviewControls();
    draw(true);

    if (!hasDispensed) {
      hasDispensed = true;
      printSound();
    }
  }

  // =====================================
  // CAMERA CONTROLS & BRIGHTNESS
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

      // Connect live WebRTC video as soon as our camera is ready
      if (isLiveMode()) {
        answerPendingCall();
        if (connected) {
          if (!remoteStream) startMediaCall();
          sendMsg({ type: 'cam-ready' });
        }
      }

      await applyCameraExposure();
      await detectCameraInfo();
    } catch (e) {
      stopCamera();
      showPh(ERR[e.name] || 'Could not open your camera.', true, 'Try again');
    }
  }

  async function detectCameraInfo() {
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      const wide = devs.some(d => d.kind === 'videoinput' && /ultra.?wide|0\.5|wide.?angle/i.test(d.label));
      q('#zoomSeg [data-z="0.5"]').disabled = !wide;
      const res = getCameraResolution(stream);
      const track = stream?.getVideoTracks?.()[0];
      const caps = track?.getCapabilities?.() || {};
      focusSupported = Array.isArray(caps.focusMode) && caps.focusMode.length > 0;
      updateExposureHint();
      q('#zoomHint').textContent = res.width && res.height
        ? `Camera resolution: ${res.width} × ${res.height}.`
        : 'Camera zoom depends on your device.';
    } catch {}
  }

  function drawCoverVideo(ctx, vid, dx, dy, dw, dh, { mirror = false, z = 1 } = {}) {
    const vw = vid.videoWidth;
    const vh = vid.videoHeight;
    if (!vw || !vh) return;

    const safeZ = Math.max(1, Math.min(z || 1, 4));
    const scale = Math.max(dw / vw, dh / vh) * safeZ;
    const sw = dw / scale;
    const sh = dh / scale;
    const sx = (vw - sw) / 2;
    const sy = (vh - sh) / 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, dy, dw, dh);
    ctx.clip();

    if (mirror) {
      ctx.translate(dx + dw, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(vid, sx, sy, sw, sh, 0, 0, dw, dh);
    } else {
      ctx.drawImage(vid, sx, sy, sw, sh, dx, dy, dw, dh);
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

  function drawSplitPreview() {
    const w = 640;
    const h = 380;
    const half = 320;
    if (pv.width !== w || pv.height !== h) {
      pv.width = w;
      pv.height = h;
    }

    // Left half: YOU (with optional AI virtual booth backdrop)
    if (backdrop !== 'none' && isSegmenterReady()) {
      drawVideoWithBackdrop(pctx, v, 0, 0, half, h, {
        backdrop,
        mirror: facing === 'user',
        zoom: zoom === 0.5 ? 1 : zoom
      });
      // Also push clean segmented frame to partner over WebRTC
      if (connected && outCtx) {
        drawVideoWithBackdrop(outCtx, v, 0, 0, 480, 480, {
          backdrop,
          mirror: false,
          zoom: zoom === 0.5 ? 1 : zoom
        });
      }
    } else {
      drawCoverVideo(pctx, v, 0, 0, half, h, {
        mirror: facing === 'user',
        z: zoom === 0.5 ? 1 : zoom
      });
    }
    if (filter !== 'none') {
      applyFilter(pctx, half, h, filter);
    }
    applyBrightnessRect(pctx, 0, 0, half, h);

    // Right half: PARTNER LIVE (Cebu <-> Southern Leyte)
    if (rv && rv.readyState >= 2 && rv.videoWidth > 0) {
      drawCoverVideo(pctx, rv, half, 0, half, h, { mirror: true, z: 1 });

      // Subtle LIVE badge in top-right
      pctx.save();
      pctx.fillStyle = 'rgba(0,0,0,.62)';
      pctx.beginPath();
      pctx.roundRect(w - 74, 12, 62, 22, 11);
      pctx.fill();
      pctx.fillStyle = '#e63946';
      pctx.beginPath();
      pctx.arc(w - 60, 23, 4, 0, Math.PI * 2);
      pctx.fill();
      pctx.fillStyle = '#fff';
      pctx.font = 'bold 10px Georgia';
      pctx.textAlign = 'left';
      pctx.textBaseline = 'middle';
      pctx.fillText('LIVE', w - 51, 23);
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
      pctx.arc(half + half / 2, h / 2 - 26, 28, 0, Math.PI * 2);
      pctx.fill();
      pctx.fillStyle = '#D9A441';
      pctx.font = '24px Georgia';
      pctx.textAlign = 'center';
      pctx.textBaseline = 'middle';
      pctx.fillText('♥', half + half / 2, h / 2 - 24);

      pctx.fillStyle = '#F0E6D2';
      pctx.font = 'italic 15px Georgia';
      pctx.fillText(
        connected
          ? `Waiting for ${partnerName || 'partner'}’s camera…`
          : 'Waiting for partner to join…',
        half + half / 2,
        h / 2 + 22
      );
      pctx.fillStyle = '#9C8C74';
      pctx.font = '12px Georgia';
      pctx.fillText(
        connected ? 'They will appear here live' : 'Share the room link above',
        half + half / 2,
        h / 2 + 44
      );
      pctx.restore();
    }

    // Center brass divider + heart pill
    pctx.save();
    pctx.strokeStyle = 'rgba(217,164,65,.85)';
    pctx.lineWidth = 3;
    pctx.beginPath();
    pctx.moveTo(half, 0);
    pctx.lineTo(half, h);
    pctx.stroke();

    pctx.fillStyle = '#A6303A';
    pctx.beginPath();
    pctx.arc(half, 26, 13, 0, Math.PI * 2);
    pctx.fill();
    pctx.strokeStyle = '#D9A441';
    pctx.lineWidth = 2;
    pctx.stroke();
    pctx.fillStyle = '#FFF5E0';
    pctx.font = '13px Georgia';
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    pctx.fillText('♥', half, 27);

    // Corner name pills
    const drawTag = (text, cx) => {
      pctx.font = 'bold 11px Georgia';
      const tw = Math.max(54, pctx.measureText(text).width + 20);
      pctx.fillStyle = 'rgba(0,0,0,.58)';
      pctx.beginPath();
      pctx.roundRect(cx - tw / 2, h - 54, tw, 22, 11);
      pctx.fill();
      pctx.fillStyle = '#F0E6D2';
      pctx.textAlign = 'center';
      pctx.textBaseline = 'middle';
      pctx.fillText(text, cx, h - 43);
    };

    drawTag(myName || 'You', half / 2);
    drawTag(partnerName || 'Partner', half + half / 2);
    pctx.restore();
  }

  function loop(t) {
    if (dead || !ready) return;
    raf = requestAnimationFrame(loop);
    if (t - last < 40 || !v.videoWidth) return;
    last = t;

    if (isLiveMode()) {
      drawSplitPreview();
      return;
    }

    if (pv.width !== 480 || pv.height !== 480) {
      pv.width = 480;
      pv.height = 480;
    }
    if (backdrop !== 'none' && isSegmenterReady()) {
      drawVideoWithBackdrop(pctx, v, 0, 0, 480, 480, {
        backdrop,
        mirror: facing === 'user',
        zoom: zoom === 0.5 ? 1 : zoom
      });
    } else {
      drawSquare(pctx, v, 480, { mirror: facing === 'user', zoom: zoom === 0.5 ? 1 : zoom });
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
    if (backdrop !== 'none' && isSegmenterReady()) {
      drawVideoWithBackdrop(ctx, v, 0, 0, n, n, {
        backdrop,
        mirror: facing === 'user',
        zoom: zoom === 0.5 ? 1 : zoom,
        force: true
      });
    } else {
      drawSquare(ctx, v, n, { mirror: facing === 'user', zoom: zoom === 0.5 ? 1 : zoom });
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

  async function capture(indices, synced = false, countdownOverride = null) {
    if (busy || !ready) return;
    busy = true;
    const myRun = ++run;
    const ok = () => run === myRun && !dead;
    const cdSec = countdownOverride || cfg.get().countdown;

    if (indices.length === count) {
      myShots = Array(count).fill(null);
      myDataUrls = [];
      paintDots();
    }

    shutter.textContent = 'CANCEL';
    setLamp('shooting', 'SHOOTING');
    chimeSound();

    try {
      for (const i of indices) {
        if (!ok()) return;
        const prompt = POSE_PROMPTS[i % POSE_PROMPTS.length];
        q('#tag').textContent = `PHOTO ${i + 1} OF ${count} · ${prompt}`;
        sendMsg({ type: 'progress', text: `Taking photo ${i + 1} of ${count}…` });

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

        // Stream encrypted full-HD single shot immediately in live mode
        if (isLiveMode() && connected && peerAuthed) {
          const singleUrl = canvasToDataUrl(myShots[i], 960, 0.90);
          const wireUrl = await encodeShotForWire(singleUrl);
          sendMsg({ type: 'shot-single', index: i, dataUrl: wireUrl });
        }

        await sleep(450);
        if (!ok()) return;
      }

      myDataUrls = myShots.map(c => canvasToDataUrl(c, 960, 0.90));
      plan = [0, 1, 2, 3];

      if (isLiveMode() && peerAuthed) {
        sendMsg({ type: 'progress', text: '4 photos finished! ♥' });
        await sendEncryptedShots(myDataUrls);
      }

      if (
        myDataUrls.length === count &&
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
      if (isLiveMode() && connected) {
        sendMsg({ type: 'sync-cancel' });
      }
      return;
    }
    const cdSec = cfg.get().countdown;
    if (isLiveMode() && connected && plan.length === count) {
      sendMsg({ type: 'sync-shoot', countdown: cdSec });
      capture(plan, true, cdSec);
    } else {
      capture(plan, false, cdSec);
    }
  };
  q('#flip').onclick = () => {
    facing = facing === 'user' ? 'environment' : 'user';
    zoom = 1;
    updateZoomButtons();
    if (stream) startCamera();
  };

  function updateZoomButtons() {
    [...q('#zoomSeg').children].forEach(b => b.classList.toggle('on', Number(b.dataset.z) === zoom));
  }

  q('#zoomSeg').onclick = e => {
    const b = e.target.closest('button');
    if (!b || b.disabled || busy) return;
    const z = Number(b.dataset.z);
    if (z === 0.5 && facing !== 'environment') {
      toast('0.5× is available only on the rear camera.');
      return;
    }
    zoom = z;
    updateZoomButtons();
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
      syncOutgoingVideoTrack();
      return;
    }

    if (isSegmenterReady()) {
      st.textContent = 'Studio backdrop active!';
      ensureOutStream();
      syncOutgoingVideoTrack();
      return;
    }

    st.textContent = 'Loading studio backdrop AI (first time only)…';
    try {
      await ensureSegmenter();
      if (dead) return;
      if (backdrop === 'none') {
        st.textContent = 'Showing your real camera room.';
      } else {
        st.textContent = 'Studio backdrop active!';
        ensureOutStream();
      }
      syncOutgoingVideoTrack();
    } catch {
      if (dead) return;
      backdrop = 'none';
      cfg.set({ backdrop: 'none' });
      [...q('#bgPicker').children].forEach(b => {
        b.classList.toggle('on', b.dataset.bg === 'none');
      });
      st.textContent = 'Backdrop AI could not load. Check your internet connection.';
      toast('Could not load backdrop AI right now.');
      syncOutgoingVideoTrack();
    }
  }

  q('#bgPicker').onclick = e => {
    const b = e.target.closest('button[data-bg]');
    if (!b) return;
    activateBackdrop(b.dataset.bg);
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
    return {
      ...o,
      names: [
        (q('#nameA')?.value || myName || 'You').trim(),
        (q('#nameB')?.value || partnerName || 'Partner').trim()
      ]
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
    if (sendMsg({ type: 'style', options: { ...o } })) {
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
    if (document.hidden && cfg.get().pauseHidden && stream && !busy) {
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
    stopOutStream();
    destroyPeer();
    document.removeEventListener('visibilitychange', vis);
  };
}
