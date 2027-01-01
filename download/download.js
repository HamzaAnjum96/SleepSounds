const button = document.getElementById('install-app');
const status = document.getElementById('install-status');
const apk = document.getElementById('download-apk');
const offline = document.getElementById('offline');
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const android = /Android/i.test(navigator.userAgent) || navigator.userAgentData?.platform === 'Android';
const section = document.getElementById('android');
const steps = document.getElementById('android-steps');
let installed = !!standalone;
let pending = false;

function showInstallButton() {
  if (installed) {
    window.starlightOffer = null;
    return;
  }
  button.hidden = ios;
  if (window.starlightOffer) status.textContent = '';
}

function showSteps() {
  section.open = true;
  steps.hidden = false;
  steps.focus({ preventScroll: true });
  steps.scrollIntoView({ block: 'nearest' });
}

function showInstallStatus(message) {
  const moveFocus = document.activeElement === button || steps.contains(document.activeElement);
  button.hidden = true;
  steps.hidden = true;
  status.textContent = message;
  if (moveFocus) status.focus();
}

function markInstalled() {
  window.starlightOffer = null;
  installed = true;
  showInstallStatus('Starlight is installed. Open it from your home screen.');
}

const apple = document.getElementById('ios');
if (android) {
  apple.before(section);
  section.open = true;
} else if (ios) apple.open = true;
if (standalone) markInstalled();
else {
  steps.hidden = android;
  showInstallButton();
}
window.addEventListener('starlight-installable', showInstallButton);

button.addEventListener('click', async () => {
  if (installed || pending) return;
  const current = window.starlightOffer;
  if (!current) {
    status.textContent = 'Use Chrome’s menu to add Starlight to your home screen.';
    showSteps();
    return;
  }
  // Call prompt in the original tap. An offer is single-use even on dismissal.
  window.starlightOffer = null;
  pending = true;
  // Keep keyboard focus while the native prompt is open. The pending guard
  // above prevents another activation until this offer resolves.
  button.setAttribute('aria-disabled', 'true');
  try {
    const result = await current.prompt() || await current.userChoice;
    if (result?.outcome === 'accepted') {
      if (!installed) showInstallStatus('Your browser is installing Starlight.');
      return;
    }
  } catch { /* The browser may have withdrawn its offer. */ }
  finally {
    pending = false;
    button.removeAttribute('aria-disabled');
  }
  if (!installed && !window.starlightOffer) {
    showInstallButton();
    status.textContent = 'You can still add Starlight through your browser menu.';
    showSteps();
  }
});
window.addEventListener('appinstalled', markInstalled);

function showNetworkState() {
  const focused = document.activeElement;
  offline.textContent = navigator.onLine ? '' : 'Reconnect to download the APK.';
  apk.hidden = !navigator.onLine;
  if (apk.hidden && focused === apk) offline.focus();
  if (!apk.hidden && focused === offline) apk.focus();
}
showNetworkState();
window.addEventListener('online', showNetworkState);
window.addEventListener('offline', showNetworkState);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
}
