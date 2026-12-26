// Compact lists with pop-ups. Loads after admin.js and admin-web.js.
document.head.append(el('style', `
#view{max-width:64rem}
.list{display:grid;gap:.4rem;margin:.8rem 0}
.item{display:flex;align-items:center;gap:.8rem;padding:.55rem .9rem;border:1px solid var(--line);border-radius:12px;background:var(--card);cursor:pointer;font-size:.92rem;transition:border-color .2s,transform .2s}
.item:hover,.tile-s:hover{border-color:var(--brand);transform:translateY(-1px)}
.item .grow{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.item small,.day{color:var(--muted);white-space:nowrap}
.day{margin:1rem 0 0;font-size:.8rem;font-weight:700}
.pill{font-size:.72rem;font-weight:700;padding:.1rem .6rem;border-radius:99px;border:1px solid var(--line)}
.pill.on{border-color:#1b7f4b;color:#1b9c5a}
.tiles{display:grid;gap:.7rem;grid-template-columns:repeat(auto-fill,minmax(7.5rem,1fr));margin-top:.8rem}
.tile-s{position:relative;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--card);cursor:pointer;transition:.2s}
.tile-s img,.tile-s .note{width:100%;height:5.5rem;object-fit:cover;display:grid;place-items:center;font-size:1.8rem}
.tile-s div{padding:.3rem .6rem;font-size:.8rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tile-s:hover:after{content:'Open';position:absolute;top:.4rem;right:.4rem;background:#000b;color:#fff;font-size:.7rem;padding:.1rem .5rem;border-radius:99px}
#view dialog{width:min(34rem,94vw)}
#view dialog .card{border:0;box-shadow:none;padding:0;margin:.5rem 0}
.dlgmsg{color:var(--brand);font-weight:700}
`));

function popup(title, ...content) {
  const d = el('dialog');
  d.append(el('h3', title), ...content, el('p', '', { className: 'dlgmsg' }), btn('Close', () => d.close()));
  d.onclose = () => d.remove();
  d.onclick = e => { if (e.target === d) d.close(); };
  $('view').append(d);
  d.showModal();
}
// show messages inside the pop-up too
new MutationObserver(() => {
  const m = document.querySelector('dialog[open] .dlgmsg');
  if (m) m.textContent = $('msg').textContent;
}).observe($('msg'), { childList: true });

function clickable(className, open, ...kids) {
  const e = group('div', { className, tabIndex: 0, onclick: open }, ...kids);
  e.onkeydown = k => { if (k.key === 'Enter') open(); };
  return e;
}
const text = (t, cls) => el('span', t, { className: cls || '' });

pages.Songs = () => [
  btn('Add a new song', () => popup('New song', songCard(''))),
  group('div', { className: 'list' }, ...Object.entries(songs).map(([name, s]) =>
    clickable('item', () => { const c = songCard(name, s); c.open = true; popup(name, c); },
      text(name, 'grow'), el('small', `${s.parts.length} parts`), text(s.open ? 'Open' : 'Closed', s.open ? 'pill on' : 'pill'))))
];

pages.Videos = () => {
  const pick = group('select', {}, ...Object.keys(songs).map(n => new Option(n))), box = el('div');
  const show = () => box.replaceChildren(...folders.filter(f => f.song === pick.value).map(f =>
    group('div', {},
      el('p', `${f.part} (${f.files.length}) `, { className: 'day' }),
      el('a', 'Open folder to download all', { href: `https://drive.google.com/drive/folders/${f.folder}`, target: '_blank' }),
      group('div', { className: 'list' }, ...f.files.map(v =>
        clickable('item', () => popup(f.part, video(v)), text('▶'), text(v.name, 'grow'), el('small', `${v.mb} MB`)))))));
  pick.onchange = show;
  show();
  return [pick, box];
};

pages['Activity log'] = () => {
  const list = el('div', 'Loading…', { className: 'list' });
  post(AUTH, { action: 'logs' }).then(r => {
    let day = '';
    list.replaceChildren(...r.logs.flatMap(l => {
      const at = new Date(l.at), date = at.toDateString();
      const row = clickable('item', () => popup(l.action, el('p', `By: ${l.username}`), el('p', l.detail || 'No extra details'), el('p', at.toLocaleString())),
        el('small', at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })),
        el('b', l.username), text(`${l.action} ${l.detail}`, 'grow'));
      if (date === day) return [row];
      day = date;
      return [el('p', date, { className: 'day' }), row];
    }));
  }, e => say(e.message));
  return [list];
};

const oldWebsite = pages.Website;
pages.Website = () => {
  const form = oldWebsite().slice(0, 7); // the publish form
  const tiles = el('div', 'Loading…', { className: 'tiles' });
  const change = data => post(SITE, data).then(() => { say('Done.'); render(); }, e => say(e.message));

  const edit = x => {
    const t = el('input', '', { value: x.title }), s = el('input', '', { value: x.subtitle });
    const p = x.kind === 'score' && el('input', '', { type: 'number', value: x.price });
    popup(KINDS[x.kind], ...[el('label', 'Title'), t, el('label', 'Note'), s, p && el('label', 'Price ($)'), p,
      btn('Save changes', () => change({ action: 'edit', id: x.id, title: t.value, subtitle: s.value, price: p ? p.value : null })),
      el('a', 'View file', { href: x.url, target: '_blank' }),
      p && btn('Download full score', () => post(SITE, { action: 'file', id: x.id }).then(r => location.assign(r.url), e => say(e.message))),
      boss() && btn('Delete', () => confirm('Delete ' + x.title + '?') && change({ action: 'delete', id: x.id }))
    ].filter(Boolean));
  };
  const thumb = x => x.kind === 'audio'
    ? el('div', '♪', { className: 'note' })
    : el('img', '', { loading: 'lazy', alt: '', src: ['video', 'hero'].includes(x.kind) ? x.url.replace(/\.\w+$/, '.jpg') : x.url });

  fetch(SITE).then(r => r.json()).then(r => tiles.replaceChildren(...r.items.map(x =>
    clickable('tile-s', () => edit(x), thumb(x), el('div', x.title), el('div', x.kind)))))
    .catch(() => say('Could not load the website items.'));

  return [btn('Add to website', () => popup('Add to website', ...form)), tiles];
};


// Videos stay on the site: no Drive links
function grab(v) {
  note('downloaded video', v.name);
  el('a', '', { href: `https://drive.google.com/uc?export=download&id=${v.id}` }).click();
}

video = v => {
  const box = el('div', '', { className: 'card' });
  const view = btn('View', () => {
    view.disabled = true;
    note('viewed video', v.name);
    box.append(el('iframe', '', { src: `https://drive.google.com/file/d/${v.id}/preview`, allow: 'fullscreen' }));
  });
  box.append(el('b', `${v.name} (${v.mb} MB)`), group('div', { className: 'row' }, view,
    btn('Download', () => grab(v)),
    boss() && btn('Delete', () => confirm('Delete ' + v.name + '?') && act(API, { action: 'deleteFile', id: v.id }))));
  return box;
};

async function downloadAll(files) {
  // very large files make Google show a warning page, so they are done one by one
  const small = files.filter(v => v.mb < 95);
  for (const [i, v] of small.entries()) {
    say(`Downloading ${i + 1} of ${small.length}…`);
    grab(v);
    await new Promise(r => setTimeout(r, 2500));
  }
  const big = files.length - small.length;
  say(big ? `Done. ${big} large video(s): use their own Download button.` : 'Done. Check your Downloads folder.');
}

pages.Videos = () => {
  const pick = group('select', {}, ...Object.keys(songs).map(n => new Option(n))), box = el('div');
  const show = () => box.replaceChildren(...folders.filter(f => f.song === pick.value).map(f =>
    group('div', {},
      el('p', `${f.part} (${f.files.length})`, { className: 'day' }),
      f.files.length > 1 && btn('Download all', () => downloadAll(f.files)),
      group('div', { className: 'list' }, ...f.files.map(v =>
        clickable('item', () => popup(f.part, video(v)), text('▶'), text(v.name, 'grow'), el('small', `${v.mb} MB`)))))));
  pick.onchange = show;
  show();
  return [pick, box];
};

// only the super admin sees the storage meter
const fullMeter = meter;
meter = () => boss() ? fullMeter() : '';