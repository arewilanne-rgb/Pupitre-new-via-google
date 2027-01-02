import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.join(__dirname, 'app', 'src', 'main', 'assets', 'www');
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '127.0.0.1';

const app = express();

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.use(express.static(webRoot, {
  index: 'index.html',
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache');
    } else if (filePath.endsWith('.js') || filePath.endsWith('.mjs')) {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    } else if (filePath.endsWith('.woff2')) {
      res.setHeader('Content-Type', 'font/woff2');
      res.setHeader('Cache-Control', 'public, max-age=86400');
    } else if (filePath.endsWith('.flac')) {
      res.setHeader('Content-Type', 'audio/flac');
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
  },
}));

app.get('/healthz', (_req, res) => {
  res.json({ ok: true });
});

app.use((req, res, next) => {
  if (req.method === 'GET' && !path.extname(req.path) && req.accepts('html')) {
    return res.sendFile(path.join(webRoot, 'index.html'));
  }
  next();
});

app.listen(port, host, () => {
  console.log(`Pupitre web server listening on http://${host}:${port}`);
});
