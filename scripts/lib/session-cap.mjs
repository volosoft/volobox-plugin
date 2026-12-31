import { createHash, randomUUID } from 'node:crypto'
import { closeSync, openSync, readdirSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { stateFolder } from './state-folder.mjs'

const KEEP_MS = 7 * 24 * 60 * 60 * 1000
const PREFIX = 'cap-'

// A hook sees single calls, never the job they belong to. Failures that follow each other without a longer pause
// count as one job, and calls that fail together, sent side by side, count as one attempt.
const JOB_PAUSE_MS = 15 * 60 * 1000
const SAME_ATTEMPT_MS = 2000
const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16)

/**
 * Counts what was already said in this session, so a run of failures does not become a run of notes.
 * Each claim is an empty file whose name holds only hashes; creating it exclusively is what keeps two tool
 * calls that fail at the same moment from both speaking. Where nothing can be recorded, nothing is said.
 */
export function createSessionCap(session, env = process.env) {
  const folder = session ? stateFolder(env) : undefined
  const claimFile = (name) => {
    try {
      closeSync(openSync(join(folder, PREFIX + name), 'wx', 0o600))
      return true
    } catch {
      return false
    }
  }
  return {
    /** Records a failed attempt and answers how many the current job has, and when its first one was. */
    recordFailure(now = Date.now()) {
      const base = `${hash(session ?? '')}-fail-`
      if (!folder || !claimFile(`${base}${now}-${randomUUID()}`)) return { attempts: 0 }
      return currentJob(readTimes(folder, PREFIX + base))
    },
    /** True once per distinct problem, and at most `max` times per kind in one session. */
    claim(kind, problem, max) {
      if (!folder) return false
      const base = `${hash(session)}-${kind}`
      if (!claimFile(`${base}-${hash(problem)}`)) return false
      for (let slot = 0; slot < max; slot++) {
        if (claimFile(`${base}-slot${slot}`)) return true
      }
      return false
    },
  }
}

function readTimes(folder, base) {
  try {
    return readdirSync(folder)
      .filter((name) => name.startsWith(base))
      .map((name) => Number.parseInt(name.slice(base.length), 10))
      .sort((a, b) => a - b)
  } catch {
    return []
  }
}

function currentJob(times) {
  let job = { attempts: 0 }
  let previous = -Infinity
  let attemptStart = -Infinity
  for (const time of times) {
    if (time - previous > JOB_PAUSE_MS) {
      job = { attempts: 1, startedAt: time }
      attemptStart = time
    } else if (time - attemptStart > SAME_ATTEMPT_MS) {
      job.attempts++
      attemptStart = time
    }
    previous = time
  }
  return job
}

/** Removes the marks of sessions older than a week. */
export function removeOldState(env = process.env, now = Date.now()) {
  const folder = stateFolder(env)
  if (!folder) return
  for (const name of readdirSync(folder)) {
    if (!name.startsWith(PREFIX)) continue
    const file = join(folder, name)
    try {
      if (now - statSync(file).mtimeMs > KEEP_MS) unlinkSync(file)
    } catch {
      // Another session removed it first.
    }
  }
}
