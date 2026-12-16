import express from 'express'
import { mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { library } from './api.mjs'

const args = process.argv.slice(2)
function option(name, fallback) {
  const index = args.indexOf('--' + name)
  if (index >= 0) return args[index + 1]?.startsWith('--') ? undefined : args[index + 1]
  return args.find((s) => s.startsWith('--' + name + '='))?.split('=')[1] ?? fallback
}
const dev = args.includes('--dev')
const port = Number(option('port', process.env.PORT ?? (dev ? 5173 : 3000)))
const host = option('host', process.env.HOST || '127.0.0.1') ?? '0.0.0.0'
const demo = process.env.DEMO !== 'false'
const filename = resolve(process.env.LIBRARY_DB || (demo ? 'data/demo.sqlite' : 'data/library.sqlite'))
mkdirSync(dirname(filename), { recursive: true })
const app = express()
app.disable('x-powered-by')
app.use('/api', library({ filename, demo }).api)
if (dev) {
  const { createServer } = await import('vite')
  const vite = await createServer({
    server: {
      middlewareMode: true,
      fs: { deny: ['**/data/**', '**/*.sqlite*', '**/.env*', '**/.git/**', '**/*.{pem,crt}'] },
    },
  })
  app.use(vite.middlewares)
} else {
  app.use(express.static('dist'))
}
app.listen(port, host, () => console.log(`Toolshare available at http://${host}:${port}`))
