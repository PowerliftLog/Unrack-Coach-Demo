import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { chromium } from 'playwright'
const dist = path.resolve('dist')
const base = '/Unrack-Coach-Demo/'
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.svg':'image/svg+xml' }
const server = http.createServer((req,res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
  if (!pathname.startsWith(base)) { res.writeHead(404).end(); return }
  const target = path.resolve(dist, pathname.slice(base.length))
  if (!target.startsWith(dist + path.sep) && target !== dist) { res.writeHead(403).end(); return }
  const filename = target === dist || target.endsWith('/') ? path.join(target,'index.html') : target
  try { res.setHeader('Content-Type',types[path.extname(filename)] ?? 'application/octet-stream'); res.end(fs.readFileSync(filename)) } catch { res.writeHead(404).end() }
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const origin = `http://127.0.0.1:${server.address().port}`
let browser
try {
  browser = await chromium.launch({headless:true})
  const context = await browser.newContext({viewport:{width:1440,height:1250}})
  const page = await context.newPage()
  const errors = [], unexpected = [], blocked = [], missing = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.origin !== origin && !['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)
      && !['data:', 'blob:'].includes(url.protocol)) unexpected.push(url.href)
  })
  page.on('response', response => {
    if (new URL(response.url()).origin === origin && response.status() >= 400) missing.push(response.url())
  })
  await page.exposeFunction('reportCspViolation', uri => blocked.push(uri))
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', event => {
    void window.reportCspViolation(event.blockedURI)
  }))
  const checkFakeRoutes = async () => assert.deepEqual(
    await page.evaluate(() => window.__liveFakeUnhandled), [], 'Unhandled fake requests',
  )

  // The review-only failure switches should have no effect in the public build.
  await page.goto(origin + base + '?rosterFailure=once&workspaceFailure=once', { waitUntil: 'load' })
  const athletes = page.getByRole('tab', { name: 'Athletes', exact: true })
  const builder = page.getByRole('tab', { name: 'Build Workouts', exact: true })
  const roster = page.getByRole('navigation', { name: 'Athlete list' })
  const athlete = name => roster.getByRole('button', { name, exact: true })
  const cycles = page.getByRole('navigation', { name: 'Cycles', exact: true })
  const toolbar = page.getByRole('group', { name: 'Builder actions' })
  const cycleMenu = cycles.getByRole('button', { name: /^Cycles \(\d+\) ▾$/ })
  async function openCycle(name) {
    const card = cycles.getByRole('button', { name })
    await card.or(cycleMenu).waitFor()
    if (await cycleMenu.isVisible()) await cycleMenu.click()
    await card.click()
  }

  await builder.waitFor()
  assert.equal(await athletes.getAttribute('aria-selected'), 'true')
  assert.match(await page.title(), /Interactive Demo/)
  for (const name of ['Maya Chen', 'Marcus Reed', 'Sara Flores', 'Devon Price', 'Jordan Blake']) {
    await athlete(name).waitFor()
  }
  assert.equal(await roster.getByRole('button').count(), 5)
  await athlete('Maya Chen').click()
  await page.getByRole('heading', { name: 'Maya Chen', exact: true }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Connect app', exact: true }).count(), 0, 'The demo cannot connect a phone')
  await builder.click()
  await openCycle(/^Now.*Strength Block/)
  const sheet = page.getByLabel('Coach spreadsheet editor', { exact: true })
  await sheet.waitFor()
  await page.screenshot({ path: 'dist/demo-workspace.png' })
  await toolbar.getByRole('button', { name: 'Full screen', exact: true }).click()
  const exit = page.getByRole('button', { name: 'Exit full screen', exact: true })
  await exit.waitFor()
  assert.equal(await page.evaluate(() => Boolean(document.elementFromPoint(16, 16)?.closest('.cse-fullscreen'))), true)
  await exit.click()

  await page.getByRole('button', { name: 'Athletes home', exact: true }).click()
  await page.getByRole('button', { name: '+ Add athlete', exact: true }).click()
  const add = page.getByRole('dialog', { name: 'Add athlete', exact: true })
  await add.getByLabel('Name', { exact: true }).fill('Showcase Athlete')
  await add.getByRole('button', { name: 'Add athlete', exact: true }).click()
  await athlete('Showcase Athlete').waitFor()

  // Change a draft prescription through the real spreadsheet and let autosave finish.
  await athlete('Devon Price').click()
  await builder.click()
  const devonDraft = /^Draft · not sent.*First Strength Cycle/
  await openCycle(devonDraft)
  async function selectPrescription() {
    await sheet.locator('.luckysheet-cell-sheettable').click({ position: { x: 20, y: 10 } })
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(key)
  }
  const selection = sheet.locator('#sr-selection')
  await selectPrescription()
  await selection.filter({ hasText: /^C\.?\s*3\b.*3x5 @ 95/ }).waitFor()
  await page.keyboard.type('3x5 @ 100')
  await page.keyboard.press('Tab')
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('unrack-showcase-workspace-v2') ?? 'null')
    const devon = Object.values(saved?.state.athletes ?? {}).find(row => row.profile.name === 'Devon Price')
    return Object.values(devon?.drafts ?? {}).some(draft => draft.source.sheets[0].celldata
      .some(cell => cell.r === 2 && cell.c === 2 && cell.v?.v === '3x5 @ 100'))
  })
  await checkFakeRoutes()

  await page.reload({ waitUntil: 'load' })
  await athlete('Showcase Athlete').waitFor()
  await openCycle(devonDraft)
  await selectPrescription()
  await selection.filter({ hasText: /^C\.?\s*3\b.*3x5 @ 100/ }).waitFor()
  await toolbar.getByRole('button', { name: 'Publish', exact: true }).click()
  await toolbar.getByRole('button', { name: 'Published ✓', exact: true }).waitFor()
  await cycles.getByRole('button', { name: /^Now.*First Strength Cycle/ }).waitFor()

  await toolbar.getByRole('button', { name: 'Library', exact: true }).click()
  const library = page.getByRole('complementary', { name: 'Library', exact: true })
    .getByRole('region', { name: 'Library templates', exact: true })
  await library.getByText('3-Day Strength Base', { exact: true }).waitFor()
  await library.getByText('4-Day Powerlifting', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Back to sheet', exact: true }).click()

  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await page.getByRole('heading', { name: 'You signed out of the demo', exact: true }).waitFor()
  await checkFakeRoutes()
  await page.getByRole('button', { name: 'Open the demo again', exact: true }).click()
  await athlete('Showcase Athlete').waitFor()
  assert.equal(await athletes.getAttribute('aria-selected'), 'true')
  await checkFakeRoutes()

  await page.getByRole('button', { name: 'Reset demo', exact: true }).click()
  const reset = page.getByRole('dialog', { name: 'Reset the demo?', exact: true })
  await Promise.all([page.waitForEvent('load'), reset.getByRole('button', { name: 'Reset demo', exact: true }).click()])
  await athlete('Devon Price').waitFor()
  assert.equal(await athlete('Showcase Athlete').count(), 0)
  assert.equal(await roster.getByRole('button').count(), 5)
  await checkFakeRoutes()

  // Two open tabs stay in step: edits, reset and sign-out in one reach the other, and nothing is lost.
  const second = await context.newPage()
  second.on('pageerror', error => errors.push(error.message))
  let loads = 0
  for (const tab of [page, second]) tab.on('load', () => { loads += 1 })
  await second.goto(origin + base, { waitUntil: 'load' })
  const row = (tab, name) => tab.getByRole('navigation', { name: 'Athlete list' }).getByRole('button', { name, exact: true })
  const addIn = async (tab, name) => {
    await tab.getByRole('button', { name: '+ Add athlete', exact: true }).click()
    const dialog = tab.getByRole('dialog', { name: 'Add athlete', exact: true })
    await dialog.getByLabel('Name', { exact: true }).fill(name)
    await dialog.getByRole('button', { name: 'Add athlete', exact: true }).click()
    await row(tab, name).waitFor()
  }
  await row(second, 'Maya Chen').waitFor()
  await addIn(page, 'First Tab Athlete')
  await row(second, 'First Tab Athlete').waitFor()
  await addIn(second, 'Second Tab Athlete')
  await row(page, 'Second Tab Athlete').waitFor()
  await row(page, 'First Tab Athlete').waitFor()
  await page.getByRole('button', { name: 'Reset demo', exact: true }).click()
  await page.getByRole('dialog', { name: 'Reset the demo?', exact: true }).getByRole('button', { name: 'Reset demo', exact: true }).click()
  await row(second, 'Second Tab Athlete').waitFor({ state: 'detached' })
  for (const tab of [page, second]) await row(tab, 'Maya Chen').waitFor()
  await page.waitForTimeout(1500)
  const settled = loads
  await page.waitForTimeout(1500)
  assert.equal(loads, settled, 'Open tabs keep reloading each other')
  assert.equal(await row(second, 'Second Tab Athlete').count(), 0)
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await second.getByRole('button', { name: 'Open the demo again', exact: true }).waitFor()

  // Blocked or full site storage still gives a working demo for that visit.
  for (const failure of ['SecurityError', 'QuotaExceededError']) {
    const limited = await browser.newContext()
    await limited.addInitScript(name => {
      const refuse = () => { throw new DOMException('Refused', name) }
      if (name === 'QuotaExceededError') Storage.prototype.setItem = refuse
      else for (const store of ['localStorage', 'sessionStorage']) Object.defineProperty(window, store, { configurable: true, get: refuse })
    }, failure)
    const tabs = [await limited.newPage(), await limited.newPage()]
    for (const tab of tabs) {
      tab.on('pageerror', error => errors.push(error.message))
      await tab.goto(origin + base, { waitUntil: 'load' })
      await tab.getByText('Changes last for this visit only.', { exact: false }).waitFor()
    }
    await addIn(tabs[0], 'Visit Only Athlete')
    await tabs[0].getByRole('button', { name: 'Sign out', exact: true }).click()
    for (const tab of tabs) await tab.getByRole('button', { name: 'Open the demo again', exact: true }).waitFor()
    await tabs[1].getByRole('button', { name: 'Open the demo again', exact: true }).click()
    await row(tabs[1], 'Maya Chen').waitFor()
    await limited.close()
  }

  assert.deepEqual(errors, [], 'Browser runtime errors')
  assert.deepEqual(unexpected, [], 'Unexpected network destinations')
  assert.deepEqual(blocked, [], 'Unexpected CSP violations')
  assert.deepEqual(missing, [], 'Static site HTTP errors')
  console.log('PASS: Coach shell, roster, sheet save and reload, publish, Library, sign out, reset, second tab, blocked storage, and network isolation')
} finally { await browser?.close(); await new Promise(resolve => server.close(resolve)) }
