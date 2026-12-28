import type { Pose } from './world'

// Local linearization of EPSG:2326 -> EPSG:4326 at (837000, 814700).
// Deltas come from pyproj, with the same origin as scripts/routes.py.
// This approximation is for the two small practice areas only.
export function streetView(p: Pose & { pitch?: number }, key?: string) {
  const longitude = 114.18397667460334 + 9.70263628929e-6 * p.x + 4.58958282934e-10 * (p.z - 700)
  const latitude = 22.27114030044804 - 5.72020972811e-10 * p.x + 9.03064541925e-6 * (p.z - 700)
  const location = latitude.toFixed(7) + ',' + longitude.toFixed(7)
  const heading = String(((Math.round((p.a * 180) / Math.PI) % 360) + 360) % 360)
  const view = { heading, pitch: String(Math.round(((p.pitch ?? 0) * 180) / Math.PI)), fov: '90' }
  const external =
    'https://www.google.com/maps/@?' +
    new URLSearchParams({
      api: '1',
      map_action: 'pano',
      viewpoint: location,
      ...view,
    })
  const embed = key?.trim()
    ? 'https://www.google.com/maps/embed/v1/streetview?' +
      new URLSearchParams({
        key: key.trim(),
        location,
        radius: '20',
        source: 'outdoor',
        ...view,
      })
    : undefined
  return { external, embed }
}
