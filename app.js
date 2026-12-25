const $ = id => document.getElementById(id);
const CHUNK = 8 * 1024 * 1024;
const store = {
  get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
let xhr, paused = false, busy = false, run = 0, songs = {}, song = '', part = '';

const theme = t => { document.documentElement.dataset.theme = t; $('mode').textContent = t === 'dark' ? '☀️' : '🌙'; };
theme(store.get('theme') || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'));
$('mode').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; store.set('theme', t); theme(t); };

// works with a plain list of parts, and with { parts, open } later
const info = n => Array.isArray(songs[n]) ? { parts: songs[n], open: true } : songs[n];
function tile(text, i, fn) {
  const b = document.createElement('button');
  b.className = 'tile'; b.textContent = text; b.style.animationDelay = i * 70 + 'ms'; b.onclick = fn;
  return b;
}
function home() {
  const names = Object.keys(songs);
  $('title').textContent = names.length ? 'Pick a song 🎶' : 'No songs yet. Check back soon 🎵';
  $('back').hidden = true;
  $('list').replaceChildren(...names.map((n, i) => tile('🎼 ' + n, i, () => askCode(n))));
}
let codes = store.get('codes') || {};
function askCode(n) {
  if (!info(n).open) return parts(n);
  song = n;
  $('codeSong').textContent = n; $('code').value = codes[n] || ''; $('err').textContent = '';
  $('gate').showModal();
}
$('leave').onclick = () => $('gate').close();
$('next').onclick = async () => {
  const code = $('code').value.trim();
  if (!code) { $('err').textContent = 'Add the song code.'; return; }
  $('next').disabled = true; $('err').textContent = 'Checking…';
  try {
    const r = await (await fetch(API, { method: 'POST', body: JSON.stringify({ action: 'checkCode', song, code }) })).json();
    if (!r.ok) throw new Error(r.error);
    codes[song] = code; store.set('codes', codes);
    $('gate').close(); parts(song);
  } catch (e) { $('err').textContent = e.message === 'Failed to fetch' ? 'Could not connect. Check your internet.' : e.message; }
  $('next').disabled = false;
};
function parts(n) {
  song = n;
  const s = info(n);
  $('title').textContent = s.open ? n + ': choose your part' : 'Uploads for ' + n + ' are closed for now.';
  $('back').hidden = false;
  $('list').replaceChildren(...(s.open ? s.parts : []).map((p, i) => tile('🎤 ' + p, i, () => open_(p))));
}
function open_(p) {
  part = p;
  $('chosen').textContent = song + ' · ' + p;
  $('who').value = store.get('who') || '';
  $('file').value = ''; $('msg').textContent = ''; $('bar').value = 0; $('bars').className = 'bars';
  $('dlg').showModal();
}
$('back').onclick = home;
$('close').onclick = () => $('dlg').close();
$('dlg').oncancel = e => { if (busy) e.preventDefault(); };

songs = store.get('songs') || {};
home();
if (!Object.keys(songs).length) $('title').textContent = 'Loading songs…';
fetch(API).then(r => r.json()).then(d => { songs = d; store.set('songs', d); if (!$('dlg').open) home(); })
  .catch(e => {
  $('note').textContent = e.message;
  if (!Object.keys(songs).length) $('title').textContent = 'Songs could not load. Refresh the page to try again.';
});
const job = store.get('job');
if (job && job.label) $('note').textContent = 'Unfinished upload for ' + job.label + '. Open it and choose the same video to continue.';

function put(url, body, start, size) {
  return new Promise((ok, fail) => {
    xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Range', body ? `bytes ${start}-${start + body.size - 1}/${size}` : `bytes */${size}`);
    const x = xhr;
    x.onload = () => ok(x);
    x.onerror = x.onabort = x.ontimeout = () => fail(new Error('Connection lost'));
    x.timeout = 600000;
    if (body) x.upload.onprogress = e => $('bar').value = (start + e.loaded) / size * 100;
    x.send(body);
  });
}
const next = (x, other) => { const r = x.getResponseHeader('Range'); return r ? +r.split('-')[1] + 1 : other; };

async function send(job, file, id) {
  let at = null, tries = 0;
  while (id === run) {
    if (paused) { await new Promise(r => setTimeout(r, 400)); at = null; continue; }
    try {
      const end = at === null ? 0 : Math.min(at + CHUNK, file.size);
      const x = at === null ? await put(job.session, null, 0, file.size)
        : await put(job.session, file.slice(at, end), at, file.size);
      if (x.status === 200 || x.status === 201) return true;
      if (x.status === 404 || x.status === 410) { store.set('job', null); throw new Error('Old upload expired. Tap Upload again.'); }
      if (x.status !== 308) throw new Error('Drive answered ' + x.status);
      at = next(x, at === null ? 0 : end);
      tries = 0;
    } catch (err) {
      if (id !== run) return false;
      if (paused) continue;
      if (++tries > 6 || !store.get('job')) throw err;
      $('msg').textContent = 'Weak connection. Trying again…';
      await new Promise(r => setTimeout(r, tries * 3000));
      at = null;
    }
  }
  return false;
}

function ui(on) {
  busy = on;
  $('go').disabled = on;
  $('pause').hidden = $('cancel').hidden = !on;
  $('bars').className = 'bars' + (on ? ' busy' : '');
  $('pause').textContent = 'Pause';
}

$('go').onclick = async () => {
  const file = $('file').files[0], who = $('who').value.trim(), code = codes[song];
  if (!file || !who) { $('msg').textContent = 'Add your name and a video.'; return; }
  store.set('who', who);
  const key = [file.name, file.size, file.lastModified, song, part, who].join('|');
  const id = ++run;
  paused = false; ui(true); $('close').disabled = true; $('msg').textContent = 'Starting…';
  try {
    let job = store.get('job');
    if (!job || job.key !== key) {
      const r = await (await fetch(API, { method: 'POST', body: JSON.stringify({ action: 'start', song, part, who, code,
        name: file.name, size: file.size, type: file.type || 'video/mp4', origin: location.origin }) })).json();
      if (!r.ok) throw new Error(r.error);
      job = { key, session: r.session, label: song + ', ' + part };
      store.set('job', job);
    }
    if (id !== run) return;
    $('msg').textContent = 'Uploading. Keep this page open.';
    if (!await send(job, file, id)) return;
    store.set('job', null); ui(false); $('close').disabled = false; $('note').textContent = '';
    $('bars').className = 'bars done'; $('bar').value = 100;
    $('msg').textContent = 'Received. Thank you for singing! 🎉';
  } catch (err) {
    if (id !== run) return;
    ui(false); $('close').disabled = false; $('msg').textContent = 'Upload failed: ' + err.message;
  }
};
$('pause').onclick = () => {
  paused = !paused;
  if (paused && xhr) xhr.abort();
  $('pause').textContent = paused ? 'Resume' : 'Pause';
  $('bars').className = paused ? 'bars' : 'bars busy';
  $('msg').textContent = paused ? 'Paused.' : 'Uploading…';
};
$('cancel').onclick = () => {
  if (!confirm('Cancel this upload?')) return;
  run++; if (xhr) xhr.abort();
  store.set('job', null); ui(false); $('close').disabled = false; $('bar').value = 0;
  $('msg').textContent = 'Upload cancelled.';
};
onbeforeunload = e => { if (busy) e.preventDefault(); };