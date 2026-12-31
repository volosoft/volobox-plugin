import { getOnce, isCertificateError, readLimited } from './fetch-text.mjs'

export const CORE_PATH = '/mcp/core'
export const METADATA_PATH = `/.well-known/oauth-protected-resource${CORE_PATH}`
const PROBE_TIMEOUT_MS = 3000
const MAX_BODY_BYTES = 20_000

/** A bare host name with an optional port, or undefined when the value is anything else. */
export function parseHost(value) {
  if (!/^(?:[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?|\[[0-9a-f:]+\])(?::\d{1,5})?$/i.test(value)) return undefined
  try {
    return new URL(`https://${value}`).host
  } catch {
    return undefined
  }
}

/**
 * Asks the instance for the public metadata of its core MCP address. One request, no identity, no redirects.
 * Answers `ok`, `malformed`, `unreachable`, `unavailable` (a server error) or `no-core` (an older instance, or
 * a host that is not Volobox).
 */
export async function checkAddress(value, { fetchImpl = fetch, timeoutMs = PROBE_TIMEOUT_MS, trustSystem } = {}) {
  const host = parseHost(value)
  if (!host) return { state: 'malformed' }
  try {
    const response = await getOnce(`https://${host}${METADATA_PATH}`, { fetchImpl, timeoutMs, trustSystem })
    if (response.status >= 500 || response.status === 429) return { state: 'unavailable', host }
    if (response.status !== 200) return { state: 'no-core', host }
    return { state: (await namesCoreResource(response)) ? 'ok' : 'no-core', host }
  } catch (error) {
    // A certificate that is not trusted still proves that something answers there; the AI app judges it by itself.
    return { state: isCertificateError(error) ? 'ok' : 'unreachable', host }
  }
}

// An older instance answers an unknown path with its web app, status 200; only the metadata names the resource.
async function namesCoreResource(response) {
  try {
    const { resource } = JSON.parse(await readLimited(response, MAX_BODY_BYTES))
    return typeof resource === 'string' && new URL(resource).pathname.replace(/\/$/, '').endsWith(CORE_PATH)
  } catch {
    return false
  }
}
