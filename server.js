import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.join(__dirname, 'app', 'src', 'main', 'assets', 'www');
const port = Number(process.env.PORT) || 3000;
const host = '0.0.0.0';

const app = express();

app.use(express.static(webRoot, {
  index: 'index.html',
  setHeaders(res, filePath) {
    if (filePath.endsWith('.js') || filePath.endsWith('.mjs')) {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    } else if (filePath.endsWith('.woff2')) {
      res.setHeader('Content-Type', 'font/woff2');
    } else if (filePath.endsWith('.flac')) {
      res.setHeader('Content-Type', 'audio/flac');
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
