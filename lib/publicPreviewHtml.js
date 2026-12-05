import { lookup } from 'node:dns/promises'
import { BlockList, isIPv4 } from 'node:net'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'

const blocked = new BlockList()
for (const [ip, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
]) blocked.addSubnet(ip, bits)

export async function publicPreviewHtml(url, signal, redirects = 0) {
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest
  if (!['http:', 'https:'].includes(url.protocol) || url.port || url.username || url.password) return null
  const { address } = await lookup(url.hostname, { family: 4 })
  if (!isIPv4(address) || blocked.check(address)) return null

  // Pin the checked address for this connection, including after each redirect.
  const result = await new Promise((resolve, reject) => {
    const req = request(url, {
      signal, agent: false, family: 4,
      lookup: (_host, _options, callback) => callback(null, address, 4),
      headers: { 'User-Agent': 'TheParlorBot/1.0' },
    }, res => {
      res.on('error', reject)
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        resolve({ redirect: res.headers.location })
        res.destroy()
        return
      }
      if (res.statusCode !== 200 || !/^text\/html\b/i.test(res.headers['content-type'] || '')) {
        resolve(null)
        res.destroy()
        return
      }
      const chunks = []
      let size = 0
      res.on('data', chunk => {
        chunks.push(chunk.subarray(0, 200000 - size))
        size += chunk.length
        if (size >= 200000) {
          resolve({ html: Buffer.concat(chunks).toString(), url })
          res.destroy()
        }
      })
      res.on('end', () => resolve({ html: Buffer.concat(chunks).toString(), url }))
    })
    req.on('error', reject)
    req.end()
  })
  if (result?.redirect) return redirects < 3 ? publicPreviewHtml(new URL(result.redirect, url), signal, redirects + 1) : null
  return result
}
