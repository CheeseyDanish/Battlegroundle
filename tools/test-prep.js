// Checks the Duos Prep rules and data: node tools/test-prep.js
const assert = require('assert'), P = require('../prep/logic.js'), D = require('../prep/data.js');
const T = D.tribes, lobby = (ins = [], outs = []) => P.sets({ ...Object.fromEntries(ins.map(t => [t, 'in'])), ...Object.fromEntries(outs.map(t => [t, 'out'])) }, T);

// Lobby
assert.strictEqual(T.length, 10);
let l = P.tap({}, 'Beast', T); assert.strictEqual(l.Beast, 'in');
l = P.tap(l, 'Beast', T); assert.strictEqual(l.Beast, 'out');
l = P.tap(l, 'Beast', T); assert.strictEqual(l.Beast, '');
const five = Object.fromEntries(T.slice(0, 5).map(t => [t, 'in']));
assert.strictEqual(P.sets(five, T).outs.length, 5, 'five in rules out the rest');
assert.strictEqual(P.tap(five, T[7], T), null, 'a sixth tribe cannot be added');
assert.strictEqual(P.tap(five, T[0], T)[T[0]], 'out', 'but one of the five can be changed');

// Heroes
const h = { avg: 2.5, tr: T.map((_, i) => 2 + i / 10) };
assert.strictEqual(P.lobbyAvg(h, lobby(), T), 2.5);
assert(Math.abs(P.lobbyAvg(h, lobby([T[0], T[2]]), T) - 2.1) < 1e-9);
assert(Math.abs(P.lobbyAvg(h, lobby([], T.slice(1)), T) - 2) < 1e-9, 'with none in, uses the tribes still possible');
assert.strictEqual(P.lobbyAvg({}, lobby([T[0]]), T), null, 'no stats');
assert.deepStrictEqual(P.bestPicks([{ id: 'a', lobby: 2.4 }, { id: 'b', lobby: 2.3 }, { id: 'c', lobby: null }]), ['b']);
assert.deepStrictEqual(P.bestPicks([{ id: 'a', lobby: 2.301 }, { id: 'b', lobby: 2.299 }]), ['a', 'b'], 'a tie marks both');
assert.deepStrictEqual(P.bestPicks([{ id: 'a', lobby: 2.4 }, { id: 'c', lobby: null }]), [], 'nothing to compare with');
assert.deepStrictEqual([3, null, 1].sort((a, b) => P.compare(a, b, -1)), [3, 1, null], 'blanks last both ways');

assert.deepStrictEqual(['c thun', 'cthun', "C'Th", 'thun', 'zz'].map(q => P.fits('C’Thun', q)), [0, 0, 0, 1, -1]);
assert.deepStrictEqual(['jailer', 'the j', 'af kay', 'ailer', ''].map((q, i) => P.fits(i === 2 ? 'A. F. Kay' : 'The Jailer', q)), [0, 0, 0, 1, 0]);

// Comps
const cards = P.buildCards(D.groups);
const comp = (name, tribe, power, coreIds = [], addonIds = []) => ({ name, tribe, power, coreIds, addonIds });
const order = (s, ...c) => P.rankComps(c, s).map(x => x.name).join('');
const cs = [comp('b', 'Neutral', 'B'), comp('s', 'Murloc', 'S'), comp('a', 'Beast', 'A'), comp('n', 'Neutral', 'A')];
assert.strictEqual(order(lobby(), ...cs), 'snab', 'strongest first, whatever is confirmed');
assert.strictEqual(order(lobby(['Beast']), ...cs), 'sanb');
assert.strictEqual(order(lobby([], ['Murloc']), ...cs), 'nab', 'a tribe that is out drops its comps');
const c1 = comp('one', 'Beast', 'A', ['x', 'y', 'z'], ['q']), c2 = comp('two', 'Beast', 'B', ['x', 'y'], []);
assert.strictEqual(P.closestComp([c1, c2], ['q']), null, 'add-ons alone do not make a comp');
assert.strictEqual(P.closestComp([c1, c2], ['x']).comp.name, 'two', 'the larger share wins');
assert.strictEqual(P.closestComp([c1, c2], ['x', 'z', 'y']).comp.name, 'one');
for (const c of D.comps) for (const list of [c.core, c.addons]) for (const n of P.splitNames(list, cards.idByName)) assert(cards.idByName[n], `${c.name}: "${n}" is not a known card`);
assert.deepStrictEqual(P.splitNames('Goldrinn, the Great Wolf, Brann Bronzebeard', { 'Goldrinn, the Great Wolf': 1 }), ['Goldrinn, the Great Wolf', 'Brann Bronzebeard']);

// Cards
const s0 = lobby(), find = (f, s = s0) => P.filterCards(cards.all, f, s, T);
assert(cards.all.length > 400);
assert.strictEqual(new Set(cards.all.map(c => c.id)).size, cards.all.length, 'each card once');
assert(cards.all.every(c => c.name && c.text !== undefined && P.tierRank(c.tier) < 99), 'every card has a name and a tier');
assert.strictEqual(find({ q: 'brann bronze' })[0].name, 'Brann Bronzebeard');
assert(find({ tribe: 'Neutral' }).every(c => c.minion && !c.tribes.length && !c.all));
const beastsOut = lobby([], ['Beast']);
assert(find({ lobbyOnly: true }, beastsOut).every(c => c.all || c.tribes.join() !== 'Beast'));
assert(find({ lobbyOnly: true }, beastsOut).length < cards.all.length);
assert(P.cardInLobby({ tribes: ['Beast', 'Demon'] }, beastsOut, T), 'a dual type stays while one of its tribes can be in');
assert(!P.cardInLobby({ tribes: ['Beast', 'Naga'] }, beastsOut, T), 'a tribe out of rotation does not keep a card in');
assert(P.cardInLobby({ tribes: [], all: true }, beastsOut, T));
assert(P.kwMatch({ kw: ['Taunt'] }, ['Taunt', 'Reborn'], 'any') && !P.kwMatch({ kw: ['Taunt'] }, ['Taunt', 'Reborn'], 'all'));
assert(P.KEYWORDS.filter(([k]) => cards.all.some(c => c.kw.includes(k))).length >= 20);

// Data
assert(D.heroes.length >= 80);
const ids = [...cards.all, ...D.heroes].map(x => x.id).concat(Object.keys(D.tok || {})).filter(Boolean);
assert(ids.every(id => /^\w+$/.test(id)), 'ids are safe to put in the page');
for (const x of D.heroes) {
  if (x.status !== 'Not in current pool') assert(x.id && x.pw && x.pw.t, x.n + ' has a hero power');
  if (x.avg != null) assert(x.p.length === 4 && x.tr.length === T.length && x.games > 0, x.n + ' has full stats');
}
const bare = D.comps.filter(c => !c.plan).map(c => c.name);
if (bare.length) console.log('Comps without a written guide (add them to tools/comp-guides.json): ' + bare.join(', '));
console.log('All prep tests passed.');
