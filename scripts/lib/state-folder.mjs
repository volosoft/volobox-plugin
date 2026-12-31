// The few files the hooks keep: marks of what was said in a session (session-cap.mjs) and one file per workspace for
// each thing learned from it (projects.mjs, workspace-gate.mjs).
import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir, userInfo } from 'node:os'
import { join } from 'node:path'

/**
 * The host's own data folder for the plugin when there is one, else a private folder under the temp folder. The temp
 * folder can be shared, so a folder somebody else made there is not used.
 */
export function stateFolder(env) {
  try {
    if (env.CLAUDE_PLUGIN_DATA) {
      const folder = join(env.CLAUDE_PLUGIN_DATA, 'sessions')
      mkdirSync(folder, { recursive: true, mode: 0o700 })
      return folder
    }
    const { uid } = userInfo()
    const folder = join(tmpdir(), uid >= 0 ? `volobox-plugin-${uid}` : 'volobox-plugin')
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    const stat = lstatSync(folder)
    return stat.isDirectory() && (uid < 0 || stat.uid === uid) ? folder : undefined
  } catch {
    return undefined
  }
}

/** The parsed JSON kept under `name` for a workspace, or undefined. The caller checks its shape. */
export function readWorkspaceFile(name, workspace, env) {
  try {
    return JSON.parse(readFileSync(fileOf(name, workspace, env), 'utf8'))
  } catch {
    return undefined
  }
}

/** Replaces the file in one step, so a hook that reads at the same moment sees the old one or the new one. */
export function writeWorkspaceFile(name, workspace, env, value) {
  try {
    const file = fileOf(name, workspace, env)
    const draft = `${file}.${randomUUID()}`
    writeFileSync(draft, JSON.stringify(value), { mode: 0o600, flag: 'wx' })
    renameSync(draft, file)
  } catch {
    // What was known stays as it was.
  }
}

export function removeWorkspaceFile(name, workspace, env) {
  try {
    unlinkSync(fileOf(name, workspace, env))
  } catch {
    // There was none.
  }
}

const fileOf = (name, workspace, env) =>
  join(stateFolder(env), `${name}-${createHash('sha256').update(workspace ?? '').digest('hex').slice(0, 16)}.json`)
