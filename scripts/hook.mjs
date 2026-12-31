// Entry point of every hook: `node hook.mjs <host> <event>`, with the host's event as JSON on stdin.
// A hook never interrupts work: whatever goes wrong here ends in silence and exit code 0.
import { runHook } from './lib/run.mjs'

try {
  const output = await runHook({ host: process.argv[2], event: process.argv[3], input: await readStdin() })
  if (output) process.stdout.write(JSON.stringify(output))
} catch {
  // Silence is the contract.
}

async function readStdin() {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf8')
}
