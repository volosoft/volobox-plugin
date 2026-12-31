// Reads the current branch from the files of the repository. Git is never started: a repository can carry its own
// settings that make git run something.
import { readFileSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'

const MAX_LEVELS = 40
const MAX_BYTES = 4096

export function readBranch(folder) {
  if (typeof folder !== 'string' || !isAbsolute(folder) || isNetworkPath(folder)) return undefined
  for (let level = 0, current = folder; level < MAX_LEVELS; level++) {
    const git = join(current, '.git')
    const kind = kindOf(git)
    if (kind) return branchOf(kind === 'folder' ? git : linkedFolder(git, current))
    if (dirname(current) === current) return undefined
    current = dirname(current)
  }
  return undefined
}

// In a worktree or a submodule .git is a file that names the real folder.
function linkedFolder(file, base) {
  const path = /^gitdir: (.+)$/m.exec(readSmall(file) ?? '')?.[1].trim()
  // On Windows, opening a network path would sign in to a server the repository chose.
  return path && !isNetworkPath(path) ? resolve(base, path) : undefined
}

const branchOf = (git) => git && /^ref: refs\/heads\/(.{1,250})$/m.exec(readSmall(join(git, 'HEAD')) ?? '')?.[1].trim()

const isNetworkPath = (path) => /^[\\/]{2}/.test(path)

function kindOf(path) {
  try {
    const stat = statSync(path)
    return stat.isDirectory() ? 'folder' : stat.isFile() ? 'file' : undefined
  } catch {
    return undefined
  }
}

function readSmall(file) {
  try {
    const stat = statSync(file)
    return stat.isFile() && stat.size <= MAX_BYTES ? readFileSync(file, 'utf8') : undefined
  } catch {
    return undefined
  }
}
