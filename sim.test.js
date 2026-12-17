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
  return { wave: G.wave, t: Math.round(G.t), lvl: G.lvl, kills: G.kills, peak, l5: lv[5], l10: lv[10], over: G.over, w: JSON.stringify(G.w), fu: Object.keys(G.f).join(' ') };
}

const idle = [1, 2, 3, 4, 5].map(n => run(n, () => [0, 0]));
const bots = Array.from({ length: 12 }, (_, i) => run(i + 1, S.bot));
console.table(idle); console.table(bots);
assert(bots.every(r => r.over), 'la difficulté finit toujours par gagner');
const med = a => a.map(r => r.wave).sort((x, y) => x - y)[a.length >> 1];
assert(med(bots) > med(idle), 'bouger doit payer');
assert(med(bots) >= 8 && med(bots) <= 50, 'durée de partie raisonnable'); // bot expert ; 50 vagues ≈ 20 min avec les recettes secrètes
// Sauvegarde : une partie rechargée depuis JSON continue exactement pareil
{
  seed = 42; const A = S.newGame();
  for (let i = 0; i < 30 * 200 && !A.over; i++) { S.step(A, 1 / 30, ...S.bot(A)); A.ev.length = 0; while (A.picks.length) S.choose(A, S.drawCards(A)[0]); }
  const B = JSON.parse(JSON.stringify(A)), s0 = seed, go = G => { for (let i = 0; i < 300; i++) { S.step(G, 1 / 30, ...S.bot(G)); G.ev.length = 0; } };
  go(A); seed = s0; go(B);
  assert(A.e.length > 20, 'partie bien avancée'); assert.deepEqual(B, A, 'sauvegarde fidèle');
}
// Commandes du service, recettes secrètes, résurrection
{
  seed = 7; const T = S.orders({ pts: 0 });
  assert.equal(new Set(T.ord.map(o => o.k)).size, 3, '3 commandes de sortes différentes');
  assert(T.ord.every(o => S.orderText(o) && o.r >= 2), 'texte et récompense');
  T.ord[0] = { k: 'kills', n: 1, r: 2 };
  const G = S.newGame(T); G.kills = 5; S.step(G, 1 / 30, 0, 0);
  assert(G.ord[0].ok && G.ev.some(e => e.t === 'order'), 'commande servie en cours de partie');
  const { won } = S.settle(T, G);
  assert(won === 2 && T.pts === 2 && T.ord.length === 3 && !T.ord.some(o => o.k === 'kills' && o.n === 1), 'commande payée puis remplacée');

  G.w = { tomate: 6, piment: 1 }; G.picks = [0];
  assert(!S.drawCards(G).some(q => q.fu), `pas de recette secrète avant la vague ${S.FUSION_WAVE}`);
  G.wave = S.FUSION_WAVE; let c; for (let i = 0; i < 50 && !c; i++) c = S.drawCards(G).find(q => q.fu);
  assert(c && c.k === 'tomate', 'recette secrète proposée');
  S.choose(G, c); G.picks = [0];
  assert(G.f.tomate && !S.drawCards(G).some(q => q.fu && !q.up), 'une seule fois');
  S.settle(T, G); assert(T.fu.tomate && T.lv.tomate === 6, 'livre de recettes');
  G.w = { tomate: 6, piment: 6, pizza: 6, baguette: 6, soupe: 1 }; G.picks = [0];
  let cz; for (let i = 0; i < 50 && !cz; i++) cz = S.drawCards(G).find(q => q.k === 'pizza' && q.fu); S.choose(G, cz); G.picks = [0];
  assert(!S.drawCards(G).some(q => q.fu && !q.up), `${S.FUSION_MAX} recettes secrètes au plus par partie`);
  G.picks = []; G.spit = []; G.e = []; G.ev.length = 0;
  G.spit.push({ x: G.p.x + 300, y: G.p.y, vx: -190, vy: 0, l: 3, d: 9 });
  for (let i = 0; i < 60 && G.spit.length; i++) S.step(G, 1 / 30, 0, 0);
  assert(!G.spit.length && G.ev.some(e => e.t === 'block'), 'calzone : les pizzas avalent les crachats');

  G.over = true; G.p.hp = 0; S.revive(G);
  assert(!G.over && G.rev && G.p.hp === G.s.maxhp && G.p.inv > 0, 'résurrection');
}
// Recettes secrètes : contrepartie payée une fois, cartes d'amélioration, réaction en chaîne de la sauce arrabbiata
{
  seed = 3; const G = S.newGame(); G.w = { tomate: 6, piment: 1 }; G.wave = S.FUSION_WAVE; G.picks = [0];
  let c; for (let i = 0; i < 50 && !c; i++) c = S.drawCards(G).find(q => q.fu); const hp = G.s.maxhp;
  assert(c && c.c, 'la recette secrète annonce sa contrepartie');
  S.choose(G, c); assert(G.f.tomate === 1 && Math.abs(G.s.maxhp - hp * .5) < 1e-9, 'sauce arrabbiata : PV max divisés par 2');
  let u; for (let i = 0; i < 300 && !u; i++) { G.picks = [0]; u = S.drawCards(G).find(q => q.up); }
  assert(u && u.k === 'tomate' && u.lv === 2, "carte d'amélioration");
  S.choose(G, u); assert(G.f.tomate === 2 && Math.abs(G.s.maxhp - hp * .5) < 1e-9, 'niveau 2, contrepartie payée une seule fois');
  G.f.tomate = S.FUSION_LV; for (let i = 0; i < 100; i++) { G.picks = [0]; assert(!S.drawCards(G).some(q => q.up), 'niveau max'); }
  G.picks = []; G.e = []; G.gas = []; G.gt = 99; G.cd.tomate = 99; G.sp = -99; G.ev.length = 0;
  for (let i = 0; i < 6; i++) G.e.push({ id: 900 + i, k: 'gob', x: 80 + i * 40, y: 300, hp: 1, mhp: 1, r: 14, fl: 0, ph: 0, slow: 0, cd: 9, st: 0, dx: 0, dy: 0, dir: 1 });
  G.b.push({ k: 'tomate', x: 40, y: 300, vx: 480, vy: 0, l: 1, r: 9, d: 10, pc: 0, h: [] });
  for (let i = 0; i < 30; i++) S.step(G, 1 / 30, 0, 0);
  assert(!G.e.some(e => e.id >= 900), 'une tomate, et toute la file éclate de proche en proche');
  const M = S.newGame(); M.w = { tomate: 1, soupe: 6, spaghetti: 1 }; M.f = { soupe: 1 }; M.e = []; M.sp = -99;
  M.e.push({ id: 1, k: 'gob', x: 300, y: 0, hp: 1e9, mhp: 1e9, r: 14, fl: 0, ph: 0, slow: 0, cd: 9, st: 0, dx: 0, dy: 0, dir: 1 });
  for (let i = 0; i < 60; i++) S.step(M, 1 / 30, 0, 0);
  assert(!M.tot.tomate, 'minestrone : plus aucune tomate');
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
assert(bots.concat(pros).some(r => r.fu), 'les bots trouvent des recettes secrètes (leurs effets tournent sans planter)');
console.log('OK, vague médiane : immobile', med(idle), '/ bot', med(bots), '/ bot compétences rang 10', med(pros));
