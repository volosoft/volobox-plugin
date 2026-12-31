// Checks the package without any host installed: `npm run validate`. Prints every problem and exits 1 when there is one.
import { existsSync, readdirSync, statSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { findVersionDrift, mainSkill, readJson, readText, root } from './lib/package-files.mjs'

const HOOK_FILES = ['hooks/claude-hooks.json', 'hooks/grok-build-hooks.json', 'hooks.json']
const JSON_FILES = [
  'package.json',
  '.claude-plugin/plugin.json',
  '.claude-plugin/marketplace.json',
  '.codex-plugin/plugin.json',
  '.agents/plugins/marketplace.json',
  '.cursor-plugin/plugin.json',
  '.cursor-plugin/marketplace.json',
  '.grok-plugin/plugin.json',
  '.antigravity-plugin/plugin.json',
  'mcp/claude.json',
  'mcp/grok-build.json',
  'mcp_config.json',
  'scripts/write-gate.json',
  ...HOOK_FILES,
]
// Files a host loads on its own, whatever the manifest says. One host's file under such a name reaches another host.
const DISCOVERED_BY_DEFAULT = ['.mcp.json', 'mcp.json', 'hooks/hooks.json', 'bin']

const MAX_DESCRIPTION_WORDS = 90
// projects.projectTask.update and the like. The steps of a job live in the guides of the workspace, which know its
// version; an operation id in the package would be a second copy that grows old.
const OPERATION_ID = /\b[a-z]+\.[a-z]+[A-Za-z]*\.[a-z][A-Za-z]+\b/

/**
 * Problems of one skill. `names` are all skill names of the package, `references` the text of each file under
 * references/, and `tools` the tools of the core address.
 */
export function checkSkill({ folder, text, names, references = {}, tools }) {
  const problems = []
  const report = (message) => problems.push(`skills/${folder}: ${message}`)
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text)
  if (!match) return [`skills/${folder}: no frontmatter`]
  const [, frontmatter, body] = match
  const fields = Object.fromEntries(frontmatter.split('\n').map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1).trim()]))
  const description = fields.description ?? ''

  if (Object.keys(fields).join() !== 'name,description') report('frontmatter holds only name and description')
  if (fields.name !== folder || !/^[a-z][a-z0-9-]{0,63}$/.test(folder)) report('name must equal the folder, in lower case with hyphens')
  if (description.length === 0 || description.length > 1024) report('description must have 1 to 1024 characters')
  if (!/^Use when\b/.test(description)) report('description must start with "Use when"')
  if (/\b(?:I|we|my|our)\b/i.test(description.replace(/"[^"]*"/g, ''))) report('description must not speak in the first person')
  if (/: |[#<>]/.test(description)) report('description holds characters that break unquoted YAML')
  for (const name of names) {
    if (name !== folder && !new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(description)) report(`description must say when to use ${name} instead`)
  }
  if (/volobox skill\b/.test(body.replaceAll(`${mainSkill} skill`, ''))) report(`the main skill is called ${mainSkill}`)
  if (description.split(/\s+/).length > MAX_DESCRIPTION_WORDS) report(`description is longer than ${MAX_DESCRIPTION_WORDS} words; every session pays for it`)
  if (body.split('\n').length > 150 || Buffer.byteLength(body) > 20_000) report('body is longer than 150 lines or 20,000 bytes')
  if (/mcp__|MCP:volobox|call_mcp_tool/.test(body)) report('body holds the tool prefix of one host')
  if (/\$\{|AskUserQuestion|TodoWrite|CLAUDE_|CURSOR_/.test(body)) report('body holds a variable or tool of one host')
  for (const [name, content] of [['SKILL.md', body], ...Object.entries(references)]) {
    const inFile = (message) => report(`${name}: ${message}`)
    const operation = OPERATION_ID.exec(content.replace(/\S+\.volobox\.net\S*/g, ''))
    if (operation) inFile(`holds the operation id ${operation[0]}; the steps of a job belong in a guide`)
    for (const [tool] of content.matchAll(/\bvolobox_[a-z_]+[a-z]\b/g)) if (tools && !tools.includes(tool)) inFile(`names ${tool}, which the core address does not have`)
    if (/\b(?:TODO|TBD|FIXME)\b/.test(content)) inFile('holds an open point')
  }
  // An app can refuse to read a second file, and then whatever depended on it silently does not happen.
  for (const line of body.split('\n')) if (line.includes('references/') && !/\boptional\b/i.test(line)) report('a reference is for depth only: say "optional" where it is linked, and keep what must be done in SKILL.md')
  if (/volobox_send_feedback/.test(body)) for (const problem of checkFeedbackPath(folder, body)) report(problem)
  const linked = [...body.matchAll(/\]\(references\/([^)#]+)/g)].map(([, name]) => name)
  for (const name of linked) if (!Object.hasOwn(references, name)) report(`links to references/${name}, which does not exist`)
  for (const name of Object.keys(references)) if (!linked.includes(name)) report(`references/${name} is not linked from SKILL.md, so nobody reads it`)
  if (/[\u00e7\u011f\u0131\u00f6\u015f\u00fc\u0130]/i.test(text)) report('text must be English')
  return problems
}

const FEEDBACK_FIELDS = ['kind', 'summary', 'goal', 'impact', 'expected', 'observed', 'attempts', 'tool', 'operation', 'errorCode', 'note', 'suggestion', 'author', 'guide', 'host', 'pluginVersion']
const FEEDBACK_RULES = {
  'the required fields': /`kind` \(required\)[\s\S]*`summary` \(required\)[\s\S]*`goal` \(required\)[\s\S]*`impact` \(required\)/,
  'the values of kind': /`tool_error`, `guide_gap`, `setup_problem` or `suggestion`/,
  'the values of impact': /`blocked`, `slowed` or `worked_around`/,
  'the never list': /Never in any field:\*\* names of people, companies, projects, customers or apps; titles; text of messages.*ids, keys, links, email addresses, file or branch names; numbers/,
  'the content refusal': /`reason: "content"`.*[Rr]ewrite it once/,
  'the sentence in the answer': /Your answer must carry that sentence/,
}

/** The main skill holds all of the feedback path; another skill that names the tool sends the reader there. */
function checkFeedbackPath(folder, body) {
  if (folder !== mainSkill) return body.includes(`${mainSkill} skill`) ? [] : [`names volobox_send_feedback without the ${mainSkill} skill`]
  return [
    ...FEEDBACK_FIELDS.filter((field) => !body.includes(`\`${field}\``)).map((field) => `the feedback field ${field} is not in SKILL.md`),
    ...Object.entries(FEEDBACK_RULES).filter(([, pattern]) => !pattern.test(body)).map(([name]) => `${name} of the feedback note is not in SKILL.md`),
  ]
}

export function validatePackage() {
  const problems = []
  for (const file of JSON_FILES) {
    try {
      readJson(file)
    } catch (error) {
      problems.push(`${file}: ${error.message}`)
    }
  }
  if (problems.length > 0) return problems

  problems.push(...findVersionDrift(readJson('package.json').version))
  for (const file of DISCOVERED_BY_DEFAULT) if (existsSync(root + file)) problems.push(`${file}: hosts load this on their own; give it another name`)

  const manifests = JSON_FILES.filter((file) => file.endsWith('plugin.json'))
  for (const file of manifests) {
    const manifest = readJson(file)
    if (manifest.name !== 'volobox') problems.push(`${file}: name must be "volobox"`)
    for (const path of referencedPaths(manifest)) if (!existsSync(root + path)) problems.push(`${file}: ${path} does not exist`)
  }
  for (const file of HOOK_FILES) {
    if (!/run-hook\.cmd/.test(readText(file)) || /"command": "node/.test(readText(file))) problems.push(`${file}: hooks start through run-hook.cmd`)
  }
  if (process.platform !== 'win32' && !(statSync(`${root}scripts/run-hook.cmd`).mode & 0o111)) problems.push('scripts/run-hook.cmd: must be executable')

  const names = readdirSync(`${root}skills`)
  const { approvedReads, approvedBySetting, askTools, judgedByArguments, leftToHost } = readJson('scripts/write-gate.json')
  const tools = [...approvedReads, ...approvedBySetting, ...Object.keys(askTools), ...judgedByArguments, ...leftToHost]
  for (const folder of names) {
    problems.push(...checkSkill({ folder, names, tools, references: readReferences(folder), text: readText(`skills/${folder}/SKILL.md`) }))
    if (!existsSync(`${root}skills/${folder}/agents/openai.yaml`)) problems.push(`skills/${folder}: agents/openai.yaml is missing`)
  }
  for (const file of readdirSync(`${root}commands`)) {
    const text = readText(`commands/${file}`)
    if (!/^---\ndescription: .+\nargument-hint: ".+"\n---\n/.test(text)) problems.push(`commands/${file}: frontmatter must hold description and argument-hint`)
    if (!text.includes(`${mainSkill} skill`) || !text.includes('$ARGUMENTS')) problems.push(`commands/${file}: must hand its $ARGUMENTS to the ${mainSkill} skill`)
  }

  problems.push(...checkDocuments(names))

  const { interface: listing } = readJson('.codex-plugin/plugin.json')
  if (listing.displayName.length > 30 || listing.shortDescription.length > 30) problems.push('.codex-plugin/plugin.json: displayName and shortDescription have at most 30 characters')
  const prompts = [...listing.defaultPrompt, ...readJson('.antigravity-plugin/plugin.json').suggestedPrompts]
  if (listing.defaultPrompt.length > 3 || prompts.some((prompt) => prompt.length > 128)) problems.push('default prompts: at most 3, each at most 128 characters')
  return problems
}

function readReferences(folder) {
  const base = `skills/${folder}/references`
  return existsSync(root + base) ? Object.fromEntries(readdirSync(root + base).map((name) => [name, readText(`${base}/${name}`)])) : {}
}

/** What the README and the changelog say has to be what the package has. */
function checkDocuments(names) {
  const problems = []
  const readme = readText('README.md')
  for (const name of names) if (!readme.includes(`| \`${name}\` |`)) problems.push(`README.md: the skill ${name} is not in the table`)
  for (const file of readdirSync(`${root}commands`)) if (!readme.includes(`/volobox:${file.replace('.md', '')}`)) problems.push(`README.md: the command ${file} is missing`)
  const settings = readText('scripts/lib/settings.mjs')
  for (const [variable] of settings.matchAll(/VOLOBOX_[A-Z_]+/g)) if (!readme.includes(variable)) problems.push(`README.md: ${variable} is missing`)
  for (const { title } of Object.values(readJson('.claude-plugin/plugin.json').userConfig)) if (!readme.includes(title)) problems.push(`README.md: the setting "${title}" is missing`)
  const { version } = readJson('package.json')
  if (!readText('CHANGELOG.md').includes(`\n## ${version}\n`)) problems.push(`CHANGELOG.md: no entry for ${version}`)
  return problems
}

const referencedPaths = (manifest) =>
  [manifest, manifest.interface ?? {}].flatMap((object) =>
    ['skills', 'commands', 'hooks', 'mcpServers', 'icon', 'logo', 'composerIcon'].map((key) => object[key]).filter((value) => typeof value === 'string'),
  )

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const problems = validatePackage()
  for (const problem of problems) console.error(problem)
  if (problems.length === 0) console.log('no problems')
  process.exitCode = problems.length === 0 ? 0 : 1
}
