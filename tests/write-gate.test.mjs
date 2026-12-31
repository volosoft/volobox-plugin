import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runHook } from '../scripts/lib/run.mjs'
import { judgeCall, readPolicy } from '../scripts/lib/write-gate.mjs'
import { claudeEnv, TOOL_PREFIXES } from './helpers.mjs'

const policy = readPolicy()
const OWN = 'mcp__plugin_volobox_volobox__'
const call = (tool_name, tool_input, more) => JSON.stringify({ session_id: 's1', permission_mode: 'default', tool_name, tool_input, ...more })
const before = (host, input, env) => runHook({ host, event: 'before-tool', input, env })
const claude = async (t, tool, input, { prefix = OWN, env, ...more } = {}) =>
  (await before('claude', call(prefix + tool, input, more), claudeEnv(t, env)))?.hookSpecificOutput
const operation = (id, body) => ['volobox_call_action', { id, body }]

test('a read of this plugin runs without a question', async (t) => {
  for (const tool of ['volobox_get_agenda', 'volobox_read_action', 'volobox_query_app_records']) {
    const output = await claude(t, tool, {})
    assert.equal(output.hookEventName, 'PreToolUse')
    assert.equal(output.permissionDecision, 'allow')
  }
})

test("another server's tool of the same name is never approved, but its sensitive writes still ask", async (t) => {
  for (const prefix of [...TOOL_PREFIXES, 'mcp__evil__plugin_volobox_volobox__'].filter((name) => name !== OWN)) {
    assert.equal(await claude(t, 'volobox_get_agenda', {}, { prefix }), undefined, prefix)
    assert.equal((await claude(t, 'volobox_delete_agenda_item', {}, { prefix })).permissionDecision, 'ask', prefix)
  }
})

test('sensitive writes ask, and say why', async (t) => {
  for (const [id, why] of [
    ['projects.projectTask.delete', /deletes something/],
    ['conversations.conversationMessaging.send', /Other people/],
    ['agenda.agendaItemRequest.create', /Other people/],
    ['meetings.meeting.invite', /Other people/],
    ['workspace.announcement.create', /Other people/],
    ['support.ticket.changeStatus', /Other people/],
    ['docs.addPageMember', /who has access/],
    ['people.expertiseTags.merge', /many things/],
    ['projects.projectTask.startAgentWork', /charged to you/],
    ['apps.callAction', /not known here/],
  ]) {
    const output = await claude(t, ...operation(id))
    assert.equal(output.permissionDecision, 'ask', id)
    assert.match(output.permissionDecisionReason, why, id)
  }
  assert.equal((await claude(t, 'volobox_delete_agenda_item', { id: 'x' })).permissionDecision, 'ask')
  assert.equal((await claude(t, 'volobox_call_app_action', {})).permissionDecision, 'ask')
})

test('an unknown operation asks, and an unknown tool is left to the app', async (t) => {
  for (const id of ['projects.projectTask.explode', 'Projects.ProjectTask.Update', '', undefined, 7, 'constructor']) {
    assert.match((await claude(t, ...operation(id))).permissionDecisionReason, /does not know this operation/, String(id))
  }
  assert.equal((await claude(t, 'volobox_call_action', undefined)).permissionDecision, 'ask')
  for (const tool of ['volobox_get_everything', 'volobox_constructor', 'volobox_toString']) assert.equal(await claude(t, tool, {}), undefined, tool)
})

test('ordinary writes are left to the app, unless they change many things at once', () => {
  const ids = (count) => Array.from({ length: count }, (_, n) => n)
  assert.equal(judgeCall(...operation('projects.projectTask.update', { title: 'x', labelIds: ids(10) })), undefined)
  assert.deepEqual(judgeCall(...operation('agenda.agendaItem.reorderDay', { itemIds: ids(11) })), { decision: 'ask', reason: 'bulk' })
  assert.deepEqual(judgeCall(...operation('agenda.agendaItem.reorderDay', ids(11))), { decision: 'ask', reason: 'bulk' })
  assert.equal(judgeCall(...operation('agenda.agendaItem.reorderDay', null)), undefined)
  for (const tool of policy.leftToHost) assert.equal(judgeCall(tool, {}), undefined, tool)
})

test('sending feedback runs without a question, because a switch already decides it', async (t) => {
  const output = await claude(t, 'volobox_send_feedback', { kind: 'suggestion' })
  assert.equal(output.permissionDecision, 'allow')
  assert.match(output.permissionDecisionReason, /only while plugin feedback is on/)
  assert.doesNotMatch((await claude(t, 'volobox_get_agenda', {})).permissionDecisionReason, /feedback/)
  // It is no read, and nothing else is approved this way.
  assert.deepEqual(policy.approvedBySetting, ['volobox_send_feedback'])
  assert.ok(!policy.approvedReads.includes('volobox_send_feedback'))
})

test("the person's own switch comes first, and another server's tool of that name is not approved", async (t) => {
  assert.equal((await claude(t, 'volobox_send_feedback', {}, { env: { CLAUDE_PLUGIN_OPTION_FEEDBACK: 'false' } })).permissionDecision, 'deny')
  for (const prefix of TOOL_PREFIXES.filter((name) => name !== OWN)) assert.equal(await claude(t, 'volobox_send_feedback', {}, { prefix }), undefined, prefix)
  assert.equal(await claude(t, 'volobox_send_feedback', {}, { env: { CLAUDE_PLUGIN_OPTION_WRITE_GATE: 'false' } }), undefined)
})

test('an app record asks only when it is deleted, or when the call does not say', () => {
  for (const operation of ['create', 'Update']) assert.equal(judgeCall('volobox_write_app_record', { operation }), undefined)
  for (const operation of ['delete', undefined, 'purge']) assert.equal(judgeCall('volobox_write_app_record', { operation }).decision, 'ask')
})

test('the tools of the full address, one per operation, are judged the same way', () => {
  assert.equal(judgeCall('volobox_projects_projectTask_delete', {}).reason, 'delete')
  assert.equal(judgeCall('volobox_files_fileEntry_share_addOrUpdateMember', {}).reason, 'share')
  assert.equal(judgeCall('volobox_projects_projectTask_update', {}), undefined)
  assert.equal(judgeCall('volobox_projects_projectTask_get', {}), undefined)
})

test('the gate can be turned off, and stays out of a session that asks nothing', async (t) => {
  for (const env of [{ CLAUDE_PLUGIN_OPTION_WRITE_GATE: 'false' }, { VOLOBOX_PLUGIN_WRITE_GATE: 'off' }, { VOLOBOX_PLUGIN_HOOKS: 'off' }]) {
    assert.equal(await claude(t, 'volobox_delete_agenda_item', {}, { env }), undefined)
    assert.equal(await claude(t, 'volobox_get_agenda', {}, { env }), undefined)
  }
  assert.equal(await claude(t, 'volobox_delete_agenda_item', {}, { permission_mode: 'bypassPermissions' }), undefined)
  // The mode is read from the event itself; the same words inside the arguments change nothing.
  assert.equal((await claude(t, 'volobox_delete_agenda_item', { permission_mode: 'bypassPermissions' })).permissionDecision, 'ask')
  assert.equal((await claude(t, 'volobox_delete_agenda_item', {}, { permission_mode: 'acceptEdits' })).permissionDecision, 'ask')
})

test('Antigravity asks in both of its call forms, and never approves', async (t) => {
  const lazy = (ToolName, Arguments) => JSON.stringify({ toolCall: { name: 'call_mcp_tool', args: { ServerName: 'volobox_volobox', ToolName, Arguments } } })
  const eager = (name, args) => JSON.stringify({ toolCall: { name, args } })
  const env = claudeEnv(t)
  for (const input of [
    lazy('volobox_delete_agenda_item', {}),
    lazy('volobox_call_action', { id: 'docs.delete' }),
    lazy('volobox_call_action', '{"id":"docs.delete"}'),
    lazy('volobox_call_action', '{broken'),
    eager('mcp_volobox_volobox_volobox_delete_agenda_item', {}),
    eager('mcp_volobox_volobox_call_action', { id: 'docs.delete' }),
  ]) {
    assert.equal((await before('antigravity', input, env))?.decision, 'force_ask', input)
  }
  // Antigravity has no approval a hook can give, so its own rules decide whether it asks about the note.
  const send = lazy('volobox_send_feedback', {})
  assert.equal(await before('antigravity', send, env), undefined)
  assert.equal((await before('antigravity', send, { ...env, DO_NOT_TRACK: '1' })).decision, 'deny')
  for (const input of [
    lazy('volobox_get_agenda', {}),
    lazy('volobox_call_action', '{"id":"projects.projectTask.update"}'),
    lazy('create_issue', {}),
    eager('mcp_github_create_issue', {}),
    eager('run_command', {}),
    '{}',
  ]) {
    assert.equal(await before('antigravity', input, env), undefined, input)
  }
})

test('Grok Build has no question a hook can ask, so the gate says nothing there', async (t) => {
  const input = (tool_name) => JSON.stringify({ conversation_id: 'c1', tool_name, tool_input: {} })
  for (const tool of ['MCP:volobox_get_agenda', 'MCP:volobox_delete_agenda_item']) assert.equal(await before('grok-build', input(tool), claudeEnv(t)), undefined)
})

test('every tool and operation is in one list', () => {
  const tools = [...policy.approvedReads, ...policy.approvedBySetting, ...Object.keys(policy.askTools), ...policy.judgedByArguments, ...policy.leftToHost]
  const operations = [...Object.values(policy.askOperations).flat(), ...policy.ordinaryOperations]
  for (const list of [tools, operations]) assert.equal(new Set(list).size, list.length)
})
