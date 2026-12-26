// Adds the "Website" page to the existing admin
const KINDS = { hero: 'Home page video (plays behind the headline)', photo: 'Gallery photo', video: 'Video clip (30 seconds kept)', audio: 'Free audio', score: 'Score for sale', singer: 'Singer', flyer: 'Flyer' };

// Only the top of page one, small and watermarked, ever becomes public
async function preview(file) {
  const img = await createImageBitmap(file);
  const w = 420, h = Math.round(img.height * w / img.width), keep = Math.round(h * 0.4);
  const c = Object.assign(document.createElement('canvas'), { width: w, height: keep });
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, w, h);
  g.fillStyle = '#5B3FD166'; g.font = 'bold 30px sans-serif'; g.rotate(-0.25);
  for (let y = 40; y < keep + 120; y += 70) g.fillText('ASCEND VOICES  ASCEND VOICES', -40, y);
  return new Promise(done => c.toBlob(done, 'image/jpeg', 0.6));
}

async function publish(kind, title, subtitle, price, file, pdf) {
  if (!title || !file || (kind === 'score' && !(pdf && price > 0))) return say('Fill every box for this item.');
  try {
    say('Uploading. Keep this page open…');
    let file_path = null;
    if (kind === 'score') {
      const s = await post(SITE, { action: 'scoreUrl' });
      const body = new FormData(); body.append('cacheControl', '3600'); body.append('', pdf);
      const up = await fetch(s.url, { method: 'PUT', body });
      if (!up.ok) throw new Error('The score PDF did not upload.');
      file_path = s.path;
      file = await preview(file);
    }
    const sign = await post(SITE, { action: 'sign', kind });
    const form = new FormData();
    Object.entries(sign.fields).forEach(([k, v]) => form.append(k, v));
    form.append('file', file);
    const r = await (await fetch(sign.url, { method: 'POST', body: form })).json();
    if (r.error) throw new Error(r.error.message);
    await post(SITE, { action: 'add', item: { kind, title, subtitle, price, file_path, url: r.secure_url, public_id: r.public_id } });
    say('Published.'); render();
  } catch (e) { say(e.message); }
}

pages.Website = () => {
  const input = (label, props) => { const i = el('input', '', props); return [group('label', {}, label, i), i]; };
  const kind = group('select', {}, ...Object.entries(KINDS).map(([v, t]) => new Option(t, v)));
  const [tl, title] = input('Title or singer name'), [sl, sub] = input('Short note or voice part');
  const [pl, price] = input('Price in US dollars', { type: 'number', min: 1, step: '0.01' });
  const [fl, file] = input('File', { type: 'file' }), [dl, pdf] = input('Full score (PDF, kept private)', { type: 'file', accept: '.pdf' });
  const shape = () => {
    const score = kind.value === 'score';
    pl.hidden = dl.hidden = !score;
    file.accept = { hero: 'video/*', video: 'video/*', audio: 'audio/*' }[kind.value] || 'image/*';
    fl.firstChild.textContent = score ? 'Picture of page one (for the preview)' : 'File';
    file.value = '';
  };
  kind.onchange = shape; shape();
  const list = el('div', 'Loading…');
  const change = async data => {
    try { await post(SITE, data); say('Done.'); render(); } catch (e) { say(e.message); }
  };
  fetch(SITE).then(r => r.json()).then(r => list.replaceChildren(...r.items.map(x => {
    const t = el('input', '', { value: x.title }), s = el('input', '', { value: x.subtitle });
    const p = x.kind === 'score' && el('input', '', { type: 'number', value: x.price });
    return group('div', { className: 'card' }, el('b', KINDS[x.kind]), t, s, p,
      btn('Save changes', () => change({ action: 'edit', id: x.id, title: t.value, subtitle: s.value, price: p ? p.value : null })),
      p && btn('Download full score', () => post(SITE, { action: 'file', id: x.id }).then(r => location.assign(r.url), e => say(e.message))),
      boss() && btn('Delete', () => confirm('Delete ' + x.title + '?') && change({ action: 'delete', id: x.id })));
  }))).catch(e => say(e.message));
  return [kind, tl, sl, pl, fl, dl, btn('Publish', () => publish(kind.value, title.value.trim(), sub.value.trim(), Number(price.value), file.files[0], pdf.files[0])), el('h3', 'On the website now'), list];
};