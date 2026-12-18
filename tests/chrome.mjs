import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, createReadStream } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { once } from 'node:events'

// OfflineAudioContext runs on a separate thread. Wait for the rendered result
// instead of assuming that a virtual clock deadline also finishes audio work.
export async function runPage(source, budget) {
  const dir = mkdtempSync(join(tmpdir(), 'elsewhere-test-'))
  const chrome =
    process.env.CHROME_BIN ||
    (process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : 'google-chrome')
  let child, timer
  const server = createServer()
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const origin = 'http://127.0.0.1:' + server.address().port
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Error('Chrome test timed out')), budget + 15000)
      server.on('request', (req, res) => {
        if (req.headers.host !== new URL(origin).host) {
          res.writeHead(403).end()
          return
        }
        if (req.url === '/') {
          res.setHeader('Content-Type', 'text/html;charset=utf-8')
          res.end(
            source +
              `<script>
          const initial=document.title
          const check=setInterval(()=>{
            if(document.title===initial)return
            clearInterval(check)
            navigator.sendBeacon('/result',document.title)
          },20)
          </script>`,
          )
        } else if (req.url === '/bank') {
          createReadStream('GeneralUser-GS.sf2').pipe(res)
        } else if (req.url === '/result' && req.headers.origin === origin) {
          let data = ''
          req
            .setEncoding('utf8')
            .on('data', (s) => (data += s))
            .on('end', () => {
              res.end()
              resolve(data)
            })
        } else res.writeHead(404).end()
      })
      child = spawn(
        chrome,
        [
          '--headless',
          '--disable-background-networking',
          '--no-first-run',
          '--user-data-dir=' + dir,
          '--mute-audio',
          '--autoplay-policy=no-user-gesture-required',
          origin,
        ],
        { stdio: 'ignore' },
      )
      child.once('error', reject)
      child.once('exit', (code) => reject(Error('Chrome exited: ' + code)))
    })
  } finally {
    clearTimeout(timer)
    server.close()
    server.closeAllConnections()
    if (child?.pid && child.exitCode === null && !child.signalCode) {
      const exited = once(child, 'exit')
      child.kill()
      await exited
    }
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  }
}
