const phone = '(pointer: coarse) and (max-width: 700px), (pointer: coarse) and (max-height: 600px)'
export const portraitPhone = () =>
  matchMedia('(pointer: coarse) and (max-width: 700px) and (orientation: portrait)')

// Call directly from the confirmation tap while fullscreen has user activation.
export function enterDriveDisplay() {
  if (!matchMedia(phone).matches) return
  const root = document.documentElement
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (mode: 'landscape') => Promise<void>
  }
  let ended = false
  let fullscreen = false
  let locked = false
  const leave = () => {
    ended = true
    if (locked) orientation.unlock()
    if (fullscreen && document.fullscreenElement === root) void document.exitFullscreen().catch(() => {})
  }
  void (async () => {
    try {
      if (!document.fullscreenElement && document.fullscreenEnabled) {
        try {
          await root.requestFullscreen()
          fullscreen = true
        } catch {
          // Some installed web apps can lock orientation without fullscreen.
        }
      }
      if (!ended && orientation?.lock) {
        await orientation.lock('landscape')
        locked = true
      }
    } catch {
      // DriveScreen also pauses in portrait if the browser denies either request.
    } finally {
      if (ended) leave()
    }
  })()
  return leave
}
