// Presence: who's online, and (for staff) the once-a-minute check-in that keeps you online.
//
// While a staff member's tab is visible and in use (lib/idle.js), it checks in every minute,
// saying whether the mouse or keyboard was used since the last check-in (only whether, never
// what). The server turns that into Available / Busy / Away / Offline (see
// server/routes/presence.js). Everyone also fetches how many staff are online, for the sidebar.

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch, markOffline } from './api.js'
import { isIdle, onWake } from './idle.js'

const EVERY = 60 * 1000 // one minute

/** The words for each status. */
export const STATUS_LABELS = { available: 'Available', busy: 'Busy', away: 'Away', offline: 'Offline' }

/**
 * Online status for the app shell.
 * Returns { online, available, staff, me, setAvailability }: `staff` (who's online) and `me`
 * (your own status) only for staff; `setAvailability('busy')` changes yours.
 */
export function usePresence(isStaff) {
  const [presence, setPresence] = useState({ online: null, available: null, staff: [], me: null })
  const active = useRef(true) // was the mouse or keyboard used since the last check-in?

  const refresh = useCallback(async () => {
    if (document.visibilityState !== 'visible') return // a hidden tab doesn't count as being here
    // After 30 idle minutes, stop checking in: the server shows Offline, as for a closed tab.
    if (isIdle()) return
    try {
      if (isStaff) {
        await apiFetch('/api/presence/heartbeat', { method: 'POST', body: { active: active.current } })
        active.current = false
      }
      const data = await apiFetch('/api/presence')
      setPresence((p) => ({ ...p, ...data }))
    } catch {
      // Not important enough to show an error: the next minute tries again.
    }
  }, [isStaff])

  useEffect(() => {
    const markActive = () => {
      active.current = true
    }
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel']
    for (const name of events) window.addEventListener(name, markActive, { passive: true })
    // Coming back to the tab checks in at once, instead of waiting for the next minute.
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    // Closing the tab (or leaving the site) marks staff offline at once. A reload comes
    // straight back online with the first check-in below.
    const onLeave = () => isStaff && markOffline()
    window.addEventListener('pagehide', onLeave)
    const first = setTimeout(refresh, 0) // the first check-in right after the page appears
    const timer = setInterval(refresh, EVERY)
    // Back from idle: online again at once. Marked active here because this runs before
    // markActive above sees the same mouse or key press.
    const stopWake = onWake(() => {
      active.current = true
      refresh()
    })
    return () => {
      stopWake()
      for (const name of events) window.removeEventListener(name, markActive)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pagehide', onLeave)
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [refresh, isStaff])

  /** Sets your own status and shows it straight away. */
  async function setAvailability(availability) {
    const data = await apiFetch('/api/presence/me', { method: 'PUT', body: { availability } })
    setPresence((p) => ({ ...p, me: data.me }))
    refresh()
  }

  return { ...presence, setAvailability }
}
