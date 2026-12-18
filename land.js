let scene = 0,
  seed = 3
function paint() {
  let c = land.getContext('2d'),
    w = (land.width = air.width = Math.min(innerWidth * 2, 2560)),
    h = (land.height = air.height = Math.round((w * innerHeight) / innerWidth)),
    r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  seed = 123 + scene
  let [sky, haze, ink] = [
    ['#97beba', '#fff5da', '#062f33'],
    ['#99afbc', '#e7edea', '#163340'],
    ['#91c9ce', '#ffdfad', '#114958'],
    ['#878fab', '#e6d6de', '#191e3b'],
    ['#d8ab87', '#fff1c9', '#482d2b'],
  ][scene]
  let g = c.createLinearGradient(0, 0, 0, h * 0.68)
  g.addColorStop(0, sky)
  g.addColorStop(0.72, haze)
  g.addColorStop(1, sky)
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#fffee5'
  c.shadowColor = '#fff9c9'
  c.shadowBlur = 80
  c.beginPath()
  c.arc(w * 0.76, h * 0.31, h * 0.052, 0, 7)
  c.fill()
  c.shadowBlur = 0
  for (let j = 0; j < 8; j++) {
    c.globalAlpha = 0.17 + j * 0.115
    c.fillStyle = ink
    let a = r() * 7,
      b = r() * 7,
      y = h * (0.39 + j * 0.066),
      d = 0
    for (let x = 0; x < w; x++) {
      let t = x / w
      d = d * 0.96 + r() * 2 - 1
      let z =
        y +
        h *
          (0.11 * Math.sin(t * Math.PI) +
            0.062 * Math.sin(6 * t + a) +
            0.034 * Math.sin(16 * t + b) +
            0.014 * Math.cos(37 * t + a) +
            0.005 * Math.sin(112 * t) +
            d * 0.002)
      if (scene === 2 && j > 1) z = h * (0.53 + j * 0.055) + 6 * Math.sin(t * 10 + j) + d
      c.fillRect(x, z, 1, h)
      if (j > 1 && scene !== 2 && r() < 0.22) {
        let l = h * 0.002 * j * j * (0.2 + r())
        c.fillRect(x, z - l, 1, l + 2)
        for (let k = 1; k < 26; k++) {
          let u = (l * k) / 26,
            s = u * (0.04 + r() * 0.14)
          c.fillRect(x - s, z - l + u, s * 2, l * 0.05)
        }
      }
    }
    if (j < 6) {
      c.globalAlpha = 0.66
      g = c.createLinearGradient(0, y - h * 0.05, 0, y + h * 0.21)
      g.addColorStop(0, '#ffffff00')
      g.addColorStop(1, haze)
      c.fillStyle = g
      c.fillRect(0, y - h * 0.05, w, h)
    }
  }
  c.globalAlpha = 0.74
  c.strokeStyle = ink
  c.lineWidth = w * 0.001
  for (let i = 0; i < 8; i++) {
    let x = w * (0.14 + r() * 0.16),
      y = h * (0.23 + r() * 0.11),
      s = 4 + r() * w * 0.005
    c.beginPath()
    c.moveTo(x - s, y - s * 0.4)
    c.quadraticCurveTo(x, y - s * 0.3, x, y + s * 0.42)
    c.quadraticCurveTo(x + s * 0.3, y - s * 0.4, x + s, y - s * 0.6)
    c.stroke()
  }
  let im = c.getImageData(0, 0, w, h)
  for (let i = 0; i < im.data.length; i += 4) {
    let n = (r() - 0.5) * 16
    for (let k = 0; k < 3; k++) im.data[i + k] += n
  }
  c.putImageData(im, 0, 0)
}
paint()
onresize = paint
function drift(t) {
  let c = air.getContext('2d'),
    w = air.width,
    h = air.height
  c.clearRect(0, 0, w, h)
  c.fillStyle = '#fffddd'
  c.strokeStyle = '#fffd'
  for (let i = 1; i < (scene === 1 ? 420 : 95); i++) {
    let x = (i * 137.99 + t * 0.009) % w,
      y = (i * 391.13 + t * (scene === 1 ? 0.7 : 0.012)) % h
    c.globalAlpha = 0.24 + 0.21 * Math.sin(i + t * 0.001)
    if (scene === 1) {
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x - 4, y + 29)
      c.stroke()
    } else {
      c.beginPath()
      c.arc(x, y, (i % 4) * 0.85, 0, 7)
      c.fill()
    }
  }
  requestAnimationFrame(drift)
}
requestAnimationFrame(drift)
