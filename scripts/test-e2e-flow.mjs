// End-to-end proof that the whole platform works against the live Supabase
// project: a customer places an order, the owner confirms and packs it, the
// store auto-assigns a rider, the rider picks it up, starts delivery, completes
// it with the OTP, and the order ends up delivered and paid.
//
//   npm run test:e2e
//
// By default it starts a throwaway Vite dev server on port 4174. Set
// E2E_BASE_URL to reuse an already running server instead.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const managedServer = !process.env.E2E_BASE_URL
const baseUrl = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4174'
const failures = []
let server = null

function loadEnv(file) {
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!match || match[1].startsWith('#')) continue
    if (process.env[match[1]] !== undefined) continue
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
  }
}

loadEnv(join(root, '.env'))
loadEnv(join(root, '.env.seed'))

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !anonKey || !serviceKey) {
  console.error('Supabase URL, anon key and service role key are required (check .env and .env.seed).')
  process.exit(1)
}

const demo = {
  customer: { email: 'asha@demo.sabzi.test', password: 'demo123' },
  owner: { email: 'owner@demo.sabzi.test', password: 'admin123' },
  rider: { phone: '9000000002', password: 'rider123' },
}

function check(condition, message) {
  if (condition) {
    console.log(`  OK   ${message}`)
  } else {
    failures.push(message)
    console.log(`  FAIL ${message}`)
  }
}

function stopServer() {
  if (!server || server.killed) return
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    server.kill('SIGTERM')
  }
  server = null
}

async function waitForServer() {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(baseUrl)
      if (response.ok) return
    } catch {
      // Still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
  throw new Error(`Server did not start at ${baseUrl}.`)
}

async function waitForText(page, text, timeout = 25_000) {
  try {
    await page.waitForFunction(
      (needle) => document.body?.innerText.toLowerCase().includes(needle.toLowerCase()),
      text,
      { timeout },
    )
  } catch (error) {
    const body = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ')
    throw new Error(
      `waitForText("${text}") timed out on ${page.url()}. Body starts: ${body.slice(0, 500)}`,
    )
  }
}

async function waitUntil(probe, label, timeout = 30_000, interval = 400) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const result = await probe()
    if (result) return result
    await new Promise((resolve) => setTimeout(resolve, interval))
  }
  throw new Error(`Timed out waiting for ${label}.`)
}

async function signIn(page, loginPath, credentials, openLabel, expectedPath) {
  await page.goto(`${baseUrl}${loginPath}`, { waitUntil: 'domcontentloaded' })
  if (credentials.phone) {
    await page.getByLabel(/mobile number/i).fill(credentials.phone)
  } else {
    await page.getByLabel(/email/i).fill(credentials.email)
  }
  await page.getByLabel(/^Password/).fill(credentials.password)
  await page.getByRole('button', { name: openLabel }).click()
  await page.waitForURL(`**${expectedPath}`, { timeout: 30_000 })
}

async function confirmDialog(page, buttonName) {
  try {
    const dialog = page.getByRole('dialog')
    await dialog.waitFor({ state: 'visible', timeout: 15_000 })
    await dialog.getByRole('button', { name: buttonName }).click()
    await dialog.waitFor({ state: 'hidden', timeout: 15_000 })
  } catch (error) {
    const dialogs = await page.getByRole('dialog').allInnerTexts().catch(() => [])
    const body = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ')
    throw new Error(
      `confirmDialog("${buttonName}") failed on ${page.url()}. dialogs=${JSON.stringify(dialogs)} body=${body.slice(0, 700)}`,
    )
  }
}

async function rest(path, init = {}) {
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`${path} -> ${response.status} ${text}`)
  return text ? JSON.parse(text) : null
}

const E2E_NOTE = 'E2E flow test'

async function customerAccessToken() {
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(demo.customer),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(`customer sign in failed: ${JSON.stringify(data)}`)
  return data.access_token
}

async function customerRpc(token, fn, params) {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`${fn} -> ${response.status} ${text}`)
  return text ? JSON.parse(text) : null
}

// Earlier failed runs can leave a test order active. Cancel those so stock is
// restored and the next run starts from a clean slate.
async function cancelLeftoverTestOrders() {
  const token = await customerAccessToken()
  const response = await fetch(
    `${supabaseUrl}/rest/v1/orders?select=id,order_number&customer_note=eq.${encodeURIComponent(E2E_NOTE)}&status=in.(placed,confirmed,packed,assigned)`,
    { headers: { apikey: anonKey, Authorization: `Bearer ${token}` } },
  )
  const rows = await response.json()
  if (!response.ok) throw new Error(`could not list test orders: ${JSON.stringify(rows)}`)
  for (const row of rows ?? []) {
    await customerRpc(token, 'cancel_order', {
      p_order_id: row.id,
      p_reason: 'Cleanup from an earlier E2E run.',
    })
    console.log(`  cleaned up leftover test order ${row.order_number}`)
  }
}

async function run() {
  if (managedServer) {
    const viteBin = join(root, 'node_modules', 'vite', 'bin', 'vite.js')
    if (!existsSync(viteBin)) throw new Error('Vite is not installed. Run "npm install" first.')
    server = spawn(
      process.execPath,
      [viteBin, '--host', '127.0.0.1', '--port', '4174', '--strictPort'],
      { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] },
    )
    server.stdout.on('data', () => {})
    server.stderr.on('data', () => {})
  }
  await waitForServer()
  console.log(`App ready at ${baseUrl}`)
  await cancelLeftoverTestOrders()

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
  const consoleErrors = []
  const trackErrors = (page) => {
    page.on('console', (message) => {
      // Network failures are captured with their URL by the response listener
      // below; the browser's generic message adds no detail.
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
        consoleErrors.push(message.text())
      }
    })
    page.on('pageerror', (error) => consoleErrors.push(`PAGEERROR: ${error.message}`))
    page.on('response', (response) => {
      if (response.status() >= 400) {
        consoleErrors.push(`HTTP ${response.status()} ${response.url()}`)
      }
    })
  }

  const customerContext = await browser.newContext({ viewport: { width: 430, height: 900 } })
  const adminContext = await browser.newContext({ viewport: { width: 1280, height: 950 } })
  const riderContext = await browser.newContext({ viewport: { width: 430, height: 900 } })
  for (const context of [customerContext, adminContext, riderContext]) {
    // Keep the install bottom sheet out of the way while the flow drives the UI.
    await context.addInitScript(() => {
      try {
        window.localStorage.setItem('sabzi.install-prompt-dismissed.v1', JSON.stringify(Date.now()))
      } catch {
        // Storage can be unavailable; the test can continue without it.
      }
    })
  }
  const customer = await customerContext.newPage()
  const admin = await adminContext.newPage()
  const rider = await riderContext.newPage()
  for (const page of [customer, admin, rider]) {
    // The first dev-server load transforms the whole route graph (including
    // Leaflet and Supabase) on a cold cache, which can exceed the default 30s.
    page.setDefaultNavigationTimeout(90_000)
    trackErrors(page)
  }

  try {
    console.log('\n1. Customer signs in and builds a basket')
    await signIn(customer, '/login', demo.customer, 'Sign in', '/account')
    await waitForText(customer, 'Hello, Asha.')
    check(true, 'customer signed in')

    await customer.goto(`${baseUrl}/product/tomato`, { waitUntil: 'domcontentloaded' })
    await waitForText(customer, 'Tomato')
    const stockBefore = (await rest('products?slug=eq.tomato&select=stock_qty'))[0].stock_qty
    await customer.getByRole('button', { name: /^Add / }).first().click()
    await customer.goto(`${baseUrl}/cart`, { waitUntil: 'domcontentloaded' })
    await waitForText(customer, 'Your basket')
    await waitForText(customer, 'Tomato')
    check(true, 'tomato added to the basket')

    console.log('\n2. Customer checks out with cash on delivery')
    await customer.getByRole('button', { name: /Continue to checkout/ }).click()
    await customer.waitForURL('**/checkout')
    await customer.getByRole('button', { name: /Continue to payment/ }).click()
    await customer.waitForURL('**/checkout/payment')
    await customer.getByLabel('Delivery note (optional)').fill(E2E_NOTE)
    await customer.getByRole('button', { name: /Place order/ }).click()
    await customer.waitForURL(/\/order-confirmation\//, { timeout: 40_000 })
    await waitForText(customer, 'Order placed.')
    const orderId = new URL(customer.url()).pathname.split('/').pop()
    const order = (await rest(`orders?id=eq.${orderId}&select=order_number,status,payment_status,total,subtotal`))[0]
    check(Boolean(order), `order ${order?.order_number ?? orderId} saved to Supabase`)
    check(order?.status === 'placed', `order status is placed (got ${order?.status})`)
    const stockAfter = (await rest('products?slug=eq.tomato&select=stock_qty'))[0].stock_qty
    check(Number(stockAfter) < Number(stockBefore), `stock reserved on checkout (${stockBefore} -> ${stockAfter})`)

    console.log('\n3. Owner confirms, pre-assigns a rider, packs and the rider is kept')
    await signIn(admin, '/admin/login', demo.owner, 'Open owner workspace', '/admin')
    await waitForText(admin, 'Good morning, store team.')
    await admin.goto(`${baseUrl}/admin/orders/${orderId}`, { waitUntil: 'domcontentloaded' })
    await waitForText(admin, order.order_number)
    await admin.getByRole('button', { name: 'Confirm order' }).click()
    await confirmDialog(admin, 'Confirm order')
    await waitForText(admin, 'Confirmed')

    // A rider can be chosen before packing. The order keeps its status until it
    // is packed, then the same rider is attached without a second assignment.
    const onDuty = await rest(
      'delivery_employees?select=id,name&is_active=eq.true&is_on_duty=eq.true&order=name',
    )
    const preassigned = onDuty[0] ?? null
    if (preassigned) {
      await admin.locator('#assign-rider').getByLabel('Pre-assign a rider').selectOption(preassigned.id)
      await admin
        .locator('#assign-rider')
        .getByRole('button', { name: 'Pre-assign rider', exact: true })
        .click()
      const pre = await waitUntil(async () => {
        const row = (
          await rest(`orders?id=eq.${orderId}&select=status,assigned_employee_id`)
        )[0]
        return row.assigned_employee_id ? row : null
      }, 'the rider to be pre-assigned', 8_000)
      check(pre.status === 'confirmed', `pre-assignment keeps the status (got ${pre.status})`)
      check(
        pre.assigned_employee_id === preassigned.id,
        `pre-assigned rider stored (${preassigned.name})`,
      )
      await waitForText(admin, 'Change rider')
    }

    await admin.getByRole('button', { name: 'Mark packed' }).click()
    await confirmDialog(admin, 'Mark packed')
    await waitForText(admin, 'Packed')

    // Packing should auto-assign the least busy on-duty rider. If no rider is on
    // duty, fall back to the manual picker so the rest of the flow still runs.
    const autoAssigned = preassigned
      ? null
      : await waitUntil(async () => {
          const row = (
            await rest(`orders?id=eq.${orderId}&select=status,assigned_employee_id`)
          )[0]
          return row.status === 'assigned' && row.assigned_employee_id ? row : null
        }, 'the packed order to be auto-assigned', 8_000).catch(() => null)
    if (!preassigned && !autoAssigned) {
      await admin.getByLabel('Choose a rider').selectOption({ index: 1 })
      await admin.locator('#assign-rider').getByRole('button', { name: 'Assign rider' }).click()
    }
    const assigned = await waitUntil(async () => {
      const row = (
        await rest(`orders?id=eq.${orderId}&select=status,assigned_employee_id`)
      )[0]
      return row.status === 'assigned' && row.assigned_employee_id ? row : null
    }, 'the order to be assigned')
    check(assigned.status === 'assigned', `order assigned (got ${assigned.status})`)
    check(Boolean(assigned.assigned_employee_id), 'a rider is attached to the order')
    if (preassigned) {
      check(
        assigned.assigned_employee_id === preassigned.id,
        'packing kept the pre-assigned rider',
      )
    } else {
      check(autoAssigned !== null, 'packing assigned a rider automatically')
    }
    await waitForText(admin, 'Change rider')

    console.log('\n4. Rider picks up, starts and completes the delivery')
    await signIn(rider, '/delivery/login', demo.rider, 'Open delivery workspace', '/delivery/orders')
    await rider.goto(`${baseUrl}/delivery/orders/${orderId}`, { waitUntil: 'domcontentloaded' })
    await waitForText(rider, order.order_number)
    await rider.getByRole('button', { name: 'Confirm pickup' }).click()
    await confirmDialog(rider, 'Confirm pickup')
    await waitForText(rider, 'Picked up')
    await rider.getByRole('button', { name: 'Start delivery' }).click()
    await confirmDialog(rider, 'Start delivery')
    await waitForText(rider, 'Out for delivery')

    await customer.goto(`${baseUrl}/orders/${orderId}/track`, { waitUntil: 'domcontentloaded' })
    await waitForText(customer, 'Delivery OTP')
    const otp = (
      await customer.locator('p.num').filter({ hasText: /^\d{6}$/ }).first().innerText()
    ).trim()
    check(/^\d{6}$/.test(otp), `customer can see a 6-digit OTP (${otp})`)

    await rider.getByRole('button', { name: 'Complete with OTP' }).click()
    await rider.getByRole('dialog').waitFor()
    await rider.waitForTimeout(150)
    // The dialog must not steal focus back to the close button: typing has to
    // land in the OTP field without tapping it first.
    const otpFocused = await rider.evaluate(
      () => document.activeElement?.getAttribute('inputmode') === 'numeric',
    )
    check(otpFocused, 'OTP field takes focus when the dialog opens')
    await rider.keyboard.type('12')
    check(
      (await rider.getByLabel('Customer OTP').inputValue()) === '12',
      'typed digits go straight into the OTP field',
    )
    const wrongOtp = otp === '000000' ? '111111' : '000000'
    await rider.getByLabel('Customer OTP').fill(wrongOtp)
    await rider.getByLabel(/Cash collected/).check()
    await rider.getByRole('button', { name: 'Complete delivery' }).click()
    await waitForText(rider, 'Cannot complete')
    const afterWrongOtp = (
      await rest(`orders?id=eq.${orderId}&select=status,payment_status`)
    )[0]
    check(
      afterWrongOtp.status === 'out_for_delivery' && afterWrongOtp.payment_status !== 'paid',
      `wrong OTP is rejected (order still ${afterWrongOtp.status})`,
    )

    await rider.getByLabel('Customer OTP').fill(otp)
    await rider.getByRole('button', { name: 'Complete delivery' }).click()
    await waitForText(rider, 'Delivered')

    const delivered = await waitUntil(async () => {
      const row = (
        await rest(`orders?id=eq.${orderId}&select=status,payment_status,delivered_at`)
      )[0]
      return row.status === 'delivered' ? row : null
    }, 'the order to be delivered')
    check(delivered.status === 'delivered', `order delivered (got ${delivered.status})`)
    check(delivered.payment_status === 'paid', `cash payment recorded as paid (got ${delivered.payment_status})`)
    check(Boolean(delivered.delivered_at), 'delivery timestamp stored')

    console.log('\n5. Customer, owner and rider all see the completed order')
    await customer.goto(`${baseUrl}/orders/${orderId}`, { waitUntil: 'domcontentloaded' })
    await waitForText(customer, 'Delivered')
    check(true, 'customer order page shows Delivered')
    await customer.goto(`${baseUrl}/orders/${orderId}/track`, { waitUntil: 'domcontentloaded' })
    await waitForText(customer, 'Delivered')
    const trackText = await customer.locator('body').innerText()
    check(!trackText.includes(otp), 'OTP is no longer shown after delivery')
    check(!trackText.toLowerCase().includes('delivery otp locked'), 'OTP card stays hidden after delivery')

    await admin.goto(`${baseUrl}/admin/orders/${orderId}`, { waitUntil: 'domcontentloaded' })
    await waitForText(admin, 'Delivered')
    await waitForText(admin, 'Paid')
    check(true, 'owner order page shows Delivered and Paid')

    await rider.goto(`${baseUrl}/delivery/earnings`, { waitUntil: 'domcontentloaded' })
    await waitForText(rider, 'Earnings')
    await waitForText(rider, order.order_number, 30_000)
    check(true, 'rider earnings include the completed job')

    await rider.goto(`${baseUrl}/delivery/history`, { waitUntil: 'domcontentloaded' })
    await waitForText(rider, order.order_number, 30_000)
    check(true, 'rider history includes the completed job')

    console.log('\n6. Reports pick up the delivered order')
    await admin.goto(`${baseUrl}/admin/reports`, { waitUntil: 'domcontentloaded' })
    await waitForText(admin, 'Reports')
    await waitForText(admin, 'Gross sales', 30_000)
    check(true, 'reports page renders with the new order')

    console.log('\n7. Owner adds, edits, restocks and archives a product')
    const productName = `E2E Test Veg ${Date.now()}`
    const vegetables = (await rest('categories?slug=eq.vegetables&select=id'))[0]
    await admin.goto(`${baseUrl}/admin/products/new`, { waitUntil: 'domcontentloaded' })
    await waitForText(admin, 'Add a product')
    await admin.getByLabel('English name').fill(productName)
    await admin.getByLabel('Hindi name').fill('परीक्षण')
    await admin.getByLabel('Category').selectOption(vegetables.id)
    await admin.getByLabel('Sold from (origin)').fill('Ghaziabad')
    await admin.getByLabel('Short description').fill('Temporary product created by the automated end-to-end test.')
    await admin.getByLabel('Selling price (₹)').fill('40')
    await admin.getByLabel('Stock quantity').fill('4')
    await admin.getByLabel('Low-stock level').fill('2')
    await admin.getByLabel('Storage tip').fill('Keep cool and dry.')
    await admin.getByRole('button', { name: 'Add product' }).click()
    await admin.waitForURL('**/admin/products', { timeout: 30_000 })
    await waitForText(admin, productName)
    const created = (
      await rest(`products?select=id,price,stock_qty,is_archived&name=eq.${encodeURIComponent(productName)}`)
    )[0]
    check(Boolean(created), 'product created through the owner form')
    check(
      Number(created?.price) === 40 && Number(created?.stock_qty) === 4,
      `new product saved with price ₹40 and stock 4 (got ₹${created?.price}, ${created?.stock_qty})`,
    )

    await admin.goto(`${baseUrl}/admin/products/${created.id}/edit`, { waitUntil: 'domcontentloaded' })
    await waitForText(admin, 'Editing product')
    await admin.getByLabel('Selling price (₹)').fill('45')
    await admin.getByRole('button', { name: 'Save changes' }).click()
    await admin.waitForURL('**/admin/products', { timeout: 30_000 })
    const edited = (await rest(`products?id=eq.${created.id}&select=price,stock_qty`))[0]
    check(Number(edited.price) === 45, `product price edited to ₹45 (got ₹${edited.price})`)

    const movementNote = `E2E stock count correction ${Date.now()}`
    await admin.goto(`${baseUrl}/admin/inventory?product=${created.id}`, { waitUntil: 'domcontentloaded' })
    const adjustDialog = admin.getByRole('dialog')
    await adjustDialog.waitFor({ state: 'visible', timeout: 20_000 })
    await adjustDialog.locator('input[type="number"]').fill('2')
    await admin.getByLabel('Reason').fill(movementNote)
    await admin.getByRole('button', { name: 'Save movement' }).click()
    await adjustDialog.waitFor({ state: 'hidden', timeout: 20_000 })
    const restocked = (await rest(`products?id=eq.${created.id}&select=stock_qty`))[0]
    check(Number(restocked.stock_qty) === 6, `stock adjustment recorded 4 -> 6 (got ${restocked.stock_qty})`)
    const movements = await rest(
      `inventory_movements?product_id=eq.${created.id}&select=movement_type,quantity,note&note=eq.${encodeURIComponent(movementNote)}`,
    )
    check(
      movements.length === 1 && movements[0].movement_type === 'adjustment' && Number(movements[0].quantity) === 2,
      'stock journal has the matching adjustment entry',
    )

    console.log('\n7b. Owner records a mandi purchase for that product')
    const supplier = `E2E Mandi ${Date.now()}`
    await admin.goto(`${baseUrl}/admin/mandi`, { waitUntil: 'domcontentloaded' })
    await waitForText(admin, 'Mandi purchases')
    await admin.getByRole('button', { name: 'New purchase' }).click()
    const mandiDialog = admin.getByRole('dialog')
    await mandiDialog.waitFor({ state: 'visible', timeout: 20_000 })
    await mandiDialog.getByLabel('Supplier / trader').fill(supplier)
    await mandiDialog.getByLabel('Product').selectOption(created.id)
    await mandiDialog.getByLabel(/^Quantity/).fill('2')
    await mandiDialog.getByLabel('Unit cost (INR)').fill('30')
    await mandiDialog.getByLabel('Transport cost (INR)').fill('4')
    await mandiDialog.getByRole('button', { name: 'Save purchase' }).click()
    await mandiDialog.waitFor({ state: 'hidden', timeout: 30_000 })
    await waitForText(admin, supplier)
    const purchase = (
      await rest(
        `mandi_purchases?select=id,total_cost,transport_cost,applied_to_inventory&supplier=eq.${encodeURIComponent(supplier)}`,
      )
    )[0]
    check(Boolean(purchase), 'mandi purchase saved')
    check(
      Number(purchase?.total_cost) === 64 && purchase?.applied_to_inventory === true,
      `purchase total is ₹64 and applied to stock (got ₹${purchase?.total_cost})`,
    )
    const afterPurchase = (
      await rest(`products?id=eq.${created.id}&select=stock_qty,avg_cost`)
    )[0]
    check(
      Number(afterPurchase.stock_qty) === 8 && Number(afterPurchase.avg_cost) === 8,
      `purchase raised stock to 8 and weighted-average cost to ₹8 (got ${afterPurchase.stock_qty} @ ₹${afterPurchase.avg_cost})`,
    )
    const purchaseMovements = await rest(
      `inventory_movements?product_id=eq.${created.id}&select=movement_type,quantity,unit_cost&movement_type=eq.mandi_purchase`,
    )
    check(
      purchaseMovements.length === 1 && Number(purchaseMovements[0].quantity) === 2,
      'purchase is journalled in the stock ledger',
    )

    await admin.goto(`${baseUrl}/admin/products`, { waitUntil: 'domcontentloaded' })
    await admin.getByLabel(`Archive ${productName}`).click()
    await confirmDialog(admin, 'Archive product')
    const archived = await waitUntil(async () => {
      const row = (await rest(`products?id=eq.${created.id}&select=is_archived`))[0]
      return row.is_archived ? row : null
    }, 'the product to be archived')
    check(archived.is_archived === true, 'product archived through the owner form')

    await rest(`mandi_purchases?id=eq.${purchase.id}`, { method: 'DELETE' })
    await rest(`inventory_movements?product_id=eq.${created.id}`, { method: 'DELETE' })
    await rest(`products?id=eq.${created.id}`, { method: 'DELETE' })

    console.log('\n8. Owner records an expense')
    const expenseText = `E2E packaging ${Date.now()}`
    await admin.goto(`${baseUrl}/admin/expenses`, { waitUntil: 'domcontentloaded' })
    await waitForText(admin, 'Store expenses')
    await admin.getByRole('button', { name: 'Add expense' }).click()
    const expenseDialog = admin.getByRole('dialog')
    await expenseDialog.waitFor({ state: 'visible', timeout: 20_000 })
    await expenseDialog.getByLabel('Description').fill(expenseText)
    await expenseDialog.getByLabel('Amount (₹)').fill('25')
    await expenseDialog.getByRole('button', { name: 'Save expense' }).click()
    await waitForText(admin, expenseText)
    const expense = (
      await rest(`expenses?select=id,amount&description=eq.${encodeURIComponent(expenseText)}`)
    )[0]
    check(Boolean(expense) && Number(expense.amount) === 25, 'expense saved to the ledger')
    await rest(`expenses?id=eq.${expense.id}`, { method: 'DELETE' })

    console.log('\n9. Customer adds, edits and removes a delivery address')
    const addressLabel = `E2E Address ${Date.now()}`
    const editedLabel = `${addressLabel} edited`
    await customer.goto(`${baseUrl}/account/addresses`, { waitUntil: 'domcontentloaded' })
    await waitForText(customer, 'Saved addresses')
    await customer.getByRole('button', { name: 'Add address' }).first().click()
    const addressDialog = customer.getByRole('dialog')
    await addressDialog.waitFor({ state: 'visible', timeout: 20_000 })
    await addressDialog.getByLabel('Label').fill(addressLabel)
    await addressDialog.getByLabel('Recipient name').fill('Asha Kulkarni')
    await addressDialog.getByLabel('Mobile number').fill('9876543210')
    await addressDialog.getByLabel('Flat / house / building').fill('Flat 101, E2E Residency')
    await addressDialog.getByLabel('Area / street (optional)').fill('Sector 5, Rajnagar Extension')
    await addressDialog.getByLabel('City').fill('Ghaziabad')
    await addressDialog.getByLabel('Pincode').fill('201017')
    await addressDialog.getByRole('button', { name: 'Add address' }).click()
    await waitForText(customer, addressLabel)
    const address = (
      await rest(`addresses?select=id,label,pincode&label=eq.${encodeURIComponent(addressLabel)}`)
    )[0]
    check(Boolean(address), 'delivery address saved for the customer')
    check(address?.pincode === '201017', `address saved with pincode 201017 (got ${address?.pincode})`)

    const addressCard = customer.locator('div.rounded-2xl').filter({ hasText: addressLabel }).last()
    await addressCard.getByRole('button', { name: 'Edit' }).click()
    await addressDialog.waitFor({ state: 'visible', timeout: 20_000 })
    await addressDialog.getByLabel('Label').fill(editedLabel)
    await addressDialog.getByRole('button', { name: 'Save changes' }).click()
    await waitForText(customer, editedLabel)
    const editedAddress = (await rest(`addresses?id=eq.${address.id}&select=label`))[0]
    check(editedAddress.label === editedLabel, 'delivery address edited')

    const editedCard = customer.locator('div.rounded-2xl').filter({ hasText: editedLabel }).last()
    await editedCard.getByRole('button', { name: 'Remove' }).click()
    await confirmDialog(customer, 'Remove address')
    await waitUntil(async () => {
      const rows = await rest(`addresses?id=eq.${address.id}&select=id`)
      return rows.length === 0 ? true : null
    }, 'the address to be removed')
    check(true, 'delivery address removed')

    console.log('\n10. Owner saves store and delivery settings')
    await admin.goto(`${baseUrl}/admin/settings/store`, { waitUntil: 'domcontentloaded' })
    await waitForText(admin, 'Store profile')
    await admin.getByRole('button', { name: 'Save store profile' }).click()
    await waitForText(admin, 'Store profile saved.')
    check(true, 'store profile saved')

    await admin.goto(`${baseUrl}/admin/settings/delivery`, { waitUntil: 'domcontentloaded' })
    await waitForText(admin, 'Delivery & checkout')
    await admin.getByRole('button', { name: 'Save delivery settings' }).click()
    await waitForText(admin, 'Delivery and checkout settings saved.')
    const settingsRow = (
      await rest('store_settings?select=city,delivery_fee,free_delivery_threshold,serviceable_pincodes')
    )[0]
    check(
      settingsRow.city === 'Ghaziabad' && Number(settingsRow.delivery_fee) === 30,
      `delivery settings saved unchanged (${settingsRow.city}, ₹${settingsRow.delivery_fee})`,
    )
  } finally {
    await customerContext.close().catch(() => {})
    await adminContext.close().catch(() => {})
    await riderContext.close().catch(() => {})
    await browser.close().catch(() => {})
  }

  // The wrong-OTP step deliberately makes delivery_complete reject with 400.
  // Optional gateway/map/OTP RPCs and third-party tiles/geocoding are not
  // deployed in every environment, so their failures must not fail the flow.
  const toleratedPatterns = [
    '/rpc/delivery_complete',
    '/rpc/delivery_verify_otp',
    '/rpc/get_delivery_otp',
    '/rpc/delivery_update_location',
    '/rpc/admin_reset_delivery_otp',
    '/rpc/apply_gateway_payment',
    '/rest/v1/delivery_locations',
    'photon.komoot.io',
    'tile.openstreetmap.org',
  ]
  const unexpectedErrors = consoleErrors.filter(
    (entry) => !toleratedPatterns.some((pattern) => entry.includes(pattern)),
  )
  check(
    unexpectedErrors.length === 0,
    `no unexpected console or HTTP errors (${unexpectedErrors.slice(0, 3).join(' | ')})`,
  )

  if (failures.length) {
    console.log(`\nE2E flow failed with ${failures.length} problem(s).`)
    stopServer()
    process.exit(1)
  }
  console.log('\nE2E flow passed: customer → owner → rider → delivered.')
  stopServer()
  process.exit(0)
}

process.on('SIGINT', () => {
  stopServer()
  process.exit(130)
})
process.on('SIGTERM', () => {
  stopServer()
  process.exit(143)
})
process.on('exit', stopServer)

run().catch((error) => {
  console.error(`E2E flow failed: ${error.message}`)
  stopServer()
  process.exitCode = 1
})
