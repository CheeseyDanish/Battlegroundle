/*
 * Delve, Battlegroundle's timed game: seven questions, one answer each, and less-played cards dig
 * deeper. Questions and scoring live in game.js; this file runs the clock and draws the mine.
 * Loaded by index.html after game.js and before app.js, which calls createDelve(ui) with its
 * helpers. Today's dig is saved under localStorage "bgDle.day.delve", results under "bgDle.stats.delve".
 */
function createDelve(ui) {
  const SECONDS = 25, FLOOR = Game.QUESTIONS * 1000;
  const { $, esc, art, byId } = ui;
  const runs = {};                          // daily and practice digs are kept apart
  const feet = n => n.toLocaleString() + ' ft';

  // A dig: questions (keys), results (one per finished question), deadline (while the clock runs).
  const newRun = seed => ({ day: ui.day(), questions: Game.pickQuestions(seed, MINIONS, HEROES), results: [], deadline: 0, closed: false });
  function dailyRun() {
    if (runs.daily && runs.daily.day === ui.day()) return runs.daily;
    const s = ui.load('day.delve', null);
    const ok = s && s.day === ui.day() && s.questions.every(Game.promptByKey) && s.results.every(r => (!r.id || byId[r.id]) && byId[r.best]);
    return runs.daily = ok ? s : newRun(ui.day() * 7919);
  }
  const run = () => ui.practice() ? runs.practice = runs.practice || newRun(Math.floor(Math.random() * 1e9)) : dailyRun();
  const store = r => { if (r === runs.daily) ui.save('day.delve', r); };
  const depth = r => r.results.reduce((d, x) => d + x.depth, 0);
  const finished = r => r.results.length >= r.questions.length;
  const question = r => Game.promptByKey(r.questions[r.results.length]);

  function start() {
    const r = run();
    r.deadline = Date.now() + SECONDS * 1000;
    store(r);
    ui.render();
    $('#guess').focus();
  }

  function settle(r, result) {
    r.results.push(result);
    r.deadline = 0;
    if (finished(r) && r === runs.daily) {
      const s = Game.recordResult(ui.stats('delve'), r.day, true, depth(r));
      s.deepest = Math.max(s.deepest || 0, depth(r));
      delete s.dist;
      ui.save('stats.delve', s);
    }
    store(r);
  }

  /** Called with a card the player named. Only a right answer ends the question. */
  function answer(c) {
    const r = run();
    if (!r.deadline || checkClock()) return;
    const say = t => { $('#note').textContent = t; $('#guess').focus(); };
    if (r.results.some(x => x.id === c.id)) return say(`You’ve already used ${c.name}.`);
    const result = Game.dig(question(r), c.id, MINIONS, HEROES);
    if (!result) return say(`${c.name} doesn’t fit. Keep going!`);
    settle(r, result);
    ui.render();
    focusNext();
  }
  const focusNext = () => { const b = $('#result .main'); if (b) b.focus({ preventScroll: true }); };

  /** Ends any question whose time is up, in either dig. Returns true if the one on screen ended. */
  function checkClock() {
    let hit = false;
    for (const r of [runs.daily, runs.practice]) {
      if (!r || !r.deadline || Date.now() < r.deadline) continue;
      const list = Game.answersTo(question(r), MINIONS, HEROES);
      settle(r, { id: null, band: -1, depth: 0, rank: 0, of: list.length, best: list[list.length - 1].id });
      if (ui.visible() && r === run()) hit = true;
    }
    if (hit) { $('#guess').value = ''; ui.closeOptions(); ui.render(); focusNext(); }
    return hit;
  }
  setInterval(() => {
    if (checkClock() || !ui.visible()) return;
    const r = run(), el = $('#clock');
    if (el && r.deadline) drawClock(el, r);
  }, 200);
  function drawClock(el, r) {
    const left = Math.max(0, r.deadline - Date.now()) / 1000;
    el.style.setProperty('--left', left / SECONDS);
    el.classList.toggle('low', left < 6);
    const b = el.querySelector('b'), t = String(Math.ceil(left));
    if (b.textContent !== t) b.textContent = t;
  }

  // ---- Drawing ----
  function drawShaft(r) {
    const d = depth(r);
    if (!$('#shaft .miner')) $('#shaft').innerHTML = '<div class="dark"></div><div class="rope"></div><img class="miner" src="img/miner.webp" alt=""><p></p>';
    $('#shaft').style.setProperty('--at', d / FLOOR);
    $('#shaft p').textContent = feet(d);
  }

  const bandName = x => x.id ? Game.BANDS[x.band].name : 'Nothing found';
  const bandClass = x => x.id ? Game.BANDS[x.band].name.toLowerCase() : 'none';
  const row = (x, extra) => `<div class="find ${bandClass(x)}">${x.id ? `<span class="chip"><img src="${art(byId[x.id])}" alt=""></span>` : ''}<div>${extra ? `<small>${esc(extra)}</small>` : ''}<b>${x.id ? esc(byId[x.id].name) : 'Out of time'}</b></div><span class="end">${bandName(x)}<br>${feet(x.depth)}</span></div>`;
  const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

  function render() {
    const r = run(), n = r.results.length, last = r.results[n - 1];
    const asking = r.deadline > 0, over = finished(r) && r.closed, p = $('#puzzle'), box = $('#result');
    drawShaft(r);
    $('#piece').hidden = true;
    $('#piece').dataset.key = '';
    $('#guesses').innerHTML = '';
    $('#note').textContent = '';
    $('#giveup').hidden = true;
    box.className = 'dig';
    ui.showForm(asking, asking && question(r).on === 'hero' ? 'Hero’s name' : 'Minion’s name');
    box.hidden = asking;

    if (asking) {
      p.innerHTML = `<p class="count">Question ${n + 1} of ${r.questions.length}</p><h2>${esc(question(r).text)}</h2>
        <div id="clock" class="clock" role="timer" aria-live="off" aria-label="Seconds left"><span><i></i></span><b></b></div>`;
      return drawClock($('#clock'), r);
    }
    if (!n) {
      p.innerHTML = '<h2>How deep can you dig?</h2>';
      box.innerHTML = `<p>You get seven questions and ${SECONDS} seconds for each. Your first right answer counts, and the less often people play that card, the deeper it digs.</p>
        <p class="bands">${Game.BANDS.map(b => `<span class="${b.name.toLowerCase()}">${b.name}<br>${feet(b.depth)}</span>`).join('')}</p>
        <div class="actions"><button type="button" class="main" data-act="next">Start digging</button></div>`;
    } else if (!over) {
      const best = byId[last.best];
      p.innerHTML = `<p class="count">Question ${n} of ${r.questions.length}</p><h2>${esc(Game.promptByKey(r.questions[n - 1]).text)}</h2>`;
      box.innerHTML = row(last) +
        `<p>${last.id === last.best ? `The least played of all ${last.of} right answers. You couldn’t have dug deeper.`
          : (last.id ? `${ordinal(last.rank)} most played of ${last.of} right answers. ` : `There were ${last.of} right answers. `) + `The deepest was ${esc(best.name)}.`}</p>
        <div class="actions"><button type="button" class="main" data-act="next">${finished(r) ? 'See how deep you got' : 'Next question'}</button></div>`;
    } else {
      p.innerHTML = `<h2>You dug ${feet(depth(r))}</h2>`;
      box.innerHTML = r.results.map((x, i) => row(x, Game.promptByKey(r.questions[i]).text)).join('') + ui.actions('Dig again');
      ui.tick();
    }
  }

  return {
    SECONDS, answer, render,
    pool: () => { const r = run(); return r.deadline && question(r).on === 'hero' ? HEROES : MINIONS; },
    next: () => { const r = run(); if (!finished(r)) return start(); r.closed = true; store(r); ui.render(); },
    restart: () => { delete runs.practice; ui.render(); },
    dailyDone: () => finished(dailyRun()),
    busy: () => [runs.daily, runs.practice].some(r => r && r.deadline),
    shareText: () => { const r = run(); return `Battlegroundle #${r.day} Delve\n${feet(depth(r))}\n${r.results.map(x => x.id ? Game.BANDS[x.band].square : '⬛').join('')}`; },
  };
}
