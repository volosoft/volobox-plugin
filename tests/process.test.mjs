// The hooks as a host starts them: through the wrapper, as a process.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { readJson, root } from '../scripts/lib/package-files.mjs'
import { claudeEnv, contextOf, failure, toolError } from './helpers.mjs'

const unix = { skip: process.platform === 'win32' && 'the Unix half of the wrapper' }
const fault = failure(toolError({ message: 'An internal error occurred during your request!' }))
const start = (command, input, env) => spawnSync('/bin/sh', ['-c', command], { input, env: { PATH: process.env.PATH, ...env }, cwd: '/', encoding: 'utf8' })

function assertSilent({ status, stdout, stderr }) {
  assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: '', stderr: '' })
}

test('the command in the Claude hook file runs and answers', unix, (t) => {
  const { command } = readJson('hooks/claude-hooks.json').hooks.PostToolUseFailure[0].hooks[0]
  const { status, stdout, stderr } = start(command, fault, claudeEnv(t, { CLAUDE_PLUGIN_ROOT: root }))
  assert.equal(status, 0)
  assert.equal(stderr, '')
  assert.match(contextOf(JSON.parse(stdout)), /volobox_get_agenda failed/)
})

test('unreadable input ends in silence and success', unix, (t) => {
  for (const input of ['', 'not json', '{"tool_name":7}']) assertSilent(start(`'${root}scripts/run-hook.cmd' claude tool-failure`, input, claudeEnv(t)))
  assertSilent(start(`'${root}scripts/run-hook.cmd'`, fault, claudeEnv(t)))
})

test('without Node the wrapper ends in silence and success', unix, (t) => {
  // The fallback folders may hold a real Node on this machine, so the test runs a copy of the wrapper without them.
  const script = `sed 's#/opt/homebrew/bin/node /usr/local/bin/node /usr/bin/node#/nowhere/node#' '${root}scripts/run-hook.cmd' > "$CLAUDE_PLUGIN_DATA/run-hook.cmd"; PATH=/nowhere; export PATH; . "$CLAUDE_PLUGIN_DATA/run-hook.cmd"`
  assertSilent(start(script, fault, claudeEnv(t)))
})
