// Finds what a text or a branch name says about Volobox: a link to the workspace, or the key of a known project's task.

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// The API and the sign-in live on the same host; an address there is about code, not about a record.
const NOT_A_PAGE = '(?!(?:api|mcp|connect|swagger|signalr|account|\\.well-known)(?:[/?#]|$))'

export function hasWorkspaceLink(text, host) {
  return Boolean(host) && new RegExp(`(?<![\\w.@-])${escape(host)}/${NOT_A_PAGE}[\\w?#]`, 'i').test(text)
}

/** The first key in a message, such as volobox-1151. A path, a file name, a version or a date is not a key. */
export function findKey(text, slugs) {
  return match(text, slugs, '(?<![\\w/\\\\.@-])', '(?![\\w/\\\\-]|\\.\\w)')
}

/**
 * The first known project named in a message without a number, such as web-shop. Only a slug of several parts counts:
 * a one-word slug (api, docs, web) is an ordinary word far more often than it is the project.
 */
export function findProject(text, slugs) {
  const names = slugs.filter((slug) => slug.includes('-') && slug.length >= 6)
  if (names.length === 0) return undefined
  const sorted = [...names].sort((a, b) => b.length - a.length).map(escape)
  const found = new RegExp(`(?<![\\w/\\\\.@:-])(${sorted.join('|')})(?![\\w/\\\\-]|\\.\\w)`, 'i').exec(text)
  return found ? found[1].toLowerCase() : undefined
}

/** The key in a branch name, where it stands between slashes, dashes or underscores: ada/volobox-1151-fix-title. */
export function findBranchKey(branch, slugs) {
  return match(branch, slugs, '(?<![a-z0-9])', '(?![a-z0-9.]|-\\d{1,2}-\\d{1,2}(?!\\d))')
}

function match(text, slugs, before, after) {
  if (slugs.length === 0) return undefined
  const names = [...slugs].sort((a, b) => b.length - a.length).map(escape)
  const found = new RegExp(`${before}(${names.join('|')})-([1-9]\\d{0,6})${after}`, 'i').exec(text)
  return found ? `${found[1].toLowerCase()}-${found[2]}` : undefined
}
