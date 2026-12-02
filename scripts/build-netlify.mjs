import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))

const aliases = {
  customer: 'customer',
  shop: 'customer',
  store: 'customer',
  admin: 'admin',
  owner: 'admin',
  partner: 'admin',
  delivery: 'delivery',
  rider: 'delivery',
  combined: 'combined',
  all: 'combined',
}

const requested = (process.argv[2] ?? process.env.APP_PLATFORM ?? 'combined')
  .trim()
  .toLowerCase()
const platform = aliases[requested]

if (!platform) {
  console.error(
    `Unknown platform "${requested}". Use customer, admin, delivery or combined.`,
  )
  process.exit(1)
}

const apps = {
  customer: {
    mode: 'customer',
    entry: '/index.html',
    label: 'customer storefront',
    redirect: '/*  /index.html  200',
    comment: '# Dedicated customer storefront: every route boots index.html.',
  },
  admin: {
    mode: 'admin',
    entry: '/admin.html',
    label: 'MandiKart Partner owner console',
    redirect: '/*  /admin.html  200',
    comment: '# Dedicated owner console: every route boots admin.html.',
  },
  delivery: {
    mode: 'delivery',
    entry: '/delivery.html',
    label: 'MandiKart Rider app',
    redirect: '/*  /delivery.html  200',
    comment: '# Dedicated rider app: every route boots delivery.html.',
  },
}

function runNpm(args) {
  // A single command string avoids Node's DEP0190 warning for args + shell.
  // All arguments here are internal constants, never user input.
  const command = ['npm', ...args].join(' ')
  const result = spawnSync(command, { cwd: root, stdio: 'inherit', shell: true })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

let redirects

if (platform === 'combined') {
  console.log('Building all three apps for one Netlify site (path based).')
  // Vite build mode `production` keeps path detection: /, /admin, /delivery.
  runNpm(['run', 'build'])
  redirects = [
    '# One Netlify site serving all three apps by path.',
    '/admin       /admin.html     200',
    '/admin/*     /admin.html     200',
    '/delivery    /delivery.html  200',
    '/delivery/*  /delivery.html  200',
    '/*           /index.html     200',
  ]
} else {
  const app = apps[platform]
  console.log(`Building the ${app.label} for a dedicated Netlify site.`)
  runNpm(['run', 'build', '--', '--mode', app.mode])
  redirects = [app.comment, app.redirect]
}

writeFileSync(join(root, 'dist', '_redirects'), `${redirects.join('\n')}\n`)
console.log(`\nNetlify build ready: ${platform}. Wrote dist/_redirects.`)
