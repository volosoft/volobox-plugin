import tls from 'node:tls'

// A certificate Node does not trust. The AI app checks certificates with the computer's own store, which may hold a
// company or development certificate that Node's list does not.
const CERTIFICATE_ERROR = /CERT|SELF_SIGNED|UNABLE_TO_(?:VERIFY|GET_ISSUER)|ERR_TLS/

const LOOPBACK = /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])$/

export const isCertificateError = (error) => CERTIFICATE_ERROR.test(String(error?.cause?.code ?? error?.code ?? ''))

/**
 * One GET without identity or redirects. After a certificate error it is tried once more with the computer's own
 * trusted certificates, where this Node can read them, or on this computer itself with the certificate the server
 * shows. Anywhere else a certificate nobody trusts fails.
 */
export async function getOnce(url, { fetchImpl, timeoutMs, trustSystem = trustMore }) {
  const options = { headers: { accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) }
  try {
    return await fetchImpl(url, options)
  } catch (error) {
    if (!isCertificateError(error) || !(await trustSystem(url, timeoutMs))) throw error
    return await fetchImpl(url, options)
  }
}

/** The body, or undefined when it is longer than `maxBytes`. Reading stops there. */
export async function readLimited(response, maxBytes) {
  const chunks = []
  let size = 0
  for await (const chunk of response.body ?? []) {
    size += chunk.length
    if (size > maxBytes) return undefined
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

async function trustMore(url, timeoutMs) {
  // Node 22.19 and 24.5 brought these.
  if (!tls.setDefaultCACertificates || !tls.getCACertificates) return false
  const { hostname, port } = new URL(url)
  const own = LOOPBACK.test(hostname) ? await readCertificate(hostname, port, timeoutMs) : undefined
  tls.setDefaultCACertificates([...tls.getCACertificates('default'), ...(own ? [own] : tls.getCACertificates('system'))])
  return true
}

/**
 * The certificate a server on this computer shows. .NET's development certificate is trusted by the computer but is not
 * in the list Node reads. On the loopback address there is no network in between to protect against.
 */
function readCertificate(hostname, port, timeoutMs) {
  return new Promise((resolve) => {
    const host = hostname.replace(/^\[|\]$/g, '')
    const socket = tls.connect({ host, port: Number(port || 443), rejectUnauthorized: false, timeout: timeoutMs })
    const finish = (certificate) => {
      socket.destroy()
      resolve(certificate)
    }
    socket.once('secureConnect', () => finish(socket.getPeerX509Certificate()?.toString()))
    socket.once('error', () => finish(undefined))
    socket.once('timeout', () => finish(undefined))
  })
}
