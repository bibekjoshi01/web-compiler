import { createServer } from 'vite'
import * as playwright from 'playwright-core'

export async function open() {
  const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
  await server.listen()
  // BROWSER=firefox or webkit needs `npx playwright-core install` first.
  const name = process.env.BROWSER ?? 'chrome'
  const browser = await (name === 'chrome' ? playwright.chromium.launch({ channel: 'chrome' }) : playwright[name].launch())
  return { url: server.resolvedUrls.local[0], browser, close: async () => { await browser.close(); await server.close() } }
}

/** Runs jobs a few at a time. Each Python worker needs a CPU core and memory. */
export async function pool(jobs, size) {
  const waiting = [...jobs]
  await Promise.all(Array.from({ length: size }, async () => { while (waiting.length) await waiting.shift()() }))
}

export function report(results) {
  const failed = results.filter((r) => r.error)
  for (const { name, error } of failed) console.log(`FAIL ${name}\n${error}\n`)
  console.log(`${results.length - failed.length} of ${results.length} passed`)
  process.exitCode = failed.length ? 1 : 0
}
