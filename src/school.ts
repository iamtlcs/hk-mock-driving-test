// Atlas cell 8 supplies the route 30 destination on the Unity minibus.
export function schoolLabel(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(0, 512)
  ctx.fillStyle = '#e8d9ae'
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#891916'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 132px HK, sans-serif'
  ctx.fillText('30 銅鑼灣（蘭芳道）', 256, 84, 490)
  ctx.font = 'bold 86px Arial'
  ctx.fillText('CAUSEWAY BAY · LAN FONG ROAD', 256, 201, 484)
  ctx.restore()
}
