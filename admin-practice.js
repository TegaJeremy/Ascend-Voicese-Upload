const PRACTICE = AUTH.replace(/auth$/, 'practice');
let openFolder = null;

pages.Practice = () => {
  const list = el('div', 'Loading…', { className: 'list' }), used = el('p', '', { className: 'day' });
  const name = el('input', '', { placeholder: 'New practice folder name' });
  const run = async data => {
    try { await post(PRACTICE, data); say('Done.'); render(); } catch (e) { say(e.message); }
  };

  const manage = f => {
    const link = new URL(`practice.html?f=${f.slug}`, location.href).href;
    const part = el('input', '', { placeholder: 'Part: Soprano, Alto, Everyone…' });
    part.setAttribute('list', 'parts');
    const picker = el('input', '', { type: 'file', multiple: true, accept: '.mp3,.m4a,.wav,.ogg,.pdf' });
    const upload = async () => {
      if (!picker.files.length || !part.value.trim()) return say('Choose the part and the files.');
      try {
        for (const file of picker.files) {
          if (file.size > 52428800) throw new Error(`${file.name} is over 50 MB.`);
          say(`Uploading ${file.name}…`);
          const s = await post(PRACTICE, { action: 'upload', folder: f.id, name: file.name });
          const body = new FormData();
          body.append('cacheControl', '3600');
          body.append('', file);
          if (!(await fetch(s.url, { method: 'PUT', body })).ok) throw new Error(`${file.name} did not upload.`);
          await post(PRACTICE, { action: 'saved', folder: f.id, part: part.value, name: file.name, path: s.path, size: file.size });
        }
        say('Uploaded.');
        render();
      } catch (e) { say(e.message); }
    };
    openFolder = f.id;
    popup(f.name,
      el('input', '', { value: link, readOnly: true }),
      btn('Copy link', () => navigator.clipboard.writeText(link).then(() => say('Copied.'))),
      btn(f.locked ? 'Open for singers' : 'Lock folder', () => run({ action: 'lock', id: f.id, locked: !f.locked })),
      el('label', 'Who is it for?'), part,
      group('datalist', { id: 'parts' }, ...['Everyone', 'Soprano', 'Alto', 'Tenor', 'Bass'].map(p => new Option(p))),
      picker, btn('Save files', upload),
      group('div', { className: 'list' }, ...f.practice_files.map(x => group('div', { className: 'item' },
        el('b', x.part), el('span', x.name, { className: 'grow' }),
        boss() ? btn('Delete', () => confirm('Delete ' + x.name + '?') && run({ action: 'removeFile', id: x.id })) : ''))),
      boss() ? btn('Delete whole folder', () => confirm(`Delete ${f.name} and all its files?`) && run({ action: 'removeFolder', id: f.id })) : '');
    $('view').lastChild.addEventListener('close', () => openFolder = null);
  };

  post(PRACTICE, { action: 'list' }).then(r => {
    const bytes = r.folders.flatMap(f => f.practice_files).reduce((n, x) => n + x.size, 0);
    used.textContent = `Practice storage: ${(bytes / 1048576).toFixed(1)} MB of about 1024 MB`;
    list.replaceChildren(...r.folders.map(f => clickable('item', () => manage(f),
      text(f.name, 'grow'), el('small', `${f.practice_files.length} files`), text(f.locked ? '🔒 Locked' : 'Open', f.locked ? 'pill' : 'pill on'))));
    const again = r.folders.find(f => f.id === openFolder);
    if (again) manage(again);
  }, e => say(e.message));

  return [name, btn('Add folder', () => run({ action: 'create', name: name.value })), used, list];
};