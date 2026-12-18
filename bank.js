// SoundFont 2 preset / instrument zones. Decode PCM lazily, once per sample.
function readBank(bytes) {
  const view = new DataView(bytes),
    text = new TextDecoder('ascii')
  const u = (p) => view.getUint16(p, true),
    long = (p) => view.getUint32(p, true)
  const str = (p, n) =>
    text
      .decode(new Uint8Array(bytes, p, n))
      .split('\0')[0]
      .trim()
  if (str(8, 4) !== 'sfbk' || long(4) + 8 > bytes.byteLength) throw Error('音源文件不完整')
  const chunks = {}
  function scan(pos, end) {
    while (pos + 8 <= end) {
      const tag = str(pos, 4),
        size = long(pos + 4)
      if (tag === 'LIST') scan(pos + 12, pos + 8 + size)
      else chunks[tag] = { p: pos + 8, size }
      pos += 8 + size + (size % 2)
    }
  }
  scan(12, bytes.byteLength)
  const programs = new Map(),
    pcm = new Map()
  const bag = (base, index) => chunks[base + 'bag'].p + index * 4
  function zones(base, from, to, link) {
    let common = {}
    const list = []
    for (let j = from; j < to; j++) {
      const z = { ...common }
      for (let k = u(bag(base, j)); k < u(bag(base, j + 1)); k++) {
        const a = chunks[base + 'gen'].p + k * 4
        z[u(a)] = view.getInt16(a + 2, true)
      }
      if (z[link] === undefined) common = z
      else list.push(z)
    }
    return list
  }
  const inRange = (v, r) => r === undefined || (v >= (r & 255) && v <= r >> 8)
  for (let h = chunks.phdr.p; h < chunks.phdr.p + chunks.phdr.size - 38; h += 38) {
    const num = u(h + 20),
      bank = u(h + 22)
    if (bank !== 0 && !(bank === 128 && num === 0)) continue
    const regions = []
    for (const p of zones('p', u(h + 24), u(h + 62), 41)) {
      const ins = chunks.inst.p + 22 * p[41]
      for (const i of zones('i', u(ins + 20), u(ins + 42), 53)) {
        const id = i[53],
          s = chunks.shdr.p + 46 * id,
          rate = long(s + 36)
        const sum = (key, def = 0) => (i[key] ?? def) + (p[key] ?? 0)
        const begin = long(s + 20) + sum(0) + 32768 * sum(4)
        const end = long(s + 24) + sum(1) + 32768 * sum(12)
        const loopStart = (long(s + 28) + sum(2) + 32768 * sum(45) - begin) / rate
        const loopEnd = (long(s + 32) + sum(3) + 32768 * sum(50) - begin) / rate
        const root = i[58] ?? view.getUint8(s + 40)
        const tune = sum(51) + 0.01 * (sum(52) + view.getInt8(s + 41))
        const loop =
          !!(i[54] & 1) && loopStart >= 0 && loopEnd > loopStart && loopEnd <= (end - begin) / rate
        if (begin < 0 || end <= begin || end > chunks.smpl.size / 2) continue
        regions.push({
          begin,
          end,
          rate,
          root,
          loop,
          loopStart,
          loopEnd,
          tune,
          match: (m, v) =>
            inRange(m, p[43]) && inRange(m, i[43]) && inRange(v, p[44]) && inRange(v, i[44]),
          level: Math.min(2, 10 ** (-sum(48) / 200)),
          pan: Math.max(-1, Math.min(1, sum(17) / 500)),
          time: (key) => 2 ** (sum(key, -12000) / 1200),
          sustain: 10 ** (-sum(37) / 200),
          scale: (i[56] ?? 100) / 100,
        })
      }
    }
    programs.set(bank === 128 ? 128 : num, { name: str(h, 20), regions })
  }
  function buffer(ctx, r) {
    const key = r.begin + '-' + r.end
    if (!pcm.has(key)) {
      const b = ctx.createBuffer(1, r.end - r.begin, r.rate)
      const samples = new Int16Array(bytes, chunks.smpl.p + r.begin * 2, b.length)
      const out = b.getChannelData(0)
      for (let j = 0; j < out.length; j++) out[j] = samples[j] / 32768
      pcm.set(key, b)
    }
    return pcm.get(key)
  }
  function play(ctx, dest, program, midi, v, t, d, i) {
    const regions = programs
      .get(program)
      ?.regions.filter((r) => r.match(Math.round(midi), Math.max(1, Math.round(v * 127))))
    if (!regions?.length) return false
    for (const r of regions) {
      const src = ctx.createBufferSource(),
        amp = ctx.createGain(),
        pan = ctx.createStereoPanner()
      src.buffer = buffer(ctx, r)
      src.playbackRate.value = 2 ** (((midi - r.root) * r.scale + r.tune) / 12)
      src.loop = r.loop
      if (r.loop) {
        src.loopStart = r.loopStart
        src.loopEnd = r.loopEnd
      }
      pan.pan.value = r.pan
      const peak = r.level * i.gain * v * 0.85,
        release = Math.min(5, Math.max(0.07, r.time(38), i.release * 0.4))
      const attack = Math.min(d * 0.65, r.time(34))
      amp.gain.setValueAtTime(0, t)
      amp.gain.linearRampToValueAtTime(peak, t + attack)
      amp.gain.setTargetAtTime(
        peak * r.sustain,
        t + Math.min(d * 0.9, attack + r.time(35)),
        Math.max(0.02, r.time(36) / 5),
      )
      amp.gain.setTargetAtTime(0, t + d, release / 5)
      src.connect(amp)
      amp.connect(pan)
      pan.connect(dest)
      src.start(t)
      src.stop(t + d + release)
    }
    return true
  }
  return { programs, play }
}
