import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

// Exercise the same Svelte state as the desktop app, with no network or installer.
const server = await createServer({
  configFile: false,
  plugins: [svelte({ configFile: false })],
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})

try {
  const { AppUpdates } = await server.ssrLoadModule('/src/lib/app-updates.svelte.ts')
  const calls = []
  let staged = null
  let failDownload = false
  const backend = {
    version: async () => '1.0.0',
    listen: async () => () => {},
    async call(command, args) {
      calls.push([command, args?.version])
      switch (command) {
        case 'prepared_app_release': return staged
        case 'list_app_releases': return [
          { version: '1.3.0', newer: true, installable: false },
          { version: '1.2.0', newer: true, installable: true },
          { version: '1.0.0', newer: false, installable: false },
        ]
        case 'download_app_release':
          if (failDownload) throw Error('Interrupted')
          staged = args.version
          return
        case 'install_app_release': return
        default: throw Error(command)
      }
    },
  }
  const updates = new AppUpdates(backend)
  await updates.loadLocal()
  assert.equal(updates.version, '1.0.0')
  assert.deepEqual(calls.splice(0), [['prepared_app_release', undefined]])

  await updates.check()
  assert.equal(updates.latest, '1.2.0')
  await updates.apply('1.3.0', () => true)
  assert.deepEqual(calls.splice(0), [['list_app_releases', undefined]])

  const download = ['download_app_release', '1.2.0']
  const install = ['install_app_release', '1.2.0']
  failDownload = true
  await updates.apply(updates.latest, () => true)
  assert.equal(updates.error, 'UPDATE_FAILED')
  assert.deepEqual(calls.splice(0), [download])

  failDownload = false
  const confirm = () => updates.apply(updates.latest, () => true)
  await Promise.all([confirm(), confirm()])
  assert.deepEqual(calls.splice(0), [download, install])

  // Opening a movie before the download finishes leaves the verified package ready.
  staged = null
  const playing = new AppUpdates(backend)
  await playing.check()
  await playing.apply(playing.latest, () => false)
  assert.equal(playing.prepared, '1.2.0')
  assert.deepEqual(calls.at(-1), download)

  staged = null
  const idle = new AppUpdates(backend)
  await idle.automatic(() => true)
  assert.equal(idle.prepared, '1.2.0')
  assert.equal(calls.some(([command]) => command === 'install_app_release'), false)
  calls.length = 0
  await idle.apply(idle.prepared, () => true)
  assert.deepEqual(calls, [install])
  console.log('Checked update discovery, confirmation, retry, playback and automatic downloads.')
} finally {
  await server.close()
}
