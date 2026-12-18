import { research, supportsSearch } from './research.mjs'
import http from 'node:http'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { payload, decode } from './response.mjs'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const port = Number(process.env.ELSE_PORT || 8794)
if (!Number.isInteger(port) || port < 0 || port > 65535)
  throw Error('ELSE_PORT 应为 0 到 65535 的整数')
const hasVault =
  process.platform === 'darwin' && existsSync(new URL('keychain-helper', import.meta.url))
const defaults = {
  base: 'https://api.openai.com/v1',
  model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
  key: process.env.OPENAI_API_KEY || '',
}
let config = { ...defaults, enabled: !!defaults.key }
function vault(action, value) {
  if (!hasVault) throw Error('当前未启用 macOS 钥匙串')
  return new Promise((resolve, reject) => {
    const child = execFile(
      fileURLToPath(new URL('keychain-helper', import.meta.url)),
      [action],
      (e, out) => (e ? reject(new Error('钥匙串操作失败')) : resolve(out)),
    )
    child.stdin.on('error', () => {})
    child.stdin.end(value)
  })
}
function settings(data) {
  let u
  try {
    u = new URL(data.base)
  } catch {
    throw Error('请填写完整的 API 地址')
  }
  if (
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    !(
      u.protocol === 'https:' ||
      (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))
    )
  )
    throw Error('远程接口需要 HTTPS，本地可用 HTTP。地址请勿附带密钥或参数')
  const base = u.href.replace(/\/+$/, '').replace(/\/chat\/completions$/, '')
  const model = String(data.model || '').trim()
  if (!model || model.length > 200) throw Error('请检查模型名称')
  const key = String(data.key || '').trim() || (base === config.base ? config.key : '')
  if (!key && u.protocol === 'https:') throw Error('请输入该地址的 API 密钥')
  return { base, model, key, enabled: true }
}
function info() {
  return {
    version: 6,
    hasVault,
    canSearch: supportsSearch(config),
    base: config.base,
    model: config.model,
    hasKey: !!config.key,
    auto: config.enabled,
  }
}
async function generate(c, input, signal) {
  let correction = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetch(c.base + '/chat/completions', {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        ...(c.key ? { Authorization: 'Bearer ' + c.key } : {}),
      },
      body: JSON.stringify(payload(c, input, correction)),
      signal: AbortSignal.any([signal, AbortSignal.timeout(300000)]),
    })
    if (!r.ok)
      throw Error(
        'API ' +
          r.status +
          ' · ' +
          ({
            401: '请检查密钥',
            403: '没有访问权限',
            404: '检查地址和模型',
            429: '检查额度或频率限制',
          }[r.status] || '请检查接口和模型'),
      )
    let response
    try {
      response = await r.json()
    } catch {
      throw Error('接口返回的内容不是 JSON，请检查地址')
    }
    try {
      const score = decode(response, input.previous?.[0])
      const sounded = score.notes.filter((e) => score.instruments[e[4]].gain > 0)
      const span =
        ((Math.max(...sounded.map((e) => e[0] + e[2])) - Math.min(...sounded.map((e) => e[0]))) *
          60) /
        score.bpm
      if (!sounded.length || span < Math.min(40, (input.targetSeconds || 0) * 0.65))
        throw Error('模型乐谱实际覆盖时间太短，请增加小节和后段音符')
      return score
    } catch (e) {
      if (attempt || (!e.message.startsWith('模型') && !e.message.startsWith('输出'))) throw e
      correction = e.message
    }
  }
}
const server = http
  .createServer(async (req, res) => {
    const send = (obj, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(obj))
    }
    try {
      const host = '127.0.0.1:' + server.address().port
      if (
        req.headers.host !== host ||
        (req.headers.origin && req.headers.origin !== 'http://' + host)
      )
        return send({}, 403)
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      )
      res.setHeader('Cache-Control', 'no-store')
      const path = req.url
      if (path === '/samples.sf2') {
        res.setHeader('Content-Type', 'application/octet-stream')
        res.setHeader('Cache-Control', 'private, max-age=86400')
        return res.end(await readFile(new URL('GeneralUser-GS.sf2', import.meta.url)))
      }
      if (['/', '/bank.js', '/music.js', '/land.js', '/settings.js'].includes(path)) {
        res.setHeader('Content-Type', path === '/' ? 'text/html;charset=utf-8' : 'text/javascript')
        return res.end(
          await readFile(new URL(path === '/' ? 'index.html' : path.slice(1), import.meta.url)),
        )
      }
      if (path === '/mode') return send(info())
      if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json')
        return send({}, 400)
      let body = ''
      for await (let chunk of req.setEncoding('utf8')) {
        body += chunk
        if (body.length > 100000) return send({}, 413)
      }
      const data = JSON.parse(body)
      if (path === '/forget') {
        await vault('forget')
        config = { ...defaults, key: '', enabled: false }
        return send(info())
      }
      if (path === '/load') {
        const saved = await vault('read')
        if (!saved) throw Error('钥匙串中没有已保存的配置')
        config = settings(JSON.parse(saved))
        return send(info())
      }
      if (path === '/save') {
        const next = settings(data)
        if (data.remember) await vault('save', JSON.stringify(next))
        config = next
        return send(info())
      }
      if (path === '/research') {
        if (typeof data.prompt !== 'string' || !data.prompt.trim()) return send({}, 400)
        const stop = new AbortController()
        res.on('close', () => stop.abort())
        return send(await research(config, data.prompt, stop.signal))
      }
      if (!['/test', '/compose'].includes(path)) return send({}, 404)
      const test = path === '/test',
        c = test ? settings(data) : config
      if (!c.enabled) throw Error('请先配置 API')
      const stop = new AbortController()
      res.on('close', () => stop.abort())
      const score = await generate(c, test ? { prompt: '清晨的湖面' } : data, stop.signal)
      send(test ? { count: score.notes.length } : score)
    } catch (e) {
      send(
        {
          error:
            e.name === 'TimeoutError'
              ? '模型响应超时'
              : e.name === 'Error'
                ? e.message
                : '请求失败，请检查网络和接口地址',
        },
        400,
      )
    }
  })
  .listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port))
