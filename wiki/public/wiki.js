// Vorschläge beim Tippen. Ohne dieses Skript führt das Suchfeld ganz normal auf die Suchseite.
const fold = (s) =>
  s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([aou])e/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim();

for (const form of document.querySelectorAll('.search')) {
  const input = form.querySelector('input');
  const box = form.querySelector('.hits');
  let index;
  const close = () => { box.hidden = true; };

  const show = async () => {
    const words = fold(input.value).split(' ').filter(Boolean);
    if (!words.length) return close();
    try {
      index ??= fetch(form.dataset.index).then((r) => r.json());
      const all = await index;
      if (fold(input.value).split(' ').filter(Boolean).join() !== words.join()) return;
      const rank = (e) => (fold(e.title).startsWith(words[0]) ? 0 : fold(e.title).includes(words[0]) ? 1 : 2);
      const hits = all.filter((e) => words.every((w) => e.words.includes(w))).sort((a, b) => rank(a) - rank(b)).slice(0, 7);
      box.replaceChildren(...hits.map((h) => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        const kind = document.createElement('small');
        a.href = h.url;
        kind.textContent = h.kind;
        a.append(h.title, kind);
        li.append(a);
        return li;
      }));
      box.hidden = !hits.length;
    } catch {
      index = undefined;
      close();
    }
  };

  input.addEventListener('input', show);
  input.addEventListener('focus', show);
  form.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  document.addEventListener('pointerdown', (e) => { if (!form.contains(e.target)) close(); });
  form.addEventListener('focusout', (e) => { if (e.relatedTarget && !form.contains(e.relatedTarget)) close(); });
}

// Handy: Die Bereiche lassen sich seitlich schieben, der aktuelle soll zu sehen sein
const nav = document.querySelector('.top nav');
const here = nav?.querySelector('[aria-current]');
if (here) nav.scrollLeft = here.offsetLeft - nav.offsetLeft - (nav.clientWidth - here.offsetWidth) / 2;
