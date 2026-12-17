// Idle check: has anyone used this tab lately? The once-a-minute checks (bell, outages, online
// status) pause after 30 minutes with no mouse or keyboard, and pick up again on the next touch.
//
// Why: each check queries the database, and the free database only sleeps after a few quiet
// minutes. One tab left open on a screen nobody is looking at would keep it awake all day.
// Why 30 minutes: the server shows staff as Away after 15 idle minutes (server/routes/presence.js),
// so short breaks still read as Away; only a tab left much longer stops checking in and goes Offline.

const IDLE_AFTER = 30 * 60 * 1000 // 30 minutes

let lastActive = Date.now()
const wakeCallbacks = new Set()

/** True when the mouse and keyboard haven't been used for IDLE_AFTER. */
export function isIdle() {
  return Date.now() - lastActive > IDLE_AFTER
}

/**
 * Runs `callback` on the first mouse or keyboard use after being idle, so the data catches up
 * straight away instead of at the next minute. Returns a function that stops it.
 * @example useEffect(() => onWake(refresh), [refresh])
 */
export function onWake(callback) {
  wakeCallbacks.add(callback)
  return () => wakeCallbacks.delete(callback)
}

/** Records activity, and wakes the callbacks if this ends an idle spell. */
function markActive() {
  const wasIdle = isIdle()
  lastActive = Date.now()
  if (wasIdle) for (const callback of wakeCallbacks) callback()
}

// Set up once for the whole app, when this file is first imported.
for (const name of ['pointerdown', 'pointermove', 'keydown', 'wheel']) {
  window.addEventListener(name, markActive, { passive: true })
}
// Note: coming back to the tab counts as activity but doesn't wake the callbacks: each hook
// already refreshes on visibilitychange, and waking here too would send every check twice.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') lastActive = Date.now()
})
