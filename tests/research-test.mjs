import assert from 'node:assert/strict'
import { research } from '../research.mjs'
const config = { base: 'https://api.deepseek.com/v1', enabled: true, key: 'dummy' }
const signal = new AbortController().signal
const ask = (msg) =>
  research(config, '盛唐长安', signal, async (url, opts) => {
    const body = JSON.parse(opts.body)
    assert.equal(url, 'https://api.deepseek.com/chat/completions')
    assert.equal(body.model, 'deepseek-flash')
    assert.equal(body.thinking.type, 'enabled')
    assert.equal(body.tools[0].type, 'deepseek_web_search')
    assert.equal(body.messages[1].content, '盛唐长安')
    return Response.json({ choices: [{ finish_reason: 'stop', message: msg }] })
  })
const source = { title: 'Example', url: 'https://example.org/music' }
const msg = {
  content: '音乐资料',
  annotations: [{ type: 'url_citation', url_citation: source }],
  reasoning_content: 'unused',
}
assert.deepEqual(await ask(msg), { status: '引用来源', summary: '音乐资料', sources: [source] })
assert.deepEqual(
  (
    await ask({
      content: '资料',
      server_tool_calls: [
        { calls: [{ status: 'completed', sources: [source, { url: 'javascript:alert()' }] }] },
      ],
    })
  ).sources,
  [source],
)
assert.equal((await ask({ content: 'SKIP' })).summary, undefined)
assert.equal((await ask({ content: '未引用' })).summary, undefined)
assert.match(
  (await research(config, 'test', signal, async () => new Response('', { status: 429 }))).status,
  /429/,
)
assert.match(
  (await research({ ...config, base: 'https://example.org' }, 'test', signal)).status,
  /官方/,
)
console.log('Research PASS')
