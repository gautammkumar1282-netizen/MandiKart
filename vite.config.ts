import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const root = process.cwd()

type ForcedPlatform = 'customer' | 'admin' | 'delivery' | null

/**
 * The three platforms live on one server but have separate HTML entries:
 *   /          -> customer storefront
 *   /admin/*   -> owner console
 *   /delivery/*-> rider app
 *
 * With --mode customer|admin|delivery the server is dedicated to one app and
 * every navigation boots that app. Without a mode, paths select the app.
 */
function platformEntries(forced: ForcedPlatform): Plugin {
  const rewrite = (req: { url?: string; method?: string }) => {
    if (req.method && req.method !== 'GET') return
    const path = (req.url ?? '/').split('?')[0]
    if (
      path.startsWith('/@') ||
      path.startsWith('/src/') ||
      path.startsWith('/node_modules/') ||
      path.startsWith('/assets/') ||
      path.startsWith('/images/') ||
      path.startsWith('/icons/')
    ) {
      return
    }
    const lastSegment = path.split('/').pop() ?? ''
    if (lastSegment.includes('.')) return

    if (forced === 'admin') {
      req.url = '/admin.html'
      return
    }
    if (forced === 'delivery') {
      req.url = '/delivery.html'
      return
    }
    if (forced === 'customer') {
      req.url = '/index.html'
      return
    }

    if (path === '/admin' || path.startsWith('/admin/')) {
      req.url = '/admin.html'
    } else if (path === '/delivery' || path.startsWith('/delivery/')) {
      req.url = '/delivery.html'
    }
  }

  return {
    name: 'sabzi-platform-entries',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req)
        next()
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req)
        next()
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const forced: ForcedPlatform =
    mode === 'customer' || mode === 'admin' || mode === 'delivery' ? mode : null

  return {
    plugins: [
      react(),
      tailwindcss(),
      platformEntries(forced),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        manifest: false,
        devOptions: {
          enabled: true,
        },
        includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'images/*.jpg'],
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/admin/, /^\/delivery/],
          runtimeCaching: [
            {
              urlPattern: /\/images\/.*\.jpg$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'sabzi-images',
                expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
            {
              urlPattern: /\/storage\/v1\/object\/public\/products\/.*/,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'sabzi-product-photos',
                expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\./,
              handler: 'StaleWhileRevalidate',
              options: { cacheName: 'sabzi-fonts' },
            },
          ],
        },
      }),
    ],
    build: {
      rollupOptions: {
        input: {
          customer: resolve(root, 'index.html'),
          admin: resolve(root, 'admin.html'),
          delivery: resolve(root, 'delivery.html'),
        },
      },
    },
    server: {
      host: true,
      port: 5173,
      // Photos are dropped into public/images by hand (and by the demo seed
      // scripts). Watching them can crash Vite with EBUSY on Windows while the
      // file is still being written, so the folder is left out of the watcher.
      watch: {
        ignored: ['**/public/images/**', '**/scripts/**', '**/dev-dist/**', '**/dist/**'],
      },
    },
  }
})
