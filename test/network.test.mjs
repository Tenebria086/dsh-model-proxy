import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import path from 'node:path'
import tls from 'node:tls'
import { getGlobalDispatcher, ProxyAgent, setGlobalDispatcher } from 'undici'
import { apply, Config } from '../index.js'

const host = '127.0.0.1'

// Generate a one-day localhost certificate in memory. Node runs test files in
// separate processes. Never install a root certificate or turn off TLS checks.
function localhostCertificate() {
  let openssl = 'openssl'
  if (process.platform === 'win32') {
    const git = execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim()
    const bundled = path.resolve(git, '../../../usr/bin/openssl.exe')
    if (existsSync(bundled)) openssl = bundled
  }
  const pem = execFileSync(openssl, [
    'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256',
    '-nodes', '-keyout', '-', '-out', '-', '-days', '1', '-subj', '/CN=localhost',
    '-addext', 'subjectAltName=IP:127.0.0.1',
  ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const cert = pem.slice(pem.indexOf('-----BEGIN CERTIFICATE-----'))
  return { key: pem, cert }
}

async function listen(server) {
  server.listen(0, host)
  await once(server, 'listening')
  return server.address().port
}

test('Host routing over real CONNECT tunnels with an existing default proxy', { timeout: 20000 }, async t => {
  const identity = localhostCertificate()
  const trusted = tls.getCACertificates()
  tls.setDefaultCACertificates([identity.cert])
  const routes = new Map()
  const sockets = new Set()
  const servers = []
  const hits = []
  const original = getGlobalDispatcher()
  let previous
  let dispose
  t.after(async () => {
    await dispose?.()
    setGlobalDispatcher(original)
    await previous?.destroy()
    for (const socket of sockets) socket.destroy()
    await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))))
    tls.setDefaultCACertificates(trusted)
  })

  const origin = https.createServer(identity, (req, res) => {
    const route = routes.get(req.socket.remotePort) ?? 'direct'
    hits.push(route)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    res.end('data: ' + route + '\n\n')
  })
  // Only an opening handshake and a route label are needed. Keep the socket
  // open to model the SDK's session cache while other rules take effect.
  origin.on('upgrade', (req, socket) => {
    const route = routes.get(socket.remotePort) ?? 'direct'
    const accept = createHash('sha1')
      .update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64')
    sockets.add(socket)
    socket.once('close', () => sockets.delete(socket))
    socket.on('error', () => socket.destroy())
    socket.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n' +
      'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n')
    socket.write(Buffer.concat([Buffer.from([0x81, route.length]), Buffer.from(route)]))
  })
  servers.push(origin)
  const port = await listen(origin)
  const endpoint = 'https://' + host + ':' + port + '/model'

  async function proxy(name) {
    const server = http.createServer()
    servers.push(server)
    server.on('connect', (req, client) => {
      if (name === 'refuse' || req.url !== host + ':' + port) {
        client.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
        return
      }
      const upstream = net.connect(port, host, () => {
        const source = upstream.localPort
        routes.set(source, name)
        upstream.once('close', () => routes.delete(source))
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        client.pipe(upstream).pipe(client)
      })
      for (const socket of [client, upstream]) {
        sockets.add(socket)
        socket.on('error', () => socket.destroy())
        socket.once('close', () => {
          sockets.delete(socket)
          if (socket === client) upstream.destroy()
          else client.destroy()
        })
      }
    })
    return listen(server)
  }

  const a = await proxy('A')
  const b = await proxy('B')
  const refuse = await proxy('refuse')
  previous = new ProxyAgent('http://' + host + ':' + await proxy('default'))
  setGlobalDispatcher(previous)
  const rules = [
    { match: 'route/a', port: a }, { match: 'route/b', port: b },
    { match: 'route/d', mode: 'direct' }, { match: 'route/fail', port: refuse },
  ]
  let live = Config({ rules }).rules.get()
  const hooks = new Map()
  let handle
  apply({
    on: (name, callback) => hooks.set(name, callback),
    effect: install => { dispose = install() },
    inject: (_names, setup) => setup({
      connection: { rpc: { handle: (_name, listener) => { handle = listener } } },
      effect: install => t.after(install()),
    }),
    logger: () => ({ warn: message => assert.fail(message) }),
  }, { rules: { get: () => live } })

  async function rpc(method, payload = {}) {
    const result = await handle(method, payload, new AbortController().signal, { principal: { kind: 'owner' } })
    assert.ok(result.ok)
    return result.value
  }

  const request = async () => {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(5000) })
    return (await response.text()).trim().slice(6)
  }
  async function* lazy() { yield await request() }
  const call = (model, next = lazy) => hooks.get('llm/stream')({ provider: 'route', model }, next)
  const read = async model => (await Array.fromAsync(call(model)))[0]

  await t.test('concurrent requests, direct override, and an unmatched request stay isolated', async () => {
    const actual = await Promise.all(Array.from({ length: 20 }, () => Promise.all(['a', 'b', 'd', 'none'].map(read))))
    for (const row of actual) assert.deepEqual(row, ['A', 'B', 'direct', 'default'])
  })

  await t.test('previews and all 80 log entries agree with the observed tunnel choices', async () => {
    const { entries } = await rpc('logs')
    assert.equal(entries.length, 80)
    for (const [model, mode, index, port] of [
      ['a', 'proxy', 0, a], ['b', 'proxy', 1, b], ['d', 'direct', 2], ['none', 'default', null],
    ]) {
      const preview = await rpc('preview', { provider: 'route', model })
      assert.equal(preview.index, index)
      assert.equal(preview.mode, mode)
      assert.equal(preview.proxyUrl, port ? 'http://' + host + ':' + port : null)
      const matching = entries.filter(row => row.model === model)
      assert.equal(matching.length, 20)
      for (const row of matching) {
        assert.equal(row.status, 'success')
        for (const key of ['index', 'mode', 'match', 'proxyUrl']) assert.equal(row[key], preview[key])
      }
    }
  })

  await t.test('an unmatched nested stream does not inherit the outer route', async () => {
    const nested = call('a', async function* () {
      yield await read('none')
      yield await read('b')
      yield await read('d')
      yield await request()
    })
    assert.deepEqual(await Array.fromAsync(nested), ['default', 'B', 'direct', 'A'])
  })

  await t.test('a rejected CONNECT never falls back to another route', async () => {
    hits.length = 0
    await assert.rejects(read('fail'), /fetch failed/)
    assert.deepEqual(hits, [])
    assert.equal((await rpc('logs')).entries[0].status, 'error')
  })

  await t.test('a cached WSS session stays available only to unmatched Codex requests', async () => {
    let socket
    let cached
    const models = {
      getModel: () => ({ api: 'openai-codex-responses' }),
      streamSimple(model, context, options) {
        if (options.transport === 'sse') return request()
        if (!cached) {
          socket = new WebSocket(endpoint.replace('https:', 'wss:'))
          cached = once(socket, 'message', { signal: AbortSignal.timeout(5000) }).then(([event]) => event.data)
        }
        return cached
      },
    }
    const adapter = {
      async *streamWithSnapshot(options, snapshot) {
        const client = snapshot.models
        yield await client.streamSimple(client.getModel(), {}, { sessionId: options.sessionId, transport: 'auto' })
      },
    }
    const runtime = { adapters: new Map([['route', { adapter }]]) }
    const seen = []
    for (const model of ['none', 'a', 'b', 'd', 'none']) {
      const options = { provider: 'route', model, sessionId: 'one-session' }
      const stream = hooks.get('llm/stream').call(runtime, options, () => adapter.streamWithSnapshot(options, { models }))
      for await (const route of stream) seen.push(route)
    }
    assert.equal(socket.readyState, WebSocket.OPEN)
    assert.deepEqual(seen, ['default', 'A', 'B', 'direct', 'default'])
  })

  await t.test('a stream already selected on A survives changing a rule to B and then direct', async () => {
    await rpc('clear')
    const old = call('a')
    for (const [rule, expected] of [[{ port: b }, 'B'], [{ mode: 'direct' }, 'direct']]) {
      live = Config({ rules: [{ match: 'route/a', ...rule }] }).rules.get()
      hooks.get('loader/volatile-update')([['rules']])
      assert.equal(await read('a'), expected)
    }
    assert.deepEqual(await Array.fromAsync(old), ['A'])
    assert.equal(await request(), 'default')
    assert.deepEqual((await rpc('logs')).entries.map(row => row.proxyUrl), [
      null, 'http://' + host + ':' + b, 'http://' + host + ':' + a,
    ])
  })
})
