// The write gate's lists as the workspace has them. The package carries lists of its own, but a Volobox can be newer than
// the plugin and have tools and operations the package never heard of. The workspace names the version of its document in
// volobox_get_connection, and the hook that reads that answer fetches it once, from the configured address.
import { getOnce, readLimited } from './fetch-text.mjs'
import { parseObject, textOf } from './classify.mjs'
import { readWorkspaceFile, removeWorkspaceFile, writeWorkspaceFile } from './state-folder.mjs'

const FILE = 'gate'
const VERSION = /^[0-9a-f]{32}$/
const PATH = '/mcp/core/write-gate/'
const TIMEOUT_MS = 3000
const MAX_BYTES = 200_000
const MAX_NAMES = 5000

const TOOL = /^volobox_[A-Za-z0-9_]{1,120}$/
const OPERATION = /^[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*){1,6}$/
const REASON = /^[a-z][a-z-]{0,30}$/

/** Fetches the workspace's document when its version is new. Without it, the package's own lists decide. */
export async function refreshWorkspaceGate({ result, workspace, env, fetchImpl, trustSystem }) {
  const gate = parseObject(textOf(result))?.gate
  const version = gate?.version
  if (!workspace || typeof version !== 'string' || !VERSION.test(version) || gate.path !== PATH + version) return
  if (readWorkspaceFile(FILE, workspace, env)?.version === version) return

  // What was kept is for another version, so it goes even when the new one cannot be had.
  removeWorkspaceFile(FILE, workspace, env)
  const document = await fetchDocument(`https://${workspace}${PATH}${version}`, { fetchImpl, trustSystem })
  if (document) writeWorkspaceFile(FILE, workspace, env, { version, document })
}

async function fetchDocument(url, { fetchImpl, trustSystem }) {
  try {
    const response = await getOnce(url, { fetchImpl, trustSystem, timeoutMs: TIMEOUT_MS })
    if (response.status !== 200 || !/^application\/json\b/i.test(response.headers.get('content-type') ?? '')) return undefined
    return parseDocument(JSON.parse(await readLimited(response, MAX_BYTES)))
  } catch {
    return undefined
  }
}

/** The document with only its known keys, or undefined when any of them is missing or holds something else. */
export function parseDocument(value) {
  const names = (list, pattern) => Array.isArray(list) && list.length <= MAX_NAMES && list.every((name) => typeof name === 'string' && pattern.test(name))
  const entries = (map, isValue) => isObject(map) && Object.values(map).every(isValue)
  if (!isObject(value)) return undefined
  // A Volobox from before this list existed leaves it out, and places those tools itself.
  const { approvedReads, approvedBySetting = [], askTools, judgedByArguments, leftToHost, askOperations, ordinaryOperations } = value
  const isValid =
    [approvedReads, approvedBySetting, judgedByArguments, leftToHost].every((list) => names(list, TOOL)) &&
    names(ordinaryOperations, OPERATION) &&
    entries(askTools, (reason) => names([reason], REASON)) &&
    names(Object.keys(askTools), TOOL) &&
    entries(askOperations, (list) => names(list, OPERATION)) &&
    names(Object.keys(askOperations), REASON)
  return isValid ? { approvedReads, approvedBySetting, askTools, judgedByArguments, leftToHost, askOperations, ordinaryOperations } : undefined
}

/** The lists that decide: the package's, with what the workspace adds. */
export function effectivePolicy(packaged, workspace, env) {
  const document = parseDocument(readWorkspaceFile(FILE, workspace, env)?.document)
  return document ? mergePolicies(packaged, document) : packaged
}

/**
 * The workspace can make more things ask, stop a read from being approved, and place tools and operations the package
 * does not know. It cannot loosen what the package says: what asks there still asks, and what the package leaves to the
 * app is not approved.
 */
export function mergePolicies(packaged, server) {
  const isKnown = (tool) =>
    [packaged.approvedReads, packaged.approvedBySetting, packaged.judgedByArguments, packaged.leftToHost].some((list) => list.includes(tool)) || Object.hasOwn(packaged.askTools, tool)
  // How to judge a tool by its arguments is code of the package; one it does not know can only ask.
  const askTools = {
    ...Object.fromEntries(server.judgedByArguments.filter((tool) => !packaged.judgedByArguments.includes(tool)).map((tool) => [tool, 'unknown'])),
    ...server.askTools,
    ...packaged.askTools,
  }
  const judgedByArguments = packaged.judgedByArguments.filter((tool) => !Object.hasOwn(server.askTools, tool))
  const isStricter = (tool) => Object.hasOwn(askTools, tool) || server.leftToHost.includes(tool)
  const approvedReads = [
    ...packaged.approvedReads.filter((tool) => !isStricter(tool)),
    ...server.approvedReads.filter((tool) => !isKnown(tool) && !isStricter(tool)),
  ]
  const approvedBySetting = [
    ...packaged.approvedBySetting.filter((tool) => !isStricter(tool)),
    ...server.approvedBySetting.filter((tool) => !isKnown(tool) && !isStricter(tool)),
  ]

  const askOperations = {}
  for (const [reason, ids] of [...Object.entries(packaged.askOperations), ...Object.entries(server.askOperations)]) {
    askOperations[reason] = [...new Set([...(askOperations[reason] ?? []), ...ids])]
  }
  const asks = new Set(Object.values(askOperations).flat())
  const ordinaryOperations = [...new Set([...packaged.ordinaryOperations, ...server.ordinaryOperations])].filter((id) => !asks.has(id))
  return { approvedReads, approvedBySetting, askTools, judgedByArguments, leftToHost: packaged.leftToHost, askOperations, ordinaryOperations }
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
