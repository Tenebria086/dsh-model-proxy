import assert from 'node:assert/strict'
import { once } from 'node:events'
import http from 'node:http'
import net from 'node:net'
import test from 'node:test'
import { probeProxy } from '../src/probe.js'
import { buildProxyUrl } from '../src/rules.js'

const host = '127.0.0.1'

async function listen(server, address = host) {
  server.listen(0, address)
  await once(server, 'listening')
  return server.address().port
}

async function close(server) {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}

async function mockProxy(t, reply, address = host) {
  const sockets = new Set()
  const received = Promise.withResolvers()
  const disconnected = Promise.withResolvers()
  const data = []
  let connections = 0
  let replied = false
  const server = net.createServer(socket => {
    connections++
    sockets.add(socket)
    socket.once('close', () => {
      sockets.delete(socket)
      disconnected.resolve()
    })
    socket.on('error', () => socket.destroy())
    socket.on('data', chunk => {
      data.push(chunk)
      if (replied || !Buffer.concat(data).includes('\r\n\r\n')) return
      replied = true
      received.resolve()
      reply?.(socket)
    })
  })
  const port = await listen(server, address)
  t.after(async () => {
    for (const socket of sockets) socket.destroy()
    await close(server)
  })
  return {
    url: buildProxyUrl(address, port),
    received: received.promise,
    disconnected: disconnected.promise,
    request: () => Buffer.concat(data).toString('ascii'),
    connections: () => connections,
  }
}

function assertResult(result, code, status) {
  const { latencyMs, ...rest } = result
  assert.ok(Number.isFinite(latencyMs) && latencyMs >= 0)
  const expected = { ok: code === 'connected', code }
  if (status !== undefined) expected.status = status
  assert.deepEqual(rest, expected)
}

test('probes only the fixed CONNECT authority and closes the tunnel without sending data', { timeout: 2000 }, async t => {
  const proxy = await mockProxy(t, socket => socket.write('HTTP/1.1 200 Connection Established\r\n\r\nignored tunnel data'))
  const result = await probeProxy(proxy.url, { target: '127.0.0.1:80' })
  assertResult(result, 'connected', 200)
  await proxy.disconnected
  assert.equal(proxy.connections(), 1)
  assert.match(proxy.request(), /^CONNECT api\.openai\.com:443 HTTP\/1\.1\r\nHost: api\.openai\.com:443\r\nConnection: close\r\n\r\n$/i)
})

test('reports proxy authentication and other HTTP rejection statuses and closes each socket', { timeout: 2000 }, async t => {
  for (const [status, code] of [[407, 'auth'], [403, 'rejected'], [204, 'rejected'], [502, 'rejected']]) {
    const proxy = await mockProxy(t, socket => socket.write(
      'HTTP/1.1 ' + status + ' Mock status\r\nX-Proxy-Details: private\r\n\r\n',
    ))
    assertResult(await probeProxy(proxy.url), code, status)
    await proxy.disconnected
  }
})

test('reports an invalid HTTP response without exposing its content', { timeout: 2000 }, async t => {
  const proxy = await mockProxy(t, socket => socket.write('not HTTP and contains private data\r\n\r\n'))
  assertResult(await probeProxy(proxy.url), 'protocol')
  await proxy.disconnected
})

test('reports connection refusal at an unused loopback port', { timeout: 2000 }, async () => {
  const server = net.createServer()
  const port = await listen(server)
  await close(server)
  assertResult(await probeProxy(buildProxyUrl(host, port)), 'refused')
})

test('reports a connection that drops before an HTTP response as unreachable', { timeout: 2000 }, async t => {
  const proxy = await mockProxy(t, socket => socket.destroy())
  assertResult(await probeProxy(proxy.url), 'unreachable')
  await proxy.disconnected
})

test('times out and closes a proxy that sends an incomplete response', { timeout: 2000 }, async t => {
  const proxy = await mockProxy(t, socket => {
    socket.write('HTTP/1.1 200 Connection Established\r\n')
    const dribble = setInterval(() => socket.write('X-Pending: incomplete\r\n'), 10)
    socket.once('close', () => clearInterval(dribble))
  })
  assertResult(await probeProxy(proxy.url, { timeoutMs: 100 }), 'timeout')
  await proxy.disconnected
})

test('supports cancellation before dialing and while waiting for a proxy response', { timeout: 2000 }, async t => {
  const proxy = await mockProxy(t)
  const cancelled = AbortSignal.abort(new Error('private abort reason'))
  assertResult(await probeProxy(proxy.url, { signal: cancelled }), 'cancelled')
  const controller = new AbortController()
  const pending = probeProxy(proxy.url, { signal: controller.signal })
  await proxy.received
  controller.abort(new Error('private abort reason'))
  assertResult(await pending, 'cancelled')
  await proxy.disconnected
  assert.equal(proxy.connections(), 1)
})

test('rejects URLs that are not canonical HTTP proxy origins', { timeout: 2000 }, async t => {
  const proxy = await mockProxy(t)
  for (const candidate of [
    proxy.url + '/', proxy.url + '/path', proxy.url + '?query', proxy.url + '#fragment',
    proxy.url.replace('http:', 'https:'), proxy.url.replace('http:', 'socks5:'),
    proxy.url.replace('://', '://user:password@'), new URL(proxy.url),
    '', undefined,
  ]) {
    assertResult(await probeProxy(candidate), 'protocol')
  }
  assert.equal(proxy.connections(), 0)
})

test('ignores the global HTTP agent and the environment proxy configured for it', { timeout: 2000 }, async t => {
  const decoy = await mockProxy(t, socket => socket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n'))
  const proxy = await mockProxy(t, socket => socket.write('HTTP/1.1 200 Connection Established\r\n\r\n'))
  const restore = http.setGlobalProxyFromEnv({ HTTP_PROXY: decoy.url.replace('://', '://fake:credentials@') })
  try {
    assertResult(await probeProxy(proxy.url), 'connected', 200)
    await proxy.disconnected
    assert.equal(decoy.connections(), 0)
    assert.doesNotMatch(proxy.request(), /authorization|fake|credentials/i)
  } finally {
    restore()
  }
})

test('accepts the bracketed IPv6 URL emitted by the rule builder', { timeout: 2000 }, async t => {
  let proxy
  try {
    proxy = await mockProxy(t, socket => socket.write('HTTP/1.1 200 Connection Established\r\n\r\n'), '::1')
  } catch (error) {
    if (!['EADDRNOTAVAIL', 'EAFNOSUPPORT'].includes(error.code)) throw error
    t.skip('IPv6 loopback is unavailable')
    return
  }
  assertResult(await probeProxy(proxy.url), 'connected', 200)
  await proxy.disconnected
})
