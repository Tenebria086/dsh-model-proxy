import test from 'node:test'
import assert from 'node:assert/strict'
import { buildProxyUrl, compileRules, parseMatch, selectRule } from '../src/rules.js'

test('provider-only rule matches every model and ignores provider case', () => {
  const { rules, invalid } = compileRules([{ match: 'OpenAI', mode: 'proxy', host: '127.0.0.1', port: 44428 }])
  assert.deepEqual(invalid, [])
  assert.equal(rules[0].proxyUrl, 'http://127.0.0.1:44428')
  assert.ok(selectRule(rules, 'openai', 'gpt-6-luna'))
  assert.ok(selectRule(rules, 'OPENAI', 'anything'))
  assert.equal(selectRule(rules, 'deepseek-official', 'deepseek-chat'), undefined)
})

test('provider/model rule matches only that model and supports globs', () => {
  const { rules } = compileRules([{ match: 'openai/gpt-*', mode: 'proxy', host: '127.0.0.1', port: 7890 }])
  assert.ok(selectRule(rules, 'openai', 'gpt-6-luna'))
  assert.ok(selectRule(rules, 'openai', 'gpt-35'))
  assert.equal(selectRule(rules, 'openai', 'o3'), undefined)
  assert.equal(selectRule(rules, 'openai', 'GPT-6-luna'), undefined)
  assert.equal(selectRule(rules, 'azure', 'gpt-6-luna'), undefined)
})

test('model ids containing slashes stay in the model segment', () => {
  const { rules } = compileRules([{ match: 'openrouter/anthropic/claude-*', mode: 'proxy', host: 'localhost', port: 1080 }])
  assert.ok(selectRule(rules, 'openrouter', 'anthropic/claude-sonnet'))
  assert.equal(selectRule(rules, 'openrouter', 'openai/gpt-6'), undefined)
})

test('wildcards work in both segments', () => {
  const { rules } = compileRules([{ match: '*/*', mode: 'direct' }])
  assert.equal(rules.length, 1)
  assert.ok(selectRule(rules, 'anything', 'anything'))
  assert.ok(selectRule(rules, 'another-provider', 'some-model'))
})

test('first matching rule wins', () => {
  const proxyFirst = compileRules([
    { match: 'openai', mode: 'proxy', host: '127.0.0.1', port: 44428 },
    { match: 'openai/gpt-6-luna', mode: 'direct' },
  ]).rules
  assert.equal(selectRule(proxyFirst, 'openai', 'gpt-6-luna').proxyUrl, 'http://127.0.0.1:44428')

  const directFirst = compileRules([
    { match: 'openai/gpt-6-luna', mode: 'direct' },
    { match: 'openai', mode: 'proxy', host: '127.0.0.1', port: 44428 },
  ]).rules
  assert.equal(selectRule(directFirst, 'openai', 'gpt-6-luna').mode, 'direct')
  assert.equal(selectRule(directFirst, 'openai', 'gpt-other').proxyUrl, 'http://127.0.0.1:44428')
})

test('invalid rules are skipped with diagnostics', () => {
  const { rules, invalid } = compileRules([
    { match: '', mode: 'proxy', host: '127.0.0.1', port: 7890 },
    { match: '/model', mode: 'proxy', host: '127.0.0.1', port: 7890 },
    { match: 'openai/', mode: 'proxy', host: '127.0.0.1', port: 7890 },
    { match: 'openai', mode: 'proxy', host: '127.0.0.1', port: 0 },
    { match: 'openai', mode: 'proxy', host: '127.0.0.1', port: 70000 },
    { match: 'openai', mode: 'proxy', host: 'bad/host', port: 7890 },
    { match: 'deepseek-official', mode: 'direct' },
    { match: 'groq', mode: 'magic' },
    null,
  ])
  assert.equal(rules.length, 1)
  assert.equal(rules[0].mode, 'direct')
  assert.equal(invalid.length, 8)
})

test('buildProxyUrl validates and formats', () => {
  assert.equal(buildProxyUrl('127.0.0.1', 44428), 'http://127.0.0.1:44428')
  assert.equal(buildProxyUrl(' localhost ', '7890'), 'http://localhost:7890')
  assert.equal(buildProxyUrl('::1', 7890), 'http://[::1]:7890')
  assert.equal(buildProxyUrl('[::1]', 7890), 'http://[::1]:7890')
  for (const [host, port] of [['', 7890], ['http://x', 7890], ['a b', 7890], ['u@h', 7890], ['host', 0], ['host', 65536], ['host', 1.5], ['host', 'abc']]) {
    assert.throws(() => buildProxyUrl(host, port))
  }
})

test('parseMatch rejects empty segments', () => {
  assert.equal(parseMatch(''), undefined)
  assert.equal(parseMatch('   '), undefined)
  assert.equal(parseMatch('/gpt'), undefined)
  assert.equal(parseMatch('openai/'), undefined)
  assert.ok(parseMatch('openai'))
  assert.ok(parseMatch('openai/gpt-6'))
})
