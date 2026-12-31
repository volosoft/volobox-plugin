// The project slugs seen in Volobox answers. A task key is a slug and a number, volobox-1151, and without the slugs
// it looks like any fix-123. Only the slugs are kept, one file per workspace, in the plugin's state folder.
import { parseObject, textOf } from './classify.mjs'
import { readWorkspaceFile, writeWorkspaceFile } from './state-folder.mjs'

const FILE = 'projects'
const MAX_SLUGS = 300
const MAX_VISITED = 20_000
// The form Volobox allows for a project's slug.
const SLUG = /^(?!-)(?!.*--)[a-z0-9-]{1,40}(?<!-)$/

/** Reads the slugs out of one answer. `projectSlug` names a project anywhere; a bare `slug` only in a list of projects. */
export function findSlugs({ tool, input, result }) {
  const listsProjects =
    ['volobox_list_my_projects', 'volobox_get_project_by_id'].includes(tool) || /^projects\.project\./.test(String(input?.id ?? ''))
  const found = new Set()
  const waiting = [parseAnswer(textOf(result))]
  for (let visited = 0; waiting.length > 0 && visited < MAX_VISITED; visited++) {
    const value = waiting.pop()
    if (value === null || typeof value !== 'object') continue
    for (const [key, child] of Object.entries(value)) {
      if (typeof child === 'object') waiting.push(child)
      else if (typeof child === 'string' && (key === 'projectSlug' || (key === 'slug' && listsProjects)) && SLUG.test(child)) found.add(child)
    }
  }
  return [...found]
}

function parseAnswer(text) {
  try {
    return JSON.parse(text)
  } catch {
    return parseObject(text)
  }
}

export function rememberSlugs(slugs, workspace, env) {
  const known = slugs.length > 0 ? knownSlugs(workspace, env) : []
  const added = slugs.filter((slug) => !known.includes(slug))
  if (added.length > 0) writeWorkspaceFile(FILE, workspace, env, [...known, ...added].slice(-MAX_SLUGS))
}

export function knownSlugs(workspace, env) {
  const slugs = readWorkspaceFile(FILE, workspace, env)
  return Array.isArray(slugs) ? slugs.filter((slug) => typeof slug === 'string' && SLUG.test(slug)) : []
}
