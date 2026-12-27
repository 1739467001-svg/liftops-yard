import { createServer } from 'node:http'
import { readFileSync, existsSync, appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dispatcher } from './src/dispatch.mjs'
const staticFiles = {
  '/': 'index.html',
  '/app.js': 'app.js',
  '/style.css': 'style.css',
  '/fonts/plex.woff2': 'fonts/plex.woff2',
  '/fonts/dm-sans.woff2': 'fonts/dm-sans.woff2',
}
export function service(path) {
  const queue = dispatcher(
    path && existsSync(path)
      ? readFileSync(path, 'utf8')
          .trim()
          .split('\n')
          .filter(Boolean)
          .map((x) => JSON.parse(x))
      : [],
  )
  return createServer(async (req, res) => {
    function json(o, code = 200) {
      res.setHeader('Content-Type', 'application/json')
      res.writeHead(code)
      res.end(JSON.stringify(o))
    }
    try {
      if (req.method === 'GET' && Object.hasOwn(staticFiles, req.url)) {
        let f = staticFiles[req.url],
          type = {
            html: 'text/html',
            css: 'text/css',
            js: 'application/javascript',
            woff2: 'font/woff2',
          }[f.split('.').pop()]
        let bytes = readFileSync(new URL(f, import.meta.url))
        res.setHeader('Content-Type', type)
        res.end(bytes)
        return
      }
      if (req.method === 'GET' && req.url === '/journal') return json(queue.events)
      if (req.method === 'GET' && req.url === '/state') return json(queue.state)
      if (req.method !== 'POST' || req.url !== '/event') return json({ error: 'not found' }, 404)
      if (req.headers['content-type'] !== 'application/json' || req.headers.origin)
        return json({ error: 'local JSON client required' }, 415)
      let bytes = 0,
        parts = []
      for await (const chunk of req) {
        bytes += chunk.length
        if (bytes > 2048) return json({ error: 'event too large' }, 413)
        parts.push(chunk)
      }
      let event = JSON.parse(Buffer.concat(parts).toString())
      const reply = queue.handle(event, (e) => {
        if (path) appendFileSync(path, JSON.stringify(e) + '\n', { flush: true })
      })
      json(reply)
    } catch (e) {
      json(
        { error: e.code && e.code !== 'ERR_ASSERTION' ? 'event storage failed' : e.message },
        e instanceof SyntaxError ? 400 : 409,
      )
    }
  })
}
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT || 8046)
  service(process.env.JOURNAL || 'events.ndjson').listen(port, '127.0.0.1', () =>
    console.log('LiftOps ready on http://127.0.0.1:' + port),
  )
}
