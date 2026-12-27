/*
 * Battlegroundle page: mode buttons, the four guess-the-card games, the mystery card, clues, results,
 * stats and the countdown. index.html loads this file last. The pictures in img/ are
 * Hearthstone's own art, cut to size. Uses MINIONS, HEROES and SCHEDULE (data.js), Game (game.js) and createDelve
 * (delve.js), which draws the fifth game.
 *
 * localStorage keys (all prefixed "bgDle."): day.<mode> (today's guesses) and stats.<mode> (played,
 * wins, streaks, guess counts), where <mode> is minion, ability, art, hero or delve.
 */
{
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const art = (c, size = 256) => `https://art.hearthstonejson.com/v1/${size}x/${c.id}.jpg`;
  const card = (m, size) => `https://art.hearthstonejson.com/v1/bgs/latest/enUS/${size}x/${m.id}.png`;
  const byId = Object.fromEntries(MINIONS.concat(HEROES).map(c => [c.id, c]));
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : w === 'guess' ? 'es' : 's'}`;

  const INFO = {
    minion: { name: 'Minion', sub: 'Tribe, stats', title: 'Which minion is on the board?' },
    ability: { name: 'Ability', sub: 'Card text', title: 'Whose ability is this?' },
    art: { name: 'Art', sub: 'Zoomed in', title: 'Whose art is this?' },
    hero: { name: 'Hero', sub: 'Hero power', title: 'Whose hero power is this?' },
    delve: { name: 'Delve', sub: 'Timed quiz' },
  };
  const ALL = Game.MODES.concat('delve');
  // Tribes with their own card frame in img/. Anything else keeps the neutral one.
  const FRAMES = ['Aberration', 'Beast', 'Demon', 'Dragon', 'Elemental', 'Mech', 'Murloc', 'Pirate', 'Quilboar', 'Undead'];
  const GIVE_UP_AFTER = 8;
  const REVEAL_MS = 2900;                  // six tiles in turn; matches the delays in style.css
  const ZOOM = [6, 4.8, 3.9, 3.2, 2.6, 2.1, 1.75, 1.45, 1.2];
  const tribes = m => m.tribes.join(' / ') || 'None';
  const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  // Card text as HTML, with keywords in bold like on the real cards.
  const KEYWORDS = [...new Set(MINIONS.flatMap(m => m.keywords))].sort((a, b) => b.length - a.length);
  const rules = t => esc(t).replace(new RegExp(`\\b(${KEYWORDS.join('|')})\\b`, 'g'), '<b>$1</b>');
  // Clues that open after a number of wrong guesses: [guesses, label, HTML].
  const CLUES = {
    minion: [[5, 'Ability', m => rules(Game.hideName(m))], [8, 'First letter', m => esc(m.name[0])]],
    ability: [[2, 'Tier', m => m.tier], [4, 'Tribe', m => esc(tribes(m))], [6, 'Stats', m => `${m.attack}/${m.health}`]],
    art: [[3, 'Tribe', m => esc(tribes(m))], [6, 'Tier', m => m.tier]],
    hero: [[2, 'Power name', h => esc(Game.hideHero(h, h.power))], [4, 'Buddy', h => esc(h.buddy ? Game.hideHero(h, h.buddy) : 'None')],
      [6, 'Portrait', () => 'blurred, in the arch']],
  };

  // ---- Saved progress (the game still runs if storage is blocked) ----
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem('bgDle.' + k)) || d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem('bgDle.' + k, JSON.stringify(v)); } catch {} };
  const stats = md => load('stats.' + md, Game.newStats());

  let day = Game.dayNumber(new Date());
  let mode = 'minion', practice = false, matches = [], active = -1, fresh = false;
  let revealing = 0;                       // timer id while a winning row is still turning over
  const rounds = {};
  const pool = () => mode === 'delve' ? delve.pool() : mode === 'hero' ? HEROES : MINIONS;
  const blank = c => ({ answer: c.id, guesses: [], clues: [], done: null });

  function dailyRound(md) {
    const list = md === 'hero' ? HEROES : MINIONS;
    const answer = byId[Game.dailyId(SCHEDULE, md, day)] || list[day % list.length], s = load('day.' + md, null);
    // Start clean if the saved round is from another day or its cards have left the pool.
    return s && s.day === day && s.answer === answer.id && s.guesses.every(id => byId[id]) ? s : { day, ...blank(answer) };
  }
  const daily = md => rounds[md + false] = rounds[md + false] || dailyRound(md);
  function round() {
    if (!practice) return daily(mode);
    const list = pool();
    return rounds[mode + true] = rounds[mode + true] || blank(list[Math.floor(Math.random() * list.length)]);
  }
  /** 'won', 'lost' or null for a mode's daily puzzle. */
  const outcome = md => md === 'delve' ? delve.dailyDone() && 'won' : daily(md).done;
  const nextMode = () => ALL.find(m => m !== mode && !outcome(m));

  function finish(r, won) {
    r.done = won ? 'won' : 'lost';
    if (!practice) save('stats.' + mode, Game.recordResult(stats(mode), r.day, won, r.guesses.length));
  }

  function submit(c) {
    if (mode === 'delve') { $('#guess').value = ''; closeOptions(); return delve.answer(c); }
    const r = round();
    if (r.done || r.guesses.includes(c.id)) return;
    r.guesses.push(c.id);
    if (c.id === r.answer) finish(r, true);
    if (!practice) save('day.' + mode, r);
    $('#guess').value = '';
    closeOptions();
    // On a win, hold the result back until the last tile has shown.
    if (r.done && mode === 'minion')
      revealing = setTimeout(() => { revealing = 0; render(); burst(); reveal(100); }, REVEAL_MS);
    fresh = true;
    render();
    fresh = false;
    if (!r.done) $('#guess').focus(); else if (!revealing) { burst(); reveal(300); }
  }
  const glide = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const reveal = ms => setTimeout(() => $('.stage').scrollIntoView({ block: 'nearest', behavior: glide() }), ms);

  /** Coins fly out from behind a solved card. style.css hides them under reduced motion. */
  function burst() {
    const coins = Array.from({ length: 26 }, () => {
      const i = document.createElement('i'), a = Math.random() * 2 * Math.PI, d = 90 + Math.random() * 130;
      i.className = 'spark';
      i.style.cssText = `--dx:${Math.round(Math.cos(a) * d)}px;--dy:${Math.round(Math.sin(a) * d - 60)}px;--d:${Math.random() * .18}s`;
      return i;
    });
    $('#piece').append(...coins);
    setTimeout(() => coins.forEach(i => i.remove()), 1900);
  }
  // The card leans towards the mouse.
  $('#piece').addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const b = $('#piece').getBoundingClientRect();
    $('#piece').style.setProperty('--tx', (e.clientX - b.left) / b.width * 2 - 1);
    $('#piece').style.setProperty('--ty', (e.clientY - b.top) / b.height * 2 - 1);
  });
  $('#piece').addEventListener('pointerleave', () => { $('#piece').style.setProperty('--tx', 0); $('#piece').style.setProperty('--ty', 0); });

  // ---- Drawing ----
  const arrow = d => d ? `<svg viewBox="0 0 20 13" aria-hidden="true"><path fill="currentColor" d="${d === 'up' ? 'M10 0l10 13H0z' : 'M10 13L0 0h20z'}"/></svg>` : '';
  const WORDS = { hit: 'correct', near: 'partly correct', miss: 'wrong' };

  function boardRow(g, a, isNew) {
    const c = Game.compare(g, a);
    const cell = (label, v, text, i, num) => `<div class="cell ${v.state} ${num ? 'num' : ''}" style="--i:${i}" role="img" aria-label="${label} ${esc(text)}, ${WORDS[v.state]}${v.arrow ? ', answer is ' + (v.arrow === 'up' ? 'higher' : 'lower') : ''}"><small>${label}</small>${v.arrow === 'up' ? arrow('up') : ''}${esc(text)}${v.arrow === 'down' ? arrow('down') : ''}</div>`;
    return `<div class="row ${isNew ? 'fresh' : ''}"><div class="cell who"><span class="chip"><img src="${art(g)}" alt=""></span>${esc(g.name)}</div>` +
      cell('Tribe', c.tribe, tribes(g), 1) + cell('Tier', c.tier, g.tier, 2, 1) + cell('Attack', c.attack, g.attack, 3, 1) +
      cell('Health', c.health, g.health, 4, 1) + cell('Keywords', c.keywords, g.keywords.join(', ') || 'None', 5) +
      cell('Duos only?', c.pool, g.duos ? 'Yes' : 'No', 6) + '</div>';
  }

  /**
   * The mystery card: a blank Battlegrounds card. `known` holds what the player has found so far:
   * any of tier, attack, health and tribe, each as { value, i }, where i is the tile that has just
   * revealed it (0 if older). A found tribe swaps in that tribe's frame.
   */
  function mystery(known, { text = '', letter = '?', label } = {}) {
    const on = k => { const v = known[k]; return `${k} ${v ? 'on' : ''} ${v && v.i ? 'new' : ''}" style="--i:${v ? v.i : 0}`; };
    const value = k => `<b>${known[k] ? esc(known[k].value) : '?'}</b>`;
    const { tier, tribe } = known, frame = tribe && FRAMES.includes(tribe.value);
    const long = text.replace(/<[^>]*>/g, '').length, fit = long > 90 ? .05 : long > 60 ? .055 : .06;   // type size, so the text stays on the card
    return `<div class="mcard" ${label ? `role="img" aria-label="${esc(label)}"` : ''}>
      <img class="base" src="img/card-none.webp" alt="" width="458" height="644">
      ${frame ? `<img class="base frame ${on('tribe')}" src="img/card-${tribe.value.toLowerCase()}.webp" alt="">` : ''}
      <div aria-hidden="true"><img class="q" src="img/query.webp" alt=""><b class="letter">${letter}</b></div>
      ${text ? `<p class="text" style="--fit:${fit}"><span>${text}</span></p>` : ''}
      <div aria-hidden="true"><span class="gem ${on('tier')};--t:${tier ? tier.value - 1 : 0}">${tier ? '<i></i>' : value('tier')}</span>
        <span class="gem ${on('attack')}"><img src="img/attack.webp" alt="">${value('attack')}</span>
        <span class="gem ${on('health')}"><img src="img/health.webp" alt="">${value('health')}</span>
        <span class="gem ${on('tribe')}">${value('tribe')}</span></div>
    </div>`;
  }

  /** A hero's portrait in the Battlegrounds arch. Without `h` the portrait stays hidden. */
  const arch = (h, clear) => `<div class="arch" ${clear ? '' : 'aria-hidden="true"'}>${h ? `<span class="${clear ? 'clear' : ''}"><img src="${art(h, 512)}" alt="${clear ? esc(h.name) : ''}"></span>` : ''}<img class="base" src="img/arch.webp" alt="">${h ? '' : '<img class="q" src="img/query.webp" alt="">'}</div>`;

  /** What the guesses so far have pinned down about the hidden minion. */
  function found(r, a) {
    const known = {}, last = r.guesses.length - 1;
    r.guesses.forEach((id, n) => {
      const g = byId[id], c = Game.compare(g, a);
      [['tribe', 1, tribes(g)], ['tier', 2, g.tier], ['attack', 3, g.attack], ['health', 4, g.health]].forEach(([k, i, value]) => {
        if (c[k].state === 'hit' && !known[k]) known[k] = { value, i: fresh && n === last ? i : 0 };
      });
    });
    return known;
  }

  /** Left side of the board: the mystery card, the zoomed art, or the answer once it is out. */
  function drawPiece(r, a, misses) {
    const box = $('#piece'), key = [mode, practice, a.id, r.done].join();
    box.hidden = false;
    box.className = r.done ? 'shown ' + r.done : mode === 'minion' ? 'small' : '';   // small: only on phones
    if (r.done) {
      if (box.dataset.key !== key) box.innerHTML = mode === 'hero' ? `<div class="hcard">${arch(a, true)}</div>`
        : `<div class="mcard"><img class="card" src="${card(a, 512)}" alt="${esc(a.name)} card"></div>`;
      const img = box.querySelector('.card');
      if (img) img.onerror = () => { img.onerror = null; img.src = art(a); };
    } else if (mode === 'art') {
      const n = Game.rng([...a.id].reduce((h, c) => h * 31 + c.charCodeAt(0) | 0, 7));
      const x = 25 + n() * 50, y = 20 + n() * 45, z = ZOOM[Math.min(misses, ZOOM.length - 1)];
      // Keep the same image element between guesses so the zoom-out animates.
      if (box.dataset.key === key) box.querySelector('img').style.scale = z;
      else box.innerHTML = `<div class="crop"><div><img src="${art(a, 512)}" alt="Zoomed-in card art" style="transform-origin:${x}% ${y}%;scale:${z}"></div></div>`;
    } else if (mode === 'minion') {
      const known = found(r, a), list = Object.entries(known).map(([k, v]) => `${k} ${v.value}`);
      box.innerHTML = mystery(known, {
        text: r.clues.includes(0) ? CLUES.minion[0][2](a) : '', letter: r.clues.includes(1) ? CLUES.minion[1][2](a) + '…' : '?',
        label: `Mystery minion. ${list.length ? 'Found so far: ' + list.join(', ') : 'Nothing found yet'}.`,
      });
    } else if (mode === 'ability') {
      const open = {}, put = (k, value) => { open[k] = { value, i: 0 }; };
      if (r.clues.includes(0)) put('tier', a.tier);
      if (r.clues.includes(1)) put('tribe', tribes(a));
      if (r.clues.includes(2)) { put('attack', a.attack); put('health', a.health); }
      box.innerHTML = mystery(open, { text: rules(Game.hideName(a)) });
    } else {
      box.innerHTML = `<div class="hcard">${arch(r.clues.includes(2) && a)}
        ${a.cost ? `<span class="cost" aria-hidden="true"><img src="img/coin.webp" alt=""><b>${a.cost}</b></span>` : ''}
        <p class="text">${rules(Game.hideHero(a, a.text))}${a.cost ? `<small>Costs ${a.cost} Gold</small>` : ''}</p></div>`;
    }
    box.dataset.key = key;
  }

  function drawTop() {
    $('.modes').innerHTML = ALL.map(m => {
      const d = !practice && !(revealing && m === mode) && outcome(m);
      return `<button type="button" id="mode-${m}" data-mode="${m}" aria-pressed="${m === mode}"><span class="medal" style="--m:${ALL.indexOf(m)}">${d ? `<span class="badge ${d}">${icon(d === 'won' ? 'check' : 'cross')}</span>` : ''}</span><span>${INFO[m].name}<small>${d === 'won' ? (m === 'delve' ? 'Done today' : 'Solved today') : d ? 'Missed today' : INFO[m].sub}</small></span></button>`;
    }).join('');
    $('#daily').setAttribute('aria-pressed', !practice);
    $('#practice').setAttribute('aria-pressed', practice);
    const streak = revealing ? 0 : Game.liveStreak(stats(mode), day);
    $('#label').textContent = practice ? 'Endless random puzzles. Doesn’t affect your streak.' : `Puzzle #${day}` + (streak ? ` · ${streak}-day streak` : '');
    $('#play').classList.toggle('delve', mode === 'delve');
    $('#shaft').hidden = mode !== 'delve';
  }

  function render() {
    drawTop();
    if (mode === 'delve') return delve.render();
    const real = round(), r = revealing ? { ...real, done: null } : real, a = byId[r.answer];
    const misses = r.guesses.filter(id => id !== a.id).length;

    // Board: the card on the left; the question, or the answer once it is out, on the right
    drawPiece(r, a, misses);
    const clues = CLUES[mode].map(([at, label, get], i) =>
      misses < at ? `<span class="clue">${label} clue in ${plural(at - misses, 'guess')}</span>`
      : r.clues.includes(i) ? `<span class="clue open"><b>${label}:</b> ${get(a)}</span>`
      : `<button type="button" class="clue" data-clue="${i}">Show ${label.toLowerCase()} clue</button>`).join('');
    $('#puzzle').innerHTML = r.done
      ? `${r.done === 'won' ? `<img class="crown" src="img/crown.webp" alt=""><p class="ribbon">Solved in ${plural(r.guesses.length, 'guess')}</p>` : '<p class="count">Not this time. The answer was</p>'}<h2>${esc(a.name)}</h2>`
      : `<h2>${INFO[mode].title}</h2><div class="clues">${clues}</div>`;

    showForm(!r.done, mode === 'hero' ? 'Type a hero’s name' : 'Type a minion’s name');
    $('#guess').disabled = $('#form > button').disabled = !!revealing;
    $('#note').textContent = '';
    $('#giveup').hidden = r.done || revealing || !(practice || misses >= GIVE_UP_AFTER);

    const box = $('#result');
    box.hidden = !r.done;
    if (r.done) {
      box.className = '';
      box.innerHTML = (mode === 'hero' ? `<p><b>${esc(a.power)}</b><br>${rules(a.text)}</p>` : '') + actions('New puzzle');
      tick();
    }

    // Guesses, newest first
    const list = r.guesses.map(id => byId[id]).reverse();
    $('#guesses').innerHTML = !list.length ? '' : mode === 'minion'
      ? '<div class="row head" aria-hidden="true"><span>Minion</span><span>Tribe</span><span>Tier</span><span>Attack</span><span>Health</span><span>Keywords</span><span>Duos only?</span></div>' +
        list.map((g, i) => boardRow(g, a, fresh && !i)).join('') +
        '<p class="key"><span><i class="hit"></i>Correct</span><span><i class="near"></i>Partly correct</span><span><i class="miss"></i>Wrong</span><span>Arrows point to the answer: up is higher, down is lower</span></p>'
      : `<div class="list">${list.map(g => `<div class="pick ${g === a ? 'hit' : 'miss'}"><span class="chip"><img src="${art(g)}" alt=""></span>${esc(g.name)}<span class="end">${icon(g === a ? 'check' : 'cross')}${g === a ? 'Correct' : 'Wrong'}</span></div>`).join('')}</div>`;
  }

  function showForm(on, placeholder) {
    $('#form').hidden = !on;
    $('#guess').placeholder = placeholder;
    $('#guess').disabled = $('#form > button').disabled = false;
  }

  /** Countdown and buttons under a finished puzzle. Shared with Delve. */
  function actions(again) {
    if (practice) return `<div class="actions"><button type="button" class="main" data-act="again">${again}</button></div>`;
    const left = nextMode(), allDone = ALL.every(outcome);
    return '<p>Next puzzles in <span id="next"></span></p><div class="actions">' +
      (left ? `<button type="button" class="main" data-act="mode" data-mode="${left}">Play ${INFO[left].name}</button>`
        : '<button type="button" class="main" data-act="shareAll">Copy today’s results</button>') +
      '<button type="button" data-act="share">Copy this result</button>' +
      (allDone ? '<button type="button" data-act="practice">Practice</button>' : '') + '</div>';
  }

  // ---- Name search ----
  function closeOptions() { matches = []; active = -1; drawOptions(); }
  function drawOptions() {
    const ul = $('#options'), input = $('#guess');
    ul.hidden = !matches.length;
    input.setAttribute('aria-expanded', !!matches.length);
    // Thumbnails would give the Art puzzle away, and Delve is about remembering.
    const plain = mode === 'art' || mode === 'delve';
    ul.innerHTML = matches.map((m, i) => `<li role="option" id="opt-${i}" data-id="${m.id}" aria-selected="${i === active}">${plain ? '' : `<span class="chip"><img src="${art(m)}" alt="" loading="lazy"></span>`}${esc(m.name)}</li>`).join('');
    if (active >= 0) { input.setAttribute('aria-activedescendant', 'opt-' + active); ul.children[active].scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  }
  const used = () => mode === 'delve' ? [] : round().guesses;
  $('#guess').addEventListener('input', e => {
    const q = e.target.value.trim(), min = mode === 'delve' ? 3 : 1;
    $('#note').textContent = '';
    matches = q.length < min ? [] : Game.search(pool(), q, used());
    if (mode === 'delve') matches = matches.slice(0, 6);
    active = matches.length ? 0 : -1;
    drawOptions();
    if (q.length >= min && !matches.length) $('#note').textContent = `No ${pool() === HEROES ? 'hero' : 'minion'} left in the current pool matches that.`;
  });
  $('#guess').addEventListener('keydown', e => {
    if (e.key === 'Escape') closeOptions();
    if (!matches.length || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    e.preventDefault();
    active = (active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
    drawOptions();
  });
  $('#options').addEventListener('pointerdown', e => e.preventDefault());
  $('#options').addEventListener('click', e => { const li = e.target.closest('li'); if (li) submit(byId[li.dataset.id]); });
  $('#guess').addEventListener('blur', closeOptions);
  $('#form').addEventListener('submit', e => {
    e.preventDefault();
    const q = $('#guess').value.trim().toLowerCase();
    const m = matches[active] || pool().find(c => c.name.toLowerCase() === q);
    if (m) submit(m); else $('#note').textContent = 'Type a name, then pick it from the list.';
  });

  // ---- Buttons ----
  function go(m, p) {
    clearTimeout(revealing); revealing = 0;
    mode = m; practice = p;
    $('#guess').value = '';
    closeOptions();
    render();
  }
  $('.modes').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { go(b.dataset.mode, practice); $('#mode-' + mode).focus(); } });
  $('#daily').onclick = () => go(mode, false);
  $('#practice').onclick = () => go(mode, true);
  $('#puzzle').addEventListener('click', e => {
    const b = e.target.closest('[data-clue]'); if (!b) return;
    const r = round(); r.clues.push(+b.dataset.clue);
    if (!practice) save('day.' + mode, r);
    render();
  });
  $('#giveup').onclick = () => { const r = round(); finish(r, false); if (!practice) save('day.' + mode, r); render(); reveal(100); };
  $('#result').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'next') delve.next();
    if (act === 'again') { if (mode === 'delve') delve.restart(); else { delete rounds[mode + true]; render(); $('#guess').focus(); } }
    if (act === 'practice') go(mode, true);
    if (act === 'mode') { go(b.dataset.mode, false); scrollTo({ top: 0, behavior: glide() }); }
    if (act === 'share' || act === 'shareAll') {
      const text = act === 'share' ? shareText() : shareAll();
      try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; }
      catch { openDialog(`<h2>Your result</h2><pre>${esc(text)}</pre>`); }
    }
  });
  const link = () => location.protocol.startsWith('http') && !/^(localhost|127\.)/.test(location.hostname) ? '\n' + location.origin + location.pathname : '';
  function shareText() {
    if (mode === 'delve') return delve.shareText() + link();
    const r = round(), a = byId[r.answer], sq = { hit: '🟩', near: '🟨', miss: '🟥' };
    const lines = mode === 'minion'
      ? r.guesses.slice(-8).map(id => Object.values(Game.compare(byId[id], a)).map(v => sq[v.state]).join(''))
      : [r.guesses.map(id => id === a.id ? '🟩' : '🟥').join('')];
    return [`Battlegroundle #${day} ${INFO[mode].name}: ${r.done === 'won' ? r.guesses.length : 'X'}`, ...lines].join('\n') + link();
  }
  const shareAll = () => `Battlegroundle #${day}\n` + Game.MODES.map(m => `${INFO[m].name} ${daily(m).done === 'won' ? daily(m).guesses.length : 'X'}`).join(' · ') +
    '\nDelve ' + delve.shareText().split('\n').slice(1).join(' ') + link();

  function openDialog(html) { $('#dialog-body').innerHTML = html; $('#dialog').showModal(); $('#dialog').scrollTop = 0; }
  $('#help').onclick = () => openDialog(`<h2>How to play</h2>
    <p>Five games about the current Battlegrounds pool. New puzzles arrive at midnight your time. In the first four, guess as often as you like.</p>
    <h3>Minion</h3><p>Each guess is compared with the answer. Green is right, striped gold is partly right (one shared tribe or keyword), red is wrong. An up arrow means the answer’s number is higher. “Duos only?” says whether the minion appears just in Duos games. The blank card fills in as you find its tier, stats and tribe.</p>
    <p>Keywords are any mentioned in the card’s text, including ones it gives to other minions.</p>
    <h3>Ability and Hero</h3><p>Name the minion from its card text, or the hero from their hero power. Names are blacked out.</p>
    <h3>Art</h3><p>Name the minion from a close-up. Every wrong guess zooms out.</p>
    <h3>Delve</h3><p>Seven questions such as “Name a Beast”. You have ${delve.SECONDS} seconds for each, and your first right answer counts. The less often people play your card, the deeper you dig: ${Game.BANDS.map(b => `${b.name} ${b.depth} ft`).join(', ')}.</p>
    <p>Play counts come from recorded solo games. Duos-only cards count as average for their tier.</p>
    <p>Extra clues open as you miss. After ${GIVE_UP_AFTER} misses you can give up, which ends that game’s streak.</p>`);

  const figure = (n, l) => `<div><b>${n}</b>${l}</div>`;
  $('#stats').onclick = () => openDialog('<h2>Your daily stats</h2>' + Game.MODES.map(m => {
    const s = stats(m), b = Array(8).fill(0);
    Object.entries(s.dist || {}).forEach(([n, c]) => { b[Math.min(n, 8) - 1] += c; });
    const top = Math.max(...b);
    return `<h3>${INFO[m].name}</h3><div class="figures">${figure(s.played, 'played')}${figure(s.played ? Math.round(100 * s.wins / s.played) + '%' : '–', 'solved')}${figure(Game.liveStreak(s, day), 'streak')}${figure(s.best, 'best streak')}${figure(s.wins ? (s.total / s.wins).toFixed(1) : '–', 'average guesses')}</div>` +
      (top ? `<div class="bars" role="img" aria-label="Wins by number of guesses: ${b.map((c, i) => `${i + 1}${i === 7 ? ' or more' : ''}: ${c}`).join(', ')}">${b.map((c, i) => `<span><em style="height:${Math.round(c / top * 58)}px"></em>${i + 1}${i === 7 ? '+' : ''}</span>`).join('')}</div>` : '');
  }).join('') + (() => {
    const s = stats('delve');
    return `<h3>Delve</h3><div class="figures">${figure(s.played, 'played')}${figure(s.played ? Math.round(s.total / s.played).toLocaleString() : '–', 'average feet')}${figure((s.deepest || 0).toLocaleString(), 'deepest feet')}${figure(Game.liveStreak(s, day), 'streak')}${figure(s.best, 'best streak')}</div>`;
  })());

  // ---- Countdown and midnight rollover ----
  function tick() {
    const now = new Date(), today = Game.dayNumber(now);
    if (today !== day && !delve.busy()) {
      day = today;
      Game.MODES.forEach(m => delete rounds[m + false]);
      if (!practice) $('#guess').value = '', closeOptions();
      return render();
    }
    const el = $('#next'); if (!el) return;
    const s = Math.max(0, Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now) / 1000));
    el.textContent = [s / 3600, s / 60 % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':');
  }

  const delve = createDelve({
    $, esc, art, byId, load, save, stats, plural, actions, showForm, render, tick, closeOptions,
    day: () => day, practice: () => practice, visible: () => mode === 'delve',
  });
  render();
  setInterval(tick, 1000);
}
