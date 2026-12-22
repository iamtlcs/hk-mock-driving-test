const study = new URLSearchParams(location.search).get('renderer')
export const split = study === 'both'
export const withUnity = split || study === 'unity'
export const measuring = withUnity || study === 'babylon'

// Count completed canvas copies, not animation callbacks on a loading screen.
export function meter(root: HTMLElement) {
  const times = { Unity: [] as number[], Babylon: [] as number[] }
  return (engine: keyof typeof times) => {
    const list = times[engine],
      now = performance.now()
    if (document.hidden || (list.length && now - list[list.length - 1] > 2000)) list.length = 0
    list.push(now)
    while (list.length > 2 && list[1] < now - 4000) list.shift()
    if (list.length < 3) return
    const label = root.querySelector('[data-fps="' + engine + '"]')
    if (!label) return
    const ms = (now - list[0]) / (list.length - 1)
    label.textContent = engine + ' · ' + (1000 / ms).toFixed(1) + ' fps · ' + ms.toFixed(1) + ' ms'
  }
}
