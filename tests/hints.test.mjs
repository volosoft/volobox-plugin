import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readBranch } from '../scripts/lib/git-branch.mjs'
import { findSlugs, knownSlugs } from '../scripts/lib/projects.mjs'
import { findBranchKey, findKey, findProject, hasWorkspaceLink } from '../scripts/lib/references.mjs'
import { runHook } from '../scripts/lib/run.mjs'
import { claudeEnv, contextOf, result } from './helpers.mjs'

const HOST = 'acme.volobox.net'
const text = (value) => [{ type: 'text', text: JSON.stringify(value) }]
const healthy = async () => new Response(JSON.stringify({ resource: `https://${HOST}/mcp/core` }))
const run = (event, input, env, host = 'claude') => runHook({ host, event, input: typeof input === 'string' ? input : JSON.stringify(input), env, fetchImpl: healthy })
const prompt = async (env, words, session_id = 's1') => contextOf(await run('prompt', { session_id, prompt: words }, env))
const seeProjects = (env) => run('tool-result', result('volobox_list_my_projects', text([{ id: '1', name: 'Secret plan', slug: 'volobox' }, { slug: 'web-shop' }])), env)

function repository(t, head = 'ref: refs/heads/ada/volobox-1151-fix-title\n') {
  const folder = mkdtempSync(join(tmpdir(), 'volobox-plugin-test-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  mkdirSync(join(folder, '.git'))
  mkdirSync(join(folder, 'src', 'deep'), { recursive: true })
  writeFileSync(join(folder, '.git', 'HEAD'), head)
  return folder
}

test('a link to the workspace is noticed without knowing any project', async (t) => {
  const env = claudeEnv(t)
  const said = await prompt(env, `Look at https://${HOST}/projects/volobox/tasks/3 please`)
  assert.match(said, /link in this message opens a page.*use-volobox skill/)
  assert.ok(!said.includes('\n'))
  assert.equal(await prompt(env, `and https://${HOST}/projects/other/tasks/4`), undefined, 'links are mentioned once in a session')
})

test('a task key is noticed only after its project was seen', async (t) => {
  const env = claudeEnv(t)
  assert.equal(await prompt(env, 'What is left on volobox-1151?'), undefined)
  await seeProjects(env)
  const said = await prompt(env, 'What is left on volobox-1151?')
  assert.match(said, /^"volobox-1151" in this message is the key of a record/)
  assert.ok(!said.includes('\n'))
  for (const other of ['fix-123', 'issue-42', 'please fix this', '']) assert.equal(await prompt(env, other), undefined, other)
})

test('a project named without a number is noticed once, when its slug has several parts', async (t) => {
  const env = claudeEnv(t)
  assert.equal(await prompt(env, 'Show the status of the web-shop project'), undefined, 'not seen yet')
  await seeProjects(env)
  const said = await prompt(env, 'Show the status of the Web-Shop project')
  assert.match(said, /^"web-shop" in this message is also a project.*not a repository or folder.*use-volobox skill/)
  assert.equal(await prompt(env, 'web-shop again'), undefined)
  assert.equal(await prompt(env, 'What does volobox do?'), undefined, 'a one-word slug is a word')
  assert.match(await prompt(env, 'web-shop-12 is late', 's2'), /key of a record/, 'a key goes first')
  for (const other of ['src/web-shop/index.ts', 'web-shop.config.js', 'my-web-shop', 'web-shop-old', 'git@host:web-shop'])
    assert.equal(findProject(other, ['web-shop']), undefined, other)
  assert.equal(findProject('the multi-repo and web-shop projects', ['web-shop', 'multi-repo', 'api']), 'multi-repo')
})

test('each key is mentioned once, and three at most in a session', async (t) => {
  const env = claudeEnv(t)
  await seeProjects(env)
  const said = []
  for (const n of [1, 1, 2, 3, 4]) said.push(Boolean(await prompt(env, `volobox-${n}`)))
  assert.deepEqual(said, [true, false, true, true, false])
  assert.ok(await prompt(env, 'volobox-1', 's2'))
})

test('what is a key in a message', () => {
  const slugs = ['volobox', 'web', 'web-shop']
  for (const [words, key] of [
    ['volobox-1151', 'volobox-1151'],
    ['Is Volobox-1151 done?', 'volobox-1151'],
    ['(web-shop-7), then', 'web-shop-7'],
    ['Finish volobox-12.', 'volobox-12'],
    ['#web-3', 'web-3'],
  ]) assert.equal(findKey(words, slugs), key, words)
  for (const words of ['my-volobox-12', 'src/volobox-12', 'volobox-12.png', 'volobox-1.2.3', 'volobox-12-draft', 'volobox-2026-12-29', 'volobox-0', 'volobox-12345678', 'volobox-x', 'mail@web-3']) {
    assert.equal(findKey(words, slugs), undefined, words)
  }
  assert.equal(findKey('fix-123', []), undefined)
})

test('what is a link to the workspace', () => {
  for (const words of [`https://${HOST}/projects/a`, `see ${HOST}/docs/x.`, `<https://ACME.volobox.net/?entity-ref=1>`]) assert.ok(hasWorkspaceLink(words, HOST), words)
  for (const words of [`https://${HOST}`, `https://${HOST}/`, `https://${HOST}/api/v1/project`, `https://${HOST}/mcp/core`, `https://x${HOST}/projects/a`, `https://${HOST}.evil.com/projects/a`, `ada@${HOST}/x`, 'https://volobox.io/docs']) {
    assert.ok(!hasWorkspaceLink(words, HOST), words)
  }
  assert.ok(!hasWorkspaceLink('https://undefined/projects/a', undefined))
  assert.ok(hasWorkspaceLink('https://localhost:8443/projects/a', 'localhost:8443'))
})

test('a branch named after a task is mentioned at the start', async (t) => {
  const env = claudeEnv(t)
  const folder = repository(t)
  const start = (cwd) => run('session-start', { session_id: 's1', source: 'startup', cwd }, env)
  assert.equal(await start(folder), undefined, 'no project is known yet')
  await seeProjects(env)
  const said = contextOf(await start(join(folder, 'src', 'deep')))
  assert.match(said, /branch here looks tied to the Volobox task volobox-1151;.*use-volobox skill/)
  assert.ok(!said.includes('\n'))
  assert.equal(await start(repository(t, 'ref: refs/heads/fix-123\n')), undefined)
  assert.equal(await start(tmpdir()), undefined)
  assert.equal(await start(undefined), undefined)
  assert.equal(await run('session-start', { source: 'resume', cwd: folder }, env), undefined)
})

test('a problem with the address goes before the branch', async (t) => {
  const env = claudeEnv(t)
  await seeProjects(env)
  const input = JSON.stringify({ source: 'startup', cwd: repository(t) })
  const output = await runHook({ host: 'claude', event: 'session-start', input, env, fetchImpl: async () => new Response('', { status: 503 }) })
  assert.match(contextOf(output), /server error/)
  assert.doesNotMatch(contextOf(output), /branch/)
})

test('what is a key in a branch name', () => {
  for (const [branch, key] of [
    ['volobox-1151', 'volobox-1151'],
    ['ada/volobox-1151-fix-title', 'volobox-1151'],
    ['feature_volobox-9_x', 'volobox-9'],
    ['VOLOBOX-9', 'volobox-9'],
  ]) assert.equal(findBranchKey(branch, ['volobox']), key, branch)
  for (const branch of ['main', 'fix-123', 'volobox', 'myvolobox-3', 'volobox-3b', 'release/volobox-2.1', 'volobox-2026-12-29']) assert.equal(findBranchKey(branch, ['volobox']), undefined, branch)
})

test('the branch is read from files, in a worktree too, and only from a normal repository', (t) => {
  const folder = repository(t)
  assert.equal(readBranch(folder), 'ada/volobox-1151-fix-title')
  assert.equal(readBranch(repository(t, '0123456789abcdef0123456789abcdef01234567\n')), undefined, 'no branch is checked out')
  const worktree = mkdtempSync(join(tmpdir(), 'volobox-plugin-test-'))
  t.after(() => rmSync(worktree, { recursive: true, force: true }))
  mkdirSync(join(folder, '.git', 'worktrees', 'w'), { recursive: true })
  writeFileSync(join(folder, '.git', 'worktrees', 'w', 'HEAD'), 'ref: refs/heads/volobox-2\n')
  const pointsTo = (path) => writeFileSync(join(worktree, '.git'), `gitdir: ${path}\n`)
  pointsTo(join(folder, '.git', 'worktrees', 'w'))
  assert.equal(readBranch(worktree), 'volobox-2')
  for (const path of ['\\\\server\\share', '//server/share', '/nowhere']) {
    pointsTo(path)
    assert.equal(readBranch(worktree), undefined, path)
  }
  writeFileSync(join(folder, '.git', 'HEAD'), 'x'.repeat(5000))
  assert.equal(readBranch(folder), undefined)
  for (const path of ['relative', '//server/share', '', undefined, 7]) assert.equal(readBranch(path), undefined)
})

test('only slugs are stored, for one workspace', async (t) => {
  const env = claudeEnv(t)
  await seeProjects(env)
  await run('tool-result', result('volobox_read_action', text({ items: [{ projectSlug: 'crm', title: 'Quarterly layoffs' }] })), env)
  const folder = join(env.CLAUDE_PLUGIN_DATA, 'sessions')
  const files = readdirSync(folder).filter((name) => name.startsWith('projects-'))
  assert.equal(files.length, 1)
  assert.deepEqual(JSON.parse(readFileSync(join(folder, files[0]), 'utf8')), ['web-shop', 'volobox', 'crm'])
  assert.deepEqual(knownSlugs('other.volobox.net', env), [])
  writeFileSync(join(folder, files[0]), '{broken')
  assert.deepEqual(knownSlugs(HOST, env), [])
})

test('a slug counts only where it names a project', () => {
  const slugs = (tool, value, input) => findSlugs({ tool, input, result: text(value) })
  assert.deepEqual(slugs('volobox_read_action', [{ slug: 'my-page' }], { id: 'docs.getList' }), [])
  assert.deepEqual(slugs('volobox_read_action', { items: [{ slug: 'crm' }] }, { id: 'projects.project.getMyProjects' }), ['crm'])
  assert.deepEqual(slugs('volobox_list_project_tasks', { items: [{ projectSlug: 'crm', number: 4 }] }), ['crm'])
  assert.deepEqual(slugs('volobox_list_my_projects', [{ slug: 'Not A Slug' }, { slug: 5 }, { slug: '.*' }, { slug: null }]), [])
  assert.deepEqual(findSlugs({ tool: 'volobox_list_my_projects', result: 'not json' }), [])
})

test('each hint can be turned off alone; with both off nothing is stored', async (t) => {
  const cwd = repository(t)
  const both = async (off) => {
    const env = claudeEnv(t)
    await seeProjects(env)
    Object.assign(env, off)
    return [Boolean(await prompt(env, 'volobox-1151')), Boolean(await run('session-start', { source: 'startup', cwd }, env))]
  }
  assert.deepEqual(await both({}), [true, true])
  assert.deepEqual(await both({ VOLOBOX_PLUGIN_PROMPT_HINT: 'off' }), [false, true])
  assert.deepEqual(await both({ VOLOBOX_PLUGIN_BRANCH_HINT: 'off' }), [true, false])
  assert.deepEqual(await both({ CLAUDE_PLUGIN_OPTION_HINTS: 'false' }), [false, false])
  const env = claudeEnv(t, { CLAUDE_PLUGIN_OPTION_HINTS: 'false' })
  await seeProjects(env)
  assert.deepEqual(knownSlugs(HOST, env), [])
})

test('Grok Build gets the same hints in its own shape', async (t) => {
  const env = claudeEnv(t, { CURSOR_PLUGIN_ROOT: '/plugin', CLAUDE_PLUGIN_OPTION_INSTANCE_HOST: undefined })
  const output = JSON.stringify({ content: text([{ slug: 'volobox' }]), isError: false })
  await run('tool-result', { conversation_id: 'c1', tool_name: 'MCP:volobox_list_my_projects', tool_output: output }, env, 'grok-build')
  assert.match((await run('prompt', { conversation_id: 'c1', prompt: 'open volobox-7' }, env, 'grok-build')).additional_context, /"volobox-7"/)
  const started = await run('session-start', { conversation_id: 'c1', workspace_roots: [repository(t)] }, env, 'grok-build')
  assert.match(started.additional_context, /volobox-1151/)
})
