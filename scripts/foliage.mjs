// A repeating mask of small sprays on the surface of the 3D crowns. The red
// channel stores leaf brightness, alpha lets daylight through between leaves.
export function foliage() {
  let seed = 3021
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const size = 256
  let tile = ''
  for (let i = 0; i < 125; i++) {
    const x = random() * size
    const y = random() * size
    const light = 100 + random() * 95
    let spray = ''
    for (let j = 0; j < 9; j++) {
      const turn = j * 137.5 + random() * 45
      const length = 0.55 + random() * 0.85
      const tone = Math.round(light + random() * 60)
      spray += `<path transform="rotate(${turn}) scale(${length} ${0.6 + random() * 0.6})" fill="rgb(${tone},${tone},${tone})" d="M0 0 Q7 -7 17 -2 Q9 6 0 0"/>`
    }
    // Wrap edge sprays on both axes before downsampling.
    for (const dx of [0, x < size / 2 ? size : -size])
      for (const dy of [0, y < size / 2 ? size : -size]) {
        if (dx && Math.abs(x - size / 2) < size / 2 - 25) continue
        if (dy && Math.abs(y - size / 2) < size / 2 - 25) continue
        tile += `<g transform="translate(${x + dx} ${y + dy})">${spray}</g>`
      }
  }
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="512" height="512">${tile}</svg>`,
  )
}
