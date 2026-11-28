// Multi-Broken server: мини-копия Firebase Realtime Database (GET/PUT/POST/DELETE на /путь.json)
// Данные живут в памяти. Комнаты без активности 15 минут удаляются.
const http = require('http');
const PORT = process.env.PORT || 3000;
let root = {};
const touched = {}; // code -> время последней активности

function segs(urlPath) {
  let p = decodeURIComponent(urlPath.split('?')[0]);
  if (p.endsWith('.json')) p = p.slice(0, -5);
  return p.split('/').filter(Boolean);
}
function getNode(s) {
  let n = root;
  for (const k of s) { if (n === null || typeof n !== 'object' || !(k in n)) return null; n = n[k]; }
  return n === undefined ? null : n;
}
function prune(s) {
  for (let i = s.length - 1; i >= 1; i--) {
    const n = getNode(s.slice(0, i));
    if (n && typeof n === 'object' && Object.keys(n).length === 0) {
      const parent = getNode(s.slice(0, i - 1)) || root;
      delete parent[s[i - 1]];
    } else break;
  }
}
function setNode(s, val) {
  if (s.length === 0) { root = (val && typeof val === 'object') ? val : {}; return; }
  let n = root;
  for (let i = 0; i < s.length - 1; i++) {
    const k = s[i];
    if (n[k] === null || typeof n[k] !== 'object') n[k] = {};
    n = n[k];
  }
  const last = s[s.length - 1];
  if (val === null || val === undefined) delete n[last]; else n[last] = val;
  prune(s);
}
function pushId() {
  return '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

setInterval(() => {
  const now = Date.now();
  for (const code of Object.keys(touched)) {
    if (now - touched[code] > 15 * 60 * 1000) {
      if (root.rooms) delete root.rooms[code];
      delete touched[code];
    }
  }
  if (root.rooms && Object.keys(root.rooms).length === 0) delete root.rooms;
}, 60 * 1000);

http.createServer((req, res) => {
  const s = segs(req.url);
  if (s.length === 0) { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('multi-broken ok'); }
  // пускаем только rooms/КОД/...
  if (s[0] !== 'rooms' || s.length < 2 || s.length > 6 || !/^[A-Z0-9]{3,8}$/.test(s[1])) { res.writeHead(403); return res.end('{"error":"nope"}'); }
  touched[s[1]] = Date.now();
  let body = '';
  req.on('data', c => { body += c; if (body.length > 20000) req.destroy(); });
  req.on('end', () => {
    const json = (code, v) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); };
    try {
      if (req.method === 'GET') return json(200, getNode(s));
      if (req.method === 'PUT') { setNode(s, JSON.parse(body || 'null')); return json(200, getNode(s)); }
      if (req.method === 'DELETE') { setNode(s, null); res.writeHead(204); return res.end(); }
      if (req.method === 'POST') {
        const id = pushId(); setNode(s.concat(id), JSON.parse(body || 'null')); return json(200, { name: id });
      }
      res.writeHead(405); res.end();
    } catch (e) { json(400, { error: 'bad json' }); }
  });
}).listen(PORT, () => console.log('listening on ' + PORT));
