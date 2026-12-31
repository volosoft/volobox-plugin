import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** An environment as Claude Code gives it to a hook, with a private state folder removed after the test. */
export function claudeEnv(t, extra = {}) {
  const data = mkdtempSync(join(tmpdir(), 'volobox-plugin-test-'))
  t.after(() => rmSync(data, { recursive: true, force: true }))
  return { CLAUDE_PLUGIN_ROOT: '/plugin', CLAUDE_PLUGIN_DATA: data, CLAUDE_PLUGIN_OPTION_INSTANCE_HOST: 'acme.volobox.net', ...extra }
}

export const TOOL_PREFIXES = ['mcp__volobox__', 'mcp__plugin_volobox_volobox__', 'mcp__1a59c906-04da-521d-bda7-7f71b9f9e01c__']

/** The text a curated tool answers with when it fails as an MCP tool error. */
export const toolError = (error) => JSON.stringify({ tool: 'volobox_get_agenda', error })

/** The answer of a catalog tool whose action was refused as an ordinary answer. */
export const catalogRefusal = (status, error) => [{ type: 'text', text: JSON.stringify({ ok: false, status, error: error && { error } }) }]

export const failure = (error, more = {}) =>
  JSON.stringify({ session_id: 's1', tool_name: 'mcp__volobox__volobox_get_agenda', tool_input: {}, error, ...more })

export const result = (tool, tool_response, more = {}) =>
  JSON.stringify({ session_id: 's1', tool_name: `mcp__volobox__${tool}`, tool_input: {}, tool_response, ...more })

export const contextOf = (output) => output?.hookSpecificOutput?.additionalContext
