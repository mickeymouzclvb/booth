import {$,cfg,toast,confirmDlg,dialog,download,mem,FILTERS,dataUrlToImage} from './core.js?v=49';
import {fmtDate,renderStrip,THEMES,FRAMES} from './strip.js?v=49';
import {
  isCloudConfigured,
  isSignedIn,
  getSession,
  getCloudConfig,
  setCloudConfig,
  signInWithPassword,
  signUpCouple,
  signOutAndLock,
  testCloudConnection,
  downloadUrl
} from './cloud.js?v=49';

let deferredInstallPrompt = null;

export function isStandaloneApp() {
  return Boolean(
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true
  );
}

export function isInAppBrowser() {
  return /FBAN|FBAV|Instagram|Messenger|Line/i.test(navigator.userAgent || '');
}

export function setDeferredInstallPrompt(ev) {
  deferredInstallPrompt = ev || null;
}

export function canNativeInstall() {
  return Boolean(deferredInstallPrompt);
}

export function openInstallAppModal() {
  const inApp = isInAppBrowser();
  const hasNative = Boolean(deferredInstallPrompt);
  const d = dialog(`
    <div class="install-modal">
      <div class="install-app-preview">
        <img src="icons/apple-touch-icon.png?v=49" alt="BOOTH app icon" width="72" height="72">
        <div>
          <p class="eyebrow" style="margin:0 0 2px">Home Screen App</p>
          <h3 style="margin:0">BOOTH</h3>
          <span class="muted">Opens full-screen like a real app</span>
        </div>
      </div>

      ${hasNative ? `
        <p class="muted" style="margin:12px 0">Install BOOTH right onto your Home Screen with the photobooth logo.</p>
        <div class="actions wrap">
          <button type="button" class="btn" id="inNativeBtn">Install BOOTH App</button>
          <button type="button" class="btn ghost" id="inCloseBtn">Close</button>
        </div>
      ` : inApp ? `
        <p class="edit-note" style="margin:12px 0">You’re currently inside an in-app browser (like Messenger). Open BOOTH in <strong>Safari</strong> first to add it to your Home Screen:</p>
        <ol class="install-steps">
          <li>Tap <strong>•••</strong> or the <strong>Compass / Share</strong> button at the bottom corner.</li>
          <li>Choose <strong>Open in Safari</strong> (or Copy Link and paste into Safari).</li>
          <li>In Safari, tap <strong>Share (↑)</strong> → <strong>Add to Home Screen</strong> → <strong>Add</strong>.</li>
        </ol>
        <div class="actions wrap">
          <button type="button" class="btn" id="inCloseBtn">Got it</button>
        </div>
      ` : `
        <p class="muted" style="margin:12px 0 8px">Add BOOTH to your iPhone Home Screen in 3 quick taps:</p>
        <ol class="install-steps">
          <li>Tap the <strong>Share</strong> button (square with arrow ↑) in Safari.</li>
          <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
          <li>Tap <strong>Add</strong> — BOOTH appears on your Home Screen with the photobooth logo and opens full-screen!</li>
        </ol>
        <div class="actions wrap">
          <button type="button" class="btn" id="inCloseBtn">Got it</button>
        </div>
      `}
    </div>
  `);

  const nativeBtn = $('#inNativeBtn', d);
  if (nativeBtn) {
    nativeBtn.onclick = async () => {
      if (!deferredInstallPrompt) {
        d.close();
        return;
      }
      try {
        await deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          deferredInstallPrompt = null;
          toast('BOOTH added to your Home Screen! ♥');
        }
      } catch {}
      d.close();
    };
  }
  $('#inCloseBtn', d).onclick = () => d.close();
  return d;
}

function installBannerHtml() {
  if (isStandaloneApp()) return '';
  try {
    if (sessionStorage.getItem('booth.installDismissed') === '1') return '';
  } catch {}
  return `
    <div class="install-banner" id="installBanner">
      <img src="icons/apple-touch-icon.png?v=49" alt="BOOTH icon" width="44" height="44">
      <div class="install-banner-text">
        <strong>Get the BOOTH App</strong>
        <span>Add to your Home Screen from Safari</span>
      </div>
      <button type="button" class="btn brass" id="ibOpen">Add App</button>
      <button type="button" class="ib-close" id="ibClose" aria-label="Dismiss">×</button>
    </div>
  `;
}

function wireInstallBanner(scope) {
  const banner = $('#installBanner', scope);
  if (!banner) return;
  $('#ibOpen', banner).onclick = () => openInstallAppModal();
  $('#ibClose', banner).onclick = () => {
    try { sessionStorage.setItem('booth.installDismissed', '1'); } catch {}
    banner.remove();
  };
}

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

async function openEditStripModal(m, onSaved) {
  const isCouple = m.kind === 'couple';
  const d = dialog(`<div class="loading" style="text-align:center;padding:36px 12px">Loading strip editor…</div>`);
  d.classList.add('edit-dlg');
  d.addEventListener('close', () => d.classList.remove('edit-dlg'), { once: true });

  let editData = null;
  try {
    editData = await mem.getEditData(m);
  } catch {}
  if (!d.open) return;

  if (editData?.shots?.length) {
    let imgs = [];
    try {
      imgs = await Promise.all(editData.shots.map(src => dataUrlToImage(src)));
    } catch {
      editData = null;
    }
    if (!d.open) return;

    if (editData && imgs.length) {
      const savedOpts = editData.options || {};
      const canCoupleLayout = imgs.length === 8;
      const opts = {
        theme: savedOpts.theme || (isCouple ? 'xmas' : 'cream'),
        frame: savedOpts.frame || (isCouple ? 'xmas' : 'classic'),
        layout: savedOpts.layout || (canCoupleLayout ? 'duo' : 'vertical'),
        font: savedOpts.font || 'typewriter',
        dateFmt: savedOpts.dateFmt || 'short',
        date: savedOpts.date ?? m.date ?? '',
        caption: savedOpts.caption ?? m.caption ?? '',
        names: Array.isArray(savedOpts.names) ? [...savedOpts.names] : (Array.isArray(m.names) ? [...m.names] : []),
        hearts: Boolean(savedOpts.hearts),
        snow: Boolean(savedOpts.snow)
      };

      d.innerHTML = `
        <div class="edit-head">
          <div>
            <p class="eyebrow" style="margin:0 0 2px">Edit Strip</p>
            <h3 style="margin:0">Change Theme, Frame &amp; Details</h3>
          </div>
          <button type="button" class="rb-btn" id="edTopClose" aria-label="Close">✕</button>
        </div>
        <div class="edit-grid">
          <div class="edit-prev">
            <canvas id="edCanvas" title="Live strip preview"></canvas>
            <p class="hint">Live preview — changes update instantly.</p>
          </div>
          <div class="edit-ctl">
            ${canCoupleLayout ? `
              <label>Strip layout</label>
              <div class="seg layout-seg" id="edLayout">
                <button type="button" data-l="duo">Together (Side-by-Side)</button>
                <button type="button" data-l="grid">Double (2×4)</button>
                <button type="button" data-l="woven">Woven (1×8)</button>
              </div>
              <div class="two">
                <div>
                  <label for="edNameA">Left name (optional)</label>
                  <input id="edNameA" maxlength="20" placeholder="Clean strip" value="${esc(opts.names[0] || '')}">
                </div>
                <div>
                  <label for="edNameB">Right name (optional)</label>
                  <input id="edNameB" maxlength="20" placeholder="Clean strip" value="${esc(opts.names[1] || '')}">
                </div>
              </div>
            ` : ''}

            <label>Strip theme</label>
            <div class="sw" id="edSw">
              ${THEMES.map(([k, n]) => `
                <button type="button" class="swatch s-${k}" data-t="${k}" title="${n}" aria-label="${n}" style="background:${THEME_COLORS[k] || '#ddd'}">
                  <span>${n}</span>
                </button>
              `).join('')}
            </div>

            <label>Photo frame</label>
            <div class="seg frame-options" id="edFrames">
              ${FRAMES.map(([k, n]) => `<button type="button" data-f="${k}">${n}</button>`).join('')}
            </div>

            <div class="two">
              <div>
                <label for="edFont">Font</label>
                <select id="edFont">
                  <option value="typewriter">Typewriter</option>
                  <option value="serif">Classic serif</option>
                  <option value="script">Script</option>
                  <option value="sans">Clean sans</option>
                </select>
              </div>
              <div>
                <label for="edDfmt">Date format</label>
                <select id="edDfmt">
                  <option value="short">Short</option>
                  <option value="long">Long</option>
                  <option value="dot">MM.DD.YY</option>
                </select>
              </div>
            </div>

            <label for="edDate">Date</label>
            <input type="date" id="edDate" value="${esc(opts.date)}">

            <label for="edCap">Caption</label>
            <input id="edCap" maxlength="40" placeholder="e.g. Merry Christmas, my love" value="${esc(opts.caption)}">

            <div class="two checks-row">
              <label class="chk"><input type="checkbox" id="edHearts"> Heart details</label>
              <label class="chk"><input type="checkbox" id="edSnow"> Snowflakes &amp; holly</label>
            </div>

            <div class="actions wrap">
              <button type="button" class="btn" id="edSave">Save Changes</button>
              <button type="button" class="btn ghost" id="edSaveCopy">Save as New Copy</button>
              <button type="button" class="btn brass" id="edDl">Download</button>
              <button type="button" class="btn ghost" id="edClose">Close</button>
            </div>
          </div>
        </div>
      `;

      const cv = $('#edCanvas', d);
      const syncUi = () => {
        if (canCoupleLayout) {
          [...$('#edLayout', d).children].forEach(b => b.classList.toggle('on', b.dataset.l === opts.layout));
        }
        [...$('#edSw', d).children].forEach(b => b.classList.toggle('on', b.dataset.t === opts.theme));
        [...$('#edFrames', d).children].forEach(b => b.classList.toggle('on', b.dataset.f === opts.frame));
        $('#edFont', d).value = opts.font;
        $('#edDfmt', d).value = opts.dateFmt;
        $('#edDate', d).value = opts.date;
        $('#edCap', d).value = opts.caption;
        $('#edHearts', d).checked = opts.hearts;
        $('#edSnow', d).checked = opts.snow;
      };
      const redraw = () => renderStrip(cv, imgs, opts);
      const renderBlob = () => new Promise((resolve, reject) => {
        redraw();
        cv.toBlob(b => b ? resolve(b) : reject(new Error('Encoding failed')), 'image/jpeg', 0.96);
      });

      syncUi();
      redraw();

      if (canCoupleLayout) {
        $('#edLayout', d).onclick = e => {
          const b = e.target.closest('button[data-l]');
          if (!b) return;
          opts.layout = b.dataset.l;
          syncUi();
          redraw();
        };
        const syncNames = () => {
          const a = $('#edNameA', d).value.trim();
          const b = $('#edNameB', d).value.trim();
          opts.names = (a || b) ? [a, b] : [];
          redraw();
        };
        $('#edNameA', d).addEventListener('input', syncNames);
        $('#edNameB', d).addEventListener('input', syncNames);
      }

      $('#edSw', d).onclick = e => {
        const b = e.target.closest('button[data-t]');
        if (!b) return;
        opts.theme = b.dataset.t;
        syncUi();
        redraw();
      };
      $('#edFrames', d).onclick = e => {
        const b = e.target.closest('button[data-f]');
        if (!b) return;
        opts.frame = b.dataset.f;
        syncUi();
        redraw();
      };
      $('#edFont', d).addEventListener('input', e => { opts.font = e.target.value; redraw(); });
      $('#edDfmt', d).addEventListener('input', e => { opts.dateFmt = e.target.value; redraw(); });
      $('#edDate', d).addEventListener('input', e => { opts.date = e.target.value; redraw(); });
      $('#edCap', d).addEventListener('input', e => { opts.caption = e.target.value; redraw(); });
      $('#edHearts', d).addEventListener('input', e => { opts.hearts = e.target.checked; redraw(); });
      $('#edSnow', d).addEventListener('input', e => { opts.snow = e.target.checked; redraw(); });

      const saveBtn = $('#edSave', d);
      const copyBtn = $('#edSaveCopy', d);
      const doSave = async (asCopy) => {
        saveBtn.disabled = true;
        copyBtn.disabled = true;
        const origLabel = asCopy ? copyBtn.textContent : saveBtn.textContent;
        (asCopy ? copyBtn : saveBtn).textContent = 'Saving…';
        try {
          const blob = await renderBlob();
          const payload = {
            id: asCopy ? crypto.randomUUID() : m.id,
            ts: asCopy ? Date.now() : (m.ts || Date.now()),
            kind: m.kind || (canCoupleLayout ? 'couple' : 'solo'),
            names: Array.isArray(opts.names) ? opts.names.filter(Boolean) : [],
            caption: String(opts.caption || '').trim(),
            date: String(opts.date || ''),
            blob,
            editData: {
              version: 1,
              options: { ...opts },
              shots: editData.shots
            }
          };
          await mem.add(payload);
          toast(asCopy ? 'Saved as new copy! ♥' : 'Strip updated! ♥');
          d.close();
          await onSaved?.();
        } catch (err) {
          toast(err?.message || 'Could not save changes.');
          saveBtn.disabled = false;
          copyBtn.disabled = false;
          (asCopy ? copyBtn : saveBtn).textContent = origLabel;
        }
      };

      saveBtn.onclick = () => doSave(false);
      copyBtn.onclick = () => doSave(true);
      $('#edDl', d).onclick = async () => {
        try {
          download(await renderBlob(), `booth-strip-${opts.date || m.ts}.jpg`);
        } catch {
          toast('Could not download strip.');
        }
      };
      $('#edClose', d).onclick = () => d.close();
      $('#edTopClose', d).onclick = () => d.close();
      return;
    }
  }

  // Legacy Metadata Mode (older pre-v4.8 strips without raw editData)
  const preview = imgSrc(m);
  const existingNames = Array.isArray(m.names) ? m.names : [];
  d.innerHTML = `
    <div class="edit-head">
      <div>
        <p class="eyebrow" style="margin:0 0 2px">Edit Memory</p>
        <h3 style="margin:0">Edit Strip Details</h3>
      </div>
      <button type="button" class="rb-btn" id="edTopClose" aria-label="Close">✕</button>
    </div>
    <div class="edit-grid">
      <div class="edit-prev">
        ${preview ? `<img alt="Saved photo strip" src="${preview}">` : '<div class="mcard-locked">🔒 Locked</div>'}
      </div>
      <div class="edit-ctl">
        <p class="edit-note">This strip was saved before v4.8, so you can edit its caption, date, and names here. Every new strip saved from v4.8 onward supports full theme, frame, and layout re-editing!</p>

        ${isCouple ? `
          <div class="two">
            <div>
              <label for="edNameA">Left name (optional)</label>
              <input id="edNameA" maxlength="20" placeholder="Leave blank" value="${esc(existingNames[0] || '')}">
            </div>
            <div>
              <label for="edNameB">Right name (optional)</label>
              <input id="edNameB" maxlength="20" placeholder="Leave blank" value="${esc(existingNames[1] || '')}">
            </div>
          </div>
        ` : ''}

        <label for="edCap">Caption</label>
        <input id="edCap" maxlength="40" placeholder="e.g. Merry Christmas, my love" value="${esc(m.caption || '')}">

        <label for="edDate">Date</label>
        <input type="date" id="edDate" value="${esc(m.date || '')}">

        <div class="actions wrap">
          <button type="button" class="btn" id="edSaveMeta">Save Details</button>
          <button type="button" class="btn ghost" id="edClose">Close</button>
        </div>
      </div>
    </div>
  `;

  $('#edSaveMeta', d).onclick = async () => {
    const btn = $('#edSaveMeta', d);
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      const names = isCouple
        ? [$('#edNameA', d).value.trim(), $('#edNameB', d).value.trim()].filter(Boolean)
        : [];
      await mem.updateMeta({
        id: m.id,
        caption: $('#edCap', d).value.trim(),
        date: $('#edDate', d).value,
        names
      });
      toast('Details updated! ♥');
      d.close();
      await onSaved?.();
    } catch (err) {
      toast(err?.message || 'Could not update details.');
      btn.disabled = false;
      btn.textContent = 'Save Details';
    }
  };
  $('#edClose', d).onclick = () => d.close();
  $('#edTopClose', d).onclick = () => d.close();
}

export function openVaultModal(onSuccess) {
  const d = dialog(`
    <form class="vault-form" id="vmForm" autocomplete="on">
      <p class="eyebrow" style="margin-bottom:4px">Private Encrypted Vault</p>
      <h3 style="margin-bottom:6px">Unlock Your Memories</h3>
      <p class="muted" style="margin:0 0 12px">Both of you sign in with the same couple email &amp; password. Photos are encrypted with AES-256-GCM before leaving your device.</p>

      <label for="vmEmail">Couple Email</label>
      <input id="vmEmail" type="email" required placeholder="us@example.com">

      <label for="vmPass">Password</label>
      <input id="vmPass" type="password" required minlength="6" placeholder="Strong password (6+ chars)">

      <label for="vmKey">Extra Encryption Passphrase (optional)</label>
      <input id="vmKey" type="password" placeholder="Leave blank to use your password">

      <label class="chk" style="margin-top:10px">
        <input id="vmRemember" type="checkbox">
        Keep unlocked on this personal device
      </label>

      <p class="cloud-status muted" id="vmStatus"></p>

      <div class="actions wrap">
        <button class="btn" type="submit" id="vmSignIn">Unlock / Sign In</button>
        <button class="btn ghost" type="button" id="vmSignUp">Create Account</button>
        <button class="btn ghost" type="button" id="vmCancel">Cancel</button>
      </div>
    </form>
  `);

  const status = $('#vmStatus', d);
  const run = async (fn) => {
    const email = $('#vmEmail', d).value.trim();
    const pass = $('#vmPass', d).value;
    const key = $('#vmKey', d).value;
    const rem = $('#vmRemember', d).checked;
    if (!email || !pass) {
      status.className = 'cloud-status err';
      status.textContent = 'Enter your email and password.';
      return;
    }
    status.className = 'cloud-status muted';
    status.textContent = 'Securing connection…';
    try {
      const res = await fn(email, pass, key, rem);
      if (res.needsConfirm) {
        status.className = 'cloud-status ok';
        status.textContent = 'Account created! Check your email to confirm once, then sign in.';
      } else {
        d.close();
        onSuccess?.();
      }
    } catch (e) {
      status.className = 'cloud-status err';
      status.textContent = e?.message || 'Authentication failed.';
    }
  };

  $('#vmForm', d).onsubmit = e => { e.preventDefault(); run(signInWithPassword); };
  $('#vmSignUp', d).onclick = () => run(signUpCouple);
  $('#vmCancel', d).onclick = () => d.close();
  return d;
}

export function privateGate(root, onUnlocked) {
  const isHttps = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  root.innerHTML = `
    <section class="page gate-wrap">
      <div class="card gate-card">
        <div class="gate-marquee" aria-hidden="true">
          <span class="bulbs"><i></i><i></i><i></i></span>
          <span class="gate-lock">🔒</span>
          <span class="bulbs"><i></i><i></i><i></i></span>
        </div>
        <p class="eyebrow">Private Access · Invite Only</p>
        <h1>Private BOOTH — For Us Only ♥</h1>
        <p class="muted" style="margin:0 0 14px">This photobooth and every saved memory are strictly locked for us. Sign in with our couple account to enter.</p>
        <div class="sec-badges" style="justify-content:center">
          <span class="sec-pill ${isHttps ? 'ok' : 'warn'}">${isHttps ? '🔒 HTTPS Encrypted' : '⚠ Use HTTPS'}</span>
          <span class="sec-pill ok">🛡 AES-256-GCM</span>
          <span class="sec-pill ok">🚫 Private Only</span>
        </div>
        <form class="vault-form" id="gForm" autocomplete="on" style="text-align:left">
          <label for="gEmail">Couple Email</label>
          <input id="gEmail" type="email" required placeholder="our-email@example.com">

          <label for="gPass">Password</label>
          <input id="gPass" type="password" required minlength="6" placeholder="Strong password (6+ chars)">

          <label for="gKey">Extra Encryption Passphrase (optional)</label>
          <input id="gKey" type="password" placeholder="Leave blank to use your password">

          <label class="chk" style="margin-top:10px">
            <input id="gRem" type="checkbox">
            Keep unlocked on this personal device
          </label>

          <p class="cloud-status muted" id="gStatus"></p>

          <button class="btn full-btn" type="submit" id="gSignIn" style="margin-top:10px">Unlock BOOTH ♥</button>
          <button class="btn ghost full-btn" type="button" id="gSignUp" style="margin-top:8px">First time? Create Couple Account</button>
        </form>
        ${!isStandaloneApp() ? `<button class="btn ghost full-btn" type="button" id="gInstall" style="margin-top:12px">📲 Add BOOTH to Home Screen</button>` : ''}
      </div>
    </section>
  `;

  $('#gInstall', root)?.addEventListener('click', () => openInstallAppModal());

  const status = $('#gStatus', root);
  const run = async (fn) => {
    const email = $('#gEmail', root).value.trim();
    const pass = $('#gPass', root).value;
    const key = $('#gKey', root).value;
    const rem = $('#gRem', root).checked;
    if (!email || !pass) {
      status.className = 'cloud-status err';
      status.textContent = 'Enter our couple email and password.';
      return;
    }
    status.className = 'cloud-status muted';
    status.textContent = 'Unlocking private booth…';
    try {
      const res = await fn(email, pass, key, rem);
      if (res.needsConfirm) {
        status.className = 'cloud-status ok';
        status.textContent = 'Account created! Check your email once to confirm, then click Unlock BOOTH.';
      } else {
        onUnlocked?.();
      }
    } catch (e) {
      status.className = 'cloud-status err';
      status.textContent = e?.message || 'Access denied. Check your email & password.';
    }
  };

  $('#gForm', root).onsubmit = e => { e.preventDefault(); run(signInWithPassword); };
  $('#gSignUp', root).onclick = () => run(signUpCouple);
}

const when=m=>fmtDate(m.date,'long')||new Date(m.ts).toLocaleDateString();
let urls=[];const track=b=>{const u=URL.createObjectURL(b);urls.push(u);return u};
const imgSrc=m=>m.imageUrl||(m.blob?track(m.blob):'');
const freeUrls=()=>{urls.forEach(URL.revokeObjectURL);urls=[]};

export async function home(root){
  root.innerHTML=`${installBannerHtml()}<section class="page hero"><div><p class="eyebrow">A vintage photobooth, anywhere · New Christmas strips</p>
  <h1>Some moments deserve to be kept forever.</h1><p class="lead">Whether we’re together or miles apart, every picture becomes a memory worth keeping.</p>
  <div class="cta"><a class="btn" href="#/solo">Start taking photos</a><a class="btn ghost" href="#/couple">Open Couple Booth ♥</a></div></div>
  <div class="hero-art" aria-hidden="true"><div class="marq"><i></i><i></i><i></i><i></i><i></i></div><div class="frames"><span>1</span><span>2</span><span>3</span><span>4</span></div><small>four shots · one strip</small></div></section>
  <section class="page"><div class="sec-head"><h2>Recent memories</h2><a href="#/memories">See all →</a></div><div id="recent" class="grid"></div></section>
  <section class="page"><div class="card ldr"><p class="eyebrow">Made for long distance</p><h2>Two cameras. Two places. One strip.</h2>
  <div class="steps"><div><b>1</b><p>Start a live room — see each other <strong>side-by-side live</strong> with a synced countdown, or send a <code>.booth</code> pack anytime.</p></div><div><b>2</b><p>Pose together in real time with realistic flash, shutter, and Christmas red &amp; green frames.</p></div><div><b>3</b><p>Save to your permanent <strong>Shared Cloud Memories</strong> so both of you see every strip anytime.</p></div></div>
  <a class="btn" href="#/couple">Open Couple Booth ♥</a></div></section>`;
  wireInstallBanner(root);
  let all=[];try{all=(await mem.all()).sort((a,b)=>b.ts-a.ts).slice(0,3)}catch{}
  const r=$('#recent',root);
  r.innerHTML=all.length?'':`<div class="empty"><h3>Nothing here yet</h3><p>Your saved strips will appear here.</p><a class="btn" href="#/solo">Take your first strip</a></div>`;
  all.forEach(m=>{const s=imgSrc(m);if(!s)return;const a=document.createElement('a');a.href='#/memories';a.className='mcard';a.innerHTML=`<img alt="Photo strip ${when(m)}"><figcaption>${m.caption?esc(m.caption):'Untitled'}<small>${when(m)}</small></figcaption>`;a.firstChild.src=s;r.append(a)});
  return freeUrls;
}
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

export async function memories(root){
  const cloudOn=isCloudConfigured();
  const signed=cloudOn&&isSignedIn();
  const barClass=signed?'on':(cloudOn?'locked':'');
  const barMsg=signed
    ?'🔒 Encrypted Cloud Vault active — AES-256-GCM protected & visible to both of you'
    :cloudOn
      ?'🔒 Cloud Vault locked — sign in to view & sync your encrypted memories.'
      :'Saved on this device only — configure your Supabase Vault in Settings.';
  root.innerHTML=`<section class="page"><div class="sec-head"><div><p class="eyebrow">Private album</p><h1 class="h1s">Our Memories</h1></div><span id="count" class="muted"></span></div>
  <div class="cloud-bar ${barClass}" id="cloudBar">
    <span>${barMsg}</span>
    <div class="cloud-actions">
      ${signed
        ?'<button type="button" class="rb-btn" id="syncBtn">Sync local</button><button type="button" class="rb-btn" id="refreshBtn">Refresh</button><button type="button" class="rb-btn" id="lockBtn">Lock</button>'
        :cloudOn
          ?'<button type="button" class="rb-btn" id="unlockBtn">Unlock / Sign In</button><a class="rb-btn" href="#/settings">Vault Settings</a>'
          :'<a class="rb-btn" href="#/settings">Setup Vault</a>'}
    </div>
  </div>
  <div class="seg mem-filter" id="memFilter"><button type="button" data-k="all" class="on">All</button><button type="button" data-k="solo">Solo</button><button type="button" data-k="couple">Couple ♥</button></div>
  <div class="filters"><input type="search" id="q" placeholder="Search captions" aria-label="Search captions"><label>From <input type="date" id="from"></label><label>To <input type="date" id="to"></label></div>
  <div id="list" class="grid"><div class="loading">Developing your memories…</div></div>
  <p class="muted note">${signed?'Cloud strips are end-to-end encrypted (AES-256-GCM) in a private bucket with zero public access.':'Only signed-in couple members can decrypt and view your private cloud strips.'}</p></section>`;
  let all=[],failed=false,kind='all';
  const list=$('#list',root);
  async function loadAll(){
    failed=false;
    try{all=(await mem.all()).sort((a,b)=>(b.ts||0)-(a.ts||0))}catch{failed=true}
    draw();
  }
  function draw(){
    freeUrls();const t=$('#q',root).value.toLowerCase(),f=$('#from',root).value,to=$('#to',root).value;
    const rows=all.filter(m=>{
      const mk=m.kind||'solo';
      const cap=(m.caption||'').toLowerCase();
      return (kind==='all'||mk===kind)&&(!t||cap.includes(t))&&(!f||m.date>=f)&&(!to||m.date<=to);
    });
    $('#count',root).textContent=`${rows.length} of ${all.length}`;list.innerHTML='';
    if(failed){list.innerHTML='<div class="empty"><h3>Couldn’t open storage</h3><p>Your browser blocked local storage (private mode?). Strips can still be downloaded from the booth.</p></div>';return}
    if(!all.length){list.innerHTML='<div class="empty"><h3>Your album is empty</h3><p>Take a strip and choose “Save to Memories”.</p><a class="btn" href="#/solo">Open the booth</a></div>';return}
    if(!rows.length){list.innerHTML='<div class="empty"><h3>No matches</h3><p>Try a different search, filter, or date range.</p></div>';return}
    rows.forEach(m=>{
      const fig=document.createElement('figure');fig.className='mcard';fig.dataset.id=m.id;
      const isCouple=(m.kind==='couple');
      const badges=[];
      if(isCouple)badges.push(`<span class="mcard-badge">Couple ♥${Array.isArray(m.names)&&m.names.filter(Boolean).length?` · ${esc(m.names.filter(Boolean).join(' & '))}`:''}</span>`);
      if(m.encrypted)badges.push('<span class="mcard-enc">🔒 Encrypted</span>');
      else if(m.source==='cloud')badges.push('<span class="mcard-cloud">☁ Shared</span>');
      const badgeHtml=badges.length?`<div class="mcard-badges">${badges.join('')}</div>`:'';
      const s=imgSrc(m);
      const mediaHtml=s?`<img alt="Photo strip ${when(m)}" src="${s}">`:'<div class="mcard-locked">🔒 Locked</div>';
      fig.innerHTML=`${mediaHtml}${badgeHtml}<figcaption>${m.caption?esc(m.caption):'Untitled'}<small>${when(m)}</small></figcaption><div class="acts"><button data-a="view"${s?'':' disabled'}>View</button><button data-a="edit"${m.locked?' disabled':''}>Edit</button><button data-a="dl"${s?'':' disabled'}>Download</button><button data-a="del" class="danger">Delete</button></div>`;
      list.append(fig);
    });
  }
  $('#unlockBtn',root)?.addEventListener('click',()=>openVaultModal(()=>{toast('Vault unlocked! ♥');memories(root)}));
  if(signed){
    $('#refreshBtn',root)?.addEventListener('click',async()=>{toast('Refreshing encrypted vault…');await loadAll()});
    $('#lockBtn',root)?.addEventListener('click',async()=>{
      if(await confirmDlg('Lock Private Vault?','Your session and encryption key will be cleared. Cloud strips stay encrypted & safe.','Lock Vault')){
        await signOutAndLock();toast('Vault locked.');memories(root);
      }
    });
    $('#syncBtn',root)?.addEventListener('click',async()=>{
      const b=$('#syncBtn',root);b.disabled=true;b.textContent='Encrypting…';
      try{
        const res=await mem.syncLocalToCloud();
        toast(res.uploaded?`Encrypted & uploaded ${res.uploaded} strip${res.uploaded===1?'':'s'}! 🔒`:'All local strips are already synced.');
        await loadAll();
      }catch(e){toast(e.message||'Sync failed.')}
      finally{b.disabled=false;b.textContent='Sync local'}
    });
  }
  $('#memFilter',root).onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    kind=b.dataset.k;
    [...$('#memFilter',root).children].forEach(x=>x.classList.toggle('on',x===b));
    draw();
  };
  ['#q','#from','#to'].forEach(s=>$(s,root).addEventListener('input',draw));
  list.onclick=async e=>{
    const b=e.target.closest('button[data-a]');if(!b)return;const m=all.find(x=>x.id===b.closest('.mcard').dataset.id);if(!m)return;
    const fname=`booth-strip-${m.date||m.ts}.jpg`;
    if(b.dataset.a==='dl'){if(m.blob)download(m.blob,fname);else if(m.imageUrl)await downloadUrl(m.imageUrl,fname)}
    if(b.dataset.a==='view'){const s=imgSrc(m);if(!s)return;const d=dialog(`<img class="big" alt="Photo strip" src="${s}"><div class="actions"><button class="btn ghost">Close</button></div>`);d.querySelector('button').onclick=()=>d.close()}
    if(b.dataset.a==='edit'){await openEditStripModal(m,async()=>{await loadAll()});return}
    const delMsg=m.source==='cloud'?'This removes the encrypted strip from your Private Cloud Vault for both of you. This can’t be undone.':'This strip will be removed from this browser. This can’t be undone.';
    if(b.dataset.a==='del'&&await confirmDlg('Delete this memory?',delMsg,'Delete')){
      try{await mem.del(m.id,m.storagePath||'');all=all.filter(x=>x!==m);draw();toast('Memory deleted.')}catch{toast('Couldn’t delete. Try again.')}}
  };
  await loadAll();return freeUrls;
}

export function about(root){
  root.innerHTML=`<section class="page narrow"><p class="eyebrow">About BOOTH</p><h1 class="h1s">A small booth for big memories</h1>
  <p class="lead">BOOTH is a vintage photobooth that lives in your browser: four shots, a countdown, a flash, and a strip you can keep.</p>
  <p>It began as a simple idea — the little ritual of squeezing into a booth, pulling faces, and waiting for the strip to drop. Photos on a phone are easy to take and easy to lose. A strip feels like something you made together.</p>
  <h2>The couple booth</h2><p>When two people are far apart, the ritual is the first thing to go. The couple booth is designed to bring it back: each person takes their own four photos, and BOOTH weaves them into one strip with both names and a shared date.</p>
  <h2>Your photos stay yours</h2><p>Solo photos are saved only in this browser, on this device. Nothing is uploaded unless you use the couple booth, and even then only to your private room.</p>
  <blockquote>Some moments deserve to be kept forever.</blockquote></section>`;
}

export function settings(root){
  const c=cfg.get();
  const cl=getCloudConfig();
  const sess=getSession();
  const signed=isSignedIn();
  const isHttps=location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1';
  root.innerHTML=`<section class="page narrow"><p class="eyebrow">Preferences</p><h1 class="h1s">Settings</h1>
  <div class="card set"><h2>Private Encrypted Cloud Vault</h2>
  <div class="sec-badges">
    <span class="sec-pill ${isHttps?'ok':'warn'}">${isHttps?'🔒 Connection: HTTPS / Local Safe':'⚠ Connection: Plain HTTP (use HTTPS)'}</span>
    <span class="sec-pill ok">🛡 Encryption: AES-256-GCM (E2E)</span>
    <span class="sec-pill ok">🚫 Public Access: Blocked (Private RLS)</span>
  </div>
  ${signed?`
    <p class="cloud-status ok" id="v-info">Unlocked as <strong>${esc(sess?.user?.email||'Couple Account')}</strong> — every strip is encrypted in your browser before uploading.</p>
    <div class="actions wrap">
      <button class="btn" type="button" id="cl-sync">Encrypt &amp; Sync Local Strips</button>
      <button class="btn ghost" type="button" id="cl-test">Verify Lockdown</button>
      <button class="btn ghost danger" type="button" id="cl-lock">🔒 Lock / Sign Out</button>
    </div>
  `:`
    <p class="muted" style="margin:10px 0 0">Sign in (or create one shared couple account) to unlock your encrypted permanent album across Cebu &amp; Southern Leyte.</p>
    <form class="vault-form" id="v-form" autocomplete="on">
      <label for="v-email">Couple Email</label>
      <input id="v-email" type="email" required placeholder="us@example.com">
      <label for="v-pass">Password</label>
      <input id="v-pass" type="password" required minlength="6" placeholder="Strong password (6+ chars)">
      <label for="v-key">Extra Encryption Passphrase (optional)</label>
      <input id="v-key" type="password" placeholder="Leave blank to use your password">
      <label class="chk" style="margin-top:8px"><input type="checkbox" id="v-rem"> Keep unlocked on this personal device</label>
      <p class="cloud-status muted" id="cl-status">${isCloudConfigured()?'Status: Vault locked — public access blocked.':'Status: Supabase not configured.'}</p>
      <div class="actions wrap">
        <button class="btn" type="submit" id="v-signin">Unlock / Sign In</button>
        <button class="btn ghost" type="button" id="v-signup">Create Couple Account</button>
        <button class="btn ghost" type="button" id="cl-test">Verify Lockdown</button>
      </div>
    </form>
  `}
  <details class="adv-details">
    <summary>Advanced Supabase settings</summary>
    <label for="cl-url">Supabase Project URL</label>
    <input id="cl-url" type="url" placeholder="https://your-project-id.supabase.co" value="${esc(cl.url)}">
    <label for="cl-key">Supabase Anon / Publishable Key</label>
    <input id="cl-key" type="password" placeholder="eyJ... or sb_publishable_..." value="${esc(cl.anonKey)}">
    <label for="cl-album">Shared Album Code</label>
    <input id="cl-album" maxlength="40" placeholder="our-booth" value="${esc(cl.albumCode)}">
    <div class="actions wrap">
      <button class="btn ghost" type="button" id="cl-save">Save Advanced Config</button>
    </div>
  </details></div>
  <div class="card set"><h2>Home Screen App (iPhone &amp; Android)</h2>
  <div class="install-card-row">
    <img src="icons/apple-touch-icon.png?v=49" alt="BOOTH app logo" width="56" height="56">
    <div>
      <strong>${isStandaloneApp()?'✓ Running as an installed Home Screen App!':'Install BOOTH with the photobooth logo'}</strong>
      <p class="muted" style="margin:2px 0 0">${isStandaloneApp()?'Enjoy BOOTH full-screen anytime right from your Home Screen.':'Add it in Safari on iPhone or Chrome on Android so it opens full-screen like an app.'}</p>
    </div>
  </div>
  ${isStandaloneApp()?'':'<button class="btn" type="button" id="s-install" style="margin-top:12px">📲 Add to Home Screen</button>'}</div>
  <div class="card set"><h2>Camera</h2><label>Default camera</label><div class="seg" id="s-face"><button data-v="user">Front</button><button data-v="environment">Rear</button></div>
  <label>Countdown</label><div class="seg" id="s-cd"><button data-v="3">3 s</button><button data-v="5">5 s</button><button data-v="10">10 s</button></div>
  <label for="s-f">Default filter</label><select id="s-f">${Object.entries(FILTERS).map(([k,f])=>`<option value="${k}">${f.n}</option>`).join('')}</select>
  <label class="chk"><input type="checkbox" id="s-snd"> Sound effects (countdown ticks and shutter)</label></div>
  <div class="card set"><h2>Privacy</h2><label class="chk"><input type="checkbox" id="s-pause"> Turn the camera off when I switch tabs or apps</label>
  <p class="muted">The camera is also switched off whenever you leave the booth or review your strip.</p></div>
  <div class="card set"><h2>Storage</h2><p id="s-info" class="muted">Checking…</p><button class="btn ghost danger" id="s-clear">Clear local data</button></div></section>`;
  $('#s-install',root)?.addEventListener('click',()=>openInstallAppModal());
  const seg=(id,key,num)=>{const e=$(id,root);const mark=()=>[...e.children].forEach(b=>b.classList.toggle('on',b.dataset.v==String(cfg.get()[key])));mark();e.onclick=ev=>{const b=ev.target.closest('button');if(!b)return;cfg.set({[key]:num?+b.dataset.v:b.dataset.v});mark();toast('Saved.')}};
  seg('#s-face','facing');seg('#s-cd','countdown',true);
  $('#s-f',root).value=c.filter;$('#s-f',root).onchange=e=>{cfg.set({filter:e.target.value});toast('Saved.')};
  $('#s-snd',root).checked=c.sound;$('#s-snd',root).onchange=e=>cfg.set({sound:e.target.checked});
  $('#s-pause',root).checked=c.pauseHidden;$('#s-pause',root).onchange=e=>cfg.set({pauseHidden:e.target.checked});

  const authRun=async(fn)=>{
    const status=$('#cl-status',root);
    const email=$('#v-email',root).value.trim();
    const pass=$('#v-pass',root).value;
    const key=$('#v-key',root).value;
    const rem=$('#v-rem',root).checked;
    if(!email||!pass){status.className='cloud-status err';status.textContent='Enter email and password.';return}
    status.className='cloud-status muted';status.textContent='Authenticating…';
    try{
      const res=await fn(email,pass,key,rem);
      if(res.needsConfirm){
        status.className='cloud-status ok';
        status.textContent='Account created! Check your email inbox once to confirm, then click Unlock / Sign In.';
      }else{
        toast('Private Vault unlocked! ♥');
        settings(root);
      }
    }catch(e){
      status.className='cloud-status err';
      status.textContent=e?.message||'Sign-in failed.';
    }
  };

  $('#v-form',root)?.addEventListener('submit',e=>{e.preventDefault();authRun(signInWithPassword)});
  $('#v-signup',root)?.addEventListener('click',()=>authRun(signUpCouple));
  $('#cl-lock',root)?.addEventListener('click',async()=>{
    await signOutAndLock();toast('Vault locked.');settings(root);
  });

  $('#cl-test',root)?.addEventListener('click',async()=>{
    const res=await testCloudConnection();
    if(res.ok){
      toast(res.locked?'Lockdown verified: public access blocked! 🔒':`Vault OK — ${res.count} encrypted strip(s).`);
      const st=$('#cl-status',root)||$('#v-info',root);
      if(st){st.className='cloud-status ok';st.textContent=res.locked?res.message:`Verified! ${res.count} encrypted strip${res.count===1?'':'s'} in your private vault.`}
    }else{
      toast(res.error||'Check failed.');
      const st=$('#cl-status',root)||$('#v-info',root);
      if(st){st.className='cloud-status err';st.textContent=res.error}
    }
  });

  $('#cl-save',root)?.addEventListener('click',()=>{
    setCloudConfig({
      url:$('#cl-url',root).value.trim(),
      anonKey:$('#cl-key',root).value.trim(),
      albumCode:$('#cl-album',root).value.trim()||'our-booth'
    });
    toast('Advanced settings saved.');
  });

  $('#cl-sync',root)?.addEventListener('click',async()=>{
    const btn=$('#cl-sync',root);btn.disabled=true;
    try{
      const res=await mem.syncLocalToCloud();
      toast(res.uploaded?`Encrypted & uploaded ${res.uploaded} strip${res.uploaded===1?'':'s'}! 🔒`:'Nothing new — all synced!');
      if(res.failed)toast(`${res.failed} strip(s) failed to upload.`);
    }catch(e){toast(e.message||'Could not sync.')}
    finally{btn.disabled=false}
  });

  async function info(){
    let n=0,txt='';try{n=(await mem.localAll()).length}catch{txt=' Local storage is unavailable in this browser mode.'}
    try{if(navigator.storage?.estimate){const e=await navigator.storage.estimate();txt=` Using ${(e.usage/1048576).toFixed(1)} MB of about ${Math.round(e.quota/1048576)} MB available.`+txt}}catch{}
    $('#s-info',root).textContent=`${n} local strip${n===1?'':'s'} on this device.${txt}${isCloudConfigured()?' (Encrypted Cloud Vault stays safe if cleared.)':''}`;
  }
  info();
  $('#s-clear',root).onclick=async()=>{
    if(!await confirmDlg('Clear all local data?','This deletes local strips and resets settings on this device. Encrypted Cloud Vault strips are NOT deleted.','Clear local'))return;
    try{await mem.clear();cfg.reset();toast('Local data cleared.');settings(root)}catch{toast('Couldn’t clear data. Try again.')}
  };
}
