import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
for (const dir of ['.', 'tests', 'scripts']) {
  for (const file of readdirSync(dir).filter((f) => /\.m?js$/.test(f)))
    execFileSync(process.execPath, ['--check', dir + '/' + file])
}
const hash = createHash('sha256').update(readFileSync('GeneralUser-GS.sf2')).digest('hex')
assert.equal(hash, '9575028c7a1f589f5770fccc8cff2734566af40cd26ed836944e9a5152688cfe')
console.log('Syntax and SoundFont checksum PASS')
