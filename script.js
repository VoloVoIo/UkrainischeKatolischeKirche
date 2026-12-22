(() => {
  'use strict';
  const de = document.documentElement.lang === 'de';
  const t = de ? {
    today: 'Heute', tomorrow: 'Morgen', at: 'um', menu: 'Menü', close: 'Schließen', prev: 'Zurück', next: 'Weiter', photo: 'Foto',
  } : {
    today: 'Сьогодні', tomorrow: 'Завтра', at: 'о', menu: 'Меню', close: 'Закрити', prev: 'Назад', next: 'Далі', photo: 'Фото',
  };
  const locale = de ? 'de-DE' : 'uk-UA';
  const $ = (s, root = document) => root.querySelector(s);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };

  // Постійний розклад Літургій: 0 = неділя, 6 = субота. Зміните час тут і в тексті index.html та de/index.html.
  const LITURGIES = [{ day: 6, time: '09:00' }, { day: 0, time: '12:00' }];

  // Дата й час в Аугсбурзі, незалежно від країни відвідувача
  const berlin = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map(p => [p.type, p.value]));
  const today = `${berlin.year}-${berlin.month}-${berlin.day}`;
  const now = `${berlin.hour}:${berlin.minute}`;
  const asDate = iso => new Date(`${iso}T12:00:00Z`);
  const format = (iso, opts) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...opts }).format(asDate(iso));

  const nextDate = $('[data-next]');
  if (nextDate) {
    for (let i = 0; i < 8; i++) {
      const d = asDate(today);
      d.setUTCDate(d.getUTCDate() + i);
      const slot = LITURGIES.find(s => s.day === d.getUTCDay() && (i > 0 || s.time > now));
      if (!slot) continue;
      const iso = d.toISOString().slice(0, 10);
      const date = format(iso, { day: 'numeric', month: 'long' });
      const weekday = format(iso, { weekday: 'long' });
      const day = i === 0 ? t.today : i === 1 ? t.tomorrow : weekday[0].toUpperCase() + weekday.slice(1);
      nextDate.textContent = `${day}, ${date} ${t.at}\u00a0${slot.time}`;
      break;
    }
  }

  const burger = $('.burger');
  if (burger) {
    const menu = $('.menu');
    const toggle = open => {
      menu.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', open);
      burger.textContent = open ? t.close : t.menu;
    };
    burger.addEventListener('click', () => toggle(!menu.classList.contains('open')));
    menu.addEventListener('click', e => { if (e.target.closest('a')) toggle(false); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && menu.classList.contains('open')) { toggle(false); burger.focus(); }
    });
  }

  // Новини
  const photo = (item, large) => {
    const box = el('span', 'story-img');
    const img = el('img');
    img.alt = '';
    if (!item.image) {
      box.classList.add('none');
      img.src = '/img/logo-mark-white.webp';
    } else {
      img.src = large ? item.image.large : item.image.small;
      if (!large) img.loading = 'lazy';
    }
    box.append(img);
    return box;
  };
  const story = (item, cls, withText, large) => {
    const node = el('article', `story ${cls}`);
    const body = el('div');
    const time = el('time', '', format(item.date, { day: 'numeric', month: 'long', year: 'numeric' }));
    time.dateTime = item.date;
    const h = el('h3');
    const a = el('a', '', item.title);
    a.href = `/novyny/${item.slug}/`;
    if (de) a.lang = 'uk';
    h.append(a);
    body.append(time, h);
    if (withText && item.text) body.append(el('p', '', item.text));
    node.append(photo(item, large), body);
    return node;
  };

  const home = $('[data-news-home]');
  const archive = $('[data-archive]');
  if (home || archive) {
    fetch('/data/news.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(news => {
      if (home) showHome(news);
      if (archive) showArchive(news);
    }).catch(() => { const e = $('.empty'); if (e) e.hidden = false; });
  }

  function showHome(news) {
    const past = news.filter(n => n.date <= today);
    const soon = news.filter(n => n.date > today).reverse().slice(0, 4);
    if (past.length) {
      const side = el('div');
      past.slice(1, 5).forEach(n => side.append(story(n, 'story-side')));
      home.replaceChildren(story(past[0], 'story-main', true, true), side);
    } else $('.empty').hidden = false;
    const box = $('[data-soon]');
    if (box && soon.length) {
      soon.forEach(n => {
        const li = el('li');
        const time = el('time', '', format(n.date, { day: 'numeric', month: 'long' }));
        time.dateTime = n.date;
        const a = el('a', '', n.title);
        a.href = `/novyny/${n.slug}/`;
        li.append(time, a);
        $('ul', box).append(li);
      });
      box.hidden = false;
    }
  }

  function showArchive(news) {
    const search = $('#search'), year = $('#year'), more = $('.more'), status = $('[data-status]');
    [...new Set(news.map(n => n.date.slice(0, 4)))].forEach(y => year.add(new Option(y, y)));
    let limit = 12;
    const draw = () => {
      const q = search.value.trim().toLocaleLowerCase('uk');
      const found = news.filter(n => (!year.value || n.date.startsWith(year.value)) && (!q || `${n.title} ${n.text}`.toLocaleLowerCase('uk').includes(q)));
      archive.replaceChildren(...found.slice(0, limit).map(n => story(n, '', true)));
      more.hidden = found.length <= limit;
      status.textContent = found.length ? '' : 'Нічого не знайдено. Спробуйте інше слово або оберіть усі роки.';
    };
    const reset = () => { limit = 12; draw(); };
    search.addEventListener('input', reset);
    year.addEventListener('change', reset);
    more.addEventListener('click', () => {
      const from = limit;
      limit += 12;
      draw();
      $('a', archive.children[from])?.focus();
    });
    $('.archive-tools').hidden = false;
    draw();
  }

  // Перегляд фото
  let viewer, set = [], at = 0;
  const show = i => {
    at = (i + set.length) % set.length;
    const img = $('img', viewer);
    img.src = set[at].dataset.full;
    img.alt = $('img', set[at])?.alt || '';
    $('.count', viewer).textContent = `${at + 1} / ${set.length}`;
  };
  document.addEventListener('click', e => {
    const button = e.target.closest('[data-full]');
    if (!button) return;
    if (!viewer) {
      viewer = el('dialog', 'viewer');
      viewer.setAttribute('aria-label', t.photo);
      viewer.append(el('img'), el('span', 'count'), el('button', 'prev', t.prev), el('button', 'next-photo', t.next), el('button', 'close', t.close));
      document.body.append(viewer);
      $('.close', viewer).addEventListener('click', () => viewer.close());
      $('.prev', viewer).addEventListener('click', () => show(at - 1));
      $('.next-photo', viewer).addEventListener('click', () => show(at + 1));
      viewer.addEventListener('keydown', k => {
        if (k.key === 'ArrowLeft') show(at - 1);
        if (k.key === 'ArrowRight') show(at + 1);
      });
      let x = null;
      viewer.addEventListener('touchstart', s => { x = s.touches.length === 1 ? s.touches[0].clientX : null; }, { passive: true });
      viewer.addEventListener('touchend', s => {
        const dx = x === null ? 0 : s.changedTouches[0].clientX - x;
        if (Math.abs(dx) > 50) show(at + (dx < 0 ? 1 : -1));
      });
      viewer.addEventListener('close', () => set[at]?.focus());
    }
    const scope = button.closest('.article, .group');
    set = [...(scope || document).querySelectorAll('[data-full]')];
    ['.prev', '.next-photo', '.count'].forEach(s => { $(s, viewer).hidden = set.length < 2; });
    show(set.indexOf(button));
    viewer.showModal();
  });

  $('[data-share]')?.addEventListener('click', async e => {
    const url = $('link[rel=canonical]').href;
    try {
      if (navigator.share) await navigator.share({ title: $('h1').textContent, url });
      else { await navigator.clipboard.writeText(url); e.target.textContent = 'Посилання скопійовано'; }
    } catch (err) {
      if (err.name !== 'AbortError') window.prompt('Скопіюйте посилання:', url);
    }
  });
})();
