// Opens the production build, stops the server, and checks that everything still works.
import { build, preview } from 'vite'
import * as playwright from 'playwright-core'
import { report } from './setup.mjs'

const results = []
const check = (name, good, detail = '') => results.push({ name, error: good ? undefined : `failed ${detail}` })

await build({ logLevel: 'error', build: { outDir: 'node_modules/.offline-test' } })
const server = await preview({ logLevel: 'error', build: { outDir: 'node_modules/.offline-test' }, preview: { port: 0 } })
const url = server.resolvedUrls.local[0]
const name = process.env.BROWSER ?? 'chrome'
const browser = await (name === 'chrome' ? playwright.chromium.launch({ channel: 'chrome' }) : playwright[name].launch())
const context = await browser.newContext()
const page = await context.newPage()
page.setDefaultTimeout(30_000)

const run = async (code) => {
  await page.locator('.pane-code .cm-content').click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.insertText(code)
  await page.locator('.pane-code .btn-primary').click()
  await page.locator('.ending').waitFor()
  return page.locator('.terminal').innerText()
}
try {
  await page.goto(url)
  await page.getByText('Python ready').waitFor()
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  const online = await run('import numpy\nprint("sum", numpy.arange(5).sum())')
  check('online run', online.includes('sum 10'), online)
  await page.waitForFunction(async () => (await (await caches.open('packages')).keys()).some((r) => r.url.includes('numpy')))

  await new Promise((done) => { server.httpServer.close(done); server.httpServer.closeAllConnections() })
  await context.setOffline(true)
  await page.reload()
  await page.getByText('Python ready').waitFor()
  check('opens without internet', true)
  const offline = await run('import numpy\nprint("offline", numpy.arange(5).sum())')
  check('runs Python and a used library', offline.includes('offline 10'), offline)
  await page.getByRole('link', { name: 'Notebook' }).click()
  await page.locator('.cell[data-type=code] .cm-content').first().click()
  await page.keyboard.press('ControlOrMeta+Enter')
  await page.getByText('Total: 108').waitFor()
  check('notebooks work too', true)
} catch (error) {
  check('finished', false, error.message.slice(0, 500))
}
await browser.close()
report(results)
process.exit()
