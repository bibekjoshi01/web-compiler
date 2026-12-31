import { notebookRunner, scriptRunner } from '@/engine'

/** Lets the app open without internet after the first visit. See serviceWorker.js. */
export function workOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  // Wait until Python has loaded, so that nothing is downloaded twice.
  const runners = [scriptRunner, notebookRunner]
  const stops = runners.map((runner) => runner.subscribe(() => {
    if (runner.getState() !== 'ready') return
    stops.forEach((stop) => stop())
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
      .catch((error) => console.warn('Working offline is not available here', error))
  }))
}
