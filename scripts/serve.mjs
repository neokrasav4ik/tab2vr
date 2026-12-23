// Static server for the test scenes: node scripts/serve.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';

const types = { '.html': 'text/html', '.js': 'text/javascript' };
const port = Number(process.argv[2] ?? 4173);
createServer(async (req, res) => {
  const name = basename(new URL(req.url, 'http://localhost').pathname) || 'index.html';
  try {
    const body = await readFile('dist/test/' + name);
    res.writeHead(200, { 'content-type': types[extname(name)] ?? 'application/octet-stream', 'access-control-allow-origin': '*' }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(port, 'localhost', () => console.log(`http://localhost:${port}`));
