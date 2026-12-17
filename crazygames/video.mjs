// Vidéos de présentation CrazyGames (18 s, sans son, paysage 1920x1080 et portrait 1080x1620) et les 3 couvertures,
// tirées de la 1re image des vidéos : la vidéo démarre exactement sur la couverture.
// cover.html est rendue image par image dans Chrome sans fenêtre, puis encodée par ffmpeg : vitesse réelle, aucune image sautée.
// node crazygames/video.mjs   (variables CHROME et FFMPEG pour d'autres chemins)
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', FFMPEG = process.env.FFMPEG || 'ffmpeg';
const here = fileURLToPath(new URL('.', import.meta.url)), FPS = 30, N = 18 * FPS;

const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--remote-debugging-port=0', '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'dalle-')), 'about:blank']);
const port = await new Promise((ok, ko) => { let t = ''; chrome.stderr.on('data', d => { const m = /DevTools listening on ws:\/\/[^:]+:(\d+)/.exec(t += d); if (m) ok(m[1]); }); chrome.on('exit', ko); });

const run = (args, input) => new Promise(r => { const p = spawn(FFMPEG, ['-y', '-loglevel', 'error', ...args], { stdio: ['pipe', 'inherit', 'inherit'] }); p.on('exit', r); if (input) p.stdin.end(input); });
const cover = (png, w, h) => run(['-f', 'image2pipe', '-c:v', 'png', '-i', '-', '-vf', `scale=${w}:${h}:flags=lanczos`, '-q:v', '2', join(here, `cover-${w}x${h}.jpg`)], png);

async function record(w, h, out, covers, n = N) {
  const page = await (await fetch(`http://127.0.0.1:${port}/json/new`, { method: 'PUT' })).json(), ws = new WebSocket(page.webSocketDebuggerUrl), wait = new Map();
  await new Promise(r => ws.onopen = r);
  ws.onmessage = e => { const m = JSON.parse(e.data); wait.get(m.id)?.(m); wait.delete(m.id); };
  let id = 0;
  const cdp = (method, params = {}) => new Promise((ok, ko) => { wait.set(++id, m => m.error ? ko(new Error(method + ' : ' + m.error.message)) : ok(m.result)); ws.send(JSON.stringify({ id, method, params })); });
  const js = async e => (await cdp('Runtime.evaluate', { expression: e, returnByValue: true })).result.value;
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: pathToFileURL(join(here, '..', 'cover.html')) + '?video=' + N });
  while (await js('document.title').catch(() => '') !== 'ok') await new Promise(r => setTimeout(r, 200));
  const ff = out && spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(FPS), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let f = 0; f < n; f++) {
    if (f) await js('next()');
    const png = Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64');
    if (!f) for (const [cw, ch] of covers) await cover(png, cw, ch);
    if (ff && !ff.stdin.write(png)) await new Promise(r => ff.stdin.once('drain', r));
  }
  if (ff) { ff.stdin.end(); await new Promise(r => ff.on('exit', r)); }
  ws.close(); console.log(out || 'couverture', w + 'x' + h);
}
await record(1920, 1080, join(here, 'video-1920x1080.mp4'), [[1920, 1080]]);
await record(1080, 1620, join(here, 'video-1080x1620.mp4'), [[800, 1200]]);
await record(800, 800, null, [[800, 800]], 1);
chrome.kill();
