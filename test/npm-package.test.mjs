import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const readSource = file => readFile(new URL('../' + file, import.meta.url), 'utf8')

test('the npm package, client loader and Cordis patch agree on the public plugin name', async () => {
  const [manifestText, client, patch] = await Promise.all([
    readSource('package.json'), readSource('client.js'), readSource('cordis.patch.yml'),
  ])
  const manifest = JSON.parse(manifestText)

  assert.equal(manifest.name, 'dsh-model-proxy-router')
  assert.equal(client.match(/window\.__ModuleLoader__\.load\(\{\s*id: '([^']+)'/)?.[1], manifest.name)
  assert.equal(patch.match(/^- insert:\r?\n[ \t]+- id: model-proxy\r?\n[ \t]+name: '([^']+)'/m)?.[1], manifest.name)
  assert.match(patch, /^[ \t]+port: 7890\s*$/m)
  assert.notEqual(manifest.private, true)
  assert.deepEqual([...manifest.files].sort(), [
    'index.js', 'client.js', 'src/*.js', 'locale/*.json', 'cordis.patch.yml',
    'LICENSE', 'README.md', 'README.en.md', 'icon.svg',
  ].sort())
})
