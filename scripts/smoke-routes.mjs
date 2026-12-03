import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createClient } from '@supabase/supabase-js'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const baseUrl = 'http://127.0.0.1:4173'
const failures = []
let server = null

// Optional gateway/map/OTP endpoints exist only after the latest migrations,
// Edge Functions, or third-party map services are configured. Their absence is
// expected in many environments and must not fail route smoke checks.
const optionalEndpointPatterns = [
  '/rpc/delivery_verify_otp',
  '/rpc/get_delivery_otp',
  '/rpc/delivery_update_location',
  '/rpc/admin_reset_delivery_otp',
  '/rpc/apply_gateway_payment',
  '/rest/v1/delivery_locations',
  'photon.komoot.io',
  'tile.openstreetmap.org',
]

function loadLocalEnv() {
  const file = join(root, '.env')
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!match || match[1].startsWith('#')) continue
    if (process.env[match[1]] !== undefined) continue
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
  }
}

loadLocalEnv()

async function fetchDemoOrders() {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) {
    throw new Error(
      'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required. Add them to .env before running the smoke test.',
    )
  }

  async function ordersFor(email, password, filter) {
    const client = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { error: authError } = await client.auth.signInWithPassword({ email, password })
    if (authError) return null
    let query = client
      .from('orders')
      .select('id,order_number,status')
      .order('created_at', { ascending: false })
      .limit(1)
    if (filter) query = query.eq('status', filter)
    const { data, error } = await query
    if (error || !data?.length) return null
    return data[0]
  }

  return {
    customer: await ordersFor('asha@demo.sabzi.test', 'demo123'),
    customerTrack:
      (await ordersFor('asha@demo.sabzi.test', 'demo123', 'assigned')) ??
      (await ordersFor('asha@demo.sabzi.test', 'demo123', 'picked_up')) ??
      (await ordersFor('asha@demo.sabzi.test', 'demo123', 'out_for_delivery')),
    admin: await ordersFor('owner@demo.sabzi.test', 'admin123'),
    delivery: await ordersFor('9000000002@rider.mandikart.app', 'rider123', 'assigned'),
  }
}

// The delivery workspace needs one order in the "assigned" state. If the demo
// database has none (for example after every order was delivered), place a
// small real order through the same RPCs the apps use and move it to assigned.
async function ensureAssignedOrder(url, key) {
  const customer = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const owner = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { error: customerAuthError } = await customer.auth.signInWithPassword({
    email: 'asha@demo.sabzi.test',
    password: 'demo123',
  })
  if (customerAuthError) throw customerAuthError
  const { error: ownerAuthError } = await owner.auth.signInWithPassword({
    email: 'owner@demo.sabzi.test',
    password: 'admin123',
  })
  if (ownerAuthError) throw ownerAuthError

  const { data: address } = await customer
    .from('addresses')
    .select('id')
    .eq('is_default', true)
    .limit(1)
    .maybeSingle()
  const addressId = address?.id ?? (await customer.from('addresses').select('id').limit(1)).data?.[0]?.id
  if (!addressId) throw new Error('The demo customer has no delivery address.')

  const { data: product } = await customer
    .from('products')
    .select('id,step,min_order_qty')
    .eq('slug', 'tomato')
    .maybeSingle()
  if (!product) throw new Error('The tomato product is missing from the catalog.')

  const { data: rider } = await owner
    .from('delivery_employees')
    .select('id')
    .eq('is_active', true)
    .eq('is_on_duty', true)
    .limit(1)
    .maybeSingle()
  if (!rider) throw new Error('No delivery employee is active and on duty.')

  const quantity = Math.max(Number(product.step), Number(product.min_order_qty))
  const { data: orderId, error: orderError } = await customer.rpc('place_order', {
    p_address_id: addressId,
    p_items: [{ product_id: product.id, quantity }],
    p_payment_method: 'cod',
  })
  if (orderError) throw orderError

  for (const status of ['confirmed', 'packed']) {
    const { error } = await owner.rpc('admin_set_order_status', {
      p_order_id: orderId,
      p_status: status,
    })
    if (error) throw error
  }
  const { error: assignError } = await owner.rpc('admin_assign_delivery', {
    p_order_id: orderId,
    p_employee_id: rider.id,
  })
  if (assignError) throw assignError

  const { data: order, error: readError } = await owner
    .from('orders')
    .select('id,order_number,status')
    .eq('id', orderId)
    .single()
  if (readError) throw readError
  console.log(`  created assigned demo order ${order.order_number}`)
  return order
}

function findBrowser() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH
  const candidates =
    process.platform === 'win32'
      ? [
          'C:/Program Files/Google/Chrome/Application/chrome.exe',
          'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
          'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
          'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          ]
        : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']
  return candidates.find((candidate) => existsSync(candidate))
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
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(baseUrl)
      if (response.ok) return
    } catch {
      // The server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  throw new Error('Preview server did not start within 30 seconds.')
}

function check(condition, message) {
  if (!condition) {
    failures.push(message)
    console.log(`  FAIL ${message}`)
  }
}

async function visit(page, path, expectedText, label) {
  const errors = []
  let optionalHttpFailure = false
  const onConsole = (message) => {
    if (message.type() === 'error') errors.push(message.text())
  }
  const onPageError = (error) => errors.push(`PAGEERROR: ${error.message}`)
  const onResponse = (response) => {
    if (response.status() < 400) return
    const url = response.url()
    if (optionalEndpointPatterns.some((pattern) => url.includes(pattern))) {
      optionalHttpFailure = true
    } else {
      errors.push(`HTTP ${response.status()} ${url}`)
    }
  }
  page.on('console', onConsole)
  page.on('pageerror', onPageError)
  page.on('response', onResponse)
  try {
    const response = await page.goto(`${baseUrl}${path}`, {
      waitUntil: 'domcontentloaded',
      timeout: 20_000,
    })
    await page
      .waitForFunction(
        (text) => document.body?.innerText.toLowerCase().includes(text.toLowerCase()),
        expectedText,
        { timeout: 8_000 },
      )
      .catch(() => {})
    check(Boolean(response?.ok()), `${label}: ${path} did not return a successful response.`)
    const body = await page.locator('body').innerText()
    check(body.trim().length > 0, `${label}: ${path} rendered a blank page.`)
    check(
      body.toLowerCase().includes(expectedText.toLowerCase()),
      `${label}: ${path} is missing expected text "${expectedText}".`,
    )
    const unexpected = errors.filter(
      (entry) =>
        !(optionalHttpFailure && entry.startsWith('Failed to load resource')),
    )
    check(
      unexpected.length === 0,
      `${label}: ${path} logged console errors: ${unexpected.slice(0, 2).join(' | ')}`,
    )
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    check(overflow <= 1, `${label}: ${path} has ${overflow}px horizontal overflow.`)
    console.log(`  OK   ${path}`)
  } catch (error) {
    check(false, `${label}: ${path} failed: ${error.message.split('\n')[0]}`)
  } finally {
    page.off('console', onConsole)
    page.off('pageerror', onPageError)
    page.off('response', onResponse)
  }
}

async function login(page, path, credentials, submitLabel, expectedPath, expectedText, label) {
  await page.goto(`${baseUrl}${path}`, { waitUntil: 'domcontentloaded' })
  if (credentials.phone) {
    await page.getByLabel(/mobile number/i).fill(credentials.phone)
  } else {
    await page.getByLabel(/email/i).fill(credentials.email)
  }
  await page.getByLabel(/^Password/).fill(credentials.password)
  await page.getByRole('button', { name: submitLabel }).click()
  await page
    .waitForFunction(
      ({ path, text }) =>
        window.location.pathname === path && document.body?.innerText.includes(text),
      { path: expectedPath, text: expectedText },
      { timeout: 10_000 },
    )
    .catch(() => {})
  check(
    new URL(page.url()).pathname === expectedPath,
    `${label}: login redirected to ${new URL(page.url()).pathname}, expected ${expectedPath}.`,
  )
  const body = await page.locator('body').innerText()
  check(body.includes(expectedText), `${label}: login did not reach the expected screen.`)
  console.log(`  OK   login -> ${expectedPath}`)
}

async function run() {
  if (!existsSync(join(root, 'dist', 'index.html'))) {
    throw new Error('dist/index.html is missing. Run "npm run build" before the smoke test.')
  }

  const executablePath = findBrowser()
  if (!executablePath) {
    throw new Error('Chrome or Edge was not found. Set CHROME_PATH to a Chromium browser executable.')
  }

  if (await fetch(baseUrl).then(() => true).catch(() => false)) {
    throw new Error(`${baseUrl} is already in use. Stop the other server and try again.`)
  }

  const viteBin = join(root, 'node_modules', 'vite', 'bin', 'vite.js')
  if (!existsSync(viteBin)) throw new Error('Vite is not installed. Run "npm install" first.')
  server = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort'],
    { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  server.stdout.on('data', () => {})
  server.stderr.on('data', () => {})
  await waitForServer()
  console.log(`Preview ready at ${baseUrl}`)

  let demoOrders = await fetchDemoOrders()
  if (!demoOrders.delivery) {
    const assigned = await ensureAssignedOrder(
      process.env.VITE_SUPABASE_URL,
      process.env.VITE_SUPABASE_ANON_KEY,
    )
    demoOrders = {
      ...demoOrders,
      delivery: assigned,
      customerTrack: demoOrders.customerTrack ?? assigned,
    }
  }
  if (!demoOrders.customer || !demoOrders.admin || !demoOrders.delivery) {
    throw new Error(
      'Demo accounts or orders are missing. Run "npm run seed" against this Supabase project before the smoke test.',
    )
  }

  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: ['--no-sandbox'],
  })

  try {
    console.log('\nPublic routes')
    const publicContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await publicContext.newPage()
    await visit(page, '/', 'Fresh from the mandi, straight to your kitchen.', 'public')
    await visit(page, '/products', 'All products', 'public')
    await visit(page, '/category/vegetables', 'All products', 'public')
    await visit(page, '/product/tomato', 'Tomato', 'public')
    await visit(page, '/search?q=tomato', 'What are you cooking?', 'public')
    await visit(page, '/login', 'Welcome back.', 'public')
    await visit(page, '/register', 'Create your account', 'public')
    await visit(page, '/admin/login', 'Run the store.', 'public')
    await visit(page, '/delivery/login', 'Your route, clearly.', 'public')
    await visit(page, '/definitely-not-a-real-route', 'This page is not in the basket.', 'public')
    await publicContext.close()

    console.log('\nCustomer workspace')
    const customerContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const customer = await customerContext.newPage()
    await login(customer, '/orders', { email: 'asha@demo.sabzi.test', password: 'demo123' }, 'Sign in', '/orders', 'My orders', 'customer')
    await visit(customer, '/account', 'Hello, Asha.', 'customer')
    await visit(customer, '/account/addresses', 'Saved addresses', 'customer')
    await visit(customer, '/orders', 'My orders', 'customer')
    if (demoOrders.customer) {
      await visit(customer, `/orders/${demoOrders.customer.id}`, demoOrders.customer.order_number, 'customer')
      const trackOrder = demoOrders.customerTrack ?? demoOrders.customer
      await visit(
        customer,
        `/orders/${trackOrder.id}/track`,
        demoOrders.customerTrack ? 'Delivery OTP' : trackOrder.order_number,
        'customer',
      )
    } else {
      console.log('  SKIP order detail (seed demo data with "npm run seed")')
    }
    await visit(customer, '/cart', 'Your basket', 'customer')
    await customerContext.close()

    console.log('\nAdmin workspace')
    const adminContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const admin = await adminContext.newPage()
    await login(admin, '/admin/orders', { email: 'owner@demo.sabzi.test', password: 'admin123' }, 'Open owner workspace', '/admin/orders', 'Orders', 'admin')
    for (const [path, expected] of [
      ['/admin', 'Good morning, store team.'],
      ['/admin/products', 'Products'],
      ['/admin/products/new', 'Add a product'],
      ['/admin/inventory', 'Inventory'],
      ['/admin/mandi', 'Mandi purchases'],
      ['/admin/orders', 'Orders'],
      ['/admin/delivery', 'Delivery board'],
      ['/admin/employees', 'Delivery employees'],
      ['/admin/customers', 'Customers'],
      ['/admin/payments', 'Payments'],
      ['/admin/expenses', 'Store expenses'],
      ['/admin/reports', 'Reports'],
      ['/admin/settings/store', 'Store profile'],
      ['/admin/settings/delivery', 'Delivery & checkout'],
    ]) {
      await visit(admin, path, expected, 'admin')
    }
    if (demoOrders.admin) {
      await visit(admin, `/admin/orders/${demoOrders.admin.id}`, demoOrders.admin.order_number, 'admin')
    }
    await adminContext.close()

    console.log('\nDelivery workspace')
    const deliveryContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const delivery = await deliveryContext.newPage()
    await login(delivery, '/delivery/earnings', { phone: '9000000002', password: 'rider123' }, 'Open delivery workspace', '/delivery/earnings', 'Earnings', 'delivery')
    for (const [path, expected] of [
      ['/delivery/orders', 'Assigned orders'],
      ['/delivery/history', 'Delivery history'],
      ['/delivery/earnings', 'Earnings'],
      ['/delivery/profile', 'Profile'],
    ]) {
      await visit(delivery, path, expected, 'delivery')
    }
    if (demoOrders.delivery) {
      await visit(
        delivery,
        `/delivery/orders/${demoOrders.delivery.id}`,
        demoOrders.delivery.order_number,
        'delivery',
      )
      await visit(
        delivery,
        `/delivery/orders/${demoOrders.delivery.id}/customer`,
        'Drop details',
        'delivery',
      )
    } else {
      console.log('  SKIP assigned-order detail (seed demo data with "npm run seed")')
    }
    await deliveryContext.close()

    console.log('\nPWA offline shell')
    const pwaContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const pwaPage = await pwaContext.newPage()
    try {
      await pwaPage.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' })
      await pwaPage.evaluate(async () => {
        await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Service worker did not activate.')), 20_000),
          ),
        ])
      })
      await pwaPage.reload({ waitUntil: 'domcontentloaded' })
      const controlled = await pwaPage.evaluate(() => Boolean(navigator.serviceWorker.controller))
      check(controlled, 'PWA: reloaded page is not controlled by the service worker.')
      await pwaContext.setOffline(true)
      await pwaPage.goto(`${baseUrl}/products`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
      await pwaPage
        .waitForFunction(
          () => {
            const text = document.body.innerText
            return (
              text.includes('All products') ||
              text.includes('Store data could not load') ||
              text.includes('You are offline')
            )
          },
          undefined,
          { timeout: 15_000 },
        )
        .catch(() => {})
      const offlineBody = await pwaPage.locator('body').innerText()
      check(
        offlineBody.includes('All products') ||
          offlineBody.includes('Store data could not load') ||
          offlineBody.includes('You are offline'),
        'PWA: offline navigation did not render the cached app shell.',
      )
      console.log('  OK   offline /products')
    } catch (error) {
      check(false, `PWA: offline check failed: ${error.message.split('\n')[0]}`)
    } finally {
      await pwaContext.setOffline(false).catch(() => {})
      await pwaContext.close()
    }
  } finally {
    await browser.close()
  }

  stopServer()
  if (failures.length) {
    console.log(`\nSmoke test failed with ${failures.length} problem(s).`)
    process.exit(1)
  }
  console.log('\nSmoke test passed.')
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
  console.error(`Smoke test failed: ${error.message}`)
  stopServer()
  process.exitCode = 1
})
