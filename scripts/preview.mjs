import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const dir = mkdtempSync(join(tmpdir(), 'elsewhere-preview-'))
const server = spawn(process.execPath, ['server.mjs'], {
  env: { ...process.env, ELSE_PORT: '0', OPENAI_API_KEY: '' },
})
try {
  const url = String((await once(server.stdout, 'data'))[0]).trim()
  const chrome =
    process.env.CHROME_BIN ||
    (process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : 'google-chrome')
  const child = spawn(
    chrome,
    [
      '--headless',
      '--disable-background-networking',
      '--no-first-run',
      '--user-data-dir=' + dir,
      '--mute-audio',
      '--window-size=1360,850',
      '--virtual-time-budget=2200',
      '--screenshot=docs/preview.png',
      url,
    ],
    { stdio: 'ignore', timeout: 30000 },
  )
  const [code] = await once(child, 'exit')
  if (code !== 0) throw Error('Screenshot failed')
} finally {
  server.kill()
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
}
