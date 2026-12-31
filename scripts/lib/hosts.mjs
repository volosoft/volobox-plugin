// What differs between the AI apps: the shape of an event on stdin and of an answer on stdout.

export const hostNames = ['claude', 'grok-build', 'antigravity']

/** The value of the `host` field of a feedback, per host. */
export const feedbackHost = { claude: 'claude-code', 'grok-build': 'grok-build', antigravity: 'antigravity' }

/** Reads an event into one shape, or undefined when it cannot be read. */
export function readEvent(host, input) {
  let event
  try {
    event = JSON.parse(input)
  } catch {
    return undefined
  }
  if (event === null || typeof event !== 'object' || Array.isArray(event)) return undefined

  const tool = bareToolName(event.tool_name)
  const session = firstText(event.session_id, event.conversation_id)
  if (host === 'antigravity') return { ...readAntigravityCall(event), source: event.source }
  if (host === 'grok-build') {
    return {
      tool,
      input: event.tool_input,
      prompt: event.prompt,
      folder: firstText(event.cwd, event.workspace_roots?.[0]),
      session: firstText(event.conversation_id, event.session_id),
      // A tool that reports an error is an ordinary result here, with isError inside tool_output.
      failed: isErrorOutput(event.tool_output),
      result: event.error_message ?? event.tool_output,
      interrupted: event.is_interrupt === true || event.failure_type === 'permission_denied',
    }
  }
  return {
    tool,
    input: event.tool_input,
    prompt: event.prompt,
    folder: event.cwd,
    // Any server can call a tool volobox_get_agenda. Only the one this plugin brings is known to be Volobox.
    isOwnServer: /^mcp__plugin_volobox_volobox__/.test(event.tool_name),
    asksNothing: event.permission_mode === 'bypassPermissions',
    session,
    source: event.source,
    failed: false,
    result: event.error ?? event.tool_response,
    interrupted: event.is_interrupt === true,
  }
}

/** `mcp__<server>__volobox_x`, `MCP:volobox_x` and `volobox_x` are the same tool. */
function bareToolName(name) {
  const match = typeof name === 'string' ? /^(?:.*(?:__|:))?(volobox_[A-Za-z0-9]\w*)$/.exec(name) : null
  return match?.[1]
}

// Antigravity calls a tool as call_mcp_tool with ServerName, ToolName and Arguments, or by its own name mcp_<server>_<tool>.
function readAntigravityCall({ toolCall }) {
  const { name, args } = toolCall ?? {}
  if (name === 'call_mcp_tool') return { tool: bareToolName(args?.ToolName), input: parseArguments(args?.Arguments) }
  return { tool: typeof name === 'string' ? /^mcp_.*?(volobox_(?!volobox_)[A-Za-z0-9]\w*)$/.exec(name)?.[1] : undefined, input: args }
}

function parseArguments(value) {
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}

const firstText = (...values) => values.find((value) => typeof value === 'string' && value !== '')

function isErrorOutput(output) {
  try {
    return JSON.parse(output)?.isError === true
  } catch {
    return false
  }
}

/** Extra context for the model, in the host's shape. */
export function formatContext(host, eventName, text) {
  if (!text) return undefined
  if (host === 'grok-build') return { additional_context: text }
  if (host === 'antigravity') return { injectSteps: [{ userMessage: text }] }
  return { hookSpecificOutput: { hookEventName: eventName, additionalContext: text } }
}

/** Lets a call run, or makes the app ask the person first. Undefined where the app cannot do it. */
export function formatDecision(host, { decision, reason }) {
  if (host === 'claude') return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason } }
  // force_ask asks even after "always allow". Approving is left to the app: no example of it was found.
  if (host === 'antigravity' && decision === 'ask') return { decision: 'force_ask', reason }
  return undefined
}

/** Refuses a tool call before it runs. Grok Build has no hook there (README, Feedback). */
export function formatDeny(host, reason) {
  if (host === 'antigravity') return { decision: 'deny', reason }
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }
}
