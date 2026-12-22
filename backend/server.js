import express from 'express'
import cors from 'cors'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { COVERS_DIR, db } from './db/database.js'
import booksRouter from './routes/books.js'
import scanRouter from './routes/scan.js'
import shelvesRouter from './routes/shelves.js'
import { backfillPdfLanguages } from './services/languageBackfill.js'
import { startWatcher, stopWatcher } from './services/watcher.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_PORT = Number(process.env.PORT ?? 5000)
const FRONTEND_DIST = process.env.FRONTEND_DIST
  ? path.resolve(process.env.FRONTEND_DIST)
  : path.resolve(__dirname, '..', 'frontend', 'dist')
const FRONTEND_INDEX = path.join(FRONTEND_DIST, 'index.html')
const hasFrontendBuild = fs.existsSync(FRONTEND_INDEX)

const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable'
const STATIC_CACHE_CONTROL = 'public, max-age=604800'
const PLACEHOLDER_CACHE_CONTROL = 'public, max-age=3600'
const HTML_CACHE_CONTROL = 'no-cache'

function setCoverCacheHeaders(res, filePath) {
  const isPlaceholder = path.basename(filePath) === 'placeholder.svg'
  res.setHeader(
    'Cache-Control',
    isPlaceholder ? PLACEHOLDER_CACHE_CONTROL : IMMUTABLE_CACHE_CONTROL,
  )
}

function setFrontendCacheHeaders(res, filePath) {
  const relativePath = path.relative(FRONTEND_DIST, filePath).split(path.sep).join('/')
  if (relativePath === 'index.html') {
    res.setHeader('Cache-Control', HTML_CACHE_CONTROL)
  } else if (relativePath.startsWith('assets/')) {
    res.setHeader('Cache-Control', IMMUTABLE_CACHE_CONTROL)
  } else {
    res.setHeader('Cache-Control', STATIC_CACHE_CONTROL)
  }
}

function sendFrontendIndex(res) {
  res.setHeader('Cache-Control', HTML_CACHE_CONTROL)
  return res.sendFile(FRONTEND_INDEX)
}

const app = express()

app.use(
  cors({
    exposedHeaders: ['Accept-Ranges', 'Content-Range', 'Content-Length'],
  }),
)
app.use(express.json({ limit: '1mb' }))
app.use('/covers', express.static(COVERS_DIR, { setHeaders: setCoverCacheHeaders }))

app.get('/api/health', (req, res) => {
  const books = db.prepare('SELECT COUNT(*) AS count FROM books').get().count
  const shelves = db.prepare('SELECT COUNT(*) AS count FROM shelves').get().count
  res.json({ status: 'ok', books, shelves })
})

app.use('/api/books', booksRouter)
app.use('/api/scan', scanRouter)
app.use('/api/shelves', shelvesRouter)

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Endpoint not found' })
})

if (hasFrontendBuild) {
  app.get(['/', '/index.html'], (req, res) => sendFrontendIndex(res))
  app.use(
    express.static(FRONTEND_DIST, {
      index: false,
      setHeaders: setFrontendCacheHeaders,
    }),
  )
  app.get(
    /^\/(?!api(?:\/|$)|covers(?:\/|$)|assets(?:\/|$)).*/,
    (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next()
      return sendFrontendIndex(res)
    },
  )
} else {
  app.get('/', (req, res) => {
    res.json({
      service: 'folio-backend',
      status: 'ok',
      api: '/api/health',
      frontendBuild: 'missing',
    })
  })
}

app.use((req, res) => {
  res.status(404).send('Not found')
})

app.use((error, req, res, next) => {
  console.error('[server]', error)
  if (res.headersSent) return next(error)
  const isBadJson = error instanceof SyntaxError && 'body' in error
  return res.status(isBadJson ? 400 : 500).json({
    error: isBadJson ? 'Invalid JSON body' : error.message || 'Internal server error',
  })
})

let activeServer = null
let activeInfo = null
let watcherStarted = false
let stopPromise = null

export function startServer(port = DEFAULT_PORT) {
  if (activeInfo) return Promise.resolve(activeInfo)

  return new Promise((resolve, reject) => {
    const requestedPort = Number(port)
    const server = app.listen(
      Number.isFinite(requestedPort) ? requestedPort : 0,
      '127.0.0.1',
    )
    let settled = false

    server.once('error', (error) => {
      activeServer = null
      activeInfo = null
      if (!settled) {
        settled = true
        reject(error)
      } else {
        console.error('[server]', error)
      }
    })

    server.once('listening', async () => {
      settled = true
      activeServer = server
      const actualPort = server.address().port
      const url = `http://127.0.0.1:${actualPort}`
      activeInfo = { app, server, port: actualPort, url }
      console.log(`[folio] API listening on ${url}`)
      try {
        await backfillPdfLanguages()
      } catch (error) {
        console.error(`[language-backfill] Failed: ${error.message}`)
      }
      if (!watcherStarted) {
        watcherStarted = true
        try {
          startWatcher()
        } catch (error) {
          console.error(`[watcher] Failed to start: ${error.message}`)
        }
      }
      resolve(activeInfo)
    })
  })
}

export async function stopServer() {
  if (stopPromise) return stopPromise
  stopPromise = (async () => {
    if (watcherStarted) {
      watcherStarted = false
      try {
        await stopWatcher()
      } catch {
        /* ignore watcher close errors */
      }
    }
    const server = activeServer
    activeServer = null
    activeInfo = null
    if (server) {
      await new Promise((resolve) => {
        server.close(() => resolve())
        if (typeof server.closeAllConnections === 'function') {
          server.closeAllConnections()
        }
      })
    }
    try {
      db.close()
    } catch {
      /* ignore database close errors */
    }
  })()
  return stopPromise
}

async function shutdown(signal) {
  console.log(`[folio] Received ${signal}, shutting down...`)
  try {
    await stopServer()
  } finally {
    process.exit(0)
  }
}

const entryPath = process.argv[1] ? path.resolve(process.argv[1]) : ''
const isDirectRun = entryPath === fileURLToPath(import.meta.url)

if (isDirectRun) {
  startServer().catch((error) => {
    console.error(`[folio] Failed to start: ${error.message}`)
    process.exitCode = 1
  })
  process.once('SIGINT', () => shutdown('SIGINT'))
  process.once('SIGTERM', () => shutdown('SIGTERM'))
}

export { app }
export default app
