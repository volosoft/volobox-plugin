// Decides a Volobox call before it runs, from the call alone: reads pass, a call that a switch already decides passes,
// sensitive writes ask, and everything else is left to the AI app. The lists are in scripts/write-gate.json; the workspace can add to them (workspace-gate.mjs).
import { readFileSync } from 'node:fs'

const MANY = 10

export const readPolicy = () => JSON.parse(readFileSync(new URL('../write-gate.json', import.meta.url), 'utf8'))

/**
 * @returns {{decision: 'allow', reason: 'read' | 'setting'} | {decision: 'ask', reason: string} | undefined} undefined
 *   leaves it to the AI app.
 */
export function judgeCall(tool, input, policy = readPolicy()) {
  if (policy.approvedReads.includes(tool)) return { decision: 'allow', reason: 'read' }
  // Not a read: the workspace's setting and the person's own switch say whether it happens, and neither needs a question.
  if (policy.approvedBySetting.includes(tool)) return { decision: 'allow', reason: 'setting' }
  if (Object.hasOwn(policy.askTools, tool)) return { decision: 'ask', reason: policy.askTools[tool] }
  if (tool === 'volobox_call_action') return judgeOperation(input?.id, input?.body, policy)
  if (tool === 'volobox_write_app_record') {
    return ['create', 'update'].includes(String(input?.operation).toLowerCase()) ? undefined : { decision: 'ask', reason: 'delete' }
  }

  // The full address also has one tool per operation: projects.projectTask.delete is volobox_projects_projectTask_delete.
  const operation = operationsOf(policy).find(({ id }) => tool === `volobox_${id.replaceAll('.', '_')}`)
  return operation && judgeOperation(operation.id, input, policy)
}

function judgeOperation(id, body, policy) {
  const operation = operationsOf(policy).find((known) => known.id === id)
  if (!operation) return { decision: 'ask', reason: 'unknown' }
  if (operation.reason) return { decision: 'ask', reason: operation.reason }
  return changesMany(body) ? { decision: 'ask', reason: 'bulk' } : undefined
}

const operationsOf = ({ askOperations, ordinaryOperations }) => [
  ...Object.entries(askOperations).flatMap(([reason, ids]) => ids.map((id) => ({ id, reason }))),
  ...ordinaryOperations.map((id) => ({ id })),
]

const changesMany = (body) =>
  (Array.isArray(body) && body.length > MANY) ||
  (body !== null && typeof body === 'object' && Object.values(body).some((value) => Array.isArray(value) && value.length > MANY))
