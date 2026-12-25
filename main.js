
import { $, sleep, confirmDlg, toast } from './core.js?v=49';
import { solo } from './solo.js?v=49';
import { couple } from './couple.js?v=49';
import {
  home,
  memories,
  about,
  settings,
  openVaultModal,
  privateGate,
  isStandaloneApp,
  setDeferredInstallPrompt,
  openInstallAppModal
} from './pages.js?v=49';
import {
  isCloudConfigured,
  isSignedIn,
  signOutAndLock
} from './cloud.js?v=49';

// ========================================
// BOOTH ROUTES
// ========================================

const routes = {
  '/': [home, 'Home'],
  '/solo': [solo, 'Solo Booth'],
  '/couple': [couple, 'Couple Booth'],
  '/memories': [memories, 'Our Memories'],
  '/about': [about, 'About'],
  '/settings': [settings, 'Settings']
};

// ========================================
// APPLICATION ELEMENTS
// ========================================

const app = $('#app');
const nav = $('#nav');
const burger = $('#burger');
const vaultBtn = $('#vaultBtn');
const installBtn = $('#installBtn');

function updateInstallBtn() {
  if (!installBtn) return;
  installBtn.hidden = isStandaloneApp();
}

if (installBtn) {
  installBtn.addEventListener('click', () => {
    nav.classList.remove('open');
    burger.setAttribute('aria-expanded', 'false');
    openInstallAppModal();
  });
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  setDeferredInstallPrompt(e);
  updateInstallBtn();
});

window.addEventListener('appinstalled', () => {
  setDeferredInstallPrompt(null);
  updateInstallBtn();
  toast('BOOTH added to your Home Screen! ♥');
});

if (
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
) {
  navigator.serviceWorker.register('./sw.js?v=49').catch(() => {});
}

updateInstallBtn();

function updateVaultBtn() {
  if (!vaultBtn) return;
  if (!isCloudConfigured()) {
    vaultBtn.hidden = true;
    return;
  }
  vaultBtn.hidden = false;
  if (isSignedIn()) {
    vaultBtn.textContent = '🔒 Lock';
    vaultBtn.classList.add('unlocked');
    vaultBtn.title = 'Lock Private Vault & sign out';
  } else {
    vaultBtn.textContent = 'Sign In';
    vaultBtn.classList.remove('unlocked');
    vaultBtn.title = 'Unlock Private Encrypted Vault';
  }
}

if (vaultBtn) {
  vaultBtn.addEventListener('click', async () => {
    nav.classList.remove('open');
    burger.setAttribute('aria-expanded', 'false');
    if (isSignedIn()) {
      if (await confirmDlg('Lock Private Vault?', 'This signs out and clears your encryption key from this session. Your encrypted cloud strips stay safe.', 'Lock Vault')) {
        await signOutAndLock();
        toast('Vault locked.');
        go();
      }
    } else {
      openVaultModal(() => {
        toast('Private Vault unlocked! ♥');
        go();
      });
    }
  });
}

window.addEventListener('booth-vault-change', updateVaultBtn);

let cleanup = null;
let token = 0;
let currentPath = null;

// ========================================
// PAGE NAVIGATION
// ========================================

async function go() {
  const myToken = ++token;

  const path =
    location.hash.slice(1).split('?')[0] || '/';

  const [page, title] = routes[path] || routes['/'];

  // Close mobile navigation
  nav.classList.remove('open');
  burger.setAttribute('aria-expanded', 'false');

  // Page transition
  app.classList.add('out');

  await sleep(140);

  // Prevent outdated navigation
  if (myToken !== token) return;

  // Clean up previous page
  try {
    if (typeof cleanup === 'function') {
      cleanup();
    }
  } catch (error) {
    console.error('BOOTH cleanup error:', error);
  }

  cleanup = null;
  currentPath = path;

  // Clear previous content
  app.innerHTML = '';

  // Full-site exclusive couple gate: block ALL routes when locked
  if (isCloudConfigured() && !isSignedIn()) {
    document.body.classList.add('locked');
    document.title = 'Private Access — BOOTH';
    updateVaultBtn();
    privateGate(app, () => {
      toast('Welcome back! ♥');
      go();
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
    app.classList.remove('out');
    return;
  }

  document.body.classList.remove('locked');

  // Update browser title
  document.title = `${title} — BOOTH`;

  // Update active navigation link
  updateVaultBtn();
  const activePath = routes[path] ? path : '/';
  document.querySelectorAll('#nav a').forEach(link => {
    link.classList.toggle('on', link.dataset.r === activePath);
  });

  // Render selected page
  try {
    const pageCleanup = await page(app);

    // Check if another route was opened
    if (myToken !== token) {
      if (typeof pageCleanup === 'function') {
        pageCleanup();
      }
      return;
    }

    cleanup =
      typeof pageCleanup === 'function'
        ? pageCleanup
        : null;

  } catch (error) {
    console.error('BOOTH page loading error:', error);

    if (myToken !== token) return;

    app.innerHTML = `
      <section class="page error-page">
        <h2>Something went wrong.</h2>
        <p>We couldn't load this BOOTH page.</p>
        <button
          class="btn"
          type="button"
          onclick="location.hash='#/'"
        >
          Return Home
        </button>
      </section>
    `;
  }

  // Scroll to top
  window.scrollTo({
    top: 0,
    behavior: 'instant'
  });

  // Show page
  app.classList.remove('out');
}

// ========================================
// MOBILE NAVIGATION
// ========================================

burger.addEventListener('click', () => {
  const isOpen = nav.classList.toggle('open');

  burger.setAttribute(
    'aria-expanded',
    String(isOpen)
  );
});

// Close menu when clicking a navigation link
nav.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => {
    nav.classList.remove('open');

    burger.setAttribute(
      'aria-expanded',
      'false'
    );
  });
});

// ========================================
// BROWSER NAVIGATION
// ========================================

window.addEventListener('hashchange', go);

// ========================================
// INITIALIZE BOOTH
// ========================================

go();
