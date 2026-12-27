/* Duos Prep: the page. Rules are in logic.js, data in data.js (window.BG_DATA). No build step.
   Saved in localStorage under "bgPrep.": lobby, offered, tab, warband, strip, keywords. */
(() => {
  'use strict';
  const D = window.BG_DATA, TRIBES = D.tribes, P = Prep;
  const $ = id => document.getElementById(id), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const cardPic = (id, size) => `https://art.hearthstonejson.com/v1/bgs/latest/enUS/${size}x/${id}.png`;
  const art = (id, size = 256) => `https://art.hearthstonejson.com/v1/${size}x/${id}.jpg`;
  const GUIDES = 'https://hsreplay.net/battlegrounds/comps/';
  // The minion whose portrait stands for each tribe
  const FACE = { Beast: 'BGS_018', Demon: 'BG26_523', Dragon: 'BG32_822', Elemental: 'BG28_707', Mech: 'BGS_071', Murloc: 'BG26_354', Pirate: 'BG33_823', Quilboar: 'BG35_431', Undead: 'BG34_692', Aberration: 'BG37_514' };
  const Store = {
    get(k) { try { return JSON.parse(localStorage.getItem('bgPrep.' + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('bgPrep.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };

  const { byId, idByName, all: CARDS } = P.buildCards(D.groups);
  const HERO = Object.fromEntries(D.heroes.filter(h => h.id).map(h => [h.id, h]));
  const COMPS = D.comps.map(c => {
    const ids = l => P.splitNames(l, idByName).map(n => idByName[n]).filter(Boolean);
    return { ...c, coreIds: ids(c.core), addonIds: ids(c.addons) };
  });
  const isMinion = id => !!byId[id] && byId[id].minion;

  /* ---------- state ---------- */
  const saved = Store.get('lobby') || {};
  let lobby = Object.fromEntries(TRIBES.map(t => [t, saved[t] || '']));
  let S = P.sets(lobby, TRIBES);
  let offered = (Store.get('offered') || []).filter(id => HERO[id]).slice(0, P.MAX_OFFERED);
  let warband = (Store.get('warband') || []).filter(isMinion).slice(0, P.WARBAND_SIZE);
  let sort = { key: 'lobby', dir: 1 }, openComps = new Set(), kwSel = [], kwMode = 'all', tier = '', view = 'heroes', undo = null, noteTimer = 0;
  const LOW_FIRST = ['lobby', 'avg', 'n'];

  /* ---------- lobby ---------- */
  function renderLobby() {
    $('tribes').innerHTML = TRIBES.map(t => {
      const s = lobby[t] || (S.full ? 'implied' : ''), out = s === 'out' || s === 'implied';
      return `<button type="button" class="tribe" data-t="${t}" data-s="${s}" aria-label="${t}: ${s === 'in' ? 'in this lobby' : out ? 'not in this lobby' : 'not marked'}">` +
        `<span class="chip"><img src="${art(FACE[t])}" alt=""></span>${s ? `<i>${icon(s === 'in' ? 'check' : 'cross')}</i>` : ''}<b>${t}</b></button>`;
    }).join('');
    lobbyNote();
  }
  function lobbyNote() {
    const left = P.LOBBY_SIZE - S.ins.length;
    $('lobby-note').textContent = !S.ins.length && !S.outs.length ? 'Tap a tribe once if it’s in your lobby, twice if it’s out.'
      : S.full ? `Your lobby: ${S.ins.join(', ')}` : `${S.ins.length ? `In: ${S.ins.join(', ')}. ` : ''}${left} more to find`;
    $('jump').textContent = `${S.ins.length} of ${P.LOBBY_SIZE} tribes`;
  }
  function flash(html, ms = 3500) {
    $('lobby-note').innerHTML = html;
    clearTimeout(noteTimer); noteTimer = setTimeout(() => { undo = null; lobbyNote(); }, ms);
  }
  function setLobby(next) {
    lobby = next; S = P.sets(lobby, TRIBES); Store.set('lobby', lobby);
    clearTimeout(noteTimer); renderLobby(); renderAll();
  }
  $('tribes').addEventListener('click', e => {
    const b = e.target.closest('.tribe'); if (!b) return;
    const next = P.tap(lobby, b.dataset.t, TRIBES);
    if (!next) { flash('A lobby has 5 tribes. Tap one of yours to take it out first.'); return; }
    setLobby(next);
    document.querySelector(`.tribe[data-t="${b.dataset.t}"]`).focus({ preventScroll: true });
  });
  $('new').addEventListener('click', () => {
    if (!S.ins.length && !S.outs.length && !offered.length && !warband.length) { flash('Nothing to clear yet.'); return; }
    const before = { lobby, offered, warband };
    offered = []; Store.set('offered', offered);
    setWarband([]);
    setLobby(Object.fromEntries(TRIBES.map(t => [t, ''])));
    flash('Cleared for a new game. <button type="button" class="text" id="undo">Undo</button>', 9000);
    undo = before;
  });
  $('lobby-note').addEventListener('click', e => {
    if (e.target.id !== 'undo' || !undo) return;
    const u = undo; undo = null;
    offered = u.offered; Store.set('offered', offered); setWarband(u.warband); setLobby(u.lobby); $('new').focus();
  });
  $('jump').addEventListener('click', () => { scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); });
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- heroes ---------- */
  $('hero-tribe').insertAdjacentHTML('beforeend', TRIBES.map(t => `<option>${t}</option>`).join(''));
  const picked = () => S.ins.length || S.outs.length;
  const full = h => ({ ...h, lobby: P.lobbyAvg(h, S, TRIBES), p1: h.p ? h.p[0] : null, top2: h.p ? h.p[0] + h.p[1] : null });
  const delta = h => {
    const d = h.lobby - h.avg;
    return picked() && Math.abs(d) >= .005 ? `<span class="${d < 0 ? 'up' : 'down'}">${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}<span class="sr"> ${d < 0 ? 'better' : 'worse'} than usual</span></span>` : '';
  };
  const bestTribes = h => (h.best || '').split(', ').filter(Boolean).map(t => `<span class="${S.ins.includes(t) ? 'isin' : S.outs.includes(t) ? 'isout' : ''}">${esc(t)}</span>`).join(', ');
  const tags = h => (h.insta === 'Yes' ? '<span class="tag gold">Insta pick</span>' : h.insta === 'Maybe' ? '<span class="tag">Maybe insta pick</span>' : '') +
    (h.carry === 'Yes' ? '<span class="tag gold">Carry</span>' : h.carry === 'Maybe' ? '<span class="tag">Maybe carry</span>' : '');
  const power = h => h.pw ? `<b>${esc(h.pw.n)}${h.pw.c ? ` (${h.pw.c} gold)` : ''}:</b> ${esc(h.pw.t)}` : '';
  const heroOpen = (h, inner) => `<button type="button" class="open" data-open="hero:${esc(h.id)}" data-peek="${art(h.id, 512)}" data-kind="hero" aria-label="Open ${esc(h.n)}">${inner}</button>`;
  const archOf = (h, size) => `<span class="arch"><span class="clear"><img src="${art(h.id, size)}" alt=""></span><img class="base" src="../img/arch.webp" alt=""></span>`;
  const offerBtn = h => {
    const on = offered.includes(h.id);
    return `<button type="button" class="offer stone" data-offer="${esc(h.id)}" aria-pressed="${on}" aria-label="${on ? 'Remove' : 'Compare'} ${esc(h.n)}">${on ? icon('check') + 'Added' : 'Compare'}</button>`;
  };

  function renderOffered() {
    const rows = offered.map(id => full(HERO[id])), best = P.bestPicks(rows);
    $('hero-tip').textContent = !offered.length ? 'Press Enter to add the top match, or tap Compare on any hero below. You can compare up to 4.'
      : offered.length === 1 ? 'Add another to see which does better here.'
      : best.length ? `Compared on average place${picked() ? ' with your lobby’s tribes' : ''}. Lower is better.` : 'There aren’t enough games on these to compare yet.';
    $('offered').innerHTML = rows.map(h => `<article class="pickcard${best.includes(h.id) ? ' best' : ''}">
        ${best.includes(h.id) ? `<p class="flag">${best.length > 1 ? 'Tied best' : 'Best pick'}</p>` : ''}
        <button type="button" class="x" data-offer="${esc(h.id)}" aria-label="Remove ${esc(h.n)}">${icon('cross')}</button>
        ${heroOpen(h, archOf(h, 256))}
        <h3>${esc(h.n)}</h3>
        <p class="big">${h.lobby == null ? `<small>${esc(h.status || 'No stats yet')}</small>` : `${h.lobby.toFixed(2)} ${delta(h)}<small>average place${picked() ? ' here' : ''}</small>`}</p>
        ${h.p ? `<p class="nums"><span><b>${h.top2.toFixed(0)}%</b> top 2</span><span><b>${h.p1.toFixed(0)}%</b> 1st</span></p>` : ''}
        ${tags(h) ? `<p>${tags(h)}</p>` : ''}
        <p class="pw">${power(h)}</p>
        ${h.best ? `<p class="soft">Best with ${bestTribes(h)}</p>` : ''}
      </article>`).join('');
  }
  const heroMatches = () => {
    const q = $('hero-q').value, carry = $('hero-carry').value, insta = $('hero-insta').value, tribe = $('hero-tribe').value;
    const rows = D.heroes.map(full).filter(h => P.fits(h.n, q) >= 0 && (!carry || h.carry === carry) && (!insta || h.insta === insta) && (!tribe || (h.best || '').split(', ').includes(tribe)));
    // While searching, names that start with the letters typed come first
    return rows.sort((a, b) => P.fits(a.n, q) - P.fits(b.n, q) || P.compare(a[sort.key], b[sort.key], sort.dir) || a.n.localeCompare(b.n));
  };
  const HEADS = [['', ''], ['', ''], ['n', 'Hero'], ['lobby', 'Lobby avg'], ['top2', 'Top 2'], ['p1', '1st'], ['', 'Best with'], ['', '']];
  function renderHeroes() {
    const rows = heroMatches(), q = $('hero-q').value.trim();
    $('hero-title').textContent = q ? `${rows.length} match${rows.length === 1 ? '' : 'es'}` : 'All heroes';
    $('hero-note').textContent = picked()
      ? 'Lobby average is a hero’s average Duos place with your tribes. The number beside it is the change from its usual average, and lower is better.'
      : 'Average Duos place, so lower is better. Mark your tribes above to rank heroes for your lobby.';
    $('hero-list').innerHTML = (rows.length ? `<li class="hero heads">${HEADS.map(([k, l]) => k ? `<button type="button" data-sort="${k}"${k === sort.key ? ` data-dir="${sort.dir}"` : ''}>${l}</button>` : `<span>${l}</span>`).join('')}</li>` : '') + rows.map((h, i) => `<li class="hero${offered.includes(h.id) ? ' on' : ''}">
        <span class="rank">${h.avg == null ? '' : i + 1}</span>
        ${h.id ? heroOpen(h, `<span class="chip"><img loading="lazy" src="${art(h.id)}" alt=""></span>`) : '<span></span>'}
        <div class="hname"><b>${esc(h.n)}</b> ${tags(h)}<span class="pw">${power(h)}</span></div>
        ${h.avg == null ? `<p class="none">${esc(h.status || 'No stats yet')}</p>` : `<p class="avg"><b>${h.lobby.toFixed(2)}</b> ${delta(h)}</p>
        <p class="st"><b>${h.top2.toFixed(0)}%</b> <span>top 2</span></p><p class="st"><b>${h.p1.toFixed(0)}%</b> <span>1st</span></p>
        <p class="with"><span class="lab">Best with </span>${bestTribes(h)}</p>`}
        ${h.id && h.status !== 'Not in current pool' ? offerBtn(h) : '<span></span>'}
      </li>`).join('') || '<li class="empty">No heroes match. Clear the search or change a filter.</li>';
  }
  function toggleOffer(id) {
    if (offered.includes(id)) offered = offered.filter(x => x !== id);
    else if (offered.length >= P.MAX_OFFERED) { $('hero-tip').textContent = 'You can compare 4 heroes. Remove one first.'; $('hero-form').scrollIntoView({ block: 'center' }); return false; }
    else offered = [...offered, id];
    Store.set('offered', offered); renderOffered(); renderHeroes();
    return true;
  }
  $('hero-q').addEventListener('input', renderHeroes);
  $('hero-form').addEventListener('submit', e => {
    e.preventDefault();
    const q = $('hero-q').value.trim(); if (!q) return;
    const top = heroMatches().find(h => h.id && h.status !== 'Not in current pool');
    if (!top) { $('hero-tip').textContent = `No hero matches “${q}”.`; return; }
    if (offered.includes(top.id) || toggleOffer(top.id)) { $('hero-q').value = ''; renderHeroes(); }
    $('hero-q').focus({ preventScroll: true });
  });
  ['hero-tribe', 'hero-carry', 'hero-insta'].forEach(id => $(id).addEventListener('change', renderHeroes));
  const setSort = (key, dir) => { sort = { key, dir }; $('hero-sort').value = key; renderHeroes(); };
  $('hero-sort').addEventListener('change', e => setSort(e.target.value, LOW_FIRST.includes(e.target.value) ? 1 : -1));
  $('hero-list').addEventListener('click', e => {
    const b = e.target.closest('[data-sort]'); if (!b) return;
    const k = b.dataset.sort;
    setSort(k, k === sort.key ? -sort.dir : LOW_FIRST.includes(k) ? 1 : -1);
    document.querySelector(`[data-sort="${k}"]`).focus();
  });

  /* ---------- cards ---------- */
  const addBtn = id => isMinion(id) ? `<button type="button" class="add" data-add="${id}" aria-label="Add ${esc(byId[id].name)} to your warband"></button>` : '';
  const inLobby = id => P.cardInLobby(byId[id], S, TRIBES);
  /** A card picture that opens the big view, with + Add under it for minions. */
  const tile = (id, dim) => `<div class="tile${dim ? ' away' : ''}"><button type="button" class="open" data-open="${id}" data-peek="${cardPic(id, 512)}" aria-label="Open ${esc(byId[id].name)}${dim ? ' (not in this lobby)' : ''}">` +
    `<img loading="lazy" src="${cardPic(id, 256)}" alt="" width="256" height="388"></button>${addBtn(id)}${dim ? '<small>Not in lobby</small>' : ''}</div>`;
  $('card-tribe').insertAdjacentHTML('beforeend', [...TRIBES, 'Neutral'].map(t => `<option>${t}</option>`).join(''));
  $('kw-box').open = Store.get('keywords') === true;
  $('kw-box').addEventListener('toggle', () => Store.set('keywords', $('kw-box').open));
  const tierName = t => (typeof t === 'number' ? `Tier ${t}` : `${t} Timewarped`);
  function renderCards() {
    const f = { q: $('card-q').value, kind: $('card-kind').value, tribe: $('card-tribe').value, lobbyOnly: $('card-lobby').checked };
    const wide = P.filterCards(CARDS, f, S, TRIBES), tiers = [...new Set(wide.map(c => c.tier))];
    if (tier !== '' && !tiers.some(t => String(t) === tier)) tier = '';
    $('card-tiers').innerHTML = `<button type="button" data-tier="" aria-pressed="${tier === ''}">All tiers</button>` + tiers.map(t =>
      `<button type="button" data-tier="${t}" aria-pressed="${String(t) === tier}" aria-label="${tierName(t)}">${typeof t === 'number' ? `<i class="shield" style="--t:${t - 1}"></i>` : esc(t)}</button>`).join('');
    const base = tier === '' ? wide : wide.filter(c => String(c.tier) === tier);
    $('kw-list').innerHTML = P.KEYWORDS.map(k => k[0]).filter(k => CARDS.some(c => c.kw.includes(k))).map(k => {
      const on = kwSel.includes(k), n = on ? 0 : base.filter(c => P.kwMatch(c, [...kwSel, k], kwMode)).length;
      return `<button type="button" class="kwb" data-kw="${esc(k)}" aria-pressed="${on}"${!on && !n ? ' disabled' : ''}>${on ? icon('check') : ''}${esc(k)}${on ? '' : ` <span>${n}</span>`}</button>`;
    }).join('');
    $('kw-picked').textContent = kwSel.length ? `(${kwSel.join(kwMode === 'all' ? ' + ' : ' or ')})` : '';
    $('kw-clear').hidden = !kwSel.length;
    const rows = base.filter(c => P.kwMatch(c, kwSel, kwMode));
    $('card-count').textContent = `${rows.length} card${rows.length === 1 ? '' : 's'}${f.lobbyOnly && S.outs.length ? ', leaving out tribes that aren’t in your lobby' : ''}`;
    $('card-list').innerHTML = [...new Set(rows.map(c => c.tier))].map(t => `<section class="tiergroup"><h3>${typeof t === 'number' ? `<i class="shield" style="--t:${t - 1}"></i>` : ''}${tierName(t)}</h3>` +
      `<div class="grid">${rows.filter(c => c.tier === t).map(c => tile(c.id, !inLobby(c.id))).join('')}</div></section>`).join('') || '<p class="empty">No cards match. Try fewer keywords or another tribe.</p>';
    markOwned();
  }
  ['card-kind', 'card-tribe', 'card-lobby'].forEach(id => $(id).addEventListener('change', renderCards));
  $('card-q').addEventListener('input', renderCards);
  $('card-tiers').addEventListener('click', e => {
    const b = e.target.closest('[data-tier]'); if (!b) return;
    tier = b.dataset.tier; renderCards(); (document.querySelector(`[data-tier="${tier}"]`) || $('card-q')).focus();
  });
  $('kw-list').addEventListener('click', e => {
    const b = e.target.closest('[data-kw]'); if (!b) return;
    const k = b.dataset.kw;
    kwSel = kwSel.includes(k) ? kwSel.filter(x => x !== k) : [...kwSel, k];
    renderCards(); document.querySelector(`[data-kw="${CSS.escape(k)}"]`).focus();
  });
  ['all', 'any'].forEach(m => $('kw-' + m).addEventListener('click', () => {
    kwMode = m; $('kw-all').setAttribute('aria-pressed', m === 'all'); $('kw-any').setAttribute('aria-pressed', m === 'any'); renderCards();
  }));
  $('kw-clear').addEventListener('click', () => { kwSel = []; renderCards(); $('kw-all').focus(); });

  /* ---------- comps ---------- */
  function renderComps() {
    const list = P.rankComps(COMPS, S);
    $('comp-note').textContent = `Strongest first. Tap a comp for its guide and add-ons.${warband.length ? ' The count shows how many core cards you have.' : ' Add minions to your warband to see how close you are to each one.'}`;
    $('comp-list').innerHTML = list.map(c => {
      const key = esc(c.name), away = c.coreIds.filter(id => !inLobby(id));
      const chips = c.coreIds.map(id => `<span class="chip${inLobby(id) ? '' : ' away'}" data-core="${id}" title="${esc(byId[id].name)}"><img loading="lazy" src="${art(id)}" alt=""></span>`).join('');
      return `<details class="comp" data-comp="${key}"${openComps.has(c.name) ? ' open' : ''}>
        <summary><span class="power p${esc(c.power)}"><span class="sr">Power </span>${esc(c.power)}</span>
          <span class="cname"><b>${esc(c.name)}</b><small>${esc(c.difficulty)}${c.ok === 'maybe' ? ` · ${esc(c.tribe)} not confirmed` : ''}${away.length ? ` · ${away.length} core card${away.length === 1 ? '' : 's'} not in this lobby` : ''}</small></span>
          <span class="cores" aria-hidden="true">${chips}</span><span class="have" data-have="${key}"></span>${icon('down')}</summary>
        <div class="cbody">${openComps.has(c.name) ? compBody(c) : ''}</div>
      </details>`;
    }).join('') || '<p class="empty">No comps fit these tribes.</p>';
    markOwned();
  }
  const compBody = c => `<div class="guide">
      ${c.plan ? `<p>${esc(c.plan)}</p>` : ''}
      ${c.commit ? `<p><b>Commit when you have:</b> ${esc(c.commit)}</p>` : ''}
      ${c.tip ? `<p><b>Firestone’s tip:</b> ${esc(c.tip)}</p>` : ''}
      ${c.plan || c.commit || c.tip ? '' : '<p>This comp is new, so it doesn’t have a guide yet.</p>'}
      <p class="links"><button type="button" class="stone" data-load="${esc(c.name)}">Use as my warband</button>
      <a href="${GUIDES}${esc(c.jeef)}" target="_blank" rel="noopener">${c.jeef ? 'Full guide' : 'All comps'} on HSReplay</a></p>
    </div>
    <div><h3>Core${c.missing ? ` <small>${c.missing} more left the pool</small>` : ''}</h3><div class="grid">${c.coreIds.map(id => tile(id, !inLobby(id))).join('')}</div>
    ${c.addonIds.length ? `<h3>Add-ons</h3><div class="grid small">${c.addonIds.map(id => tile(id, !inLobby(id))).join('')}</div>` : ''}</div>`;
  // Cards are only drawn once a comp is opened.
  $('comp-list').addEventListener('toggle', e => {
    const d = e.target, name = d.dataset.comp;
    if (!name) return;
    if (!d.open) { openComps.delete(name); return; }
    openComps.add(name);
    const body = d.querySelector('.cbody');
    if (!body.childElementCount) { body.innerHTML = compBody(COMPS.find(c => c.name === name)); markOwned(); }
  }, true);
  function openComp(name) {
    openComps.add(name); showTab('comps'); renderComps();
    const d = $$('.comp').find(x => x.dataset.comp === name);
    if (d) { d.scrollIntoView({ block: 'start' }); d.querySelector('summary').focus({ preventScroll: true }); }
  }

  /* ---------- warband ---------- */
  /** Updates everything that shows what you own, without redrawing lists. */
  function markOwned() {
    $$('[data-add]').forEach(b => {
      const n = warband.filter(id => id === b.dataset.add).length;
      b.classList.toggle('owned', !!n); b.innerHTML = n ? `${icon('check')}${n > 1 ? `×${n}` : 'Added'}` : '+ Add';
    });
    $$('[data-core]').forEach(c => c.classList.toggle('owned', warband.includes(c.dataset.core)));
    $$('[data-have]').forEach(el => {
      const c = COMPS.find(x => x.name === el.dataset.have), n = P.owned(c.coreIds, warband);
      el.innerHTML = warband.length ? `<b>${n}</b> of ${c.coreIds.length}<span class="sr"> core cards</span>` : `<span class="sr">${c.coreIds.length} core cards</span>`;
      el.classList.toggle('some', n > 0);
    });
  }
  let sayTimer = 0;
  function say(text) {
    $('band-note').textContent = text;
    const st = $('dt-status'); if (st) st.textContent = text;
    clearTimeout(sayTimer); sayTimer = setTimeout(bandNote, 2600);
  }
  function bandNote() {
    const near = P.closestComp(P.rankComps(COMPS, S), warband);
    $('band-note').innerHTML = !warband.length ? 'Tap + Add on a minion<span class="mouse">, or right-click it</span>.'
      : near ? `<span class="lab">Closest comp: </span><button type="button" class="text" data-goto="${esc(near.comp.name)}">${esc(near.comp.name)}</button> (${near.have} of ${near.comp.coreIds.length} core)` : 'No comp uses these as core cards.';
  }
  function setWarband(ids) {
    warband = ids.filter(isMinion).slice(0, P.WARBAND_SIZE);
    Store.set('warband', warband); renderBand(); markOwned();
    if (view === 'comps') $('comp-note').textContent = $('comp-note').textContent.replace(/( The count| Add minions).*/, warband.length ? ' The count shows how many core cards you have.' : ' Add minions to your warband to see how close you are to each one.');
  }
  function addToWarband(id) {
    if (!isMinion(id)) { say('Only minions can go in the warband.'); return; }
    if (warband.length >= P.WARBAND_SIZE) { say('Your warband is full. Remove a minion first.'); return; }
    setWarband([...warband, id]); say(`Added ${byId[id].name}`);
  }
  function renderBand() {
    $('band-count').textContent = `${warband.length}/${P.WARBAND_SIZE}`;
    $('band-mini').innerHTML = warband.map(id => `<span class="chip"><img src="${art(id)}" alt=""></span>`).join('');
    $('band-clear').hidden = !warband.length;
    $('band-slots').innerHTML = Array.from({ length: P.WARBAND_SIZE }, (_, i) => {
      const id = warband[i];
      return id ? `<li><button type="button" class="open" data-open="${id}" data-peek="${cardPic(id, 512)}" aria-label="Open ${esc(byId[id].name)}"><img src="${cardPic(id, 256)}" alt="" width="256" height="388"></button>` +
        `<button type="button" class="x" data-remove="${i}" aria-label="Remove ${esc(byId[id].name)}">${icon('cross')}</button></li>` : '<li class="blank"><span class="sr">Empty</span></li>';
    }).join('');
    bandNote(); fit();
  }
  function setStrip(open) {
    $('band-slots').hidden = !open; $('band-toggle').textContent = open ? 'Hide' : 'Open';
    $('band-toggle').setAttribute('aria-expanded', open); $('band').classList.toggle('open', open);
    Store.set('strip', open); fit();
  }
  $('band-toggle').addEventListener('click', () => setStrip($('band-slots').hidden));
  $('band-clear').addEventListener('click', () => { setWarband([]); $('band-toggle').focus(); });

  /* ---------- tabs ---------- */
  const DRAW = { heroes() { renderOffered(); renderHeroes(); }, comps: renderComps, cards: renderCards };
  const VIEWS = Object.keys(DRAW);
  function renderAll() { DRAW[view](); bandNote(); }
  function showTab(name, focus) {
    view = VIEWS.includes(name) ? name : 'heroes';
    VIEWS.forEach(v => {
      const t = $('tab-' + v), on = v === view;
      t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; $('view-' + v).hidden = !on;
      if (on && focus) t.focus({ preventScroll: true });
    });
    Store.set('tab', 'tab-' + view); DRAW[view]();
    // Start the new view at its top, without hiding the tribes if they are on screen
    const top = document.querySelector('main').offsetTop - $('dock').offsetHeight;
    if (scrollY > top) scrollTo(0, top);
  }
  VIEWS.forEach((v, i) => {
    $('tab-' + v).addEventListener('click', () => showTab(v));
    $('tab-' + v).addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (d) { e.preventDefault(); showTab(VIEWS[(i + d + VIEWS.length) % VIEWS.length], true); }
    });
  });

  /* ---------- related cards ---------- */
  const REL = D.rel || {}, TOK = D.tok || {}, FROM = {};
  Object.entries(REL).forEach(([id, r]) => r[0].forEach(m => (FROM[m] = FROM[m] || []).push(id)));   // so made cards know their maker
  const nameOf = id => (byId[id] ? byId[id].name : TOK[id] || '');
  function related(id) {
    const r = REL[id], seen = new Set([nameOf(id)]);
    const uniq = ids => ids.filter(x => { const n = nameOf(x); return n && !seen.has(n) && seen.add(n); });
    return [['Creates or mentions', uniq(r ? r[0] : [])], ['Comes from', uniq(r ? r[1] : FROM[id] || [])]].filter(b => b[1].length);
  }
  const relatedHtml = (id, big) => related(id).map(([label, ids]) => `<h3>${label}</h3><div class="rel" style="--n:${Math.min(ids.length, 4)}">` + ids.map(x => big
    ? `<button type="button" class="open" data-open="${esc(x)}"><img src="${cardPic(x, 256)}" alt="" width="256" height="388"><span>${esc(nameOf(x))}</span></button>`
    : `<figure><img src="${cardPic(x, 256)}" alt="" width="256" height="388"><figcaption>${esc(nameOf(x))}</figcaption></figure>`).join('') + '</div>').join('');
  // Some generated cards have no picture; keep their name and drop the broken image.
  document.addEventListener('error', e => { if (e.target.matches && e.target.matches('.rel img')) e.target.style.visibility = 'hidden'; }, true);

  /* ---------- big card under the pointer ---------- */
  const peek = $('peek'), peekImg = peek.querySelector('img'), peekRel = $('peek-rel'), dlg = $('detail');
  let current = null, last = { x: 0, y: 0 };
  function place() {
    const w = peek.offsetWidth || 300, h = peek.offsetHeight || 420;
    let left = last.x + 24;
    if (left + w > innerWidth - 8) left = last.x - w - 24;
    if (left < 8) left = Math.max(8, (innerWidth - w) / 2);
    peek.style.left = left + 'px'; peek.style.top = Math.min(Math.max(8, last.y - h / 2), innerHeight - h - 8) + 'px';
  }
  function show(el, x, y) {
    const hero = el.dataset.kind === 'hero', rel = hero ? '' : relatedHtml(el.dataset.open);
    peekImg.src = el.dataset.peek; peek.classList.toggle('hero', hero);
    peekRel.innerHTML = rel; peekRel.hidden = !rel; peek.hidden = false;
    current = el; last = { x, y }; place();
  }
  function hide() { peek.hidden = true; current = null; }
  function track(e) {
    if (e.pointerType === 'touch') return;
    const el = !dlg.open && e.target.closest ? e.target.closest('[data-peek]') : null;
    if (!el) { if (!peek.hidden) hide(); return; }
    if (el !== current || peek.hidden) show(el, e.clientX, e.clientY); else { last = { x: e.clientX, y: e.clientY }; place(); }
  }
  document.addEventListener('pointerover', track);
  document.addEventListener('pointermove', track);
  document.documentElement.addEventListener('mouseleave', hide);
  addEventListener('blur', hide);
  addEventListener('scroll', hide, { passive: true });
  document.addEventListener('focusin', e => {
    const el = e.target.closest('[data-peek]');
    if (el && !dlg.open && e.target.matches(':focus-visible')) { const r = el.getBoundingClientRect(); show(el, r.right, r.top + r.height / 2); }
  });
  document.addEventListener('focusout', e => { if (e.target.closest('[data-peek]')) hide(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  // If the list is redrawn under the pointer, the picture it belonged to is gone.
  new MutationObserver(() => { if (current && !current.isConnected) hide(); }).observe(document.body, { childList: true, subtree: true });

  /* ---------- big view ---------- */
  let trail = [];      // cards opened from inside the big view, for Back
  function heroDetail(h) {
    const f = full(h);
    const rows = h.tr ? TRIBES.map((t, i) => ({ t, v: h.tr[i], d: h.tr[i] - h.avg })).sort((a, b) => a.v - b.v) : [];
    return `<div class="dt-main"><div class="dt-pic hero">${archOf(h, 512)}</div><div class="dt-info"><h2 id="dt-name">${esc(h.n)}</h2>
      <p>${tags(h)}</p><p class="pw">${power(h)}</p>
      ${h.p ? `<p><b>${f.lobby.toFixed(2)}</b> average place${picked() ? ` with your tribes, ${h.avg.toFixed(2)} usually` : ''}. Top 2 in ${f.top2.toFixed(1)}% of games and 1st in ${f.p1.toFixed(1)}%, from ${h.games.toLocaleString()} games.</p>` : `<p>${esc(h.status || 'No stats yet')}</p>`}
      <p>Your notes: carry ${esc((h.carry || 'not set').toLowerCase())}, insta pick ${esc((h.insta || 'not set').toLowerCase())}.</p>
      ${h.status === 'Not in current pool' ? '' : `<p>${offerBtn(h)}</p>`}</div></div>
      ${rows.length ? `<h3>Average place by tribe</h3><ol class="bytribe">${rows.map(r => `<li class="${S.ins.includes(r.t) ? 'isin' : S.outs.includes(r.t) ? 'isout' : ''}"><span>${r.t}</span><b>${r.v.toFixed(2)}</b><span class="${r.d < 0 ? 'up' : r.d > 0 ? 'down' : ''}">${Math.abs(r.d) < .005 ? 'usual' : (r.d < 0 ? '−' : '+') + Math.abs(r.d).toFixed(2)}</span></li>`).join('')}</ol>` : ''}`;
  }
  function cardDetail(id) {
    const r = byId[id], rel = relatedHtml(id, true);
    const line = !r ? 'Made by other cards' : [r.kind === 'Spell' ? 'Tavern spell' : r.minion ? 'Minion' : 'Spell', tierName(r.tier), r.all ? 'All tribes' : r.tribes.join(', ') || (r.minion ? 'Neutral' : ''), r.duos ? 'Duos only' : ''].filter(Boolean).join(' · ');
    return `<div class="dt-main"><div class="dt-pic"><img src="${cardPic(id, 512)}" alt="" width="512" height="776"></div><div class="dt-info"><h2 id="dt-name">${esc(nameOf(id))}</h2><p class="soft">${esc(line)}</p>
      ${r ? `<p class="dt-text">${esc(r.text)}</p>${r.kw.length ? `<p>${r.kw.map(k => `<span class="tag">${esc(k)}</span>`).join('')}</p>` : ''}` : ''}
      ${r && !inLobby(id) ? '<p>Its tribe isn’t in this lobby.</p>' : ''}
      ${isMinion(id) ? `<p class="dt-add">${addBtn(id)} <span id="dt-status" role="status"></span></p>` : ''}</div></div>${rel ? `<div class="dt-rel">${rel}</div>` : ''}`;
  }
  function openDetail(key, mode) {
    if (mode === 'push' && dlg.dataset.key) trail.push(dlg.dataset.key);
    if (mode === 'new') trail = [];
    dlg.dataset.key = key;
    $('dt-body').innerHTML = key.startsWith('hero:') ? heroDetail(HERO[key.slice(5)]) : cardDetail(key);
    $('dt-back').hidden = !trail.length; markOwned();
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }
  $('dt-close').addEventListener('click', () => dlg.close());
  $('dt-back').addEventListener('click', () => { const k = trail.pop(); if (k) openDetail(k, 'back'); });
  dlg.addEventListener('close', () => { trail = []; delete dlg.dataset.key; });

  /* ---------- clicks anywhere ---------- */
  document.addEventListener('click', e => {
    const hit = a => e.target.closest(`[data-${a}]`);
    let b;
    if ((b = hit('add'))) return addToWarband(b.dataset.add);
    if ((b = hit('remove'))) {
      const i = Number(b.dataset.remove), name = byId[warband[i]].name;
      setWarband(warband.filter((_, j) => j !== i)); hide(); say(`Removed ${name}`);
      ($$('[data-remove]')[Math.min(i, warband.length - 1)] || $('band-toggle')).focus(); return;
    }
    if ((b = hit('offer'))) {
      const id = b.dataset.offer, box = b.closest('#hero-list, #detail');
      toggleOffer(id);
      if (dlg.open) openDetail('hero:' + id, 'same');
      const again = box && $$('[data-offer]', box).find(x => x.dataset.offer === id);
      (again || $('hero-q')).focus({ preventScroll: true }); return;
    }
    if ((b = hit('load'))) {
      const c = COMPS.find(x => x.name === b.dataset.load), ids = [...c.coreIds, ...c.addonIds].filter(isMinion);
      setWarband(ids); setStrip(true); say(`Loaded ${c.name}${ids.length > P.WARBAND_SIZE ? `, first ${P.WARBAND_SIZE} minions` : ''}`); return;
    }
    if ((b = hit('goto'))) return openComp(b.dataset.goto);
    if ((b = hit('open'))) { hide(); return openDetail(b.dataset.open, b.closest('#detail') ? 'push' : 'new'); }
    if (e.target === dlg) dlg.close();
  });
  // Right-click a card to add it straight to the warband.
  document.addEventListener('contextmenu', e => {
    const el = e.target.closest('[data-open], [data-add]');
    if (!el || el.closest('#band-slots')) return;
    const id = el.dataset.add || el.dataset.open;
    if (id.startsWith('hero:')) return;
    e.preventDefault(); addToWarband(id);
  });

  /* ---------- sizes the sticky parts need ---------- */
  function fit() {
    const st = document.documentElement.style;
    st.setProperty('--tabs', document.querySelector('.navrow [role=tablist]').offsetTop - 5 + 'px');
    st.setProperty('--dock', $('dock').offsetHeight + 'px');
    st.setProperty('--band', $('band').offsetHeight + 'px');
  }
  addEventListener('resize', fit);
  if (document.fonts) document.fonts.ready.then(fit);
  if (window.ResizeObserver) new ResizeObserver(fit).observe($('dock'));

  $('credits').innerHTML = `Updated every day. Hero stats are Firestone’s Duos averages for all ranks this patch, as of ${esc(D.stats)}. Comps are from <a href="https://www.firestoneapp.com">Firestone</a>, and cards from <a href="https://hsbg.cards">hsbg.cards</a> and <a href="https://hearthstonejson.com">HearthstoneJSON</a>. ` +
    'A fan-made page, not affiliated with or endorsed by Blizzard Entertainment. Hearthstone, its card art and the game pictures on this page are © Blizzard Entertainment.';
  renderLobby(); renderBand(); setStrip(Store.get('strip') === true);
  showTab(String(Store.get('tab') || '').replace('tab-', '').replace('keywords', 'cards'));
})();
