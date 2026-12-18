const $ = (s) => document.querySelector(s),
  btn = $('#play'),
  statusLine = $('#status'),
  field = $('form input')
const svg = (d) => '<svg viewBox="0 0 24 24"><path d="' + d + '"/></svg>'
let demo = false,
  ctx,
  tracks,
  controller,
  previous = [],
  promptText = '雾隐山林',
  end = 0,
  active = false,
  pause = false,
  auto = false
$('#mix').onclick = () => {
  $('aside').hidden = !$('aside').hidden
}
let queue = [],
  noiseBuffer,
  output,
  opening,
  part = 0,
  changing = false,
  context,
  problem = '',
  retryAt = 0,
  lastVisible
let bank,
  bankReady = Promise.resolve(),
  auditionBus
if (typeof readBank === 'function') {
  $('#catalog').hidden = false
  $('#audition').disabled = true
  bankReady = fetch('/samples.sf2')
    .then((r) => {
      if (!r.ok) throw Error()
      return r.arrayBuffer()
    })
    .then((data) => {
      bank = readBank(data)
      for (const [id, preset] of [...bank.programs].sort((a, b) => a[0] - b[0])) {
        $('#timbre').add(new Option(id + ' · ' + preset.name, id))
      }
      $('#bankStatus').textContent = 'GeneralUser GS · ' + bank.programs.size + ' 种音色与鼓组'
      $('#audition').disabled = false
      preview.disabled = false
      preview.textContent = '试听'
    })
    .catch(() => {
      preview.disabled = false
      preview.textContent = '试听'
      $('#bankStatus').textContent = '采样库加载失败 · 使用合成器'
    })
  $('#audition').onclick = () => {
    if (pause) {
      $('#bankStatus').textContent = '请先恢复播放，再试听音色'
      return
    }
    if (!startAudio() || !bank) return
    auditionBus?.gain.setTargetAtTime(0, ctx.currentTime, 0.02)
    auditionBus = ctx.createGain()
    auditionBus.connect(output)
    const program = Number($('#timbre').value)
    const pitches = program === 128 ? [36, 42, 38, 46] : [60, 64, 67, 72]
    const region = bank.programs.get(program)
    $('#bankStatus').textContent = 'GeneralUser GS · ' + region.name
    pitches.forEach((m, k) => {
      if (!region.regions.some((r) => r.match(m, 95))) {
        m =
          Array.from({ length: 128 }, (_, n) => n)
            .sort((a, b) => Math.abs(a - m) - Math.abs(b - m))
            .find((n) => region.regions.some((r) => r.match(n, 95))) ?? m
      }
      bank.play(
        ctx,
        auditionBus,
        program,
        m,
        0.75,
        ctx.currentTime + 0.05 + k * 0.36,
        k === 3 ? 1.4 : 0.42,
        { release: 0.55, gain: 0.85 },
      )
    })
  }
}
const latency = [],
  volumes = new Map()
const details = document.createElement('p')
details.style.cssText = 'max-width:280px;line-height:1.65;font-size:13px'
$('#levels').before(details)
$('aside').style.cssText = 'max-height:72vh;overflow:auto;z-index:2'
let meterNode,
  meterData,
  lastSignal = 0
function audible(now) {
  meterNode.getFloatTimeDomainData(meterData)
  if (meterData.some((v) => Math.abs(v) > 0.0001)) lastSignal = now
  return now - lastSignal < 0.75
}
function init() {
  if (!ctx) {
    ctx = new AudioContext()
    output = ctx.createDynamicsCompressor()
    output.threshold.value = -14
    output.ratio.value = 6
    meterNode = ctx.createAnalyser()
    meterNode.fftSize = 4096
    meterData = new Float32Array(meterNode.fftSize)
    output.connect(meterNode)
    meterNode.connect(ctx.destination)
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
    const a = noiseBuffer.getChannelData(0)
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1
  }
  ctx.resume().catch(() => show('请点击恢复音频'))
}
function note([beat, midi, len, v, k], chunk) {
  const { score, start, channels } = chunk,
    i = score.instruments[k],
    b = 60 / score.bpm
  const delay = Math.abs((beat % 1) - 0.5) < 0.001 ? score.swing * 0.25 : 0
  const t = start + (beat + delay) * b,
    d = Math.max(0.015, (len - delay) * b)
  if (
    bank &&
    Number.isInteger(i.program) &&
    bank.play(ctx, channels[k], i.program, midi, v, t, d, i)
  )
    return
  const f = 440 * 2 ** ((midi - 69) / 12),
    stop = t + d + i.release
  const env = ctx.createGain(),
    filter = ctx.createBiquadFilter()
  filter.frequency.value = Math.min(i.cutoff, ctx.sampleRate * 0.48)
  filter.Q.value = 0.4
  const peak = 0.22 * v * i.gain,
    attack = Math.min(i.attack, d * 0.7)
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(peak, t + attack)
  env.gain.setTargetAtTime(peak * i.sustain, t + attack, i.decay / 3)
  env.gain.setTargetAtTime(0, t + d, i.release / 5)
  env.connect(filter)
  filter.connect(channels[k])
  const noisy = i.wave === 'noise'
  const partials = noisy ? [1] : i.partials
  let lfo
  if (i.vibrato && !noisy) {
    lfo = ctx.createOscillator()
    lfo.frequency.value = 5.2
    lfo.start(t)
    lfo.stop(stop)
  }
  partials.forEach((r, index) => {
    if (!noisy && f * r >= ctx.sampleRate * 0.47) return
    const o = noisy ? ctx.createBufferSource() : ctx.createOscillator()
    if (noisy) {
      o.buffer = noiseBuffer
      o.loop = true
    } else {
      o.type = i.wave
      o.frequency.value = f * r
      o.detune.setValueAtTime(i.bend * 100, t)
      o.detune.linearRampToValueAtTime(0, t + Math.min(0.16, d * 0.45))
      if (lfo) {
        const depth = ctx.createGain()
        depth.gain.value = i.vibrato
        lfo.connect(depth)
        depth.connect(o.detune)
      }
    }
    const weight = ctx.createGain()
    weight.gain.value = 1 / (1 + index * 1.7)
    o.connect(weight)
    weight.connect(env)
    o.start(t)
    o.stop(stop)
  })
}
// Trim only the playback timeline. Keep the original score intact for continuation.
function timeline(score) {
  const b = 60 / score.bpm
  const events = score.notes
    .filter((e) => score.instruments[e[4]].gain > 0)
    .sort((a, b) => a[0] - b[0])
  if (!events.length) throw Error('乐谱没有可发声的声部')
  let shift = events[0][0],
    last = 0
  const notes = events.map(([t, m, d, v, k]) => {
    const gap = t - shift - last
    if (gap * b > 1.5) shift += gap - 0.8 / b
    const at = t - shift
    last = Math.max(last, at + d)
    return [at, m, d, v, k]
  })
  return { notes, beats: Math.min(score.beats - shift, last + 0.24 / b) }
}
function schedule(score, start, fade = 0, bridge = false) {
  const timed = timeline(score)
  const b = 60 / score.bpm,
    finish = start + b * timed.beats
  const master = ctx.createGain(),
    delay = ctx.createDelay(2),
    wet = ctx.createGain()
  master.connect(output)
  master.gain.setValueAtTime(fade ? 0 : 1, start)
  if (fade) master.gain.linearRampToValueAtTime(1, start + fade)
  delay.delayTime.value = b * 0.75
  wet.gain.value = score.echo
  delay.connect(wet)
  wet.connect(delay)
  wet.connect(master)
  const channels = score.instruments.map((i) => {
    const gain = ctx.createGain(),
      pan = ctx.createStereoPanner()
    pan.pan.value = i.pan
    gain.gain.value = volumes.get(i.name) ?? 0.8
    gain.connect(pan)
    pan.connect(master)
    pan.connect(delay)
    return gain
  })
  const chunk = { score, start, finish, master, channels, bridge, wet }
  timed.notes.forEach((e) => note(e, chunk))
  queue.push(chunk)
  end = finish
  return chunk
}
function display(chunk) {
  if (!chunk || lastVisible === chunk) return
  lastVisible = chunk
  const s = chunk.score
  tracks = chunk.channels
  if (scene !== s.scene) {
    scene = s.scene
    paint()
  }
  $('#title').textContent = s.name
  $('#desc').textContent = s.desc
  details.textContent = [s.key, s.meter, s.bpm + ' BPM', s.texture, s.section]
    .filter(Boolean)
    .join(' · ')
  $('#levels').replaceChildren()
  s.instruments.forEach((i, k) => {
    const label = document.createElement('label'),
      slider = document.createElement('input')
    slider.type = 'range'
    slider.value = (volumes.get(i.name) ?? 0.8) * 100
    slider.oninput = () => {
      const value = slider.value / 100
      volumes.set(i.name, value)
      for (const q of queue)
        q.score.instruments.forEach((p, j) => {
          if (p.name === i.name) q.channels[j].gain.setTargetAtTime(value, ctx.currentTime, 0.04)
        })
    }
    const preset = bank?.programs.get(i.program)
    label.title = preset?.name || '合成器'
    label.append(i.name + (preset ? ' · ' + i.program : ''), slider)
    $('#levels').append(label)
  })
}
function current() {
  return queue.findLast((q) => q.start <= ctx.currentTime && q.finish > ctx.currentTime)
}
function retire(at, fade) {
  for (const q of queue) {
    const gain = q.master.gain
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(at)
    else {
      gain.cancelScheduledValues(at)
      gain.setValueAtTime(gain.value, at)
    }
    gain.linearRampToValueAtTime(0, at + fade)
    q.finish = Math.min(q.finish, at + fade)
  }
}
function horizon() {
  return Math.min(120, Math.max(50, ...latency.map((t) => t * 1.4 + 8)))
}
function switchTime(now) {
  const q = current() || queue.find((x) => x.finish > now)
  if (!q) return [now + 0.12, 0]
  const beat = 60 / q.score.bpm
  const next = q.start + Math.ceil((now + 0.15 - q.start) / beat) * beat
  const at = Math.min(next, Math.max(now + 0.12, end - 2))
  return [at, Math.max(0.1, Math.min(beat * 4, 3, end - at))]
}
let reference,
  searching = false
function renderSources(result) {
  const panel = $('#sources')
  panel.replaceChildren()
  if (!result) return
  const text = document.createElement('p')
  text.textContent = [result.status, result.summary].filter(Boolean).join(' · ')
  panel.append(text)
  for (const item of result.sources || []) {
    const link = document.createElement('a')
    link.href = item.url
    link.rel = 'noopener noreferrer'
    link.target = '_blank'
    link.textContent = item.title
    link.style.cssText = 'display:block;color:inherit;margin-bottom:6px'
    panel.append(link)
  }
}
function update() {
  if (!active || pause) return
  const now = ctx.currentTime
  queue = queue.filter((q) => {
    if (q.finish + 10 > now) return true
    q.wet.disconnect()
    q.master.disconnect()
    return false
  })
  const q = current()
  display(q)
  if (demo) {
    if (now >= end) {
      active = false
      show('试听结束 · 点击实时创作')
    }
    return
  }
  if (end && end - now < 3) {
    const tail = queue.findLast((x) => x.finish === end)
    if (tail) schedule(tail.score, Math.max(end, now + 0.06), 0, true)
  }
  const label =
    problem ||
    (searching
      ? '正在查阅音乐资料'
      : changing
        ? '正在创作新场景'
        : q?.bridge
          ? '过渡回放 · 等待续写'
          : !end
            ? '正在创作'
            : !q
              ? '准备播放'
              : ctx.state !== 'running'
                ? '音频已挂起'
                : !audible(now)
                  ? controller
                    ? '乐句留白 · 续写中'
                    : '乐句留白'
                  : controller
                    ? '正在演奏 · 续写中'
                    : '正在演奏')
  if (statusLine.textContent !== label) show(label)
  const buffered = queue.filter((x) => x.finish > now && x.start > now && !x.bridge)
  if (
    !controller &&
    performance.now() >= retryAt &&
    (changing || (end - now < horizon() && buffered.length < 2))
  )
    compose()
}
async function compose() {
  const task = (controller = new AbortController()),
    started = performance.now()
  const input = {
    prompt: promptText,
    previous,
    opening,
    part,
    context: part ? undefined : context,
    targetSeconds: Math.min(90, Math.ceil(Math.max(60, horizon() + 10))),
  }
  try {
    if (!part && !reference && $('#web').checked) {
      searching = true
      try {
        const res = await fetch('/research', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: promptText }),
          signal: task.signal,
        })
        const result = await res.json()
        if (task !== controller) return
        reference = result.status ? result : { status: '搜索不可用，已跳过' }
      } catch {
        if (task !== controller) return
        reference = { status: '联网失败，已跳过' }
      } finally {
        if (task === controller) searching = false
      }
      renderSources(reference)
    }
    if (reference?.summary) input.reference = reference.summary
    let score
    const legacy = typeof setup !== 'undefined' && setup?.version === 2
    if (legacy)
      input.format =
        '严格 JSON，meter 如 4/4，bars 为小节数，notes 为 [起拍,MIDI,时长,0到1的力度,从0开始的轨号] 数组，音符分布覆盖全段，所有数值使用数字类型。'
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await fetch('/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: task.signal,
      })
      score = await r.json()
      if (task !== controller) return
      if (r.ok) break
      if (!legacy || attempt || !score.error?.startsWith('模型未返回'))
        throw Error(score.error || '服务请求失败')
      input.correction = '上次错误：' + score.error + '。请用更精简的事件重新输出完整乐谱。'
    }
    if (score.instruments?.some((i) => Number.isInteger(i.program))) await bankReady
    if (task !== controller) return
    if (!score.instruments) throw Error('乐谱缺少乐器信息，请检查本地服务版本')
    latency.push((performance.now() - started) / 1000)
    if (latency.length > 6) latency.shift()
    const now = ctx.currentTime
    if (changing || queue.findLast((x) => x.finish === end)?.bridge) {
      const [at, fade] = switchTime(now)
      retire(at, fade)
      schedule(score, at, fade)
      changing = false
    } else schedule(score, Math.max(now + 0.12, end))
    if (!part) {
      lastSignal = now
    }
    if (!part) opening = { key: score.key, texture: score.texture, notes: score.notes.slice(0, 12) }
    previous = [score]
    part++
    problem = ''
    retryAt = 0
  } catch (e) {
    if (task !== controller) return
    problem = e.message + ' · 点击重试'
    retryAt = Infinity
    if (!end) active = false
    show(problem)
  } finally {
    if (controller === task) controller = null
  }
}
function begin(word) {
  if (!auto) {
    openSettings(word)
    return
  }
  if (!startAudio()) return
  controller?.abort()
  controller = null
  const q = current() || queue.find((x) => x.finish > ctx.currentTime)
  changing = !!q
  context = q ? { prompt: q.score.name, score: q.score } : undefined
  if (!q) end = 0
  if (word) promptText = word
  searching = false
  reference = undefined
  renderSources()
  active = true
  pause = false
  demo = false
  previous = []
  opening = undefined
  part = 0
  problem = ''
  retryAt = 0
  show(changing ? '正在创作新场景' : '正在创作')
  compose()
}
btn.onclick = () => {
  if (!active) return begin()
  if (problem && !pause) {
    problem = ''
    retryAt = 0
    compose()
    return
  }
  pause = !pause
  if (pause) {
    ctx.suspend()
    show('已暂停')
  } else {
    ctx.resume()
    show('正在演奏')
    update()
  }
}
setInterval(update, 150)
function show(s) {
  statusLine.textContent = s
  btn.innerHTML = svg(active && !pause ? 'M7 5h3v14H7zM14 5h3v14h-3z' : 'M7 4l13 8-13 8z')
  btn.ariaLabel = active && !pause ? '暂停' : '播放'
}
show('开始聆听')

$('form').onsubmit = (e) => {
  e.preventDefault()
  if (field.value.trim()) begin(field.value.trim())
  field.value = ''
}
;[
  ['雨中京都', 'M5 15a5 5 0 0 1 1-10 6 6 0 0 1 11 3 4 4 0 0 1 2 7M9 14l-2 6m7-6-2 6m7-3-1 3'],
  ['日落海岸', 'M2 15h20M6 15a6 6 0 0 1 12 0M12 3v2M3 7l2 2m16-2-2 2M5 19h14'],
  ['星空之下', 'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12M17 3v6m-3-3h6'],
  ['林间篝火', 'M12 2Q13 8 7 12L6 9C-2 27 28 24 18 8L16 11Q17 6 12 2Z'],
].forEach(([name, d]) => {
  let el = document.createElement('button')
  el.innerHTML = svg(d) + name
  el.onclick = () => begin(name)
  $('nav').append(el)
})

const preview = document.createElement('button')
preview.textContent = '试听'
if (typeof readBank === 'function') {
  preview.disabled = true
  preview.textContent = '加载中'
}
preview.style.cssText = 'font:13px system-ui;padding:10px;margin-left:auto'
$('#mix').style.marginLeft = '0'
$('#api').before(preview)
preview.onclick = () => {
  controller?.abort()
  controller = null
  if (!startAudio()) return
  demo = true
  active = true
  pause = false
  searching = false
  renderSources()
  const score = {
    name: '雾隐山林',
    desc: '山谷回声 · 远钟 · 柔和钢琴',
    scene: 0,
    bpm: 68,
    notes: [
      [0, 38, 7, 0.52, 2],
      [0, 57, 7, 0.35, 1],
      [0, 64, 7, 0.29, 1],
      [0.5, 69, 1, 0.63, 0],
      [1.5, 74, 1, 0.54, 0],
      [2, 76, 2.5, 0.66, 0],
      [4.5, 73, 1, 0.42, 0],
      [5.5, 69, 2, 0.55, 0],
      [6.25, 88, 2, 0.21, 3],
      [7, 35, 7, 0.48, 2],
      [7, 54, 7, 0.4, 1],
      [7, 62, 7, 0.36, 1],
      [7.5, 69, 1, 0.45, 0],
      [8.5, 74, 1, 0.63, 0],
      [9, 76, 1, 0.6, 0],
      [10, 78, 2, 0.68, 0],
      [12, 74, 2, 0.47, 0],
      [14, 43, 7, 0.46, 2],
      [14, 59, 7, 0.4, 1],
      [14, 66, 7, 0.33, 1],
      [14.5, 81, 2, 0.55, 0],
      [16, 78, 1, 0.42, 0],
      [17, 76, 1, 0.58, 0],
      [18.5, 71, 1.5, 0.43, 0],
      [20, 81, 2, 0.23, 3],
      [21, 38, 7, 0.5, 2],
      [21, 57, 7, 0.42, 1],
      [21, 66, 7, 0.31, 1],
      [21.5, 69, 1, 0.54, 0],
      [22.5, 74, 1, 0.57, 0],
      [23, 76, 1, 0.61, 0],
      [24.5, 69, 1, 0.41, 0],
      [25, 74, 3, 0.47, 0],
    ],
  }

  retire(ctx.currentTime, 0.15)
  Object.assign(score, {
    meter: '7/4',
    beats: 28,
    echo: 0.2,
    swing: 0,
    instruments: ['钢琴', '弦乐', '低音', '远钟'].map((name, k) => ({
      name,
      program: [0, 48, 42, 14][k],
      wave: 'sine',
      partials: [
        [1, 2.002, 3.009],
        [1, 1.003, 2],
        [1, 2],
        [1, 2.71, 4.15],
      ][k],
      pan: 0,
      gain: 0.8,
      attack: k === 1 ? 0.7 : 0.012,
      decay: 1,
      sustain: k === 1 ? 0.65 : 0.12,
      release: 1.2,
      cutoff: 8500,
      bend: 0,
      vibrato: 0,
    })),
  })
  display(schedule(score, ctx.currentTime + 0.15))
  problem = ''
  previous = []
  show('正在试听回谱')
}
function startAudio() {
  try {
    init()
    return true
  } catch (error) {
    console.error(error)
    active = false
    show('音频启动失败 · 点击重试')
    return false
  }
}
