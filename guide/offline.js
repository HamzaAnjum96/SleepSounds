// Register on direct visits from search. Every guide and scene link also
// works with scripts disabled in Android's local document reader.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
}
