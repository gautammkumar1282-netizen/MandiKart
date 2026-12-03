import { chromium } from 'playwright-core'

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })

async function run(label, loginPath, credentials, openButton, expectPath) {
  const page = await browser.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`))
  await page.goto(`http://localhost:5173${loginPath}`, { waitUntil: 'domcontentloaded' })
  if (credentials.phone) {
    await page.getByLabel(/mobile number/i).fill(credentials.phone)
  } else {
    await page.getByLabel(/email/i).fill(credentials.email)
  }
  await page.getByLabel(/^Password/).fill(credentials.password)
  await page.getByRole('button', { name: openButton }).click()
  await page.waitForURL(`**${expectPath}`, { timeout: 20000 })
  await page.waitForTimeout(2500)
  const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 260)
  console.log(`\n[${label}] URL: ${page.url()}`)
  console.log(`[${label}] BODY: ${body}`)
  console.log(`[${label}] ERRORS: ${errors.length ? JSON.stringify(errors) : 'none'}`)
  await page.close()
}

await run('admin', '/admin/login', { email: 'owner@demo.sabzi.test', password: 'admin123' }, 'Open owner workspace', '/admin')
await run('rider', '/delivery/login', { phone: '9000000002', password: 'rider123' }, 'Open delivery workspace', '/delivery/orders')

await browser.close()
