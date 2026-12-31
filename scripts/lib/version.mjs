import { readFileSync } from 'node:fs'
import { parseObject, textOf } from './classify.mjs'

const VERSION = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/

export function readPackagedVersion() {
  return JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version
}

export function isOlder(version, other) {
  const [a, b] = [version, other].map((value) => value.split('.').map(Number))
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i]
  return false
}

/**
 * Compares the packaged version with what the instance reports in `volobox_get_connection`.
 * Undefined when the plugin is current or the instance says nothing usable.
 */
export function describeOutdated(result, packaged) {
  const reported = parseObject(textOf(result))?.plugin
  const usable = (value) => (typeof value === 'string' && VERSION.test(value) ? value : undefined)
  const minimum = usable(reported?.minimumVersion)
  const latest = usable(reported?.latestVersion)
  if (minimum && isOlder(packaged, minimum)) return { packaged, target: latest && isOlder(minimum, latest) ? latest : minimum, required: true }
  if (latest && isOlder(packaged, latest)) return { packaged, target: latest, required: false }
  return undefined
}
