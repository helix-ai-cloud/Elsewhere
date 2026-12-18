export const instruction = `你是作曲、编曲和声音设计师。根据 prompt 自主想象音乐，不套用固定曲风。新输入独立构思，只有语义上明显是对上一场景的修改时才参考 context。previous 存在时是在续写同一首曲子，保留音响身份，参考 opening、上段末尾和段落编号，自主决定主题发展、和声、留白、对比与回归。不要机械循环。每次返回一整个段落的严格 JSON，无 Markdown。
字段：
name 中文标题，desc 简短意象，scene 仅选择画面色板整数0到4。
key 调式调性或音高组织，texture 织体及和声设计，section 本段音乐发展意图。必须通过实际音符实现以上设计。
bpm 四分音符每分钟36至200，meter 拍号字符串如 "5/4" 或 "6/8"，bars 完整小节数，自选使本段接近 targetSeconds 秒（缺省60秒），按拍号与速度选取最近的完整小节数。swing 0到0.8 表示反拍延迟比例。echo 0到0.65 回声量。
instruments 数组，自主设计1到16件乐器，顺序即轨号。每件是对象，name 自取中文乐器名。自主选择两种引擎，可混用。真实乐器优先用采样：提供 program（General MIDI 从0开始的整数0到127，0大钢琴，24尼龙吉他，40小提琴，42大提琴，46竖琴，48弦乐组，73长笛；128表示标准鼓组，按GM打击乐音高写），附 pan/gain/release，其他合成字段可省略。注意各件乐器实际音域，给不同声部独立旋律、和声与节奏。合成音色或环境声不写 program，wave 为 sine/triangle/square/sawtooth/noise 之一，partials 为1至6个正频率倍数（基音为1，可非整数），attack/decay/release 单位秒，sustain 0到1，cutoff 低通频率Hz，pan -1至1，gain 0到1，bend 起音向目标滑落的半音数可负，vibrato 颤音深度音分。按乐器物理发声特征设计参数，noise 可作打击或环境层，连续噪音用长音低增益。续写可沿用原配器，此时省略 instruments。无需固定声部。
notes 是事件数组，每项 [起拍,MIDI音高,时长,力度0到1,从0开始的轨号]。无论拍号分母，时间单位均为四分音符，总拍数=bars*分子*4/分母，从0起算，不能跨段。可同时发声，允许切分、自由节奏与休止。以准确、可辨认的乐思优先，不超过360个事件。仅输出数据。`
const n = (v, min, max, d) => (Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d)
const str = (v, d = '') => (typeof v === 'string' ? v.trim().slice(0, 80) : d)
function instrument(i) {
  const sampled = Number.isInteger(i?.program) && i.program >= 0 && i.program <= 128
  if (sampled) i = { ...i, wave: 'sine' }
  if (!i || !str(i.name) || !['sine', 'triangle', 'square', 'sawtooth', 'noise'].includes(i.wave))
    throw Error('乐器参数错误')
  const partials = Array.isArray(i.partials)
    ? i.partials.filter((x) => x > 0 && x <= 20 && Number.isFinite(x)).slice(0, 6)
    : []
  return {
    ...(sampled ? { program: i.program } : {}),
    name: str(i.name).slice(0, 12),
    wave: i.wave,
    partials: partials.length ? partials : [1],
    attack: n(i.attack, 0.002, 5, 0.02),
    decay: n(i.decay, 0.01, 6, 0.25),
    sustain: n(i.sustain, 0, 1, 0.4),
    release: n(i.release, 0.02, 8, 0.6),
    cutoff: n(i.cutoff, 40, 20000, 4500),
    pan: n(i.pan, -1, 1, 0),
    gain: n(i.gain, 0, 1, 0.6),
    bend: n(i.bend, -24, 24, 0),
    vibrato: n(i.vibrato, 0, 100, 0),
  }
}
export function parseScore(s, prev) {
  const meter = str(s.meter, prev?.meter)
  const match = /^(\d{1,2})\/(2|4|8|16)$/.exec(meter)
  const bpm = s.bpm ?? prev?.bpm,
    bars = s.bars ?? prev?.bars
  if (
    !match ||
    !Number.isInteger(bars) ||
    bars < 1 ||
    !Number.isFinite(bpm) ||
    bpm < 36 ||
    bpm > 200
  )
    throw Error('节拍参数错误')
  const beats = (bars * Number(match[1]) * 4) / Number(match[2])
  if ((beats * 60) / bpm < 6 || (beats * 60) / bpm > 110) throw Error('段落长度错误')
  const parts = s.instruments ?? prev?.instruments
  if (!Array.isArray(parts) || !parts.length || parts.length > 16) throw Error('缺少配器')
  const instruments = parts.map(instrument)
  if (!Array.isArray(s.notes) || !s.notes.length || s.notes.length > 360)
    throw Error('音符数量错误')
  const notes = []
  for (const e of s.notes) {
    if (!Array.isArray(e) || e.length !== 5 || !e.every(Number.isFinite)) continue
    const [t, m, d, v, k] = e
    if (
      t < 0 ||
      t >= beats ||
      m < 12 ||
      m > 120 ||
      d <= 0 ||
      v <= 0 ||
      !Number.isInteger(k) ||
      !instruments[k]
    )
      continue
    notes.push([t, m, Math.min(d, beats - t), Math.min(1, v), k])
  }
  if (!notes.length || notes.length < s.notes.length * 0.85) throw Error('音符超出拍数或轨号范围')
  return {
    name: str(s.name, prev?.name || '彼处').slice(0, 6),
    desc: str(s.desc),
    scene: Math.round(n(s.scene, 0, 4, prev?.scene || 0)),
    bpm,
    bars,
    meter,
    beats,
    key: str(s.key, prev?.key),
    texture: str(s.texture, prev?.texture),
    section: str(s.section),
    echo: n(s.echo, 0, 0.65, prev?.echo ?? 0.1),
    swing: n(s.swing, 0, 0.8, prev?.swing ?? 0),
    instruments,
    notes: notes.sort((a, b) => a[0] - b[0]),
  }
}
