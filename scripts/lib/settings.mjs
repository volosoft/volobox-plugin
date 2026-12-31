const isOff = (value) => /^(?:0|false|off|no)$/i.test(value?.trim() ?? '')
const isOn = (value) => /^(?:1|true|on|yes)$/i.test(value?.trim() ?? '')

/** `VOLOBOX_PLUGIN_HOOKS=off` silences every hook. */
export function hooksAreOff(env) {
  return isOff(env.VOLOBOX_PLUGIN_HOOKS)
}

/** The person's own switch for feedback: the plugin option, our variable, or the common opt-out variables. */
export function feedbackIsOff(env) {
  return (
    isOff(env.CLAUDE_PLUGIN_OPTION_FEEDBACK) ||
    isOff(env.VOLOBOX_PLUGIN_FEEDBACK) ||
    isOn(env.DO_NOT_TRACK) ||
    isOn(env.DISABLE_TELEMETRY)
  )
}

/** The write gate: the plugin option, or our variable. */
export function writeGateIsOff(env) {
  return isOff(env.CLAUDE_PLUGIN_OPTION_WRITE_GATE) || isOff(env.VOLOBOX_PLUGIN_WRITE_GATE)
}

/** The hints: the plugin option turns both off, a variable each one alone. */
export function promptHintIsOff(env) {
  return isOff(env.CLAUDE_PLUGIN_OPTION_HINTS) || isOff(env.VOLOBOX_PLUGIN_PROMPT_HINT)
}

export function branchHintIsOff(env) {
  return isOff(env.CLAUDE_PLUGIN_OPTION_HINTS) || isOff(env.VOLOBOX_PLUGIN_BRANCH_HINT)
}

/** Preferences in the app's own memory: the plugin option, or our variable. */
export function preferencesAreOff(env) {
  return isOff(env.CLAUDE_PLUGIN_OPTION_PREFERENCES) || isOff(env.VOLOBOX_PLUGIN_PREFERENCES)
}

/** The writing voice is off until the person turns it on. The variable decides when it is set. */
export function writingVoiceIsOn(env) {
  return isOn(env.VOLOBOX_PLUGIN_WRITING_VOICE ?? env.CLAUDE_PLUGIN_OPTION_WRITING_VOICE)
}

/**
 * The address the MCP server entry uses. `known` says whether an empty answer means "nobody configured it":
 * Claude Code sets CLAUDE_PLUGIN_ROOT and passes plugin options to hooks, the other hosts do not pass theirs.
 */
export function readConfiguredHost(env) {
  const known = Boolean(env.CLAUDE_PLUGIN_ROOT) && !env.CURSOR_PLUGIN_ROOT && !env.GROK_PLUGIN_ROOT
  const option = env.CLAUDE_PLUGIN_OPTION_INSTANCE_HOST
  // Claude Code drops the server while the option is empty, even with the variable set.
  if (known && !option) return { known }
  // The variable wins whenever it is set, also when it is empty: that is how the server entry reads it.
  if (env.VOLOBOX_MCP_HOST !== undefined) return { value: env.VOLOBOX_MCP_HOST, source: 'the VOLOBOX_MCP_HOST environment variable', known }
  return { value: option || undefined, source: 'the plugin settings', known }
}
