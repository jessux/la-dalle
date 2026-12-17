// Règles du jeu, sans affichage. L'état G est du JSON pur (sauvegardable tel quel).
// Langue : français si le navigateur l'est, anglais sinon (CrazyGames exige l'anglais). ?lang=en ou ?lang=fr pour forcer.
// ponytail: navigator.language plutôt que la langue du compte CrazyGames (connue seulement après l'init du SDK)
const EN = !/^fr/i.test((typeof location !== 'undefined' && new URLSearchParams(location.search).get('lang')) || (typeof navigator !== 'undefined' && navigator.language) || 'fr');
const tr = (f, e) => EN ? e : f;
const WAVE_TIME = 25, MAX_E = 300, MAX_COINS = 250, RANGE = 430, SIGNATURE = 6;

const KINDS = {
  gob:    { hp: 10, sp: 68,  r: 17, dmg: 8,  xp: 1, from: 1, w: 10 },
  vif:    { hp: 6,  sp: 122, r: 13, dmg: 6,  xp: 1, from: 2, w: 5 },
  gros:   { hp: 48, sp: 46,  r: 29, dmg: 16, xp: 4, from: 3, w: 2 },
  crache: { hp: 16, sp: 60,  r: 18, dmg: 9,  xp: 2, from: 4, w: 2 },
  gelee:  { hp: 24, sp: 58,  r: 22, dmg: 10, xp: 2, from: 6, w: 3 },
  mini:   { hp: 7,  sp: 95,  r: 12, dmg: 6,  xp: 1, from: 1e9, w: 0 },
  boss:   { hp: 620, sp: 58, r: 58, dmg: 26, xp: 25, from: 1e9, w: 0 },
};

const WEAPONS = {
  tomate:    { n: tr('Tomates', 'Tomatoes'), sig: tr('Coulis royal', 'Royal Coulis'), d: tr('Lancées sur le plus proche', 'Thrown at the closest monster') },
  pizza:     { n: 'Pizzas', sig: tr('Quatre fromages', 'Four Cheese'), d: tr('Tournent autour de toi', 'Spin around you') },
  piment:    { n: tr('Piments', 'Chili Peppers'), sig: tr('Volcan', 'Volcano'), d: tr('Explosent en zone', 'Explode in an area') },
  spaghetti: { n: tr('Spaghettis', 'Spaghetti'), sig: tr('Nouille éternelle', 'Eternal Noodle'), d: tr("Rebondissent d'un monstre à l'autre", 'Bounce from monster to monster') },
  soupe:     { n: tr('Soupe', 'Soup'), sig: tr('Grande marmite', 'Great Cauldron'), d: tr('Flaque qui nourrit et ralentit', 'A puddle that feeds and slows') },
  baguette:  { n: 'Baguettes', sig: tr("Baguette d'or", 'Golden Baguette'), d: tr('Traversent tout, puis reviennent', 'Go through everything, then come back') },
};

// v = valeur en rareté commune, multipliée par RAR[r].m
const STATS = {
  dmg:    { n: tr('Fleur de sel', 'Sea Salt'), v: .15, t: x => tr(`+${pc(x)} % de dégâts`, `+${pc(x)}% damage`) },
  rate:   { n: tr('Feu vif', 'High Heat'), v: .10, t: x => tr(`+${pc(x)} % de cadence`, `+${pc(x)}% fire rate`) },
  area:   { n: tr('Grandes portions', 'Big Portions'), v: .10, t: x => tr(`+${pc(x)} % de taille`, `+${pc(x)}% size`), max: 3 },
  speed:  { n: tr('Sabots légers', 'Light Clogs'), v: .06, t: x => tr(`+${pc(x)} % de vitesse`, `+${pc(x)}% speed`), max: 1.7 },
  maxhp:  { n: tr('Couvercle blindé', 'Armored Lid'), v: 20, t: x => tr(`+${Math.round(x)} PV max, et soigne autant`, `+${Math.round(x)} max HP, and heals as much`) },
  regen:  { n: tr('Bouillon maison', 'Homemade Broth'), v: .6, t: x => tr(`+${fr(x)} PV par seconde`, `+${fr(x)} HP per second`) },
  mag:    { n: tr('Bons pourboires', 'Good Tips'), v: .30, t: x => tr(`+${pc(x)} % de portée de ramassage`, `+${pc(x)}% pickup range`), max: 5 },
  crit:   { n: tr('Pincée de génie', 'Pinch of Genius'), v: .07, t: x => tr(`+${pc(x)} % de chance de critique`, `+${pc(x)}% critical chance`) },
  luck:   { n: tr('Trèfle à quatre feuilles', 'Four-Leaf Clover'), v: 1, t: x => tr(`+${fr(x)} de chance : plus d'aimants et de cartes épiques`, `+${fr(x)} luck: more magnets and epic cards`) },
  qty:    { n: tr('Double service', 'Double Serving'), v: 1, t: x => tr(`+${x} plat${x > 1 ? 's' : ''} à chaque envoi`, `+${x} dish${x > 1 ? 'es' : ''} per throw`), max: 8, min: 2 },
};
const RAR = [
  { n: tr('Commun', 'Common'), m: 1, lv: 1 }, { n: 'Rare', m: 1.7, lv: 2 },
  { n: tr('Épique', 'Epic'), m: 2.8, lv: 3 }, { n: tr('Légendaire', 'Legendary'), m: 5, lv: 4 },
];
const pc = x => Math.round(x * 100), fr = x => tr(String(+x.toFixed(2)).replace('.', ','), String(+x.toFixed(2)));

// Compétences permanentes du chef, achetées entre les parties (1 point par vague survécue).
// Rangs sans limite, le rang r coûte r + 1 points. f(r) s'ajoute à la stat s au début de chaque partie.
// dim : rendement décroissant pour ce qui casserait le jeu à l'infini (tend vers max, moitié au rang k).
const AIM = L => 1 + .3 * L, EPIC = L => 1 + .25 * L, dim = (r, max, k) => max * r / (r + k);
const TALENTS = {
  force:    { s: 'dmg',   n: tr('Poigne de fer', 'Iron Grip'), f: r => .06 * r, t: x => tr(`+${pc(x)} % de dégâts`, `+${pc(x)}% damage`) },
  cadence:  { s: 'rate',  n: tr('Main leste', 'Quick Hands'), f: r => dim(r, 1, 20), t: x => tr(`+${pc(x)} % de cadence`, `+${pc(x)}% fire rate`) },
  portion:  { s: 'area',  n: tr('Louche généreuse', 'Generous Ladle'), f: r => dim(r, 1, 20), t: x => tr(`+${pc(x)} % de taille des plats`, `+${pc(x)}% dish size`) },
  genie:    { s: 'crit',  n: tr('Œil du chef', "Chef's Eye"), f: r => .02 * r, t: x => tr(`+${pc(x)} % de critique`, `+${pc(x)}% critical chance`) },
  coeur:    { s: 'maxhp', n: tr("Estomac d'acier", 'Iron Stomach'), f: r => 10 * r, t: x => tr(`+${x} PV max`, `+${x} max HP`) },
  bouillon: { s: 'regen', n: tr('Bouillon de mémé', "Grandma's Broth"), f: r => .15 * r, t: x => tr(`+${fr(x)} PV par seconde`, `+${fr(x)} HP per second`) },
  tablier:  { s: 'armor', n: tr('Tablier en cuir', 'Leather Apron'), f: r => dim(r, .6, 15), t: x => tr(`${pc(-x)} % de dégâts subis`, `${pc(-x)}% damage taken`) },
  pieds:    { s: 'speed', n: tr('Pas de chat', 'Light Feet'), f: r => dim(r, .5, 15), t: x => tr(`+${pc(x)} % de vitesse`, `+${pc(x)}% speed`) },
  poches:   { s: 'mag',   n: tr('Poches profondes', 'Deep Pockets'), f: r => .1 * r, t: x => tr(`+${pc(x)} % de portée de ramassage`, `+${pc(x)}% pickup range`) },
  appetit:  { s: 'gain',  n: tr('Bon appétit', 'Bon Appétit'), f: r => .05 * r, t: x => tr(`+${pc(x)} % de pourboires gagnés`, `+${pc(x)}% tips earned`) },
  chance:   { s: 'luck',  n: tr('Bonne étoile', 'Lucky Star'), f: r => r, t: x => tr(`Aimants ×${fr(AIM(x))}, cartes épiques et légendaires ×${fr(EPIC(x))}`, `Magnets ×${fr(AIM(x))}, epic and legendary cards ×${fr(EPIC(x))}`) },
};
function learn(T, k) { // T : profil sauvegardé { pts, force, coeur, ... }
  const r = T[k] || 0;
  if (!TALENTS[k] || !(T.pts >= r + 1)) return false;
  T.pts -= r + 1; T[k] = r + 1; return true;
}
// Recettes secrètes : un plat en recette signature + un autre plat (l'ingrédient), à partir de la vague FUSION_WAVE.
// Un bonus extraordinaire et une grosse contrepartie (x : payée une fois, à la découverte), FUSION_MAX par partie : il faut choisir.
// Puis des cartes d'amélioration jusqu'au niveau FUSION_LV : +25 % de dégâts du plat et l'effet grandit (up).
const FUSION_MAX = 2, FUSION_WAVE = 20, FUSION_LV = 5;
const FUSIONS = {
  tomate: { n: tr('Sauce arrabbiata', 'Arrabbiata Sauce'), i: 'piment', up: tr('éclaboussures plus larges', 'wider splashes'),
    d: tr("Une traînée de sauce qui brûle, et chaque tomate éclate : les monstres qu'elle rassasie éclatent à leur tour, en chaîne.", 'A trail of burning sauce, and every tomato bursts: the monsters it fills up burst in turn, in a chain.'),
    c: tr('Mais tes PV max sont divisés par 2.', 'But your max HP is halved.'), x: G => { G.s.maxhp *= .5; G.p.hp = Math.min(G.p.hp, G.s.maxhp); } },
  pizza: { n: 'Calzone', i: 'baguette', up: tr('couronne plus large', 'wider ring'),
    d: tr('Une 2e couronne de pizzas, plus large, en sens inverse, et plus aucun crachat ne traverse.', 'A 2nd, wider ring of pizzas spinning the other way, and no spit gets through.'),
    c: tr('Mais tu marches 30 % moins vite.', 'But you walk 30% slower.'), x: G => { G.s.speed *= .7; } },
  piment: { n: tr('Chili con carne', 'Chili con Carne'), i: 'soupe', up: tr('explosions plus larges', 'wider blasts'),
    d: tr("Les piments pleuvent sur tout l'écran, 2× plus nombreux, et chaque coup reçu fait tout sauter autour de toi.", 'Chili peppers rain over the whole screen, twice as many, and every hit you take blows up everything around you.'),
    c: tr('Mais leurs explosions te brûlent aussi, fort.', 'But their blasts burn you too, badly.') },
  spaghetti: { n: tr('Bolognaise', 'Bolognese'), i: 'tomate', up: tr('plus de rebonds, ligotés plus longtemps', 'more bounces, tied up longer'),
    d: tr("Les nouilles rebondissent bien plus loin et ligotent les monstres sur place. Au niveau 5, elles traversent tout l'écran.", 'Noodles bounce much further and tie monsters up on the spot. At level 5 they sweep the whole screen.'),
    c: tr('Mais la sauce les rend coriaces : monstres 2× plus résistants.', 'But the sauce makes them tough: monsters have twice the HP.') },
  soupe: { n: 'Minestrone', i: 'spaghetti', up: tr("la soupe s'étend", 'the soup spreads'),
    d: tr("La soupe déborde et chaque monstre qu'elle rassasie te soigne. Au niveau 5, elle couvre tout l'écran.", 'The soup overflows and every monster it fills up heals you. At level 5 it covers the whole screen.'),
    c: tr('Mais tu ne lances plus aucune tomate.', 'But you no longer throw any tomatoes.') },
  baguette: { n: 'Fougasse', i: 'pizza', up: tr('repoussent plus loin', 'push further'),
    d: tr('2× plus de baguettes, 2× plus grosses, qui repoussent les monstres loin de toi.', 'Twice as many baguettes, twice as big, pushing monsters away from you.'),
    c: tr('Mais elle coûte cher : −50 % de pourboires.', "But it's pricey: −50% tips."), x: G => { G.s.gain *= .5; } },
};
const fl = (G, k) => G.f[k] || 0; // niveau de la recette secrète (0 : pas prise)
const fx = (G, k) => G.f[k] ? 1 + .25 * (G.f[k] - 1) : 1; // dégâts du plat selon ce niveau
const fusable = G => G.wave < FUSION_WAVE || Object.keys(G.f).length >= FUSION_MAX ? [] : Object.keys(FUSIONS).filter(k => G.w[k] >= SIGNATURE && G.w[FUSIONS[k].i] && !G.f[k]);

// Commandes du service : 3 défis gardés d'une partie à l'autre jusqu'à être réussis (en une seule partie).
// v : objectifs possibles, du plus facile au plus dur ; récompense = 2 points par cran de difficulté
const plat = w => tr(w === 'soupe' ? 'la soupe' : 'les ', '') + (w === 'soupe' && !EN ? '' : WEAPONS[w].n.toLowerCase());
const ORDERS = {
  kills:  { v: [300, 600, 1200, 2500], t: n => tr(`Rassasie ${n} monstres`, `Feed ${n} monsters`), p: G => G.kills },
  wave:   { v: [8, 12, 16, 20],        t: n => tr(`Atteins la vague ${n}`, `Reach wave ${n}`), p: G => G.wave },
  lvl:    { v: [10, 18, 26],           t: n => tr(`Atteins le niveau ${n}`, `Reach level ${n}`), p: G => G.lvl },
  boss:   { v: [1, 2, 4],              t: n => n > 1 ? tr(`Rassasie ${n} critiques`, `Feed ${n} food critics`) : tr('Rassasie un critique', 'Feed a food critic'), p: G => G.kk.boss || 0 },
  gaz:    { v: [3, 6, 12],             t: n => tr(`Fais sauter ${n} bonbonnes de gaz`, `Blow up ${n} gas canisters`), p: G => G.gx },
  fever:  { v: [2, 4, 7],              t: n => tr(`Déclenche ${n} coups de feu`, `Trigger ${n} kitchen rushes`), p: G => G.fx },
  sig:    { v: [1, 2, 3],              t: n => n > 1 ? tr(`Cuisine ${n} recettes signature`, `Cook ${n} signature recipes`) : tr('Cuisine une recette signature', 'Cook a signature recipe'), p: G => Object.values(G.w).filter(l => l >= SIGNATURE).length },
  fusion: { v: [1, 2],                 t: n => n > 1 ? tr(`Cuisine ${n} recettes secrètes`, `Cook ${n} secret recipes`) : tr('Cuisine une recette secrète', 'Cook a secret recipe'), p: G => Object.keys(G.f).length },
  jeune:  { v: [6, 10, 14],            t: n => tr(`Atteins la vague ${n} sans repas du personnel`, `Reach wave ${n} without a staff meal`), p: G => G.meals ? 0 : G.wave },
  plat:   { v: [100, 300, 800],        t: (n, w) => tr(`Rassasie ${n} monstres avec ${plat(w)}`, `Feed ${n} monsters with ${plat(w)}`), p: (G, w) => G.kw[w] || 0 },
};
function orders(T) { // complète le profil à 3 commandes, toutes de sortes différentes
  T.ord = T.ord || [];
  while (T.ord.length < 3) {
    const ks = Object.keys(ORDERS).filter(k => !T.ord.some(o => o.k === k)), k = ks[Math.floor(Math.random() * ks.length)];
    const i = Math.floor(Math.random() * ORDERS[k].v.length), w = Object.keys(WEAPONS)[Math.floor(Math.random() * 6)];
    T.ord.push({ k, n: ORDERS[k].v[i], r: 2 + i * 2, ...(k === 'plat' ? { w } : {}) });
  }
  return T;
}
const orderText = o => ORDERS[o.k].t(o.n, o.w), orderProg = (G, o) => ORDERS[o.k].p(G, o.w);

// Fin de partie : points (1 par vague survécue + commandes servies), commandes remplacées, livre de recettes
function settle(T, G) {
  const done = G.ord.filter(o => o.ok), id = o => o.k + o.n + (o.w || '');
  const won = G.wave - 1 + done.reduce((a, o) => a + o.r, 0);
  T.pts = (T.pts || 0) + won;
  T.ord = (T.ord || []).filter(o => !done.some(d => id(d) === id(o)));
  orders(T);
  T.fu = T.fu || {}; for (const k in G.f) T.fu[k] = Math.max(T.fu[k] || 0, G.f[k]);
  T.lv = T.lv || {}; for (const k in G.w) T.lv[k] = Math.max(T.lv[k] || 0, G.w[k]);
  return { won, done };
}

// Pub regardée après la mort : une seule fois par partie, PV pleins, et les monstres autour soufflés
function revive(G) {
  G.over = false; G.rev = 1; G.p.hp = G.s.maxhp; G.p.inv = 3; G.spit = [];
  G.bl.push({ x: G.p.x, y: G.p.y, r: 340, d: 60 * hpMul(G.wave), t: 0, big: 1 });
}

const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
const hpMul = w => Math.pow(1.23, w - 1), dmgMul = w => Math.pow(1.085, w - 1);

function newGame(T = {}) {
  const s = { dmg: 1, rate: 1, area: 1, speed: 1, maxhp: 100, regen: 0, mag: 1, crit: .05, qty: 0, armor: 0, gain: 1, luck: 0 };
  for (const k in TALENTS) s[TALENTS[k].s] += TALENTS[k].f(T[k] || 0);
  return {
    t: 0, wave: 1, wt: 0, over: false, vw: 800, vh: 700,
    p: { x: 0, y: 0, hp: s.maxhp, dir: 1, mv: 0, inv: 0 },
    s,
    w: { tomate: 1 }, cd: {}, tot: {},
    e: [], b: [], bombs: [], spit: [], coins: [], items: [],
    xp: 0, lvl: 1, need: 5, picks: [], cards: null, kills: 0, gas: [], bl: [], gt: 2, fev: 0, ft: 0, id: 1, sp: 6, ang: 0, ev: [],
    f: {}, ord: (T.ord || []).map(o => ({ ...o })), kk: {}, kw: {}, gx: 0, fx: 0, meals: 0, rev: 0, // recettes secrètes, commandes et leurs compteurs
    rush: 0, tr: [], trT: 0, trD: 0, // chili, sauce arrabbiata
  };
}

// Paliers tous les SIGNATURE niveaux : le 1er (recette signature) double les dégâts, chaque suivant +25 %
const palier = L => Math.floor(L / SIGNATURE);
const lvDmg = L => (1 + .25 * (L - 1)) * (L >= SIGNATURE ? 2 * Math.pow(1.25, palier(L) - 1) : 1);
const pizzaCount = G => Math.min(1 + Math.ceil(G.w.pizza / 2) + G.s.qty, 12);
const pizzaR = G => 78 + 22 * G.s.area;
const soupR = G => { // minestrone : déborde, puis tout l'écran au niveau max
  const b = Math.min(90 + 5 * G.w.soupe, 150) * Math.sqrt(G.s.area), L = fl(G, 'soupe');
  return L ? b * 1.4 + (Math.hypot(G.vw, G.vh) / 2 - b * 1.4) * (L - 1) / (FUSION_LV - 1) : b;
};
const ring2 = G => pizzaR(G) * (1.7 + .1 * fl(G, 'pizza')); // calzone : 2e couronne
function pizzas(G) {
  const n = pizzaCount(G), R = pizzaR(G), out = [];
  for (const [r, a0] of G.f.pizza ? [[R, G.ang], [ring2(G), -G.ang * .8]] : [[R, G.ang]]) // calzone : 2e couronne, en sens inverse
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * Math.PI * 2;
      out.push({ x: G.p.x + Math.cos(a) * r, y: G.p.y + Math.sin(a) * r, a });
    }
  return out;
}

function spawn(G, k, x, y) {
  if (x === undefined) { // juste hors écran, sur le bord du rectangle visible
    const hw = G.vw / 2 + 50, hh = G.vh / 2 + 50, u = rnd(1, -1), s = Math.random() < .5 ? -1 : 1;
    [x, y] = Math.random() < hh / (hw + hh) ? [s * hw, u * hh] : [u * hw, s * hh];
    x += G.p.x; y += G.p.y;
  }
  const K = KINDS[k], hp = K.hp * hpMul(G.wave) * (G.f.spaghetti ? 2 : 1); // bolognaise : monstres coriaces
  G.e.push({ id: G.id++, k, x, y, hp, mhp: hp, r: K.r, fl: 0, ph: 0, slow: 0, cd: rnd(3, 1), st: 0, dx: 0, dy: 0, dir: 1 });
}

const HORDE = w => w >= 8 && w % 5 === 3, HORDE_X = 3; // vagues palier (8, 13, 18…) : un car de touristes, 3 fois plus de monstres
const FEVER = 7, feverNeed = w => 35 + w * 14;
const rateOf = G => G.s.rate * (G.ft > 0 ? 2 : 1);

// raw : dégâts fixes (explosions du décor), sans bonus ni critique
function hit(G, e, base, src, raw) {
  if (e.dead) return;
  const c = raw ? 0 : G.s.crit, n = Math.floor(c) + (Math.random() < c % 1 ? 1 : 0);
  const d = base * (raw ? 1 : G.s.dmg) * (1 + n);
  G.tot[src] = (G.tot[src] || 0) + Math.min(d, e.hp);
  e.hp -= d; e.fl = .09;
  G.ev.push({ t: 'hit', x: e.x, y: e.y - e.r, d, c: n > 0, s: src });
  if (e.hp > 0) return;
  e.dead = true; G.kills++; G.kk[e.k] = (G.kk[e.k] || 0) + 1; G.kw[src] = (G.kw[src] || 0) + 1;
  G.ev.push({ t: 'kill', x: e.x, y: e.y, k: e.k, r: e.r });
  coin(G, e.x, e.y, KINDS[e.k].xp);
  if (src === 'tomate' && G.f.tomate) splash(G, e.x, e.y, .09); // sauce arrabbiata : il éclate à son tour -> réaction en chaîne
  if (src === 'soupe' && G.f.soupe) G.p.hp = Math.min(G.s.maxhp, G.p.hp + G.s.maxhp * .006); // minestrone
  if (G.ft <= 0 && (G.fev += 1 / feverNeed(G.wave)) >= 1) { G.fev = 0; G.ft = FEVER; G.fx++; G.ev.push({ t: 'fever' }); }
  if (e.k === 'gros') G.bl.push({ x: e.x, y: e.y, r: 95, d: 14 * hpMul(G.wave), t: .14 }); // trop mangé : il explose
  if (e.k === 'gelee') for (let i = 0; i < 3; i++) spawn(G, 'mini', e.x + rnd(20, -20), e.y + rnd(20, -20));
  if (e.k === 'boss') { G.picks.push(2); G.items.push({ k: 'repas', x: e.x + 30, y: e.y }, { k: 'aimant', x: e.x - 30, y: e.y }); }
  else if (Math.random() < .006) G.items.push({ k: 'repas', x: e.x, y: e.y });
  else if (Math.random() < .002 * AIM(G.s.luck)) G.items.push({ k: 'aimant', x: e.x, y: e.y });
}

// Sauce arrabbiata : éclaboussure de tomate, rayon selon les portions et le niveau ; passe par les explosions (léger retard, allume le gaz)
const splash = (G, x, y, t) => G.bl.push({ x, y, r: 45 * G.s.area * (.85 + .15 * fl(G, 'tomate')), d: 5 * lvDmg(G.w.tomate) * fx(G, 'tomate'), t, s: 'tomate' });

function coin(G, x, y, v) {
  // au-delà du plafond, on grossit une pièce existante : aucun pourboire n'est perdu
  if (G.coins.length >= MAX_COINS) G.coins[Math.floor(rnd(G.coins.length))].v += v;
  else G.coins.push({ x, y, v, go: 0 });
}

function hurt(G, d) {
  if (G.p.inv > 0) return;
  d *= 1 - G.s.armor; G.p.hp -= d; G.p.inv = .55;
  if (G.f.piment) { G.rush = 2; G.bl.push({ x: G.p.x, y: G.p.y, r: 160 * G.s.area * (.9 + .1 * G.f.piment), d: 40 * lvDmg(G.w.piment) * fx(G, 'piment'), t: 0, s: 'piment', big: 1 }); } // chili : sang chaud
  G.ev.push({ t: 'hurt', d });
  if (G.p.hp <= 0) { G.p.hp = 0; G.over = true; G.ev.push({ t: 'over' }); }
}

// Sauce arrabbiata : traînée derrière le chef, qui brûle ce qui marche dedans
function sauce(G, dt) {
  const { p, s } = G, r = 24 * s.area;
  if ((G.trT -= dt) < 0 && p.mv > .2) { G.trT = .12; G.tr.push({ x: p.x, y: p.y, l: 3 }); }
  for (const q of G.tr) q.l -= dt;
  G.tr = G.tr.filter(q => q.l > 0);
  if ((G.trD -= dt) > 0) return;
  G.trD = .3; // ponytail: monstres × points de traînée (300 × 25), grille si ça rame
  for (const e of G.e) if (G.tr.some(q => Math.abs(q.x - e.x) < r + e.r && Math.abs(q.y - e.y) < r + e.r)) hit(G, e, 12 * lvDmg(G.w.tomate) * fx(G, 'tomate'), 'tomate');
}

function nearest(G, x, y, max, skip) {
  let best = null, bd = max * max;
  for (const e of G.e) {
    if (e.dead || (skip && skip.includes(e.id))) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function fire(G, dt) {
  const { p, s, w, cd } = G, rate = rateOf(G);
  const ready = (k, time) => {
    if (!w[k]) return false;
    cd[k] = (cd[k] || 0) - dt;
    if (cd[k] > 0) return false;
    cd[k] = time / rate;
    return true;
  };
  const target = nearest(G, p.x, p.y, RANGE);
  if (target) {
    const a0 = Math.atan2(target.y - p.y, target.x - p.x);
    if (!G.f.soupe && ready('tomate', .55)) { // minestrone : plus aucune tomate
      const L = w.tomate, n = Math.min(1 + Math.floor(L / 2) + s.qty, 16), gap = Math.min(.16, 1.8 / n);
      for (let i = 0; i < n; i++) {
        const a = a0 + (i - (n - 1) / 2) * gap;
        G.b.push({ k: 'tomate', x: p.x, y: p.y, vx: Math.cos(a) * 480, vy: Math.sin(a) * 480, l: 1.1, r: 9 * s.area, d: 10 * lvDmg(L) * fx(G, 'tomate'), pc: Math.floor(L / 4), h: [] });
      }
      G.ev.push({ t: 'shot' });
    }
    if (ready('baguette', 1.9)) {
      const L = w.baguette, v = G.f.baguette ? 2 : 1, n = Math.min(1 + Math.floor(L / 3) + s.qty, 10) * v;
      for (let i = 0; i < n; i++) {
        const a = a0 + i / n * Math.PI * 2;
        G.b.push({ k: 'baguette', x: p.x, y: p.y, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, l: 2.2, r: 20 * s.area * v, d: 17 * lvDmg(L) * fx(G, 'baguette'), pc: 1e9, h: [] });
      }
    }
    if (ready('piment', 2.1)) {
      const L = w.piment, v = G.f.piment, n = Math.min(1 + Math.floor(L / 3) + s.qty, 10) * (v ? 2 : 1);
      const near = G.e.filter(e => !e.dead && (v ? Math.abs(e.x - p.x) < G.vw / 2 && Math.abs(e.y - p.y) < G.vh / 2 : Math.hypot(e.x - p.x, e.y - p.y) < RANGE)); // volcan : tout l'écran
      for (let i = 0; i < n; i++) {
        const e = near[Math.floor(rnd(near.length))];
        if (e) G.bombs.push({ x0: p.x, y0: p.y, x: e.x + rnd(25, -25), y: e.y + rnd(25, -25), t: 0, T: .5 + i * .06, r: 68 * s.area * (v ? .9 + .1 * v : 1), d: 26 * lvDmg(L) * fx(G, 'piment') });
      }
    }
    if (ready('spaghetti', 1.3)) {
      const L = w.spaghetti, v = G.f.spaghetti, strands = Math.min(1 + s.qty, 5), used = [];
      for (let j = 0; j < strands; j++) {
        const pts = [p.x, p.y]; let x = p.x, y = p.y;
        for (let i = 0; i < (v ? 12 * v : Math.min(3 + L, 20)); i++) { // bolognaise : de plus en plus de rebonds, tout l'écran au niveau 5
          const e = nearest(G, x, y, i ? (v ? 200 + 50 * v : 150) * s.area : RANGE, used);
          if (!e) break;
          used.push(e.id); x = e.x; y = e.y; pts.push(x, y);
          hit(G, e, 13 * lvDmg(L) * fx(G, 'spaghetti'), 'spaghetti');
          if (v) e.tie = (e.k === 'boss' ? .3 : 1) * (.5 + .1 * v); // bolognaise : ligoté, plus longtemps à chaque niveau
        }
        if (pts.length > 2) G.ev.push({ t: 'chain', pts });
      }
    }
  }
  if (w.soupe && ready('soupe', .4)) {
    const R = soupR(G);
    for (const e of G.e) {
      if (Math.hypot(e.x - p.x, e.y - p.y) >= R + e.r) continue;
      e.slow = .6; hit(G, e, 3.5 * lvDmg(w.soupe) * fx(G, 'soupe'), 'soupe');
    }
  }
  if (w.pizza) {
    G.ang += dt * 2.6 * Math.min(rate, 2.5);
    const r = 17 * s.area, every = .4 / rate;
    for (const o of pizzas(G)) for (const e of G.e)
      if (e.ph <= G.t && Math.hypot(e.x - o.x, e.y - o.y) < r + e.r) { e.ph = G.t + every; hit(G, e, 9 * lvDmg(w.pizza) * fx(G, 'pizza'), 'pizza'); }
  }
}

function moveEnemies(G, dt) {
  const { p } = G, sm = Math.min(1 + G.wave * .012, 1.6), dm = dmgMul(G.wave);
  const far = Math.hypot(G.vw, G.vh) / 2 + 260;
  // ponytail: comparaison de toutes les paires (300² / 2), grille spatiale si MAX_E dépasse ~800
  for (let i = 0; i < G.e.length; i++) {
    const e = G.e[i], K = KINDS[e.k];
    let dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    if (d > far) { e.x = p.x + dx * .85; e.y = p.y + dy * .85; continue; } // semé : il revient par l'autre côté
    dx /= d; dy /= d; e.dir = dx < 0 ? -1 : 1;
    e.fl -= dt; e.slow -= dt;
    let v = K.sp * sm * (e.slow > 0 ? .7 : 1);
    if (e.k === 'crache') {
      if (d < 230) v *= d < 170 ? -.6 : 0;
      if ((e.cd -= dt) < 0 && d < 380) { e.cd = 2.6; G.spit.push({ x: e.x, y: e.y, vx: dx * 190, vy: dy * 190, l: 3, d: K.dmg * dm }); }
    }
    if (e.k === 'boss') { // poursuit, se fige (annonce), charge, puis crache en cercle
      e.cd -= dt;
      if (e.st === 0 && e.cd < 0) { e.st = 1; e.cd = .75; }
      else if (e.st === 1) { v = 0; e.dx = dx; e.dy = dy; if (e.cd < 0) { e.st = 2; e.cd = .65; } }
      else if (e.st === 2) {
        dx = e.dx; dy = e.dy; v = 430;
        if (e.cd < 0) {
          e.st = 0; e.cd = 2.8;
          for (let j = 0; j < 12; j++) { const a = j / 12 * 6.283; G.spit.push({ x: e.x, y: e.y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, l: 3, d: 10 * dm }); }
        }
      }
    }
    if (e.tie > 0) { e.tie -= dt; v = 0; } // ligoté par la bolognaise
    e.x += dx * v * dt; e.y += dy * v * dt;
    if (d < e.r + 13) hurt(G, K.dmg * dm);
    for (let j = i + 1; j < G.e.length; j++) {
      const o = G.e[j], ox = o.x - e.x, oy = o.y - e.y, m = (e.r + o.r) * .85;
      if (ox > m || ox < -m || oy > m || oy < -m) continue;
      const q = Math.hypot(ox, oy) || .01;
      if (q >= m) continue;
      const push = (m - q) / q * .25, we = o.r / (e.r + o.r);
      e.x -= ox * push * we; e.y -= oy * push * we;
      o.x += ox * push * (1 - we); o.y += oy * push * (1 - we);
    }
  }
}

// Bonbonnes : s'allument au contact du chef ou d'un plat. Les explosions se propagent avec un léger retard.
function explosions(G, dt) {
  const { p } = G, far = Math.hypot(G.vw, G.vh) / 2 + 300;
  if ((G.gt -= dt) < 0 && G.gas.length < 5) {
    const a = rnd(Math.PI * 2), d = rnd(520, 260);
    G.gas.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, f: 0 }); G.gt = 5;
  }
  for (const c of G.gas) {
    if (!c.f) {
      if (Math.hypot(c.x - p.x, c.y - p.y) < 40) { c.f = .9; G.ev.push({ t: 'fuse' }); }
      else if (G.b.some(b => Math.hypot(b.x - c.x, b.y - c.y) < b.r + 16)) c.f = .12;
    } else if ((c.f -= dt) <= 0) { c.out = true; G.gx++; G.bl.push({ x: c.x, y: c.y, r: 175, d: 40 * hpMul(G.wave), t: 0, big: 1 }); }
    if (Math.hypot(c.x - p.x, c.y - p.y) > far) c.out = true;
  }
  for (const b of G.bl.slice()) if ((b.t -= dt) <= 0) {
    b.done = true;
    G.ev.push({ t: b.s === 'tomate' ? 'splash' : 'boom', x: b.x, y: b.y, r: b.r, big: b.big });
    for (const e of G.e) if (Math.hypot(e.x - b.x, e.y - b.y) < b.r + e.r) hit(G, e, b.d, b.s || 'gaz', !b.s); // s : explosion d'un plat (bonus et critiques)
    for (const c of G.gas) if (!c.out && Math.hypot(c.x - b.x, c.y - b.y) < b.r + 20) c.f = Math.min(c.f || 9, .15);
  }
  G.gas = G.gas.filter(c => !c.out); G.bl = G.bl.filter(b => !b.done);
}

function step(G, dt, ix, iy) {
  if (G.over || G.picks.length) return;
  const { p, s } = G;
  G.t += dt; G.wt += dt; p.inv -= dt; G.ft -= dt;
  const m = Math.hypot(ix, iy), k = m > 1 ? 1 / m : 1;
  p.mv = Math.min(m, 1); p.ix = ix; p.iy = iy;
  G.rush -= dt;
  const gl = 1 - Math.exp(-dt * 15), sp = k * 185 * s.speed * (G.rush > 0 ? 1.45 : 1); // accélère et freine en ~0,1 s au lieu de sauter d'une vitesse à l'autre
  p.vx = (p.vx || 0) + (ix * sp - (p.vx || 0)) * gl; p.vy = (p.vy || 0) + (iy * sp - (p.vy || 0)) * gl;
  p.x += p.vx * dt; p.y += p.vy * dt;
  if (Math.abs(ix) > .1) p.dir = ix < 0 ? -1 : 1;
  p.hp = Math.min(s.maxhp, p.hp + s.regen * dt);

  if (G.wt >= WAVE_TIME) {
    G.wt = 0; G.wave++;
    const boss = G.wave % 5 === 0;
    if (boss) for (let i = 0; i < 1 + Math.floor(G.wave / 15); i++) spawn(G, 'boss');
    G.ev.push({ t: 'wave', n: G.wave, boss, horde: HORDE(G.wave) });
  }
  G.sp += dt * (1.3 + G.wave * .6) * (HORDE(G.wave) ? HORDE_X : 1);
  while (G.sp >= 1) {
    G.sp--;
    if (G.e.length >= MAX_E) continue;
    const ok = Object.keys(KINDS).filter(q => KINDS[q].from <= G.wave);
    let x = rnd(ok.reduce((a, q) => a + KINDS[q].w, 0));
    spawn(G, ok.find(q => (x -= KINDS[q].w) < 0) || 'gob');
  }

  if (G.f.tomate) sauce(G, dt);
  moveEnemies(G, dt);
  fire(G, dt);
  explosions(G, dt);

  for (const b of G.b) {
    b.l -= dt;
    if (b.k === 'baguette' && b.l < 1.65) { // demi-tour : peut retoucher les mêmes monstres
      if (!b.back) { b.back = true; b.h = []; }
      const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1;
      b.vx = dx / d * 520; b.vy = dy / d * 520;
      if (d < 22) b.l = 0;
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    for (const e of G.e) {
      if (b.l <= 0) break;
      if (e.dead || Math.abs(e.x - b.x) > e.r + b.r || Math.hypot(e.x - b.x, e.y - b.y) > e.r + b.r || b.h.includes(e.id)) continue;
      b.h.push(e.id); hit(G, e, b.d, b.k);
      if (b.k === 'tomate' && G.f.tomate) splash(G, e.x, e.y, 0);
      if (b.k === 'baguette' && G.f.baguette && e.k !== 'boss') { const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1, k = 55 + 25 * G.f.baguette; e.x += dx / d * k; e.y += dy / d * k; } // fougasse
      if (b.pc-- <= 0) b.l = 0;
    }
  }
  for (const b of G.bombs) if ((b.t += dt) >= b.T) {
    G.ev.push({ t: 'boom', x: b.x, y: b.y, r: b.r });
    for (const e of G.e) if (Math.hypot(e.x - b.x, e.y - b.y) < b.r + e.r) hit(G, e, b.d, 'piment');
    if (G.f.piment && Math.hypot(p.x - b.x, p.y - b.y) < b.r + 13) hurt(G, s.maxhp * .12); // chili con carne : ça brûle aussi le chef
  }
  const wall = G.f.pizza && pizzaR(G); // calzone : la couronne de pizzas arrête tous les crachats
  for (const q of G.spit) {
    q.l -= dt; q.x += q.vx * dt; q.y += q.vy * dt;
    const qd = Math.hypot(q.x - p.x, q.y - p.y);
    if (wall && (Math.abs(qd - wall) < 14 || Math.abs(qd - ring2(G)) < 14)) { q.l = 0; G.ev.push({ t: 'block', x: q.x, y: q.y }); continue; }
    if (Math.hypot(q.x - p.x, q.y - p.y) < 21) { q.l = 0; hurt(G, q.d); }
  }
  for (const i of G.items) if (Math.hypot(i.x - p.x, i.y - p.y) < 38) {
    i.got = true;
    if (i.k === 'repas') { p.hp = Math.min(s.maxhp, p.hp + s.maxhp * .35); G.meals++; }
    else for (const c of G.coins) c.go = 1;
    G.ev.push({ t: 'item', k: i.k });
  }
  for (const c of G.coins) {
    const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy) || 1;
    if (d < 75 * s.mag) c.go = 1;
    if (!c.go) continue;
    c.go += dt * 3;
    const v = Math.min(260 * c.go * dt, d);
    c.x += dx / d * v; c.y += dy / d * v;
    if (d < 24) { c.got = true; G.xp += c.v * s.gain; G.ev.push({ t: 'coin' }); }
  }
  while (G.xp >= G.need) {
    G.xp -= G.need; G.lvl++; G.picks.push(0);
    G.need = Math.round(5 + G.lvl * 3 + Math.pow(G.lvl, 1.75) * .55);
  }
  for (const o of G.ord) if (!o.ok && orderProg(G, o) >= o.n) { o.ok = 1; G.ev.push({ t: 'order', o }); }
  G.e = G.e.filter(e => !e.dead); G.b = G.b.filter(b => b.l > 0); G.bombs = G.bombs.filter(b => b.t < b.T);
  G.spit = G.spit.filter(q => q.l > 0); G.coins = G.coins.filter(c => !c.got); G.items = G.items.filter(i => !i.got);
}

// Les bonnes raretés deviennent plus fréquentes à chaque vague.
function rollRarity(wave, min, luck = 0) {
  const k = EPIC(luck), w = [100, 28 + wave * 2, (6 + wave * 1.6) * k, (1 + wave * .7) * k].map((x, i) => i < min ? 0 : x);
  let x = rnd(w[0] + w[1] + w[2] + w[3]);
  return Math.max(min, w.findIndex(q => (x -= q) < 0));
}
function drawCards(G) {
  const min = G.picks[0], out = [], fz = fusable(G);
  if (fz.length && Math.random() < .5) { // une recette secrète au plus par tirage, au hasard : refuser ne bloque pas les cartes
    const k = fz[Math.floor(rnd(fz.length))];
    out.push({ k, r: 3, fu: 1, lv: 1, n: FUSIONS[k].n, d: FUSIONS[k].d, c: FUSIONS[k].c });
  }
  while (out.length < 3) {
    const ups = Object.keys(G.f).filter(k => G.f[k] < FUSION_LV && !out.some(c => c.k === k)); // amélioration d'une recette secrète
    if (ups.length && Math.random() < .15) {
      const k = ups[Math.floor(rnd(ups.length))], L = G.f[k] + 1;
      out.push({ k, r: 3, fu: 1, up: 1, lv: L, n: FUSIONS[k].n, d: tr(`Niveau ${L - 1} → ${L} : +25 % de dégâts, ${FUSIONS[k].up}.`, `Level ${L - 1} → ${L}: +25% damage, ${FUSIONS[k].up}.`) });
      continue;
    }
    const r = rollRarity(G.wave, min, G.s.luck), ws = Object.keys(WEAPONS);
    const ss = Object.keys(STATS).filter(k => r >= (STATS[k].min || 0) && !(G.s[k] >= STATS[k].max));
    const isW = Math.random() < .5, pool = isW ? ws : ss, k = pool[Math.floor(rnd(pool.length))];
    if (out.some(c => c.k === k)) continue;
    if (isW) {
      const from = G.w[k] || 0, to = from + RAR[r].lv, sig = from < SIGNATURE && to >= SIGNATURE;
      out.push({ k, r, w: 1, to, sig, n: to >= SIGNATURE ? WEAPONS[k].sig : WEAPONS[k].n,
        d: sig ? tr('Recette signature : dégâts doublés', 'Signature recipe: double damage') : palier(to) > palier(from) ? tr(`Palier ${palier(to)} : dégâts +25 %`, `Tier ${palier(to)}: +25% damage`) : from ? tr(`Niveau ${from} → ${to}`, `Level ${from} → ${to}`) : tr('Nouveau. ', 'New. ') + WEAPONS[k].d });
    } else {
      const v = k === 'qty' ? r - 1 : STATS[k].v * RAR[r].m;
      out.push({ k, r, w: 0, v, n: STATS[k].n, d: STATS[k].t(v) });
    }
  }
  return out;
}
function choose(G, c) {
  if (c.fu) { if (!G.f[c.k] && FUSIONS[c.k].x) FUSIONS[c.k].x(G); G.f[c.k] = c.lv || 1; G.ev.push({ t: 'fusion', k: c.k, lv: G.f[c.k] }); } // contrepartie payée à la découverte
  else if (c.w) G.w[c.k] = c.to;
  else {
    G.s[c.k] = Math.min(G.s[c.k] + c.v, STATS[c.k].max || Infinity);
    if (c.k === 'maxhp') G.p.hp += c.v;
  }
  G.picks.shift(); G.cards = null;
}

// Joueur automatique : démo de l'écran-titre et équilibrage (sim.test.js)
function bot(G) {
  let x = 0, y = 0;
  const p = G.p, rep = (o, r, f) => { const dx = p.x - o.x, dy = p.y - o.y, d = Math.max(Math.hypot(dx, dy) - r, 4); if (d < 190) { x += dx / d * f / d; y += dy / d * f / d; } };
  for (const e of G.e) rep(e, e.r, e.k === 'boss' ? 5 : 1);
  for (const q of G.spit) rep(q, 8, 1);
  if (G.f.piment) for (const b of G.bombs) if (b.T - b.t < .35) rep(b, b.r, 2); // volcan : s'écarte des piments qui vont tomber
  let c = null, bd = 300;
  for (const o of G.coins) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < bd) { bd = d; c = o; } }
  if (c) { x += (c.x - p.x) / bd * .022; y += (c.y - p.y) / bd * .022; }
  const m = Math.hypot(x, y);
  return m > .004 ? [x / m, y / m] : [0, 0];
}

if (typeof module !== 'undefined') module.exports = { newGame, step, drawCards, choose, bot, hpMul, MAX_E, MAX_COINS, EN, tr, WEAPONS, STATS, TALENTS, learn, rollRarity, FUSIONS, FUSION_MAX, FUSION_WAVE, FUSION_LV, ORDERS, orders, orderText, orderProg, settle, revive, SIGNATURE };
