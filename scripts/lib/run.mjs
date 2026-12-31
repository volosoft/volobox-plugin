import { checkAddress, parseHost } from './address.mjs'
import { classify, parseObject, textOf } from './classify.mjs'
import { describeOutdated, readPackagedVersion } from './version.mjs'
import { readBranch } from './git-branch.mjs'
import { formatContext, formatDecision, formatDeny, hostNames, readEvent } from './hosts.mjs'
import { findSlugs, knownSlugs, rememberSlugs } from './projects.mjs'
import { findBranchKey, findKey, findProject, hasWorkspaceLink } from './references.mjs'
import { createSessionCap, removeOldState } from './session-cap.mjs'
import { branchHintIsOff, feedbackIsOff, hooksAreOff, preferencesAreOff, promptHintIsOff, readConfiguredHost, writeGateIsOff, writingVoiceIsOn } from './settings.mjs'
import { effectivePolicy, refreshWorkspaceGate } from './workspace-gate.mjs'
import { judgeCall, readPolicy } from './write-gate.mjs'
import * as messages from './messages.mjs'

const MAX_FEEDBACK_PER_SESSION = 3
const MAX_HINTS_PER_SESSION = 3
const MAX_PROMPT_HINTS_PER_SESSION = 3
const MAX_PROMPT_CHARS = 20_000
const ATTEMPTS_BEFORE_FEEDBACK = 3
// The kinds a guide may ask a note of; anything else in its answer is not a kind and is passed over.
const NOTE_KINDS = new Set(['tool_error', 'guide_gap', 'setup_problem', 'suggestion'])
// A guide's name is the workspace's text and goes into a sentence for the model, so only the shape of a name passes.
const GUIDE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+){0,7}$/
const MAX_GUIDE_NOTES_PER_SESSION = 3
// Failures that mean the job itself is not working. A refusal, an expired sign-in, a broken connection and a rate
// limit have their own answer and are not counted.
const STRUGGLE_KINDS = new Set(['error', 'mistake', 'unknown-operation'])

/** Runs one hook and returns what to print, or undefined to say nothing. */
export async function runHook({ host, event, input, env = process.env, fetchImpl = fetch, trustSystem, now = Date.now() }) {
  if (!hostNames.includes(host) || hooksAreOff(env)) return undefined
  const data = readEvent(host, input)
  if (!data) return undefined

  if (event === 'session-start') {
    const text = await onSessionStart({ data, env, fetchImpl, trustSystem })
    return formatContext(host, 'SessionStart', text)
  }
  if (event === 'before-tool') return onBeforeTool({ host, data, env })
  if (event === 'prompt') return formatContext(host, 'UserPromptSubmit', onPrompt({ data, env }))
  if (event === 'tool-failure' || event === 'tool-result') {
    // Only this plugin's own server speaks for the workspace, and only Claude Code has the hooks that read its lists.
    if (event === 'tool-result' && data.tool === 'volobox_get_connection' && data.isOwnServer && !writeGateIsOff(env)) {
      await refreshWorkspaceGate({ result: data.result, workspace: workspaceOf(env), env, fetchImpl, trustSystem })
    }
    const text = onToolOutcome({ host, data, env, now, failed: event === 'tool-failure' })
    return formatContext(host, event === 'tool-failure' ? 'PostToolUseFailure' : 'PostToolUse', text)
  }
  return undefined
}

async function onSessionStart({ data, env, fetchImpl, trustSystem }) {
  // A cleared or compacted session has lost what was said about the switches, and the rest has had its chance.
  if (data.source && data.source !== 'startup') return describePreferenceSwitches(env)
  removeOldState(env)
  const start = (await describeAddressProblem({ env, fetchImpl, trustSystem })) ?? describeBranch({ data, env })
  return [describePreferenceSwitches(env), start].filter(Boolean).join('\n\n')
}

// Preferences live in the app's own memory, which the app also writes when no Volobox tool was called. So a switch that
// is not at its default is said at the start; at the default nothing is said, and the skill has the rules.
function describePreferenceSwitches(env) {
  if (preferencesAreOff(env)) return messages.preferencesAreOff()
  return writingVoiceIsOn(env) ? messages.writingVoiceIsOn() : undefined
}

async function describeAddressProblem({ env, fetchImpl, trustSystem }) {
  const configured = readConfiguredHost(env)
  // Only Claude Code tells a hook what the person configured. Elsewhere an unknown address is not a missing one.
  if (configured.value === undefined) return configured.known ? messages.notConfigured() : undefined
  const result = await checkAddress(configured.value, { fetchImpl, trustSystem })
  return messages.addressProblem({ ...result, source: configured.source })
}

function describeBranch({ data, env }) {
  if (branchHintIsOff(env)) return undefined
  const slugs = knownSlugs(workspaceOf(env), env)
  const branch = slugs.length > 0 && readBranch(data.folder)
  const key = branch && findBranchKey(branch, slugs)
  return key ? messages.branchHint(key) : undefined
}

function onPrompt({ data, env }) {
  if (promptHintIsOff(env) || typeof data.prompt !== 'string') return undefined
  const text = data.prompt.slice(0, MAX_PROMPT_CHARS)
  const workspace = workspaceOf(env)
  const slugs = knownSlugs(workspace, env)
  const key = findKey(text, slugs)
  const cap = createSessionCap(data.session, env)
  if (key || hasWorkspaceLink(text, workspace)) return cap.claim('prompt', key ?? 'link', MAX_PROMPT_HINTS_PER_SESSION) ? messages.promptHint(key) : undefined
  // A project named without a number: the person may as well mean a repository or a folder of that name.
  const project = findProject(text, slugs)
  return project && cap.claim('prompt', `project ${project}`, MAX_PROMPT_HINTS_PER_SESSION) ? messages.projectHint(project) : undefined
}

function onBeforeTool({ host, data, env }) {
  if (!data.tool) return undefined
  if (data.tool === 'volobox_send_feedback' && feedbackIsOff(env)) return formatDeny(host, messages.feedbackIsOff())
  // Somebody who told the app to ask nothing at all is not asked here either.
  if (writeGateIsOff(env) || data.asksNothing) return undefined

  const verdict = judgeCall(data.tool, data.input, effectivePolicy(readPolicy(), workspaceOf(env), env))
  if (verdict?.decision === 'allow') return data.isOwnServer ? formatDecision(host, { decision: 'allow', reason: messages.readApproved() }) : undefined
  return verdict && formatDecision(host, { decision: 'ask', reason: messages.askFirst(verdict.reason) })
}

/** The configured host in the form links have, or undefined when this app does not tell it. */
const workspaceOf = (env) => parseHost(readConfiguredHost(env).value ?? '')

function onToolOutcome({ host, data, env, now, failed }) {
  if (!data.tool || data.interrupted) return undefined
  const cap = createSessionCap(data.session, env)

  const notes = []
  if (!failed && !data.failed && data.tool === 'volobox_get_connection') {
    const outdated = describeOutdated(data.result, readPackagedVersion())
    if (outdated && cap.claim('version', 'outdated', 1)) notes.push(messages.outdatedPlugin(host, outdated))
  }

  // The rules for this workspace are in a skill the app may not have loaded: a model that was told to use the
  // connection calls the tools directly. Said once, after the first call that worked.
  if (!failed && !data.failed && cap.claim('skill', 'rules', 1)) notes.push(messages.loadTheSkill())

  // A guide that only describes what this connection cannot do itself says so in its answer. The model tends to
  // read such a guide as the job done, so it is told here, once per guide, that the job ends with a note.
  if (!failed && !data.failed && data.tool === 'volobox_get_guide' && !feedbackIsOff(env)) {
    const guide = parseObject(textOf(data.result))
    if (NOTE_KINDS.has(guide?.feedback) && typeof guide.name === 'string' && GUIDE_NAME.test(guide.name)
      && cap.claim('guide-note', guide.name, MAX_GUIDE_NOTES_PER_SESSION)) {
      notes.push(messages.guideEndsWithNote(host, { kind: guide.feedback, guide: guide.name }))
    }
  }

  if (!promptHintIsOff(env) || !branchHintIsOff(env)) rememberSlugs(findSlugs(data), workspaceOf(env), env)

  const outcome = classify({ tool: data.tool, result: data.result, failed: failed || data.failed })
  notes.push(explain(outcome, cap))
  if (STRUGGLE_KINDS.has(outcome.kind) && !feedbackIsOff(env)) notes.push(suggestFeedback(host, cap, now))
  return notes.filter(Boolean).join('\n\n') || undefined
}

function explain(outcome, cap) {
  const isNew = (kind) => cap.claim(kind, `${outcome.tool}|${outcome.code ?? outcome.status ?? outcome.reason ?? ''}`, MAX_HINTS_PER_SESSION)
  switch (outcome.kind) {
    case 'auth':
      return cap.claim('auth', 'auth', 1) ? messages.signInAgain() : undefined
    case 'unreachable':
      return cap.claim('unreachable', 'unreachable', 1) ? messages.unreachable() : undefined
    case 'refusal':
      return isNew('hint') ? messages.expectedRefusal(outcome) : undefined
    case 'unknown-operation':
      return isNew('hint') ? messages.unknownOperation() : undefined
    case 'error':
      return isNew('hint') ? messages.serverFault(outcome) : undefined
    default:
      return undefined
  }
}

// One failed call says nothing about the person's job. The third failed attempt does, and it is said once per job.
function suggestFeedback(host, cap, now) {
  const { attempts, startedAt } = cap.recordFailure(now)
  if (attempts < ATTEMPTS_BEFORE_FEEDBACK) return undefined
  return cap.claim('feedback', String(startedAt), MAX_FEEDBACK_PER_SESSION) ? messages.considerFeedback(host) : undefined
}
