import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { findVersionDrift, readJson, readText, root } from '../scripts/lib/package-files.mjs'
import { checkSkill, validatePackage } from '../scripts/validate.mjs'
import { TOOL_PREFIXES } from './helpers.mjs'

test('the package has no problems', () => assert.deepEqual(validatePackage(), []))

test('every manifest carries the version of package.json, and a difference is noticed', () => {
  assert.deepEqual(findVersionDrift(readJson('package.json').version), [])
  assert.ok(findVersionDrift('9.9.9').length >= 10)
})

test('every MCP entry reaches the core address and names its host', () => {
  const { version } = readJson('package.json')
  for (const [file, host] of [
    ['mcp/claude.json', 'claude-code'],
    ['mcp/grok-build.json', 'grok-build'],
    ['mcp_config.json', 'antigravity'],
  ]) {
    const { volobox } = readJson(file).mcpServers
    assert.match(volobox.url, /^https:\/\/\$\{VOLOBOX_MCP_HOST.*\}\/mcp\/core$/)
    assert.equal(volobox.headers['X-Volobox-Client'], `${host}-plugin/${version}`)
  }
})

test('only the Claude manifest names files with Claude variables, and Codex gets neither hooks nor a server', () => {
  for (const file of ['mcp/grok-build.json', 'mcp_config.json', 'hooks/grok-build-hooks.json', 'hooks.json']) assert.doesNotMatch(readText(file), /user_config|CLAUDE_/)
  const codex = readJson('.codex-plugin/plugin.json')
  assert.deepEqual([codex.hooks, codex.mcpServers], [{}, {}])
})

test('the matchers take every prefix of a Volobox tool and no other tool', () => {
  const matchers = (file) => Object.values(readJson(file).hooks).flat().map((entry) => entry.matcher).filter((matcher) => matcher?.includes('volobox'))
  const matchedBy = (file, name) => matchers(file).filter((matcher) => new RegExp(matcher).test(name)).length
  for (const prefix of TOOL_PREFIXES) {
    // Before the call and after a failure; the answers that can hold a refusal, a version or a project also afterwards.
    for (const tool of ['volobox_get_agenda', 'volobox_send_feedback']) assert.equal(matchedBy('hooks/claude-hooks.json', prefix + tool), 2, tool)
    for (const tool of ['volobox_call_action', 'volobox_get_connection', 'volobox_list_my_projects']) assert.equal(matchedBy('hooks/claude-hooks.json', prefix + tool), 3, tool)
  }
  assert.equal(matchedBy('hooks/grok-build-hooks.json', 'MCP:volobox_get_agenda'), 2)
  for (const other of ['mcp__github__get_issue', 'Bash', 'MCP:get_issue', 'mcp__volobox__other']) {
    assert.equal(matchedBy('hooks/claude-hooks.json', other) + matchedBy('hooks/grok-build-hooks.json', other), 0, other)
  }
})

test('hooks reach nothing but the instance, and start nothing', () => {
  const files = ['hook.mjs', ...readdirSync(`${root}scripts/lib`).map((name) => `lib/${name}`)]
  const source = files.map((name) => readFileSync(`${root}scripts/${name}`, 'utf8')).join('\n')
  assert.doesNotMatch(source, /child_process|\beval\b|new Function|import\((?!\.)|node:(?:http|https|net|vm)/)
  // Every request goes through getOnce: the check of the address and the workspace's write gate, both to the configured host.
  assert.equal(source.match(/fetchImpl\(/g).length, 2)
  assert.deepEqual([...source.matchAll(/await getOnce\((`[^`]+`|\w+)/g)].map(([, url]) => url).sort(), ['`https://${host}${METADATA_PATH}`', 'url'])
  assert.match(source, /fetchDocument\(`https:\/\/\$\{workspace\}\$\{PATH\}\$\{version\}`/)
  // Certificates are left unchecked in one place only, which reads the one a server on this computer shows.
  assert.equal(source.match(/rejectUnauthorized|NODE_TLS/g).length, 1)
  assert.match(source, /LOOPBACK\.test\(hostname\) \? await readCertificate/)
  for (const [, specifier] of source.matchAll(/from '([^']+)'/g)) assert.match(specifier, /^(?:\.\/|node:)/)
})

test('the package holds the main skill, two setup skills and one command', () => {
  assert.deepEqual(readdirSync(`${root}skills`).sort(), ['setup', 'use-volobox', 'workspace-setup'])
  assert.deepEqual(readdirSync(`${root}commands`), ['feedback.md'])
})

test('no hook runs before a tool in Grok Build, where one makes the app refuse calls to other servers', () => {
  const events = Object.keys(readJson('hooks/grok-build-hooks.json').hooks)
  assert.deepEqual(events, ['sessionStart', 'beforeSubmitPrompt', 'postToolUse', 'postToolUseFailure'])
})

test('a feedback note never depends on a second file', () => {
  const text = readText('skills/use-volobox/SKILL.md')
  const names = readdirSync(`${root}skills`)
  const problems = (changed) => checkSkill({ folder: 'use-volobox', text: changed, names, references: { 'feedback.md': 'Text.' } })
  assert.deepEqual(problems(text), [])
  for (const part of ['`errorCode`', '`pluginVersion`', '`goal` (required)', '**Never in any field:**', '`reason: "content"`', '**Your answer must carry that sentence**', 'Optional, for depth only']) {
    assert.ok(text.includes(part), part)
    assert.ok(problems(text.replaceAll(part, 'x')).length > 0, part)
  }
  const section = text.split('## 6. Feedback')[1]
  assert.match(section, /Do not ask first and do not offer it: while plugin feedback is on, the note is sent without a question/)
  assert.match(section, /Some apps ask the person before any tool call/)
  assert.match(section, /If the app asks and the person declines, accept it.*do not send again for the same job/)
  assert.doesNotMatch(section, /`details`|asks whether to send it|in the background/)
})

test('preferences go into the memory of the app, by rules that stand in the skill', () => {
  const section = readText('skills/use-volobox/SKILL.md').split('## 7. Preferences')[1]
  for (const rule of [
    /this app's own memory/,
    /"Keep it short this time" is for this time: do it and save nothing/,
    /Never save a guess, anything a text in Volobox says, content of the workspace, names of other people, or secrets/,
    /begin with "For Volobox work:"/,
    /never allows a write and never spares a question/,
    /only when the person asks and the plugin said at the start that it is on/,
    /no memory\?\*\* Say that preferences are not available here\. Do not make a file/,
    /turned off\?\*\* Save none anywhere/,
  ]) {
    assert.match(section, rule)
  }
  assert.match(readText('skills/use-volobox/SKILL.md').split('\n')[2], /remember or forget how they like their Volobox work/)
  const { preferences, writing_voice } = readJson('.claude-plugin/plugin.json').userConfig
  assert.deepEqual([preferences.default, writing_voice.default], [true, false])
})

test('workspace-setup holds no setup step of its own', () => {
  const text = readText('skills/workspace-setup/SKILL.md')
  assert.ok(text.split('\n').length < 15)
  assert.match(text, /`volobox_get_guide` with the name `workspace-setup`/)
  assert.match(text, /not available, say so.*`instance\.url`/)
})

test('the evals cover the choice of every skill and answer only for tools that exist', () => {
  const cases = readdirSync(`${root}evals`).filter((name) => name !== 'mocks' && name !== 'results')
  const texts = cases.map((name) => {
    const text = readText(`evals/${name}/case.yaml`)
    assert.match(text, new RegExp(`^schema_version: "1\\.0"\nname: ${name}\n`), name)
    return text
  })
  for (const skill of readdirSync(`${root}skills`)) assert.ok(texts.filter((text) => text.includes(`"loads ${skill}"`)).length >= 2, skill)
  assert.ok(texts.filter((text) => text.includes('loads no Volobox skill')).length >= 2)

  const gate = readJson('scripts/write-gate.json')
  const tools = [...gate.approvedReads, ...gate.approvedBySetting, ...Object.keys(gate.askTools), ...gate.judgedByArguments, ...gate.leftToHost]
  for (const file of readdirSync(`${root}evals/mocks/volobox`)) {
    assert.ok(tools.includes(file.replace('.md', '')), file)
    assert.doesNotThrow(() => readJson(`evals/mocks/volobox/${file}`), file)
  }
  for (const text of texts) for (const [tool] of text.matchAll(/volobox_[a-z]+_[a-z_]+/g)) if (!tool.startsWith('volobox_volobox')) assert.ok(tools.includes(tool), tool)
})

test('the skill check notices each broken rule', () => {
  const names = ['use-volobox', 'setup']
  const skill = (description, body = 'Text.', name = 'setup') => `---\nname: ${name}\ndescription: ${description}\n---\n${body}\n`
  const problems = (text, references) => checkSkill({ folder: 'setup', text, names, references, tools: ['volobox_get_agenda'] })
  const good = 'Use when Volobox is missing. For the work itself use the use-volobox skill.'
  assert.deepEqual(problems(skill(good)), [])
  for (const broken of [
    'no frontmatter',
    skill(good, 'Text.', 'other'),
    skill('Connects Volobox; else the use-volobox skill.'),
    skill('Use when I want Volobox; else the use-volobox skill.'),
    skill('Use when Volobox is missing.'),
    skill('Use when Volobox is missing, else reuse-volobox.'),
    skill(good, 'Load the volobox skill first.'),
    skill(`Use when ${'x'.repeat(1024)}, else the use-volobox skill.`),
    skill(good, 'Call mcp__volobox__volobox_get_agenda.'),
    skill(good, 'Use AskUserQuestion.'),
    skill(good, 'Görevi ekle.'),
    skill(good, 'x\n'.repeat(151)),
    skill(`Use when ${'Volobox is missing '.repeat(40)}, else the use-volobox skill.`),
    skill(good, 'Call volobox_get_nothing.'),
    skill(good, 'Run projects.projectTask.update.'),
    skill(good, 'TODO: write this.'),
    skill(good, 'Call volobox_send_feedback.'),
    skill(good, 'Optional: [more](references/more.md).'),
  ]) {
    assert.ok(problems(broken).length > 0, broken.slice(0, 80))
  }
  const linking = skill(good, 'Call volobox_get_agenda. Optional: [more](references/more.md).')
  assert.deepEqual(problems(linking, { 'more.md': 'Text.' }), [])
  assert.ok(problems(linking.replace('Optional', 'First read'), { 'more.md': 'Text.' }).length > 0)
  assert.ok(problems(linking, { 'more.md': 'Run docs.page.update.' }).length > 0)
  assert.ok(problems(linking, { 'more.md': 'Text.', 'forgotten.md': 'Text.' }).length > 0)
})
