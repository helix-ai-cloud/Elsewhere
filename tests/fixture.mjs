import { parseScore } from '../score.mjs'
export const score = parseScore({
  name: '纸风筝',
  desc: '试验',
  key: 'D',
  bpm: 100,
  meter: '5/4',
  bars: 8,
  section: '起',
  texture: '复调',
  swing: 0.15,
  echo: 0.3,
  instruments: [
    { name: '冰弦', wave: 'triangle', pan: 0.2, vibrato: 4 },
    { name: '砂', wave: 'noise', gain: 0.1 },
    { name: '银管', wave: 'sine', partials: [1, 2.7], bend: 2 },
  ],
  notes: [
    [0, 60, 2, 0.5, 0],
    [1, 70, 1, 0.4, 1],
    [4, 55, 4, 0.6, 2],
  ],
})
