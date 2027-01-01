const button = document.getElementById('install-app');
const status = document.getElementById('install-status');
const apk = document.getElementById('download-apk');
const offline = document.getElementById('offline');
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const steps = document.getElementById(ios ? 'ios' : 'android');
let offer;
let installed = standalone;
let canCollapse = true;
steps.querySelector("summary").addEventListener("click", () => { canCollapse = false; });

function markInstalled() {
  offer = null;
  installed = true;
  button.hidden = true;
  status.textContent = 'Starlight is installed. Open it from your home screen.';
}

if (standalone) markInstalled();
else if (ios || /Android/i.test(navigator.userAgent)) steps.open = true;

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  if (installed) return;
  offer = event;
  if (canCollapse) steps.open = false;
  button.hidden = false;
  status.textContent = '';
});

button.addEventListener('click', async () => {
  if (!offer) return;
  const current = offer;
  offer = null;
  button.hidden = true;
  try {
    const result = await current.prompt() || await current.userChoice;
    if (result?.outcome === 'accepted') {
      if (!installed) status.textContent = 'Your browser is installing Starlight.';
      return;
    }
  } catch { /* Browser may have withdrawn this single-use prompt. */ }
  if (!installed && !offer) {
    status.textContent = 'You can still add Starlight through your browser menu.';
    steps.open = true;
  }
});
window.addEventListener('appinstalled', markInstalled);

function showNetworkState() {
  offline.textContent = navigator.onLine ? '' : 'Reconnect to download the APK.';
  apk.hidden = !navigator.onLine;
}
showNetworkState();
window.addEventListener('online', showNetworkState);
window.addEventListener('offline', showNetworkState);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
}
