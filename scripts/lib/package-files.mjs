// Where the package repeats its version. package.json is the source; `sync-versions` writes the others and the tests compare them.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** The skill every job goes through. The folder has this name; the check compares each reference with it. */
export const mainSkill = 'use-volobox'

export const root = fileURLToPath(new URL('../../', import.meta.url))
export const readText = (file) => readFileSync(root + file, 'utf8')
export const readJson = (file) => JSON.parse(readText(file))

const jsonVersion = /("version": ")[^"]*(")/g
const clientHeader = /(X-Volobox-Client"\s*[:=]\s*"[a-z-]+-plugin\/)[^"]*(")/g

export const versionPlaces = [
  { file: '.claude-plugin/plugin.json', pattern: jsonVersion },
  { file: '.claude-plugin/marketplace.json', pattern: jsonVersion },
  { file: '.codex-plugin/plugin.json', pattern: jsonVersion },
  { file: '.cursor-plugin/plugin.json', pattern: jsonVersion },
  { file: '.grok-plugin/plugin.json', pattern: jsonVersion },
  { file: '.antigravity-plugin/plugin.json', pattern: jsonVersion },
  { file: 'mcp/claude.json', pattern: clientHeader },
  { file: 'mcp/grok-build.json', pattern: clientHeader },
  { file: 'mcp_config.json', pattern: clientHeader },
  { file: 'README.md', pattern: clientHeader },
  { file: `skills/${mainSkill}/SKILL.md`, pattern: /(This is plugin version )\d+\.\d+\.\d+(\.)/g },
]

/** The places that do not carry `version`, each with the reason. */
export function findVersionDrift(version) {
  return versionPlaces.flatMap(({ file, pattern }) => {
    const text = readText(file)
    if (!text.match(pattern)) return [`${file}: no version found`]
    return text === withVersion(text, pattern, version) ? [] : [`${file}: differs from package.json (${version})`]
  })
}

export function writeVersions(version) {
  for (const { file, pattern } of versionPlaces) writeFileSync(root + file, withVersion(readText(file), pattern, version))
}

const withVersion = (text, pattern, version) => text.replace(pattern, (_, before, after) => before + version + after)
