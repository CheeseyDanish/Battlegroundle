// Duos Prep rules: lobby, hero averages, comp order and card filters. No page code, so tools/test-prep.js can check it.
var Prep = (() => {
  const LOBBY_SIZE = 5, WARBAND_SIZE = 7, MAX_OFFERED = 4;
  const POWER = { S: 0, A: 1, B: 2, C: 3, D: 4 };
  const norm = s => String(s == null ? '' : s).normalize('NFKD').toLowerCase().replace(/[^a-z0-9 ]/g, '');

  /** How well a name fits what was typed: 0 a word starts with it, 1 it's inside, -1 no match. Spaces and punctuation don't matter. */
  function fits(name, typed) {
    const n = norm(name), q = norm(typed).trim(), tight = q.replace(/ /g, '');
    if (!tight || n.startsWith(q) || n.includes(' ' + q) || n.replace(/ /g, '').startsWith(tight)) return 0;
    return n.replace(/ /g, '').includes(tight) ? 1 : -1;
  }

  // Keyword filters: label and the pattern searched for in card text.
  const KEYWORDS = [
    ['Battlecry', /\bbattlecr/i], ['Deathrattle', /\bdeathrattle/i], ['Divine Shield', /divine shield/i],
    ['Reborn', /\breborn/i], ['Windfury', /\bwindfury/i], ['Taunt', /\btaunt/i], ['Venomous', /\bvenomous|\bpoisonous/i],
    ['Stealth', /\bstealth/i], ['Magnetic', /\bmagneti[cz]/i], ['Avenge', /\bavenge/i], ['Rally', /\brally/i],
    ['Activate', /\bactivate/i], ['Start of Combat', /start of combat/i], ['End of Turn', /end of (your|every) turn/i], ['Start of Turn', /start of your turn/i],
    ['Bonus Keyword', /bonus keyword/i], ['Summon', /\bsummon/i], ['Discover', /\bdiscover/i], ['Tavern Spell', /tavern spell/i],
    ['Spellcraft', /\bspellcraft/i], ['Choose One', /choose one/i], ['Blood Gem', /blood gem/i], ['Gold', /\bgold\b/i],
    ['Golden', /\bgolden/i], ['Sell', /\bsell/i], ['Refresh', /\brefresh/i], ['Deity', /\bdeit(y|ies)/i], ['Pass (Duos)', /\bpass(es|ed)?\b/i],
  ];

  /** One entry per card, from the per-tribe lists in data.js. A dual-type card appears in two lists. */
  function buildCards(groups) {
    const KEY = { Name: 'name', Tier: 'tier', 'Other Tribe': 'other', 'Card Text': 'text', Timewarp: 'tier', Type: 'type' };
    const byId = {}, idByName = {};
    const single = t => (t === 'Mechs' ? 'Mech' : t);
    for (const g of groups) for (const c of g.cards) {
      const kind = g.name === 'Timewarped' ? 'Timewarped' : g.name === 'Spells' ? 'Spell' : 'Minion';
      const r = { id: c.id, kind, tribes: [], all: false };
      g.header.forEach((h, i) => { if (KEY[h]) r[KEY[h]] = c.c[i]; });
      r.duos = /duos only/i.test(c.c.join(' '));
      r.name = String(r.name).replace(/ \(Duos only\)$/, '');
      if (kind === 'Minion') {
        if (g.name !== 'Neutral') r.tribes.push(single(g.name));
        String(r.other || '').replace(/,? ?DUOS ONLY/, '').split(', ').forEach(o => { if (o === 'All tribes') r.all = true; else if (o) r.tribes.push(single(o)); });
      } else if (kind === 'Timewarped') {
        const m = / - ([^()]+)/.exec(r.type || '');
        if (m) r.tribes = m[1].split(',').map(s => single(s.trim()));
        if (r.tribes.includes('All')) { r.all = true; r.tribes = []; }
      }
      r.minion = kind === 'Minion' || (kind === 'Timewarped' && /^Minion/.test(r.type || ''));
      r.kw = KEYWORDS.filter(k => k[1].test(r.text || '')).map(k => k[0]);
      if (byId[r.id]) byId[r.id].tribes = [...new Set([...byId[r.id].tribes, ...r.tribes])];
      else byId[r.id] = r;
      if (!idByName[r.name]) idByName[r.name] = r.id;
    }
    return { byId, idByName, all: Object.values(byId).sort((a, b) => tierRank(a.tier) - tierRank(b.tier) || a.name.localeCompare(b.name)) };
  }
  const tierRank = v => (typeof v === 'number' ? v : v === 'Minor' ? 10 : v === 'Major' ? 11 : 99);

  /* Lobby: each tribe is '' (unknown), 'in' or 'out'. With 5 tribes in, the rest count as out. */
  function sets(lobby, tribes) {
    const ins = tribes.filter(t => lobby[t] === 'in'), full = ins.length >= LOBBY_SIZE;
    return { ins, full, outs: tribes.filter(t => lobby[t] === 'out' || (full && lobby[t] !== 'in')) };
  }
  /** Tapping cycles unknown → in → out → unknown. Once 5 are in, tapping any other tribe changes nothing. */
  function tap(lobby, tribe, tribes) {
    if (lobby[tribe] !== 'in' && sets(lobby, tribes).full) return null;
    return { ...lobby, [tribe]: { '': 'in', in: 'out', out: '' }[lobby[tribe] || ''] };
  }
  const allowed = (tribe, s) => (tribe === 'Neutral' || s.ins.includes(tribe) ? 'yes' : s.outs.includes(tribe) ? 'no' : 'maybe');
  /** Tribes that aren't in rotation (such as Naga on a dual-type card) don't count either way. */
  function cardInLobby(card, s, tribes) {
    const known = card.tribes.filter(t => tribes.includes(t));
    return card.all || !known.length || known.some(t => !s.outs.includes(t));
  }

  /** Average Duos place in games with the tribes marked in (or, with none in yet, every tribe not ruled out). */
  function lobbyAvg(hero, s, tribes) {
    if (!hero.tr || hero.avg == null) return hero.avg == null ? null : hero.avg;
    if (!s.ins.length && !s.outs.length) return hero.avg;
    const use = s.ins.length ? s.ins : tribes.filter(t => !s.outs.includes(t));
    const v = use.map(t => hero.tr[tribes.indexOf(t)]).filter(x => typeof x === 'number');
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : hero.avg;
  }
  /** Ids of the best of the offered heroes. Needs two with stats; equal to two decimals means both. */
  function bestPicks(heroes) {
    const known = heroes.filter(h => h.lobby != null);
    if (known.length < 2) return [];
    const best = Math.min(...known.map(h => Number(h.lobby.toFixed(2))));
    return known.filter(h => Number(h.lobby.toFixed(2)) === best).map(h => h.id);
  }
  /** Blanks always go last, whichever way the list is sorted. */
  function compare(x, y, dir) {
    const nx = x == null || x === '', ny = y == null || y === '';
    if (nx || ny) return nx - ny;
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * dir;
  }

  /* Comp lists are comma-joined, and some card names contain ", " (such as "Goldrinn, the Great Wolf"). */
  function splitNames(list, idByName) {
    const parts = list ? list.split(', ') : [], out = [];
    for (let i = 0; i < parts.length; i++) {
      const pair = parts[i] + ', ' + parts[i + 1];
      if (i + 1 < parts.length && idByName[pair]) { out.push(pair); i++; } else out.push(parts[i]);
    }
    return out;
  }
  /** Comps that can be played in this lobby: strongest first, then the ones whose tribe is confirmed. */
  function rankComps(comps, s) {
    const sure = { yes: 0, maybe: 1 };
    return comps.map(c => ({ ...c, ok: allowed(c.tribe, s) })).filter(c => c.ok !== 'no')
      .sort((a, b) => ((POWER[a.power] ?? 9) - (POWER[b.power] ?? 9)) || (sure[a.ok] - sure[b.ok]) || a.name.localeCompare(b.name));
  }
  const owned = (ids, warband) => ids.filter(id => warband.includes(id)).length;
  /** The comp your warband is closest to: most core cards, then the largest share of them, then add-ons. Null if none fits. */
  function closestComp(comps, warband) {
    let best = null;
    for (const c of comps) {
      const have = owned(c.coreIds, warband), extra = owned(c.addonIds, warband), score = [have, have / c.coreIds.length, extra];
      if (!have) continue;
      const d = best ? score.map((v, i) => v - best.score[i]).find(v => v) || 0 : 1;
      if (d > 0) best = { comp: c, have, score };
    }
    return best;
  }

  const kwMatch = (card, sel, mode) => !sel.length || (mode === 'any' ? sel.some(k => card.kw.includes(k)) : sel.every(k => card.kw.includes(k)));
  /** f: { q, kind, tribe, tier, lobbyOnly }. Keywords are applied apart, so their counts can be shown. */
  function filterCards(cards, f, s, tribes) {
    const q = norm(f.q).trim();
    return cards.filter(r => (!f.kind || r.kind === f.kind) &&
      (!f.tribe || (f.tribe === 'Neutral' ? r.minion && !r.tribes.length && !r.all : r.all || r.tribes.includes(f.tribe))) &&
      (f.tier === '' || f.tier == null || String(r.tier) === String(f.tier)) &&
      (!f.lobbyOnly || cardInLobby(r, s, tribes)) &&
      (!q || norm(r.name + ' ' + r.text).includes(q)));
  }
  return { LOBBY_SIZE, WARBAND_SIZE, MAX_OFFERED, KEYWORDS, norm, fits, buildCards, tierRank, sets, tap, allowed, cardInLobby, lobbyAvg, bestPicks, compare, splitNames, rankComps, owned, closestComp, kwMatch, filterCards };
})();
if (typeof module !== 'undefined') module.exports = Prep;
