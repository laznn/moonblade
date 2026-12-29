// Fetch Suno share-link songs on a GitHub Actions runner (full internet) and save decrypted M4A + metadata.
// Usage: node fetch-suno.mjs "<share-url-1>" "<share-url-2>" ...
// Flow adapted from qxb3/suno-downloader (HOW_IT_WORKS.md): resolve share -> clip -> guest rights -> decrypt AES-CTR stream.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const OUT = path.resolve('bgm-src');
fs.mkdirSync(OUT, { recursive: true });
const links = process.argv.slice(2).filter(Boolean);
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hdr = (extra = {}) => ({ 'User-Agent': UA, Accept: '*/*', 'Accept-Language': 'en-US,en;q=0.9', Origin: 'https://suno.com', Referer: 'https://suno.com/', ...extra });
async function fetchWithRetry(url, opts = {}, tries = 4) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { redirect: 'follow', ...opts, headers: hdr(opts.headers || {}) });
      if (res.status >= 500 || res.status === 429) throw new Error('HTTP ' + res.status);
      return res;
    } catch (e) { err = e; await sleep(1500 * (i + 1)); }
  }
  throw err;
}
function b64(s) {
  s = String(s).trim().replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Buffer.from(s, 'base64');
}
async function resolveId(link) {
  const direct = link.match(UUID_RE);
  if (direct) return direct[0].toLowerCase();
  // manual redirect chain first
  let url = link;
  for (let i = 0; i < 6; i++) {
    let res;
    try { res = await fetch(url, { redirect: 'manual', headers: hdr({ Accept: 'text/html,application/xhtml+xml' }) }); } catch (e) { break; }
    const loc = res.headers.get('location');
    if (loc) {
      const abs = new URL(loc, url).toString();
      const m = abs.match(UUID_RE);
      if (m) return m[0].toLowerCase();
      url = abs;
      continue;
    }
    const html = await res.text().catch(() => '');
    const m = html.match(UUID_RE);
    if (m) return m[0].toLowerCase();
    break;
  }
  // follow redirects directly
  try {
    const res = await fetchWithRetry(link, { headers: { Accept: 'text/html,application/xhtml+xml' } });
    const m = res.url.match(UUID_RE);
    if (m) return m[0].toLowerCase();
    const html = await res.text();
    const m2 = html.match(UUID_RE);
    if (m2) return m2[0].toLowerCase();
  } catch (e) {}
  return null;
}
async function getClip(id) {
  const urls = [
    'https://studio-api.prod.suno.com/api/clip/' + id,
    'https://studio-api.prod.suno.com/api/clip/' + id + '?',
  ];
  let last;
  for (const u of urls) {
    try {
      const res = await fetchWithRetry(u, { headers: { Accept: 'application/json' } });
      if (res.ok) return await res.json();
      last = 'clip HTTP ' + res.status;
    } catch (e) { last = e.message; }
  }
  throw new Error('clip: ' + last);
}
async function getRights(id) {
  const res = await fetchWithRetry('https://studio-api.prod.suno.com/api/mango/rights', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ content_params: { content_id: id, content_type: 'clip' } }),
  });
  if (!res.ok) throw new Error('rights HTTP ' + res.status + ' ' + (await res.text().catch(() => '')).slice(0, 120));
  const j = await res.json();
  if (!j.key || !j.iv || !j.glt) throw new Error('rights missing fields: ' + Object.keys(j).join(','));
  return j;
}
function unwrapSecret(userKey, wrapped, id, label) {
  const raw = b64(wrapped);
  if (raw.length < 12 + 16) throw new Error('wrapped ' + label + ' too short');
  const nonce = raw.subarray(0, 12), ct = raw.subarray(12);
  const tag = ct.subarray(ct.length - 16), data = ct.subarray(0, ct.length - 16);
  const d = crypto.createDecipheriv('aes-256-gcm', userKey, nonce);
  d.setAAD(Buffer.from(id, 'utf8'));
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]);
}
function decryptCtr(enc, key, iv) {
  const algo = key.length === 16 ? 'aes-128-ctr' : key.length === 32 ? 'aes-256-ctr' : null;
  if (!algo) throw new Error('unsupported key len ' + key.length);
  if (iv.length !== 16) throw new Error('iv must be 16 bytes, got ' + iv.length);
  const d = crypto.createDecipheriv(algo, key, iv);
  return Buffer.concat([d.update(enc), d.final()]);
}
function looksM4a(b) {
  if (b.length < 12) return false;
  const tag = b.subarray(4, 8).toString('ascii');
  return tag === 'ftyp' || tag === 'moov' || tag === 'mdat' || b.subarray(0, 8).toString('latin1').includes('ftyp');
}
async function downloadAudio(clip, id) {
  // 1) direct audio_url
  const audioUrl = clip.audio_url && String(clip.audio_url);
  if (audioUrl && /^https?:/.test(audioUrl) && !audioUrl.includes('/api/forbidden')) {
    const r = await fetchWithRetry(audioUrl);
    if (r.ok) return { buf: Buffer.from(await r.arrayBuffer()), ext: /\\.mp3/i.test(audioUrl) ? 'mp3' : 'm4a', how: 'audio_url' };
  }
  // 2) media_urls — only if it is actually a plain (unencrypted) media file; m4a-opus on cloudfront is the encrypted stream
  for (const m of clip.media_urls || []) {
    const ct = String((m && m.content_type) || '').toLowerCase();
    const u = String((m && m.url) || '');
    const isPlain = /^https?:/.test(u) && !/api\/forbidden/.test(u) && !/m4a-opus|encrypted|opus/.test(ct) && !/\/1\/clip\//.test(u);
    if (isPlain) {
      const r = await fetchWithRetry(u);
      if (r.ok) return { buf: Buffer.from(await r.arrayBuffer()), ext: /\\.mp3/i.test(u) ? 'mp3' : 'm4a', how: 'media_urls' };
    }
  }
  // 3) encrypted stream + guest rights
  const streamUrl = 'https://d2lwuy8qc234o3.cloudfront.net/1/clip/' + id + '.m4a';
  const sr = await fetchWithRetry(streamUrl);
  if (!sr.ok) throw new Error('stream HTTP ' + sr.status);
  const enc = Buffer.from(await sr.arrayBuffer());
  const rights = await getRights(id);
  const userKey = crypto.createHash('sha256').update(rights.glt, 'utf8').digest();
  const key = unwrapSecret(userKey, rights.key, id, 'key');
  const iv = unwrapSecret(userKey, rights.iv, id, 'iv');
  const dec = decryptCtr(enc, key, iv);
  if (!looksM4a(dec)) throw new Error('decrypted stream is not M4A (len ' + dec.length + ', head ' + dec.subarray(0, 12).toString('hex') + ')');
  return { buf: dec, ext: 'm4a', how: 'encrypted-stream' };
}
const metaOut = [];
for (let i = 0; i < links.length; i++) {
  const link = links[i];
  const idx = String(i + 1).padStart(2, '0');
  try {
    console.log('[' + idx + '] resolving', link);
    const id = await resolveId(link);
    console.log('[' + idx + '] clip id:', id);
    if (!id) throw new Error('could not resolve song id');
    const clip = await getClip(id);
    const title = clip.title || clip.display_name || ('clip-' + id);
    console.log('[' + idx + '] title:', JSON.stringify(title), '| duration:', clip.duration, '| tags:', JSON.stringify(clip.tags || clip.metadata?.tags || ''), '| audio_url:', String(clip.audio_url || '').slice(0, 60));
    const audio = await downloadAudio(clip, id);
    const base = `${idx}_${link.split('/').pop().replace(/[^A-Za-z0-9_-]/g, '')}`;
    const file = `${base}.${audio.ext}`;
    fs.writeFileSync(path.join(OUT, file), audio.buf);
    // probe duration/format on runner (ffprobe usually preinstalled on ubuntu-latest)
    let probed = {};
    try {
      const { execFileSync } = await import('node:child_process');
      const dur = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,bit_rate,format_name', '-of', 'default=nw=1', path.join(OUT, file)], { encoding: 'utf8' });
      for (const line of dur.split('\n')) { const [k, v] = line.split('='); if (k) probed[k.trim()] = v && v.trim(); }
    } catch (e) { probed.error = e.message.slice(0, 80); }
    const meta = {
      idx, link, id, file, how: audio.how, bytes: audio.buf.length, probed,
      title,
      duration: clip.duration,
      tags: clip.tags || clip.metadata?.tags || '',
      prompt: clip.metadata?.prompt || clip.prompt || '',
      gpt_description_prompt: clip.metadata?.gpt_description_prompt || '',
      style: clip.metadata?.style || '',
      created_at: clip.created_at,
      model: clip.model_name || clip.metadata?.model || '',
      status: clip.status,
    };
    fs.writeFileSync(path.join(OUT, base + '.json'), JSON.stringify({ meta, clip }, null, 1));
    metaOut.push(meta);
    console.log('[' + idx + '] saved', file, (audio.buf.length / 1024 / 1024).toFixed(2) + 'MB', 'via', audio.how);
    await sleep(800);
  } catch (e) {
    console.error('[' + idx + '] FAILED:', e.message);
    metaOut.push({ idx, link, error: e.message });
  }
}
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(metaOut, null, 1));
console.log('done', metaOut.filter((m) => !m.error).length, '/', links.length);
