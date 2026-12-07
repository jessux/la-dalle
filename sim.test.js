// node sim.test.js : un bot joue des parties complètes, vérifie les règles et affiche l'équilibrage
const assert = require('assert');
const S = require('./sim.js');
let seed = 1;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

function run(n, move, T) {
  seed = n * 7919 + 1;
  const G = S.newGame(T), lv = {}; let peak = 0;
  while (!G.over && G.t < 3600) {
    const [x, y] = move(G);
    S.step(G, 1 / 30, x, y);
    G.ev.length = 0;
    while (G.picks.length) {
      const c = S.drawCards(G);
      assert.equal(new Set(c.map(q => q.k)).size, 3, 'cartes distinctes');
      assert(c.every(q => q.r >= G.picks[0]), 'rareté minimale respectée');
      S.choose(G, c.sort((a, b) => b.r - a.r || b.w - a.w)[0]);
    }
    peak = Math.max(peak, G.e.length); lv[G.wave] = G.lvl;
    assert(Number.isFinite(G.p.x + G.p.hp + G.xp), 'état fini');
    assert(G.coins.length <= S.MAX_COINS && G.e.length <= S.MAX_E + 60, 'plafonds');
  }
  return { wave: G.wave, t: Math.round(G.t), lvl: G.lvl, kills: G.kills, peak, l5: lv[5], l10: lv[10], over: G.over, w: JSON.stringify(G.w) };
}

const idle = [1, 2, 3, 4, 5].map(n => run(n, () => [0, 0]));
const bots = Array.from({ length: 12 }, (_, i) => run(i + 1, S.bot));
console.table(idle); console.table(bots);
assert(bots.every(r => r.over), 'la difficulté finit toujours par gagner');
const med = a => a.map(r => r.wave).sort((x, y) => x - y)[a.length >> 1];
assert(med(bots) > med(idle), 'bouger doit payer');
assert(med(bots) >= 8 && med(bots) <= 40, 'durée de partie raisonnable');
// Sauvegarde : une partie rechargée depuis JSON continue exactement pareil
{
  seed = 42; const A = S.newGame();
  for (let i = 0; i < 30 * 200 && !A.over; i++) { S.step(A, 1 / 30, ...S.bot(A)); A.ev.length = 0; while (A.picks.length) S.choose(A, S.drawCards(A)[0]); }
  const B = JSON.parse(JSON.stringify(A)), s0 = seed, go = G => { for (let i = 0; i < 300; i++) { S.step(G, 1 / 30, ...S.bot(G)); G.ev.length = 0; } };
  go(A); seed = s0; go(B);
  assert(A.e.length > 20, 'partie bien avancée'); assert.deepEqual(B, A, 'sauvegarde fidèle');
}
// Compétences : coût croissant, effets appliqués, la chance paie
const T = { pts: 3 };
assert(S.learn(T, 'force') && S.learn(T, 'force') && !S.learn(T, 'force'), 'rang r coûte r + 1');
assert.deepEqual(T, { pts: 0, force: 2 });
assert(S.learn({ pts: 1e6, chance: 500 }, 'chance') && !S.learn({ pts: 1e6 }, 'inconnu'), 'pas de rang max');
const big = S.newGame(Object.fromEntries(Object.keys(S.TALENTS).map(k => [k, 1e6]))).s;
assert(big.speed < 1.5 && big.armor < .6 && big.rate < 2 && big.area < 2, 'rendement décroissant là où ça casserait le jeu');
const max = Object.fromEntries(Object.keys(S.TALENTS).map(k => [k, 10]));
const M = S.newGame(max);
for (const k in S.TALENTS) assert(M.s[S.TALENTS[k].s] !== S.newGame().s[S.TALENTS[k].s], 'effet de ' + k);
assert(M.p.hp === M.s.maxhp, 'démarre à PV max');
const epic = luck => { let n = 0; for (let i = 0; i < 4000; i++) n += S.rollRarity(10, 0, luck) >= 2; return n; };
assert(epic(M.s.luck) > epic(0) * 2, 'la chance double au moins les cartes épiques');
const pros = Array.from({ length: 6 }, (_, i) => run(i + 1, S.bot, max));
console.table(pros);
assert(pros.every(r => r.over), 'même un chef au max finit par tomber');
assert(med(pros) > med(bots), 'les compétences comptent');
console.log('OK, vague médiane : immobile', med(idle), '/ bot', med(bots), '/ bot compétences rang 10', med(pros));
