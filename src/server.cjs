const http = require('http')
const https = require('https')
const fs = require('fs')
const path = require('path')

// Load .env file (simple parser, no external dependency)
const envPath = path.join(__dirname, '..', '.env')
try {
  const envContent = fs.readFileSync(envPath, 'utf8')
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIdx = trimmed.indexOf('=')
    if (eqIdx === -1) continue
    const key = trimmed.slice(0, eqIdx).trim()
    const val = trimmed.slice(eqIdx + 1).trim()
    if (!process.env[key]) process.env[key] = val
  }
} catch (e) {
  // .env not found — rely solely on real environment variables
}

const PORT = process.env.PORT || 8899
const UPSTREAM_HOST = process.env.UPSTREAM_HOST

if (!UPSTREAM_HOST) {
  console.error('UPSTREAM_HOST não definida. Configure no .env (veja .env.example) ou exporte como variável de ambiente.')
  process.exit(1)
}

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/live/')) {
    const upstreamReq = https.request(
      {
        hostname: UPSTREAM_HOST,
        path: req.url,
        method: 'GET',
        headers: {
          host: UPSTREAM_HOST,
          'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
          accept: '*/*',
        },
      },
      (upstreamRes) => {
        res.writeHead(upstreamRes.statusCode, {
          'content-type': upstreamRes.headers['content-type'] || 'application/octet-stream',
          'cache-control': 'no-store',
        })
        upstreamRes.pipe(res)
      }
    )
    upstreamReq.on('error', (err) => {
      res.writeHead(502)
      res.end(`Erro ao buscar upstream: ${err.message}`)
    })
    upstreamReq.end()
    return
  }

  const filePath = req.url === '/' ? '/index.html' : req.url
  fs.readFile(path.join(__dirname, filePath), (err, data) => {
    if (err) {
      res.writeHead(404)
      res.end('Not found')
      return
    }
    const contentType = MIME_TYPES[path.extname(filePath)] || 'application/octet-stream'
    res.writeHead(200, { 'content-type': contentType })
    res.end(data)
  })
})

server.listen(PORT, () => {
  console.log(`http://localhost:${PORT}`)
})
