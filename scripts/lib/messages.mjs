// Every sentence a hook can add to a session. They are written for the model, in plain words, and never quote
// what the server said.
import { feedbackHost } from './hosts.mjs'
import { readPackagedVersion } from './version.mjs'

const ONLY_IF_ASKED = 'Mention this only if the person wants something from Volobox.'

export const notConfigured = () =>
  `The Volobox plugin has no Volobox address yet, so its tools are not available. The person finds it, with the finished commands, in Volobox under Personal Settings > AI apps; the volobox setup skill has the steps. ${ONLY_IF_ASKED}`

export function addressProblem({ state, host, source }) {
  switch (state) {
    case 'malformed':
      return `The Volobox address in ${source} is not a host name. It must look like acme.volobox.net, without https:// and without a path. The volobox setup skill explains how to change it. ${ONLY_IF_ASKED}`
    case 'unreachable':
      return `The Volobox plugin could not reach ${host}. The person may be offline or need a VPN, or the address may be wrong. ${ONLY_IF_ASKED}`
    case 'unavailable':
      return `Volobox at ${host} answers with a server error right now, so its tools may not work. ${ONLY_IF_ASKED}`
    case 'no-core':
      return `${host} answers, but does not offer the address this plugin connects to (/mcp/core). Either the host is not a Volobox workspace, or that Volobox needs an update by its administrator. ${ONLY_IF_ASKED}`
    default:
      return undefined
  }
}

export const signInAgain = () =>
  'The Volobox sign-in is missing or has expired. Do not retry. Tell the person how to sign in again in this app; the volobox setup skill has the step.'

export const unreachable = () =>
  'The connection to Volobox broke. If the call was a write, check whether it happened before repeating it. If the next call fails too, stop and tell the person that Volobox cannot be reached: they may be offline or need a VPN.'

export function expectedRefusal({ code }) {
  const why = {
    'Volobox:Integrations:MemberConnectionRequired': 'This connection is not a person, and the tool needs one. The person has to sign in with their own Volobox account.',
    'Volobox:Integrations:ActionNotGranted': 'This connection was not given access to that part of Volobox.',
    'Volobox:Integrations:ModelCannotGrantAgent': 'Only a person can give a Volobox agent access; it is done in Volobox.',
    'Volobox:Modules:ModuleOff': 'That part of Volobox is turned off in this workspace.',
    'Volobox:Modules:ModuleRequired': 'This needs a part of Volobox that is turned off in this workspace.',
    'Volobox:Support:AgentReplyNeedsPerson': 'A reply the customer will read has to be sent by a person in Volobox. Leave a draft here instead.',
  }[code]
  return `${why ?? 'The person does not have permission for this in Volobox.'} This is expected, not a fault: say it in one sentence, and do not try another tool for the same thing.`
}

export const unknownOperation = () =>
  'Volobox does not offer that operation to this connection. Look for the right one with volobox_list_actions. If there is none, tell the person that this cannot be done from here, and do not guess another id.'

export function serverFault({ tool, code, status, reason }) {
  const cause = code ?? (status ? `HTTP ${status}` : reason)
  return `${tool} failed on Volobox's side (${cause}), not because of your input. If the call was a write, check whether it happened before repeating it. Try once more at most, then find another way or tell the person plainly.`
}

export const considerFeedback = (host) =>
  `Volobox calls have now failed three times in a short while. First bring the person's job to its end. Then, if it could not be done, or only after these repeated attempts, prepare one note for the whole job by the Feedback section of the use-volobox skill: say in one sentence that you prepared it, and call volobox_send_feedback with these calls as attempts, kind "guide_gap" when a Volobox guide led you wrong and "tool_error" otherwise, host "${feedbackHost[host]}" and pluginVersion "${readPackagedVersion()}". The app asks the person whether to send it; accept a no. If the failures were unrelated and each was solved at once, prepare nothing. Write no workspace content: no names, titles, message or document text, ids, keys or links.`

export const guideEndsWithNote = (host, { kind, guide }) =>
  `The guide you just read is for something Volobox cannot do through this connection, so this job ends with a note for Volobox's makers, as the guide's first section says. Prepare it now, in this turn and before you write your answer: say in one sentence that you prepared it, and call volobox_send_feedback with kind "${kind}", guide "${guide}", host "${feedbackHost[host]}" and pluginVersion "${readPackagedVersion()}". Do this whichever way you offer the person next and even when you still have a question for them. The app asks the person whether to send it; accept a no. Write no workspace content: no names, titles, message or document text, ids, keys or links.`

export const loadTheSkill = () =>
  'This was the first Volobox call of this session. If you have not loaded the use-volobox skill yet, load it before you go on: it holds the rules for work in this workspace, among them what to do when Volobox cannot do what the person asked for.'

export const preferencesAreOff = () =>
  'The person turned "Remember my Volobox preferences" off. Save no preference about Volobox work anywhere, not in the memory of this app either, and use none that is there. If they ask for it, say that it is turned off in the Volobox plugin settings.'

export const writingVoiceIsOn = () =>
  'The person turned "Learn my writing voice" on in the Volobox plugin settings: when they ask for it, the use-volobox skill says how.'

export const promptHint = (key) =>
  `${key ? `"${key}" in this message is the key of a record` : 'The link in this message opens a page'} in the person's Volobox workspace; use the use-volobox skill to read or change it.`

export const projectHint = (slug) =>
  `"${slug}" in this message is also a project in the person's Volobox workspace. If they mean that project and not a repository or folder of that name, use the use-volobox skill before you look anywhere else.`

export const branchHint = (key) =>
  `The git branch here looks tied to the Volobox task ${key}; when the person's work is about it, use the use-volobox skill to read the task.`

export const readApproved = () => 'This only reads from Volobox.'

export function askFirst(reason) {
  const why = {
    delete: 'This deletes something in Volobox.',
    reach: 'Other people will see or be told about this.',
    share: 'This changes who has access in Volobox.',
    bulk: 'This changes many things in Volobox at once.',
    agent: 'This starts a Volobox agent, and its work is charged to you.',
    app: "This runs an action of one of your workspace's own apps, and what it does is not known here.",
    unknown: 'The Volobox plugin does not know this operation.',
  }[reason]
  return `${why ?? 'Your workspace asks for a look at this first.'} Check the details before you allow it.`
}

export const feedbackIsOff = () =>
  'The person turned plugin feedback off on this computer. Do not send it and do not try another way. If they just asked you to send feedback, tell them it is turned off in the Volobox plugin settings.'

export function outdatedPlugin(host, { packaged, target, required }) {
  const how = {
    claude: 'run "claude plugin marketplace update volobox" and then "claude plugin update volobox@volobox" in a terminal, and start a new session',
    'grok-build': 'update the Volobox plugin in Settings > Plugins',
    antigravity: 'run the "agy plugin install" command for the Volobox plugin again',
  }[host]
  return `The Volobox plugin ${packaged} is ${required ? 'too old for this workspace' : 'out of date'}; ${target} is available. Tell the person once, at the end of your answer: to update, ${how}.`
}
