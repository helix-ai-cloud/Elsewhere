import { payload, decode } from '../response.mjs'
import { parseScore } from '../score.mjs'
import http from 'node:http'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { score } from './fixture.mjs'
const mixed = parseScore({
  ...score,
  instruments: [{ name: '钢琴', program: 0 }, { name: '鼓', program: 128 }, score.instruments[1]],
})
assert.deepEqual(
  mixed.instruments.map((i) => i.program),
  [0, 128, undefined],
)
assert.equal(parseScore({ ...mixed, instruments: undefined }, mixed).instruments[0].program, 0)
const req = payload({ base: 'https://api.deepseek.com/v1', model: 'deepseek-v4-flash' }, {})
assert.equal(req.response_format.type, 'json_object')
assert.equal(req.thinking.type, 'enabled')
assert.equal(req.max_tokens, 32768)
const retryPayload = payload(
  { base: 'https://api.deepseek.com', model: 'deepseek-v4-flash' },
  { targetSeconds: 90 },
  '输出被截断',
)
assert.equal(retryPayload.max_tokens, 65536)
assert.equal(retryPayload.thinking.type, 'enabled')
assert.equal(JSON.parse(retryPayload.messages[1].content).targetSeconds, 90)
const reply = (content, finish_reason = 'stop') => ({
  choices: [{ message: { content }, finish_reason }],
})
assert.throws(() => decode(reply('    ')), /空内容/)
assert.throws(() => decode(reply('{', 'length')), /截断/)
assert.deepEqual(decode(reply(JSON.stringify(score) + '   ', 'length')), score)
assert.throws(
  () =>
    decode({
      ...reply('{', 'length'),
      usage: { completion_tokens: 16384, completion_tokens_details: { reasoning_tokens: 12000 } },
    }),
  /总输出 16384 · 思考 12000/,
)
assert.throws(() => decode(reply('abc')), /JSON/)
const repaired = decode(
  reply(
    JSON.stringify({
      ...mixed,
      bpm: '100',
      meter: '5 / 4',
      notes: [
        ['0', '62', '1', 85, 1],
        [4, 60, 1, 90, 3],
      ],
    }),
  ),
)
assert.equal(repaired.notes[1][4], 2)
assert.equal(repaired.notes[0][3], 85 / 127)
const server = spawn(process.execPath, ['server.mjs'], {
  env: { ...process.env, ELSE_PORT: '0', OPENAI_API_KEY: '' },
})
let seen = []
const mock = http.createServer(async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk
  const data = JSON.parse(body)
  seen.push([req.url, req.headers.authorization, JSON.parse(data.messages[1].content)])
  if (data.model === 'retry' && !data.messages[0].content.includes('上次输出未通过校验'))
    return res.end(JSON.stringify(reply('  ')))
  if (data.model === 'limit' && !data.messages[0].content.includes('紧凑 JSON'))
    return res.end(JSON.stringify(reply('{', 'length')))
  if (data.model === 'bad') {
    res.writeHead(401)
    return res.end()
  }
  res.end(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify(data.model === 'invalid' ? {} : score) } }],
    }),
  )
})
try {
  const url = String((await once(server.stdout, 'data'))[0]).trim()
  mock.listen(0, '127.0.0.1')
  await once(mock, 'listening')
  const config = {
    base: 'http://127.0.0.1:' + mock.address().port + '/v1/chat/completions',
    key: 'dummy-token',
    model: 'music',
  }
  const call = async (path, data) =>
    (
      await fetch(
        url + '/' + path,
        data
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data),
            }
          : {},
      )
    ).json()
  assert.equal((await call('test', config)).count, 3)
  assert.equal((await call('mode')).auto, false)
  assert.equal((await call('save', config)).auto, true)
  assert(!JSON.stringify(await call('mode')).includes(config.key))
  const first = await call('compose', { prompt: '火山' })
  assert.deepEqual(first, score)
  await call('compose', { prompt: '火山', previous: [first] })
  assert.deepEqual(seen[2], [
    '/v1/chat/completions',
    'Bearer dummy-token',
    { prompt: '火山', previous: [score] },
  ])
  assert.match((await call('test', { ...config, model: 'bad' })).error, /401/)
  assert.match((await call('test', { ...config, model: 'invalid' })).error, /有效乐谱/)
  assert.match(
    (await call('test', { ...config, base: 'https://example.com', key: '' })).error,
    /密钥/,
  )
  const before = seen.length
  assert.equal((await call('test', { ...config, model: 'retry' })).count, 3)
  assert.equal(seen.length, before + 2)
  await call('test', { ...config, model: 'invalid' })
  assert.equal(seen.length, before + 4)
  assert.equal((await call('test', { ...config, model: 'limit' })).count, 3)
  assert.equal(seen.length, before + 6)
  const short = await call('compose', { prompt: 'test', targetSeconds: 60 })
  assert.match(short.error, /覆盖时间太短/)
  const long = parseScore({
    ...score,
    bars: 30,
    notes: Array.from({ length: 300 }, (_, j) => [j * 0.5, 62, 0.5, 0.55, 0]),
  })
  assert.equal((long.beats * 60) / long.bpm, 90)
  assert.equal(long.notes.length, 300)
  console.log('PASS')
} finally {
  server.kill()
  mock.close()
}
