// What a Volobox tool's answer means for the person: nothing, a refusal to explain, a sign-in to renew, a
// mistake to correct, or a fault. The caller never sees the server's own words from here: only the tool name, the error code
// and the status leave this file, because an answer can hold workspace content or text written by a customer.

const REFUSAL_CODES = new Set([
  'Volobox:Integrations:MemberConnectionRequired',
  'Volobox:Integrations:ActionNotGranted',
  'Volobox:Integrations:ModelCannotGrantAgent',
  'Volobox:Modules:ModuleOff',
  'Volobox:Modules:ModuleRequired',
  'Volobox:Support:AgentReplyNeedsPerson',
])
const UNKNOWN_OPERATION = 'Volobox:Integrations:UnknownAction'

// A missing record carries no code, only this sentence, in one of the product's seven languages.
const NOT_FOUND =
  /there is no (?:such )?entity|bir nesne bulunamadı|es gibt keine entität|no hay una entidad|il n'y a pas d'entité|non esiste un'entità|não existe (?:nenhuma|uma) entidade/i

// Words of the AI apps, seen in Claude Code 2.1.358: an expired sign-in reads "needs you to sign in again (run /mcp to
// re-authenticate)", a broken connection "ECONNRESET: …" or "connection closed before the tool call was answered", a
// server error page "Error POSTing to endpoint: …" without its status, and a slow answer "timed out after 60s".
const AUTH_TEXT = /\b401\b|unauthori[sz]ed|invalid_token|invalid_grant|sign in again|re-?authenticat|authentication required|not authenticated|client registration/i
const BUSY_TEXT = /\b429\b|too many requests/i
const CONNECTION_TEXT = /\bE(?:CONN(?:RESET|REFUSED|ABORTED)|NOTFOUND|AI_AGAIN|HOSTUNREACH|NETUNREACH|TIMEDOUT)\b|connection (?:was )?closed|fetch failed|unable to connect/i
const SERVER_FAULT_TEXT = /\b(?:HTTP|status(?: code)?:?)\s*5\d\d\b|\b5\d\d (?:internal server error|bad gateway|service unavailable|gateway time-?out)|MCP error -32603|MCP error -32001|Error POSTing to endpoint|\btimed? ?out\b/i

/**
 * @param {{tool: string, result: unknown, failed: boolean}} call `failed` when the host says the call failed;
 *   a catalog tool's refusal arrives as an ordinary answer `{ok: false, status, error}` instead.
 * @returns {{kind: 'none' | 'auth' | 'unreachable' | 'refusal' | 'unknown-operation' | 'busy' | 'mistake' | 'error', tool: string, code?: string, status?: number, reason?: string}}
 */
export function classify({ tool, result, failed }) {
  const text = textOf(result)
  const payload = parseObject(text) ?? (isObject(result) ? result : undefined)
  const answer = { tool: safeName(tool) }

  // Feedback about feedback would never end.
  if (tool === 'volobox_send_feedback') return { kind: 'none', ...answer }

  const refused = payload?.ok === false && Number.isInteger(payload.status) && payload.status >= 400
  const reported = failed || payload?.isError === true || (isObject(result) && result.isError === true)
  if (!refused && !reported) return { kind: 'none', ...answer }

  const error = errorOf(payload)
  const code = safeCode(error?.code)
  const status = refused ? payload.status : undefined
  Object.assign(answer, code && { code }, status && { status })

  if (code === UNKNOWN_OPERATION) return { kind: 'unknown-operation', ...answer }
  if (code && REFUSAL_CODES.has(code)) return { kind: 'refusal', ...answer }
  if (status === 401) return { kind: 'auth', ...answer }
  if (status >= 500) return { kind: 'error', ...answer }
  if (status === 403 || code?.startsWith('Volo.Authorization:')) return { kind: 'refusal', ...answer }
  if (status === 429) return { kind: 'busy', ...answer }
  // Any other code is a rule of the product, and any other 4xx names what to correct: the model reads it and goes on.
  if (code || status) return { kind: 'mistake', ...answer }

  if (error) {
    // The server's own error shape without a code: a validation problem, a missing record, or a fault.
    const isValidation = Array.isArray(error.validationErrors) && error.validationErrors.length > 0
    if (isValidation || NOT_FOUND.test(String(error.message ?? ''))) return { kind: 'mistake', ...answer }
    return { kind: 'error', ...answer, reason: 'no error code' }
  }

  // Not the server's shape, so these are the AI app's own words. Only what is certain counts.
  if (AUTH_TEXT.test(text)) return { kind: 'auth', ...answer }
  if (BUSY_TEXT.test(text)) return { kind: 'busy', ...answer }
  if (CONNECTION_TEXT.test(text)) return { kind: 'unreachable', ...answer }
  if (SERVER_FAULT_TEXT.test(text)) return { kind: 'error', ...answer, reason: 'no answer from the server' }
  return { kind: 'mistake', ...answer }
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

/** The text of a tool answer, whichever of the hosts' shapes it came in. */
export function textOf(result) {
  if (typeof result === 'string') {
    const parsed = parseObject(result)
    return parsed && Array.isArray(parsed.content) ? textOf(parsed.content) : result
  }
  if (Array.isArray(result)) return result.map((block) => (typeof block === 'string' ? block : (block?.text ?? ''))).join('\n')
  if (isObject(result) && Array.isArray(result.content)) return textOf(result.content)
  if (isObject(result) && typeof result.content === 'string') return result.content
  return ''
}

/** The JSON object in a text, also when the AI app put a few words of its own around it. */
export function parseObject(text) {
  for (const candidate of [text, text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)]) {
    try {
      const value = JSON.parse(candidate)
      if (isObject(value)) return value
    } catch {
      // Not JSON; try the next one.
    }
  }
  return undefined
}

// A tool error is `{tool, error: {code, message}}`; a catalog refusal is `{ok: false, status, error: {error: {…}}}`.
function errorOf(payload) {
  const error = payload?.error
  if (!isObject(error)) return undefined
  return isObject(error.error) ? error.error : error
}

const safeCode = (code) => (typeof code === 'string' && /^[A-Za-z][A-Za-z0-9_.:-]{0,119}$/.test(code) ? code : undefined)
const safeName = (name) => (/^volobox_[A-Za-z0-9_]{1,100}$/.test(name) ? name : 'volobox tool')
