const $ = id => document.getElementById(id);
const el = (tag, text, props) => { const e = Object.assign(document.createElement(tag), props); if (text) e.textContent = text; return e; };
const btn = (text, fn) => el('button', text, { onclick: fn });
const group = (tag, props, ...kids) => { const e = el(tag, '', props); e.append(...kids.filter(Boolean)); return e; };
let token = '', me, songs, folders, storage, page = 'Dashboard';
const keep = v => { try { v === undefined ? token = sessionStorage.getItem('token') || '' : sessionStorage.setItem('token', token = v); } catch (e) { token = v || ''; } };
try { document.documentElement.dataset.theme = JSON.parse(localStorage.getItem('theme')) || ''; } catch (e) {}

async function post(url, data) {
  const r = await (await fetch(url, { method: 'POST', body: JSON.stringify({ token, ...data }) })).json();
  if (!r.ok) throw new Error(r.error);
  return r;
}
const say = t => $('msg').textContent = t;
async function load() {
  say('Loading…');
  me = await post(AUTH, { action: 'info' });
  ({ songs, folders, storage } = await post(API, { action: 'list' }));
  $('login').hidden = true; $('app').hidden = false;
  render(); say('');
}
async function act(url, data) {
  say('Working…');
  try { await post(url, data); await load(); say('Done.'); setTimeout(() => say(''), 2000); }
  catch (e) { say(e.message); }
}
const boss = () => me.role === 'super';
const sure = name => prompt(`This deletes "${name}" and its videos. Type ${name} to confirm.`) === name;

const local = iso => iso ? new Date(new Date(iso) - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
const utc = v => v ? new Date(v).toISOString() : '';
function schedule(song, s) {
  const from = el('input', '', { type: 'datetime-local', value: local(s.opensAt) });
  const to = el('input', '', { type: 'datetime-local', value: local(s.closesAt) });
  return group('div', {}, el('label', 'Opens at'), from, el('label', 'Closes at'), to,
    btn('Save times', () => act(API, { action: 'setTimes', song, opensAt: utc(from.value), closesAt: utc(to.value) })));
}
function meter() {
  const gb = n => (n / 1073741824).toFixed(1);
  return group('div', { className: 'card' }, el('h3', `Storage: ${gb(storage.used)} of ${gb(storage.limit)} GB used`),
    el('progress', '', { max: storage.limit, value: storage.used }),
    boss() && btn('Clear replaced videos', () => confirm('Move all replaced videos to Drive trash?') && act(API, { action: 'clearOld' })));
}

function songCard(old, s) {
  const title = el('input', '', { value: old, placeholder: 'Song name' }), rows = el('div');
  const row = p => {
    const input = el('input', '', { value: p, placeholder: 'Part, e.g. Soprano 1' });
    input.dataset.old = p;
    const line = group('div', { className: 'row' }, input, (boss() || !p) && btn('Remove', () => {
      if (!p) line.remove(); else if (sure(p)) act(API, { action: 'delete', song: old, part: p });
    }));
    rows.append(line);
  };
  (s ? s.parts : ['']).forEach(row);
  const code = s && el('input', '', { value: s.code, readOnly: !boss() });
  return group('details', { className: 'card', open: !old },
    el('summary', old ? `${old} (${s.open ? 'Open' : 'Closed'})` : 'New song'),
    s && btn(s.open ? '🔒 Close uploads' : '🔓 Open uploads', () => act(API, { action: 'setOpen', song: old, open: !s.open })),
    s && schedule(old, s),
    s && el('label', 'Song code'), code,
    s && group('div', { className: 'row' },
      btn('Copy', () => navigator.clipboard.writeText(code.value).then(() => say('Copied.'))),
      boss() && btn('Random', () => code.value = crypto.randomUUID().slice(0, 8)),
      boss() && btn('Save code', () => act(API, { action: 'setCode', song: old, code: code.value }))),
    el('label', 'Name and parts'), title, rows, btn('Add part', () => row('')),
    btn('Save song', () => act(API, { action: 'save', old, name: title.value,
      parts: [...rows.querySelectorAll('input')].map(i => ({ old: i.dataset.old, name: i.value })) })),
    s && boss() && btn('Delete whole song', () => sure(old) && act(API, { action: 'delete', song: old })));
}

const note = (what, detail) => post(AUTH, { action: 'note', what, detail }).catch(() => {});

function video(v) {
  const box = el('div', '', { className: 'card' });
  const view = btn('View', () => {
    view.disabled = true; note('viewed video', v.name);
    box.append(el('iframe', '', { src: `https://drive.google.com/file/d/${v.id}/preview`, allow: 'fullscreen' }),
      el('a', 'Open in Drive', { href: `https://drive.google.com/file/d/${v.id}/view`, target: '_blank' }));
  });
  box.append(el('b', `${v.name} (${v.mb} MB)`), group('div', { className: 'row' }, view,
    btn('Download', () => (note('downloaded video', v.name), window.open(`https://drive.google.com/uc?export=download&id=${v.id}`))),
    boss() && btn('Delete', () => confirm('Delete ' + v.name + '?') && act(API, { action: 'deleteFile', id: v.id }))));
  return box;
}

const pages = {
  Dashboard: () => [
    `${Object.keys(songs).length} songs`,
    `${Object.values(songs).filter(s => s.open).length} open for upload`,
    `${folders.reduce((n, f) => n + f.files.length, 0)} videos`
  ].map(t => el('h3', t, { className: 'card' })).concat(meter()),
  Songs: () => [btn('Add a new song', e => e.target.after(songCard(''))),
    ...Object.entries(songs).map(([n, s]) => songCard(n, s))],
  Videos: () => {
    const pick = group('select', {}, ...Object.keys(songs).map(n => new Option(n))), list = el('div');
    const show = () => list.replaceChildren(...folders.filter(f => f.song === pick.value).map(f =>
      group('details', { className: 'card' }, el('summary', `${f.part} (${f.files.length})`),
        el('a', 'Download all: open this folder in Drive', { href: `https://drive.google.com/drive/folders/${f.folder}`, target: '_blank' }),
        ...f.files.map(video))));
    pick.onchange = show; show();
    return [pick, list];
  },
  Helpers: () => {
    const name = el('input', '', { placeholder: 'New username' }), pw = el('input', '', { placeholder: 'Password (10+ characters)' });
    return [name, pw, btn('Add helper', () => act(AUTH, { action: 'add', username: name.value, password: pw.value })),
      ...me.admins.filter(a => a.role === 'helper').map(a => group('div', { className: 'card' },
        el('b', a.username + (a.active ? '' : ' (disabled)')),
        btn(a.active ? 'Disable' : 'Enable', () => act(AUTH, { action: 'active', id: a.id, active: !a.active })),
        btn('Reset password', () => { const p = prompt('New password'); if (p) act(AUTH, { action: 'reset', id: a.id, password: p }); }),
        btn('Remove', () => confirm('Remove ' + a.username + '?') && act(AUTH, { action: 'remove', id: a.id }))))];
  },
  'Activity log': () => {
    const list = el('div', 'Loading…');
    post(AUTH, { action: 'logs' }).then(r => list.replaceChildren(...r.logs.map(l => group('div', { className: 'card' },
      el('b', `${l.username}: ${l.action}`), el('div', l.detail), el('small', new Date(l.at).toLocaleString())))),
      e => say(e.message));
    return [list];
  },
  'My password': () => {
    const old = el('input', '', { type: 'password', placeholder: 'Old password' });
    const fresh = el('input', '', { type: 'password', placeholder: 'New password (10+ characters)' });
    return [old, fresh, btn('Change password', () => act(AUTH, { action: 'password', old: old.value, password: fresh.value }))];
  }
};

function render() {
  $('nav').replaceChildren(...Object.keys(pages).filter(p => !['Helpers', 'Activity log'].includes(p) || boss()).map(p => {
    const b = btn(p, () => { page = p; $('nav').className = ''; render(); });
    b.className = p === page ? 'on' : '';
    return b;
  }), btn('Log out', () => { keep(''); location.reload(); }));
  $('view').replaceChildren(el('h2', page), ...pages[page]());
}
$('menu').onclick = () => $('nav').classList.toggle('show');
$('enter').onclick = async () => {
  try { keep((await post(AUTH, { action: 'login', username: $('user').value, password: $('pass').value })).token); await load(); }
  catch (e) { say(e.message); }
};
$('first').onclick = () => post(AUTH, { action: 'setup', secret: $('secret').value, username: $('user').value, password: $('pass').value })
  .then(() => say('Super admin created. Now log in.'), e => say(e.message));
keep();
if (token) load().catch(e => say(e.message));