import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkAddress, METADATA_PATH, parseHost } from '../scripts/lib/address.mjs'
import { runHook } from '../scripts/lib/run.mjs'
import { claudeEnv, contextOf } from './helpers.mjs'

const metadata = JSON.stringify({ resource: 'https://acme.volobox.net/mcp/core', authorization_servers: ['https://acme.volobox.net/'] })
const answer = (body, status = 200) => async () => new Response(status === 204 ? null : body, { status })
const fails = (code) => async () => {
  throw new TypeError('fetch failed', { cause: { code } })
}
const start = (env, fetchImpl, { host = 'claude', source = 'startup' } = {}) =>
  runHook({ host, event: 'session-start', input: JSON.stringify({ session_id: 's1', source }), env, fetchImpl, trustSystem: () => false })
const never = async () => assert.fail('no request expected')

test('a healthy address says nothing, after one plain request', async (t) => {
  const requests = []
  const output = await start(claudeEnv(t), async (url, options) => {
    requests.push({ url, options })
    return new Response(metadata)
  })
  assert.equal(output, undefined)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, `https://acme.volobox.net${METADATA_PATH}`)
  assert.equal(requests[0].options.redirect, 'manual')
  assert.deepEqual(Object.keys(requests[0].options.headers), ['accept'])
})

test('a missing address points at the setup skill, without a request', async (t) => {
  for (const extra of [{}, { VOLOBOX_MCP_HOST: 'acme.volobox.net' }]) {
    const output = await start(claudeEnv(t, { CLAUDE_PLUGIN_OPTION_INSTANCE_HOST: undefined, ...extra }), never)
    assert.match(contextOf(output), /no Volobox address yet.*AI apps.*setup skill/)
  }
})

test('an address with a scheme, a path or a space is named as such, with its source', async (t) => {
  for (const value of ['https://acme.volobox.net', 'acme.volobox.net/', 'acme.volobox.net/mcp', ' acme.volobox.net', 'a b', 'user@acme.net', 'acme.net:99999']) {
    assert.match(contextOf(await start(claudeEnv(t, { CLAUDE_PLUGIN_OPTION_INSTANCE_HOST: value }), never)), /in the plugin settings is not a host name/, value)
  }
  assert.match(contextOf(await start(claudeEnv(t, { VOLOBOX_MCP_HOST: '' }), never)), /VOLOBOX_MCP_HOST environment variable is not a host name/)
})

test('an older instance is told apart from one that cannot be reached', async (t) => {
  const older = [answer('', 404), answer('<!doctype html><title>Volobox</title>'), answer('{"resource":"https://acme.volobox.net/mcp"}'), answer('', 302)]
  for (const response of older) assert.match(contextOf(await start(claudeEnv(t), response)), /\/mcp\/core.*update by its administrator/)
  for (const code of ['ENOTFOUND', 'ECONNREFUSED']) assert.match(contextOf(await start(claudeEnv(t), fails(code))), /could not reach acme\.volobox\.net.*VPN/)
  assert.match(contextOf(await start(claudeEnv(t), answer('', 503))), /server error right now/)
})

test('a slow address does not hold the session', async () => {
  const hangs = (url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  // Keeps the process alive: the timer of AbortSignal.timeout does not.
  const alive = setTimeout(() => {}, 5000)
  assert.deepEqual(await checkAddress('acme.volobox.net', { fetchImpl: hangs, timeoutMs: 20 }), { state: 'unreachable', host: 'acme.volobox.net' })
  clearTimeout(alive)
})

test('a certificate Node does not trust is no reason to speak', async (t) => {
  for (const code of ['DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE']) {
    assert.equal(await start(claudeEnv(t, { CLAUDE_PLUGIN_OPTION_INSTANCE_HOST: 'localhost:8443' }), fails(code)), undefined)
  }
})

test('only a fresh start is checked', async (t) => {
  for (const source of ['resume', 'clear', 'compact']) assert.equal(await start(claudeEnv(t), never, { source }), undefined)
})

test('a preference switch that is not at its default is said at the start, and again after the session forgot', async (t) => {
  const healthy = answer(metadata)
  for (const off of [{ CLAUDE_PLUGIN_OPTION_PREFERENCES: 'false' }, { VOLOBOX_PLUGIN_PREFERENCES: 'off' }, { VOLOBOX_PLUGIN_PREFERENCES: 'off', VOLOBOX_PLUGIN_WRITING_VOICE: 'on' }]) {
    for (const source of ['startup', 'clear', 'compact']) {
      const text = contextOf(await start(claudeEnv(t, off), healthy, { source }))
      assert.match(text, /^The person turned "Remember my Volobox preferences" off\. Save no preference .* anywhere, not in the memory of this app either/, source)
      assert.doesNotMatch(text, /writing voice/)
    }
  }
  for (const on of [{ CLAUDE_PLUGIN_OPTION_WRITING_VOICE: 'true' }, { VOLOBOX_PLUGIN_WRITING_VOICE: 'on' }]) {
    assert.match(contextOf(await start(claudeEnv(t, on), healthy)), /"Learn my writing voice" on/)
  }
  for (const silent of [{}, { CLAUDE_PLUGIN_OPTION_PREFERENCES: 'true', CLAUDE_PLUGIN_OPTION_WRITING_VOICE: 'false' }, { CLAUDE_PLUGIN_OPTION_WRITING_VOICE: 'true', VOLOBOX_PLUGIN_WRITING_VOICE: 'off' }, { VOLOBOX_PLUGIN_PREFERENCES: 'off', VOLOBOX_PLUGIN_HOOKS: 'off' }]) {
    assert.equal(await start(claudeEnv(t, silent), healthy), undefined, JSON.stringify(silent))
  }
})

test('the switch and a problem with the address arrive together', async (t) => {
  const text = contextOf(await start(claudeEnv(t, { VOLOBOX_PLUGIN_PREFERENCES: 'off' }), answer('', 503)))
  assert.match(text, /preferences" off[\s\S]*\n\n[\s\S]*server error/)
})

test('the switch reaches every app that has a session start hook', async (t) => {
  const env = { ...claudeEnv(t, { VOLOBOX_PLUGIN_PREFERENCES: 'off' }), CLAUDE_PLUGIN_ROOT: undefined, CLAUDE_PLUGIN_OPTION_INSTANCE_HOST: undefined }
  assert.match((await start(env, never, { host: 'grok-build', source: undefined })).additional_context, /preferences" off/)
  assert.match((await start(env, never, { host: 'antigravity', source: undefined })).injectSteps[0].userMessage, /preferences" off/)
})

test('hosts that keep their address to themselves stay silent, and check it when the variable names it', async (t) => {
  const cursor = { CLAUDE_PLUGIN_OPTION_INSTANCE_HOST: undefined, CURSOR_PLUGIN_ROOT: '/plugin' }
  assert.equal(await start(claudeEnv(t, cursor), never, { host: 'grok-build', source: undefined }), undefined)
  const named = await start(claudeEnv(t, { ...cursor, VOLOBOX_MCP_HOST: 'acme.volobox.net' }), fails('ENOTFOUND'), { host: 'grok-build', source: undefined })
  assert.match(named.additional_context, /could not reach/)
  const env = { CLAUDE_PLUGIN_DATA: claudeEnv(t).CLAUDE_PLUGIN_DATA, VOLOBOX_MCP_HOST: 'acme.volobox.net' }
  const antigravity = await start(env, answer('', 404), { host: 'antigravity', source: undefined })
  assert.match(antigravity.injectSteps[0].userMessage, /mcp\/core/)
})

test('host names', () => {
  for (const host of ['acme.volobox.net', 'localhost:8443', '10.0.0.4', '[::1]:8443', 'volobox']) assert.equal(parseHost(host), host)
  for (const host of ['', '-a', 'a/b', 'a?b', 'a#b', 'a@b', '${x}']) assert.equal(parseHost(host), undefined)
})
