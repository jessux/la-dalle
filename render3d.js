// Rendu 3D (three.js). Lit l'état G de sim.js, ne le modifie jamais.
// Repère : x jeu -> x, y jeu -> z, hauteur -> y. U = mètres par unité de jeu.
const R3 = (() => {
  const T = THREE, U = .03, TAU = Math.PI * 2, rd = (a = 1, b = 0) => b + Math.random() * (a - b);
  const LOW = matchMedia('(pointer:coarse)').matches, Q = LOW ? .68 : 1, DPRS = [2, 1.5, 1.15, .85]; // téléphone : modèles et ombres allégés
  let camX = 0, camZ = 0, rn, scene, cam, sun, env, W = 1, H = 1, tier = LOW ? 1 : 0, slow = 0, baseDpr = 1, camD = 20, kick = 0, time = 0;
  const TILT = 1.02, V = new T.Vector3(), O = new T.Object3D(), COL = new T.Color(), UP = new T.Vector3(0, 1, 0);

  /* ---------- géométries : des morceaux fusionnés, avec couleur, métal et rugosité par sommet ---------- */
  const n3 = (x, y, z) => Math.sin(x * 1.7 + Math.sin(y * 2.3 + z)) * Math.sin(y * 1.9 + Math.sin(z * 2.1 + x * .7)) * Math.sin(z * 1.5 + 1.3 + Math.sin(x * 1.1));
  function P(geo, col, o = {}) {
    if (o.bump) {
      const a = geo.attributes.position, q = geo.attributes.normal, f = o.f || 4;
      for (let i = 0; i < a.count; i++) { const k = n3(a.getX(i) * f, a.getY(i) * f, a.getZ(i) * f) * o.bump; a.setXYZ(i, a.getX(i) + q.getX(i) * k, a.getY(i) + q.getY(i) * k, a.getZ(i) + q.getZ(i) * k); }
      geo.computeVertexNormals();
    }
    const g = geo.index ? geo.toNonIndexed() : geo;
    O.position.set(...(o.p || [0, 0, 0])); O.rotation.set(...(o.q || [0, 0, 0])); O.scale.set(...(typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s || [1, 1, 1])); O.updateMatrix();
    g.applyMatrix4(O.matrix);
    const n = g.attributes.position.count, c = new Float32Array(n * 3), m = new Float32Array(n * 2), k = new T.Color(col), gl = o.glow || 1, a = g.attributes.position;
    for (let i = 0; i < n; i++) {
      const v = gl * (o.spot ? 1 + o.spot * n3(a.getX(i) * 9, a.getY(i) * 9, a.getZ(i) * 9) : 1);
      c.set([k.r * v, k.g * v, k.b * v], i * 3); m.set([o.m || 0, o.r === undefined ? .5 : o.r], i * 2);
    }
    g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setAttribute('mr', new T.BufferAttribute(m, 2));
    return g;
  }
  function join(parts, ao) {
    const out = new T.BufferGeometry();
    for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['mr', 2]]) {
      const all = parts.map(p => p.attributes[k].array), a = new Float32Array(all.reduce((t, x) => t + x.length, 0)); let i = 0;
      for (const x of all) { a.set(x, i); i += x.length; }
      out.setAttribute(k, new T.BufferAttribute(a, s));
    }
    if (ao) { // ombre de contact : le bas des corps est plus sombre
      const y = out.attributes.position, c = out.attributes.color;
      for (let i = 0; i < y.count; i++) { const k = .38 + .62 * Math.min(1, Math.max(0, y.getY(i) / ao)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
    }
    return out;
  }
  const sph = (w = 12, h = 9) => new T.SphereGeometry(1, Math.max(5, Math.round(w * Q)), Math.max(4, Math.round(h * Q))), cone = (n = 7) => new T.ConeGeometry(1, 1, n), cyl = (a = 1, b = 1, n = 18) => new T.CylinderGeometry(a, b, 1, n);
  const lathe = (pts, n = 28) => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n);
  const tube = (pts, r, n = 10, k = 7) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), n, r, k);

  function creature(o) {
    const [bx, by, bz] = o.body, cy = by * .98, skin = { r: o.r || .42, spot: .3 }, q = [P(sph(26, 18), o.col, { ...skin, bump: o.bump || .05, f: 5, s: o.body, p: [0, cy, 0] })];
    q.push(P(sph(12, 9), o.belly, { r: .5, spot: .15, s: [bx * .72, by * .62, bz * .5], p: [0, cy * .62, bz * .55] }));
    const [mw, mh, my] = o.mouth, mz = bz * Math.sqrt(Math.max(.1, 1 - ((my - cy) / by) ** 2)) * .93;
    q.push(P(sph(14, 9), '#7d1420', { r: .2, s: [mw * 1.14, mh * 1.22, .2], p: [0, my, mz - .03], q: [-.35, 0, 0] }), P(sph(12, 8), '#16030a', { r: .25, s: [mw, mh, .2], p: [0, my, mz + .035], q: [-.35, 0, 0] }));
    q.push(P(sph(9, 6), '#d8465a', { r: .15, s: [mw * .55, mh * .4, .16], p: [0, my - mh * .45, mz + .14], q: [-.2, 0, 0] }));
    for (let i = 0; i < o.teeth; i++) { // crocs en haut et en bas
      const u = (i + .5) / o.teeth * 2 - 1, e = Math.sqrt(1 - u * u * .85), l = mh * (i % 2 ? .62 : .9);
      q.push(P(cone(5), '#f3e8c8', { r: .25, s: [mw * .13, l, mw * .13], p: [u * mw * .95, my + mh * e * .95 - l * .3, mz + .15 - .1 * u * u], q: [Math.PI - .3, 0, 0] }));
      if (i % 2 === 0) q.push(P(cone(5), '#e6d7ae', { r: .25, s: [mw * .12, l * .7, mw * .12], p: [u * mw * .8, my - mh * e * .85 + l * .2, mz + .2 - .1 * u * u], q: [-.2, 0, 0] }));
    }
    for (const [x, y, z, r] of o.eyes) {
      q.push(P(sph(10, 8), o.col, { ...skin, s: r * 1.22, p: [x, y, z - r * .32] }), P(sph(10, 8), o.eye || '#ffd23c', { r: .08, glow: 1.7, s: r, p: [x, y, z] }));
      q.push(P(sph(7, 6), '#050208', { r: .05, s: [r * .34, r * .62, r * .3], p: [x * .96, y + r * .28, z + r * .82], q: [-.3, 0, 0] }));
    }
    for (const s of [-1, 1]) {
      if (o.arm) {
        q.push(P(tube([[s * bx * .8, cy * 1.05, .1], [s * (bx + .22), cy * .85, .3], [s * (bx + .12), cy * .8, .72]], o.arm, 5, 6), o.col, skin));
        for (let i = -1; i < 2; i++) q.push(P(cone(5), '#efe2c0', { r: .3, s: [.045, .2, .045], p: [s * (bx + .12) + i * .09, cy * .8, .82], q: [1.6, 0, 0] }));
      }
      q.push(P(sph(8, 6), o.col, { ...skin, s: [.27, .16, .36], p: [s * bx * .5, .13, .16] }));
      if (o.horn) q.push(P(tube([[s * bx * .42, cy + by * .75, 0], [s * bx * .72, cy + by * 1.02, -.02], [s * bx * .66, cy + by * 1.32, .1]], .1, 4, 6), '#d9c79a', { r: .35, spot: .5 }), P(cone(6), '#8a6a42', { r: .3, s: [.1, .26, .1], p: [s * bx * .64, cy + by * 1.41, .12], q: [.3, 0, s * .2] }));
    }
    return join(q.concat(o.more || []), .8);
  }
  const lumps = (n, col, R, y, k, glow, r) => Array.from({ length: n }, (_, i) => { const a = i * 2.4, h = (i + .5) / n; return P(sph(7, 5), col, { glow, r, s: k * (.6 + (i * 7 % 5) / 6), p: [Math.cos(a) * R * Math.sqrt(1 - h * h * .8), y + h * R * .9, Math.sin(a) * R * Math.sqrt(1 - h * h * .8) * .8 - .15] }); });

  const GEO = {
    gob: () => creature({ col: '#6b3a8e', belly: '#a37bb0', body: [.8, .88, .72], mouth: [.46, .25, .92], teeth: 7, eyes: [[-.3, 1.42, .52, .18], [.3, 1.42, .52, .21]], arm: .12, horn: 1 }),
    vif: () => creature({ col: '#c0617a', belly: '#e2a3a6', body: [.68, .85, .72], mouth: [.42, .2, .78], teeth: 6, eyes: [[0, 1.3, .58, .33]], eye: '#eafff0', arm: .09, r: .3,
      more: [-1, 1].flatMap(s => [P(sph(8, 7), '#c0617a', { s: [.17, .6, .09], p: [s * .48, 1.95, -.15], q: [-.3, 0, -s * .4] }), P(sph(8, 6), '#e8a0a4', { s: [.1, .45, .06], p: [s * .48, 1.96, -.08], q: [-.3, 0, -s * .4] })]).concat(P(tube([[0, .4, -.6], [.2, .3, -1.1], [-.2, .55, -1.5]], .06, 6, 5), '#d98a90')) }),
    gros: () => creature({ col: '#7a3328', belly: '#c08a5c', body: [1.02, .9, .92], mouth: [.66, .25, .88], teeth: 9, eyes: [[-.28, 1.42, .6, .13], [.28, 1.42, .6, .13]], arm: .17, bump: .08, more: lumps(9, '#ff6a14', .95, .85, .17, 2.4, .25) }),
    crache: () => creature({ col: '#5d8a2a', belly: '#d3d98a', body: [.9, .68, .85], mouth: [.6, .15, .68], teeth: 6, eyes: [[-.45, 1.3, .32, .26], [.45, 1.3, .32, .26]], eye: '#ffb020', r: .2, arm: .1, more: [P(sph(12, 8), '#d8e65a', { glow: 1.2, r: .12, s: [.5, .34, .4], p: [0, .35, .68] }), ...lumps(8, '#436a1c', .85, .62, .1, 1, .25)] }),
    gelee: () => creature({ col: '#4f6fd6', belly: '#8fa8ff', body: [.9, .86, .86], mouth: [.42, .22, .85], teeth: 5, eyes: [[-.27, 1.3, .62, .18], [.3, 1.33, .6, .2]], eye: '#fff6c0', r: .05, bump: .1, more: [P(sph(16, 6), '#3d58b8', { r: .05, bump: .12, f: 3, s: [1.12, .2, 1.08], p: [0, .12, 0] }), ...lumps(5, '#8fa8ff', .8, .9, .13, 1.2, .03)] }),
    boss: () => creature({ col: '#55305f', belly: '#f0ece0', body: [.9, .95, .8], mouth: [.52, .26, .86], teeth: 9, eyes: [[-.3, 1.42, .58, .17], [.3, 1.42, .58, .2]], eye: '#ff5030', arm: .15, more: [
      P(sph(16, 10), '#17141c', { r: .65, s: [.93, .6, .78], p: [0, .58, -.07] }), P(cyl(.85, .85, 24), '#141118', { r: .4, s: [1, .06, 1], p: [0, 1.82, -.05], q: [-.08, 0, 0] }), P(cyl(.6, .54, 24), '#141118', { r: .4, s: [1, .75, 1], p: [0, 2.2, -.08], q: [-.08, 0, 0] }),
      P(cyl(.57, .57, 24), '#b3121c', { r: .5, s: [1, .15, 1], p: [0, 1.94, -.06], q: [-.08, 0, 0] }), P(new T.TorusGeometry(.26, .035, 7, 20), '#ffc24a', { m: 1, r: .18, p: [.3, 1.43, .74], q: [-.25, 0, 0] }),
      P(tube([[.55, 1.38, .7], [.75, 1, .72], [.6, .6, .62]], .018, 8, 4), '#ffc24a', { m: 1, r: .2 }), ...[-1, 1].map(s => P(tube([[0, 1.16, .86], [s * .25, 1.1, .9], [s * .52, 1.2, .8], [s * .6, 1.34, .72]], .055, 8, 6), '#1a0f0c', { r: .5 })),
      ...[-1, 1].map(s => P(cone(4), '#b3121c', { r: .5, s: [.12, .24, .07], p: [s * .13, .5, .86], q: [0, 0, s * 1.57] }))] }),

    tomate: () => join([P(sph(18, 12), '#d81e0c', { r: .12, s: [1, .82, 1], bump: .03, f: 3 }), ...[0, 1, 2, 3, 4].map(i => P(cone(4), '#3c7a22', { r: .6, s: [.14, .6, .05], p: [Math.cos(i * 1.257) * .28, .81, Math.sin(i * 1.257) * .28], q: [0, -i * 1.257, -1.45] })), P(cyl(.05, .07, 6), '#4c6b24', { s: [1, .3, 1], p: [0, .92, 0] })]),
    pizza: () => {
      const s = new T.Shape(); s.moveTo(0, 1.05); s.lineTo(-.72, -.65); s.quadraticCurveTo(0, -.95, .72, -.65);
      const ex = (d, col, y, o) => P(new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .04, bevelThickness: .03, bevelSegments: 1 }), col, { p: [0, y, 0], q: [Math.PI / 2, 0, 0], ...o });
      return join([ex(.12, '#c98743', 0, { r: .8, spot: .2 }), ex(.04, '#ffbe3d', .08, { r: .22, spot: .25, s: [.9, .9, 1] }), P(tube([[-.78, .05, -.62], [0, .08, -.95], [.78, .05, -.62]], .17, 12, 8), '#b86a28', { r: .75, spot: .4 }),
        ...[[-.25, -.35, .2], [.28, -.3, .19], [0, .2, .17]].map(([x, z, r]) => P(cyl(1, 1, 14), '#a81f12', { r: .25, spot: .3, s: [r, .07, r], p: [x, .12, z] })), ...[[.05, -.05], [-.32, .02], [.2, .35]].map(([x, z], i) => P(sph(6, 4), '#2f7a22', { r: .4, s: [.13, .03, .07], p: [x, .16, z], q: [0, i * 2, 0] }))]);
    },
    piment: () => join([P(tube([[-.8, .3, 0], [-.3, .25, 0], [.3, -.05, 0], [.8, -.5, 0]], .25, 14, 9), '#e0140a', { r: .1 }), P(cone(9), '#e0140a', { r: .1, s: [.25, .5, .25], p: [.96, -.66, 0], q: [0, 0, -2.25] }), P(sph(9, 6), '#3c7a22', { s: [.16, .28, .28], p: [-.82, .3, 0] }), P(tube([[-.85, .3, 0], [-1.1, .4, 0], [-1.25, .62, 0]], .06, 5, 5), '#4c6b24')]),
    baguette: () => join([P(new T.CapsuleGeometry(.3, 1.7, 6, 14), '#b8671f', { r: .5, spot: .3, bump: .03, f: 6, q: [0, 0, 1.57] }), ...[-2, -1, 0, 1, 2].map(i => P(sph(8, 5), '#f2cf8f', { r: .85, s: [.2, .06, .09], p: [i * .36, .27, 0], q: [0, .65, 0] }))]),
    gaz: () => join([P(lathe([[0, 0], [.5, 0], [.56, .1], [.56, 1.25], [.5, 1.45], [.3, 1.62], [.14, 1.68], [.14, 1.8], [0, 1.8]]), '#c41a12', { m: .55, r: .32, spot: .12 }), P(cyl(.575, .575, 28), '#f4c21c', { m: .3, r: .4, s: [1, .26, 1], p: [0, .75, 0] }), ...[0, 1, 2, 3, 4, 5].map(i => P(new T.BoxGeometry(.13, .27, .02), '#14110f', { p: [Math.cos(i * 1.047) * .575, .75, Math.sin(i * 1.047) * .575], q: [0, 1.571 - i * 1.047, .5] })),
      P(new T.TorusGeometry(.32, .05, 7, 20), '#9aa0a6', { m: 1, r: .3, p: [0, 1.95, 0], q: [1.57, 0, 0] }), ...[0, 2.1, 4.2].map(a => P(cyl(.04, .04, 6), '#9aa0a6', { m: 1, r: .3, s: [1, .4, 1], p: [Math.cos(a) * .32, 1.76, Math.sin(a) * .32] })), P(cyl(.1, .12, 8), '#d9a441', { m: 1, r: .25, s: [1, .25, 1], p: [0, 1.9, 0] })]),
    coin: () => join([P(cyl(1, 1, 18), '#ffb52a', { m: 1, r: .22, s: [.9, .2, .9], q: [1.57, 0, 0] }), P(new T.TorusGeometry(.85, .13, 6, 20), '#ffc84e', { m: 1, r: .18 })]),
    spit: () => join([P(sph(12, 9), '#a6e01c', { glow: 1.6, r: .05, bump: .12 })]),
    repas: () => join([P(lathe([[0, 0], [.9, .02], [1.25, .16], [1.22, .2], [.85, .08], [0, .08]]), '#f2f2ee', { r: .12 }), P(sph(16, 12), '#b5641c', { r: .18, bump: .05, spot: .3, s: [.62, .5, .78], p: [0, .5, -.05] }), ...[-1, 1].flatMap(s => [P(sph(10, 8), '#a85617', { r: .18, spot: .3, s: [.22, .22, .42], p: [s * .45, .45, .5], q: [0, s * .3, 0] }), P(cyl(.06, .06, 7), '#f3e8c8', { s: [1, .45, 1], p: [s * .6, .5, .98], q: [1.5, 0, -s * .3] }), P(sph(7, 6), '#f3e8c8', { s: .1, p: [s * .66, .51, 1.2] })])]),
    aimant: () => join([P(new T.TorusGeometry(.6, .24, 10, 18, Math.PI), '#d41414', { m: .3, r: .25, q: [0, 0, Math.PI] }), ...[-1, 1].flatMap(s => [P(cyl(.24, .24, 12), '#d41414', { m: .3, r: .25, s: [1, .4, 1], p: [s * .6, .2, 0] }), P(cyl(.24, .24, 12), '#dfe4e8', { m: 1, r: .2, s: [1, .35, 1], p: [s * .6, .57, 0] })])]),
    chunk: () => join([P(sph(9, 7), '#ffffff', { r: .18, bump: .35, f: 2.4 })]),
    oeil: () => join([P(sph(12, 9), '#fff6e0', { r: .05 }), P(sph(9, 7), '#e0941c', { r: .05, s: [.5, .5, .25], p: [0, 0, .83] }), P(sph(7, 5), '#050208', { r: .05, s: [.25, .25, .12], p: [0, 0, 1.04] })]),
    nouille: () => join([P(cyl(1, 1, 7), '#ffc94a', { r: .2, glow: 1.3 })]),
    grille: () => join([P(new T.TorusGeometry(1, .09, 6, 28), '#8d969c', { m: 1, r: .4, q: [1.57, 0, 0] }), P(cyl(1, 1, 24), '#050607', { s: [1, .02, 1] }), ...[-3, -2, -1, 0, 1, 2, 3].map(i => P(new T.BoxGeometry(.1, .06, 2 * Math.sqrt(1 - (i * .25) ** 2)), '#8d969c', { m: 1, r: .4, p: [i * .25, .03, 0] }))]),
    // icônes des cartes
    spaghetti: () => join([P(lathe([[0, 0], [.5, .02], [1.1, .28], [1.08, .34], [.5, .1], [0, .1]]), '#f2f2ee', { r: .1 }), ...Array.from({ length: 16 }, (_, i) => { const a = i * 2.4, r = .25 + (i % 5) * .1; return P(tube([0, 1, 2, 3, 4, 5].map(j => [Math.cos(a + j) * r, .22 + (i % 6) * .06 + Math.sin(j * 2 + i) * .05, Math.sin(a + j) * r]), .055, 20, 6), '#f5c252', { r: .25 }); }), P(sph(14, 9), '#b01c0c', { r: .1, bump: .15, s: [.42, .16, .42], p: [0, .6, 0] }), ...[[-.15, .1], [.2, -.05], [.02, .28]].map(([x, z]) => P(sph(10, 8), '#5f2a14', { r: .4, bump: .1, s: .18, p: [x, .78, z] }))]),
    soupe: () => join([P(lathe([[0, 0], [.8, 0], [.9, .1], [.92, .85], [1, .9], [.86, .9], [.84, .7], [0, .7]]), '#b9c0c6', { m: 1, r: .22 }), P(cyl(1, 1, 28), '#e8721a', { r: .08, s: [.85, .06, .85], p: [0, .72, 0] }), ...[[.3, .1], [-.3, .3], [0, -.4]].map(([x, z], i) => P(new T.BoxGeometry(.2, .12, .2), '#dba24e', { r: .8, p: [x, .77, z], q: [0, i, 0] })), ...[-1, 1].map(s => P(new T.TorusGeometry(.2, .05, 6, 14), '#2a2a2e', { r: .4, p: [s * 1.02, .6, 0], q: [1.57, 0, 0] }))]),
    dmg: () => join([P(lathe([[0, 0], [.6, 0], [.62, .1], [.45, 1.2], [0, 1.2]]), '#dfeaf0', { r: .05 }), P(lathe([[.47, 1.18], [.5, 1.3], [.48, 1.5], [.3, 1.75], [0, 1.8]]), '#c8ced4', { m: 1, r: .15 }), ...[0, 1, 2, 3, 4].map(i => P(sph(6, 5), '#101014', { s: .045, p: [Math.cos(i * 1.257) * .2, 1.77, Math.sin(i * 1.257) * .2] }))]),
    rate: () => join([P(cyl(.9, 1, 28), '#222428', { m: .7, r: .45, s: [1, .25, 1] }), ...Array.from({ length: 12 }, (_, i) => P(cone(7), i % 2 ? '#2f7dff' : '#ff8a1a', { glow: 3, s: [.13, i % 2 ? .7 : 1.1, .13], p: [Math.cos(i * .5236) * .62, i % 2 ? .45 : .65, Math.sin(i * .5236) * .62] }))]),
    area: () => join([P(lathe([[0, 0], [.7, .02], [1.25, .2], [1.23, .25], [.68, .08], [0, .08]], 40), '#fafaf6', { r: .06 }), P(new T.TorusGeometry(1.1, .025, 5, 40), '#c9962e', { m: 1, r: .2, p: [0, .21, 0], q: [1.57, 0, 0] }), P(sph(14, 8), '#8c3a1c', { r: .25, bump: .06, spot: .4, s: [.55, .16, .4], p: [0, .2, 0] })]),
    speed: () => join([P(sph(16, 10), '#a86528', { r: .3, spot: .15, s: [.5, .42, 1.05], p: [0, .38, .1] }), P(sph(12, 8), '#1a0e08', { r: .9, s: [.38, .25, .5], p: [0, .7, -.45] }), P(new T.BoxGeometry(.75, .16, 1.8), '#5a3312', { r: .6, p: [0, .06, 0] }), P(new T.BoxGeometry(.72, .22, .5), '#5a3312', { r: .6, p: [0, -.08, -.6] })]),
    maxhp: () => join([P(lathe([[1.15, 0], [1.18, .06], [1, .2], [.6, .4], [0, .5]], 36), '#c8ced4', { m: 1, r: .18 }), P(cyl(.1, .1, 10), '#2a2a2e', { s: [1, .2, 1], p: [0, .56, 0] }), P(sph(12, 8), '#2a2a2e', { r: .35, s: [.24, .14, .24], p: [0, .7, 0] })]),
    regen: () => join([P(lathe([[0, 0], [.45, 0], [.5, .1], [.95, .6], [1.02, .85], [.94, .85], [.85, .62], [0, .62]]), '#2b5f9e', { r: .1 }), P(cyl(1, 1, 28), '#e0a640', { r: .05, s: [.9, .05, .9], p: [0, .7, 0] }), ...[[.3, 0], [-.2, .35], [-.1, -.4]].map(([x, z]) => P(cyl(1, 1, 12), '#ff7a1c', { r: .3, s: [.15, .07, .15], p: [x, .74, z] }))]),
    mag: () => join([0, 1, 2, 3, 4].map(i => P(cyl(1, 1, 26), '#ffb52a', { m: 1, r: .2, s: [.8, .16, .8], p: [(i % 2) * .09, i * .19, (i % 3) * .06] })).concat(P(cyl(1, 1, 26), '#ffb52a', { m: 1, r: .2, s: [.8, .16, .8], p: [1, .55, .35], q: [.3, 0, 1.15] }))),
    luck: () => join([...[0, 1, 2, 3].map(i => { const a = i * 1.5708 + .785; return P(sph(14, 10), '#2f9a2a', { r: .35, s: [.62, .12, .46], p: [Math.cos(a) * .56, .5, Math.sin(a) * .56], q: [0, -a, 0] }); }),
      P(sph(8, 6), '#4cc23a', { r: .3, s: [.2, .14, .2], p: [0, .56, 0] }), P(cyl(.07, .07, 6), '#2f7a22', { r: .5, s: [1, .9, 1], p: [.3, .25, .6], q: [1.15, 0, -.35] })]),
    crit: () => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 1.571, r = i % 2 ? .48 : 1.1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } return join([P(new T.ExtrudeGeometry(s, { depth: .2, bevelSize: .1, bevelThickness: .12, bevelSegments: 3 }), '#ffb52a', { m: 1, r: .16, q: [-.7, 0, 0], p: [0, .5, 0] })]); },
    qty: () => join([P(lathe([[0, 0], [1.2, .02], [1.25, .08], [0, .08]], 36), '#c8ced4', { m: 1, r: .15 }), P(lathe([[1, .08], [1, .25], [.85, .65], [.5, .95], [0, 1.05]], 36), '#dfe4e8', { m: 1, r: .08 }), P(sph(12, 9), '#ffb52a', { m: 1, r: .15, s: .13, p: [0, 1.16, 0] })]),
  };
  GEO.mini = GEO.gelee;
  const SPLAT = { gob: '#5a1f86', vif: '#b02c48', gros: '#8a2a0c', crache: '#6f9a14', gelee: '#2f50c8', mini: '#2f50c8', boss: '#6a1f7a' };

  /* ---------- textures ---------- */
  const canvas = (n, f) => { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); return c; };
  function floorTex() {
    const N = 1024, K = 4, S = N / K; let q = 5; const r = () => (q = q * 16807 % 2147483647) / 2147483647;
    const bump = canvas(N, c => { c.fillStyle = '#222'; c.fillRect(0, 0, N, N); }), col = canvas(N, (c) => {
      const b = bump.getContext('2d'); c.fillStyle = '#17191a'; c.fillRect(0, 0, N, N);
      for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) {
        const x = i * S + 5, y = j * S + 5, w = S - 10, l = r() * 7 - 3;
        c.fillStyle = (i + j) % 2 ? `hsl(190 26% ${14 + l}%)` : `hsl(36 14% ${31 + l}%)`; c.beginPath(); c.roundRect(x, y, w, w, 8); c.fill();
        b.strokeStyle = '#888'; b.fillStyle = '#ccc'; b.lineWidth = 8; b.beginPath(); b.roundRect(x + 3, y + 3, w - 6, w - 6, 9); b.fill(); b.stroke();
        c.save(); c.beginPath(); c.roundRect(x, y, w, w, 8); c.clip();
        for (let k = 0; k < 260; k++) { c.fillStyle = r() < .5 ? '#0000001c' : '#ffffff12'; c.beginPath(); c.arc(x + r() * w, y + r() * w, r() * 3, 0, TAU); c.fill(); }
        for (let k = 0; k < 5; k++) { const gx = x + r() * w, gy = y + r() * w, R = 30 + r() * 80, g = c.createRadialGradient(gx, gy, 0, gx, gy, R); g.addColorStop(0, '#1c120a30'); g.addColorStop(1, '#1c120a00'); c.fillStyle = g; c.fillRect(x, y, w, w); }
        if (r() < .45) { let cx = x + r() * w, cy = y; const p = new Path2D(); p.moveTo(cx, cy); for (let k = 0; k < 7; k++) p.lineTo(cx += r() * 60 - 30, cy += w * .15); c.strokeStyle = '#0b0a09b0'; c.lineWidth = 2; c.stroke(p); b.strokeStyle = '#333'; b.lineWidth = 3; b.stroke(p); }
        c.restore();
      }
    });
    const t = c => { const x = new T.CanvasTexture(c); x.wrapS = x.wrapT = T.RepeatWrapping; x.anisotropy = 8; return x; }, m = t(col); m.colorSpace = T.SRGBColorSpace; return [m, t(bump)];
  }
  function grunge() { // bruit fractal raccordable, 256 x 256
    const N = 256, L = [4, 8, 16, 32].map(n => ({ n, v: Array.from({ length: n * n }, () => Math.random()) })), sm = t => t * t * (3 - 2 * t);
    const t = new T.CanvasTexture(canvas(N, c => {
      const im = c.createImageData(N, N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let a = 0, w = .5;
        for (const { n, v } of L) { const fx = x / N * n, fy = y / N * n, i = fx | 0, j = fy | 0, u = sm(fx - i), k = sm(fy - j), q = (p, o) => v[(o % n) * n + p % n]; a += w * ((q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - k) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * k); w /= 2; }
        const g = Math.max(0, Math.min(255, (a / .9375 - .5) * 330 + 128)); im.data.set([g, g, g, 255], (y * N + x) * 4);
      }
      c.putImageData(im, 0, 0);
    })); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }
  const puff = canvas(128, c => { for (let i = 0; i < 26; i++) { const a = i * 2.4, d = Math.sqrt(i / 26) * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = 14 + (i * 7 % 11), g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#ffffff66'); g.addColorStop(1, '#ffffff00'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); } });
  const dot = canvas(64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.25, '#ffffffb0'); g.addColorStop(1, '#ffffff00'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const splat = canvas(256, c => { let q = 77; const r = () => (q = q * 16807 % 2147483647) / 2147483647; c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU, d = 62 + Math.sin(a * 5) * 11 + Math.sin(a * 11 + 1) * 9; c.lineTo(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); } c.fill(); for (let i = 0; i < 24; i++) { const a = r() * TAU, d = 66 + r() * 50; c.beginPath(); c.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 4 + r() * 12, 3 + r() * 5, a, 0, TAU); c.fill(); } });
  const burn = canvas(128, c => { const g = c.createRadialGradient(64, 64, 5, 64, 64, 64); g.addColorStop(0, '#000000e0'); g.addColorStop(.5, '#0a0604a0'); g.addColorStop(1, '#00000000'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });

  /* ---------- matière unique, métal et rugosité lus par sommet ---------- */
  let mat, skinMat; const geos = {}, geo = k => geos[k] || (geos[k] = GEO[k]()), inst = {};
  const NOISE3 = `varying vec3 vO; float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;
  function makeMat() { mat = matter(false); skinMat = matter(true); }
  function matter(skin) { // skin : pores, marbrures et humidité calculés dans le shader
    const mat = new T.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1 });
    mat.customProgramCacheKey = () => 'matter' + skin;
    mat.onBeforeCompile = s => {
      s.vertexShader = 'attribute vec2 mr; varying vec2 vMR;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMR = mr;');
      s.fragmentShader = 'varying vec2 vMR;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMR.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMR.x;');
      if (!skin) return;
      s.vertexShader = 'varying vec3 vO;\n' + s.vertexShader.replace('vMR = mr;', 'vMR = mr; vO = position;');
      s.fragmentShader = NOISE3 + s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat pore=' + (LOW ? 'n3(vO*9.)' : 'n3(vO*8.)*.65+n3(vO*15.)*.35') + ', marb=' + (LOW ? '.62' : 'n3(vO*3.2+7.)') + '; float sk=smoothstep(.18,.32,vMR.y); diffuseColor.rgb*=mix(1.,mix(.5,1.3,marb)*mix(.78,1.1,pore),sk);')
        .replace('float roughnessFactor = vMR.y;', 'float roughnessFactor = mix(vMR.y, clamp(vMR.y*.6+pore*.4,.12,.9), sk);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition); float hx=dFdx(pore),hy=dFdy(pore); vec3 r1=cross(dy,normal),r2=cross(normal,dx); float dt=dot(dx,r1); normal=normalize(abs(dt)*normal+.05*sk*sign(dt)*(hx*r1+hy*r2));');
    };
    return mat;
  }
  function pool(k, n, g, m, shadow) {
    const i = new T.InstancedMesh(g || geo(k), m || mat, n); i.frustumCulled = false; i.count = 0; i.castShadow = !!shadow; i.receiveShadow = !m;
    i.instanceMatrix.setUsage(T.DynamicDrawUsage); i.setColorAt(0, COL.set(1, 1, 1)); i.instanceColor.setUsage(T.DynamicDrawUsage);
    i.max = n; scene.add(i); return inst[k] = i;
  }
  // ajoute une instance ; couleur en linéaire, >1 autorisé pour l'éblouissement
  function add(k, x, y, z, s, rx = 0, ry = 0, rz = 0, r = 1, g = 1, b = 1) {
    const i = inst[k]; if (i.count >= i.max) return;
    O.position.set(x, y, z); O.rotation.set(rx, ry, rz); s.length ? O.scale.set(s[0], s[1], s[2]) : O.scale.setScalar(s); O.updateMatrix();
    i.setMatrixAt(i.count, O.matrix); i.setColorAt(i.count++, COL.setRGB(r, g, b, T.LinearSRGBColorSpace));
  }

  /* ---------- particules ---------- */
  const NP = 1500, sys = {};
  function particles(name, tex, additive) {
    const g = new T.BufferGeometry(), a = { p: new Float32Array(NP * 3), c: new Float32Array(NP * 4), s: new Float32Array(NP * 2) };
    for (const [k, n, q] of [['position', 3, 'p'], ['c', 4, 'c'], ['s', 2, 's']]) g.setAttribute(k, new T.BufferAttribute(a[q], n).setUsage(T.DynamicDrawUsage));
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, uniforms: { t: { value: new T.CanvasTexture(tex) }, h: { value: 1 } },
      vertexShader: 'attribute vec4 c; attribute vec2 s; uniform float h; varying vec4 vc; varying float vr; void main(){ vc=c; vr=s.y; vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=s.x*h/-q.z; }',
      fragmentShader: 'uniform sampler2D t; varying vec4 vc; varying float vr; void main(){ vec2 p=gl_PointCoord-.5; float a=cos(vr),b=sin(vr); p=mat2(a,b,-b,a)*p; if(dot(p,p)>.25) discard; gl_FragColor=vec4(vc.rgb, vc.a*texture2D(t,p+.5).a); }' });
    const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = additive ? 4 : 3; scene.add(o); sys[name] = { g, m, a, o, l: [] };
  }
  // c : liste de couleurs traversées pendant la vie
  function emit(n, x, y, z, vx, vy, vz, life, s0, s1, c, al = 1, grav = 0, drag = 0) {
    const L = sys[n].l; if (L.length >= NP) return;
    L.push({ x, y, z, vx, vy, vz, l: life, L: life, s0, s1, c, al, gr: grav, dr: drag, r: rd(TAU), w: rd(2, -2) });
  }
  const FIRE = [[1, .8, .42], [1, .5, .1], [.95, .22, .03], [.3, .04, .01]], SMOKE = [[.5, .3, .18], [.2, .18, .17], [.12, .12, .13]], SPARK = [[1, .95, .7], [1, .6, .15]], STEAM = [[.9, .9, .9], [.8, .8, .8]];
  function stepParticles(dt) {
    for (const k in sys) {
      const { g, a, l, o } = sys[k]; let j = 0;
      for (const p of l) {
        if ((p.l -= dt) <= 0) continue;
        p.vy -= p.gr * dt; const d = Math.exp(-p.dr * dt); p.vx *= d; p.vy *= d; p.vz *= d;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .04) { p.y = .04; p.vy *= -.35; }
        const u = 1 - p.l / p.L, q = u * (p.c.length - 1), i = Math.min(q | 0, p.c.length - 2), f = q - i, A = p.c[i], B = p.c[i + 1];
        a.p.set([p.x, p.y, p.z], j * 3); a.c.set([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f, p.al * Math.min(1, (1 - u) * 2.2)], j * 4);
        a.s[j * 2] = p.s0 + (p.s1 - p.s0) * Math.sqrt(u); a.s[j * 2 + 1] = p.r + p.w * u; l[j++] = p;
      }
      l.length = j; g.setDrawRange(0, j); o.visible = j > 0; if (j) for (const q in g.attributes) { const b = g.attributes[q]; b.clearUpdateRanges(); b.addUpdateRange(0, j * b.itemSize); b.needsUpdate = true; }
    }
  }

  /* ---------- effets ---------- */
  let bits = [], rings = [], noodles = [], pops = [], splats = [], burns = [], lights = [], li = 0;
  function flash(x, y, z, i, col) { const l = lights[li++ % lights.length]; l.position.set(x, y, z); l.color.set(col); l.intensity = l.u = i; }
  function boom(X, Y, r, big) {
    const x = X * U, z = Y * U, R = r * U, n = big ? 26 : 9;
    emit('fire', x, .6, z, 0, 0, 0, .16, R * 2.6, R * 3.4, [[1, .75, .35], [1, .35, .05]], .6);
    for (let i = 0; i < n; i++) { const a = rd(TAU), v = rd(R * 4.2), e = rd(1); emit('fire', x, .3 + e * .6, z, Math.cos(a) * v, rd(R * 3, .6), Math.sin(a) * v, rd(.6, .3), R * .4, R * rd(1.25, .7), FIRE, .42, 0, 4); }
    for (let i = 0; i < n * .7; i++) { const a = rd(TAU), v = rd(R * 2.6); emit('smoke', x, .5, z, Math.cos(a) * v, rd(R * 1.5, .8), Math.sin(a) * v, rd(1.7, .8), R * .5, R * rd(1.8, 1.1), SMOKE, .42, -.5, 2.5); }
    for (let i = 0; i < n * 1.6; i++) { const a = rd(TAU), v = rd(R * 5, R * 2); emit('spark', x, .4, z, Math.cos(a) * v, rd(9, 3), Math.sin(a) * v, rd(.9, .4), .2, .05, SPARK, 1, 15, .8); }
    rings.push({ x, z, r: R * 1.25, l: .35, L: .35 }); burns.push({ x, z, s: R * 1.5, a: rd(TAU), l: 12 }); if (burns.length > 30) burns.shift();
    flash(x, 1.6, z, big ? 260 : 90, '#ff8a30'); kick = Math.max(kick, big ? 1 : .1);
  }
  function burst(k) { // un monstre trop nourri éclate
    const x = k.x * U, z = k.y * U, r = k.r * U, c = new T.Color(SPLAT[k.k]), boss = k.k === 'boss', few = bits.length > 220, n = boss ? 60 : few ? 3 : 8;
    const jus = [[c.r * 1.8 + .1, c.g * 1.8 + .1, c.b * 1.8 + .1], [c.r, c.g, c.b]];
    for (let i = 0; i < n; i++) { const a = rd(TAU), v = rd(boss ? 11 : 5.5, 1); bits.push({ k: 'chunk', x, y: r * rd(1.6, .5), z, vx: Math.cos(a) * v, vy: rd(boss ? 13 : 8, 3), vz: Math.sin(a) * v, s: r * rd(.34, .12), c, l: rd(1.8, 1), a: rd(6), w: rd(14, -14) }); }
    for (let i = 0; i < (boss ? 12 : few || Math.random() < .55 ? 0 : 1); i++) bits.push({ k: 'oeil', x, y: r * 1.6, z, vx: rd(4, -4), vy: rd(10, 6), vz: rd(4, -4), s: boss ? .22 : .13, c: null, l: 2.4, a: rd(6), w: rd(16, -16) });
    for (let i = 0; i < (few ? 3 : 8); i++) { const a = rd(TAU), v = rd(4); emit('smoke', x, r, z, Math.cos(a) * v, rd(4, 1), Math.sin(a) * v, rd(.5, .25), r * .6, r * 1.5, jus, .7, 9, 1); }
    emit('fire', x, r, z, 0, 0, 0, .12, r * 3, r * 4.5, [[1, .8, .5], [1, .4, .15]], .5);
    splats.push({ x, z, s: r * rd(3.6, 2.4), a: rd(TAU), c, l: 14, L: 14 }); if (splats.length > 150) splats.shift();
    if (boss) { boom(k.x, k.y, 190, 1); for (let i = 0; i < 5; i++) boom(k.x + rd(90, -90), k.y + rd(90, -90), 70); }
  }
  function event(e) {
    if (e.t === 'kill') pops.push({ ...e, l: e.k === 'boss' ? .5 : .13, L: e.k === 'boss' ? .5 : .13 });
    else if (e.t === 'boom') boom(e.x, e.y, e.r, e.big);
    else if (e.t === 'hit' && (e.s === 'tomate' || e.s === 'baguette')) for (let i = 0; i < 2; i++) emit('smoke', e.x * U, .7, e.y * U, rd(2.5, -2.5), rd(4, 1), rd(2.5, -2.5), .35, .16, .5, e.s === 'tomate' ? [[.9, .12, .05], [.5, .03, .02]] : [[.9, .7, .4], [.7, .5, .3]], .8, 12);
    else if (e.t === 'splash') { const R = e.r * U; for (let i = 0; i < 7; i++) { const a = rd(TAU); emit('smoke', e.x * U, .5, e.y * U, Math.cos(a) * R * 3.5, rd(2, .5), Math.sin(a) * R * 3.5, .3, .2, R * .9, [[.9, .12, .05], [.5, .03, .02]], .85, 8); } } // coulis royal
    else if (e.t === 'chain') {
      for (let i = 2; i < e.pts.length; i += 2) {
        const [ax, ay, bx, by] = e.pts.slice(i - 2, i + 2), N = 6, d = Math.hypot(bx - ax, by - ay); let px = ax, py = ay, ph = .9;
        for (let j = 1; j <= N; j++) { const u = j / N, w = Math.sin(u * TAU) * d * .16, x = ax + (bx - ax) * u - (by - ay) / (d || 1) * w, y = ay + (by - ay) * u + (bx - ax) / (d || 1) * w, h = .9 + Math.sin(u * Math.PI) * .7; noodles.push({ a: [px * U, ph, py * U], b: [x * U, h, y * U], l: .26 }); px = x; py = y; ph = h; }
        emit('spark', bx * U, .9, by * U, rd(3, -3), 4, rd(3, -3), .4, .25, .05, SPARK, 1, 12);
      }
      if (noodles.length > 600) noodles.splice(0, noodles.length - 600);
    } else if (e.t === 'fever') { const p = chef.position; flash(p.x, 2, p.z, 300, '#ff7a1c'); rings.push({ x: p.x, z: p.z, r: 8, l: .6, L: .6 }); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; emit('fire', p.x, .4, p.z, Math.cos(a) * 9, 1, Math.sin(a) * 9, .6, .8, 1.6, FIRE, .7, 0, 2); } kick = .8; }
    else if (e.t === 'hurt') { const p = chef.position; for (let i = 0; i < 8; i++) emit('smoke', p.x, 1.2, p.z, rd(3, -3), rd(5, 1), rd(3, -3), .4, .15, .35, [[.8, .05, .03], [.4, .02, .02]], .9, 12); kick = Math.max(kick, .5); }
  }
  function clear() { bits = []; rings = []; noodles = []; pops = []; splats = []; burns = []; for (const k in sys) sys[k].l.length = 0; for (const l of lights) l.intensity = 0; }

  /* ---------- le chef ---------- */
  let chef, legs, arms, body, heading = 0, soup, floor, floorT, floorB, glow;
  function makeChef() {
    const M = g => { const m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; }, w = '#f1efe8', sk = '#d9966a';
    body = M(join([
      P(lathe([[0, 0], [.4, 0], [.45, .12], [.42, .5], [.33, .78], [0, .84]], 20), w, { r: .75, p: [0, .5, 0], s: [1, 1, .85] }), P(new T.BoxGeometry(.5, .55, .05), '#b3161a', { r: .8, p: [0, .72, .36], q: [.06, 0, 0] }),
      ...[0, 1, 2].flatMap(i => [-1, 1].map(s => P(sph(6, 5), '#1c1a1a', { r: .2, s: .032, p: [s * .1, 1 + i * .09, .35 - i * .03] }))), P(new T.TorusGeometry(.21, .07, 8, 18), '#c4161a', { r: .7, p: [0, 1.33, .01], q: [1.5, 0, 0] }),
      P(sph(18, 14), sk, { r: .5, s: [.3, .33, .3], p: [0, 1.6, .02] }), P(sph(8, 7), '#c97a52', { r: .4, s: [.07, .07, .09], p: [0, 1.58, .33] }), ...[-1, 1].flatMap(s => [P(sph(8, 6), '#fff', { r: .1, s: .058, p: [s * .11, 1.68, .265] }), P(sph(6, 5), '#140c08', { r: .05, s: .034, p: [s * .11, 1.69, .31] }), P(tube([[0, 1.5, .33], [s * .12, 1.48, .34], [s * .25, 1.54, .26]], .042, 6, 6), '#3a1c0c', { r: .7 }), P(sph(7, 6), sk, { s: [.05, .08, .06], p: [s * .3, 1.6, 0] }), P(tube([[s * .05, 1.78, .29], [s * .17, 1.79, .25]], .02, 3, 5), '#3a1c0c')]),
      P(cyl(.3, .29, 20), w, { r: .8, s: [1, .26, 1], p: [0, 1.92, 0] }), ...[0, 1, 2, 3, 4, 5, 6].map(i => P(sph(10, 8), w, { r: .85, s: [.19, .2, .19], p: [Math.cos(i * .898) * .2, 2.15, Math.sin(i * .898) * .2] })), P(sph(12, 9), w, { r: .85, s: [.27, .22, .27], p: [0, 2.24, 0] })], .7));
    legs = [-1, 1].map(s => { const m = M(join([P(cyl(.13, .12, 10), '#2a2c34', { r: .8, s: [1, .5, 1], p: [0, -.22, 0] }), P(sph(10, 7), '#17120f', { r: .25, s: [.14, .1, .23], p: [0, -.46, .07] })])); m.position.set(s * .18, .56, 0); return m; });
    const arm = P => [P(tube([[0, 0, 0], [.1, -.2, .12], [.04, -.28, .42]], .1, 6, 8), w, { r: .75 }), P(sph(9, 7), sk, { s: .1, p: [.03, -.28, .5] })];
    arms = [M(join(arm(P))), M(join([...arm(P), P(cyl(.035, .035, 8), '#1c1a1a', { r: .5, s: [1, .45, 1], p: [.03, -.26, .74], q: [1.57, 0, 0] }), P(lathe([[0, 0], [.27, 0], [.34, .1], [.31, .1], [.25, .03], [0, .03]], 24), '#33363b', { m: .9, r: .35, p: [.03, -.28, 1.26] })]))];
    arms[0].position.set(-.36, 1.22, 0); arms[0].scale.x = -1; arms[1].position.set(.36, 1.22, 0);
    chef = new T.Group(); chef.add(body, ...legs, ...arms); scene.add(chef);
  }

  function init(cv) {
    rn = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
    rn.toneMapping = T.ACESFilmicToneMapping; rn.toneMappingExposure = 1.1; rn.shadowMap.enabled = true; rn.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene(); scene.background = new T.Color('#0b0d10'); cam = new T.PerspectiveCamera(36, 1, 1, 120);
    // studio de reflets : quelques néons dans une pièce sombre
    const es = new T.Scene(), box = (c, i, p, s) => { const m = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(...p); m.scale.set(...s); es.add(m); };
    box('#4a4f58', 1.1, [0, 0, 0], [20, 12, 20]); box('#fff0dc', 3.2, [0, 5.4, 4.5], [13, .2, 6]); box('#ffd9a8', 14, [0, 5.5, -3], [7, .2, 1.4]); box('#ffe9cc', 11, [-4, 5.5, 4], [1.4, .2, 6]); box('#9fc6ff', 7, [8.5, 2, 0], [.2, 3, 6]); box('#ff8a4a', 5, [-8.5, 1, -3], [.2, 2, 5]);
    const pm = new T.PMREMGenerator(rn); env = pm.fromScene(es, .03).texture; scene.environment = env; pm.dispose();
    sun = new T.DirectionalLight('#ffe2b8', 3); sun.castShadow = true; sun.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 3; scene.add(sun, sun.target, new T.HemisphereLight('#a9c4e8', '#3a2418', .75));
    for (let i = 0; i < (LOW ? 2 : 4); i++) { const l = new T.PointLight('#ff8a30', 0, 22, 1.8); l.u = 0; scene.add(l); lights.push(l); }
    glow = new T.PointLight('#ffb060', 10, 9, 1.8); scene.add(glow);
    makeMat();
    [floorT, floorB] = floorTex();
    const fm = new T.MeshStandardMaterial({ map: floorT, bumpMap: floorB, bumpScale: 2.2, roughness: .5, envMapIntensity: .8 });
    fm.onBeforeCompile = s => { // saleté et flaques à grande échelle, pour casser la répétition
      s.vertexShader = 'varying vec2 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix*vec4(position,1.)).xz;');
      s.uniforms.gr = { value: grunge() };
      s.fragmentShader = 'varying vec2 vW; uniform sampler2D gr;\n' + s.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\nfloat d1=texture2D(gr,vW*.041).r*.6+texture2D(gr,vW*.17).r*.4; diffuseColor.rgb*=mix(.42,1.05,smoothstep(.25,.65,d1));')
        .replace('#include <roughnessmap_fragment>', 'float wet=smoothstep(.6,.7,texture2D(gr,vW*.057+.37).r); float roughnessFactor=mix(.5,.07,wet); diffuseColor.rgb*=1.-.35*wet;');
    };
    floor = new T.Mesh(new T.PlaneGeometry(130, 130).rotateX(-Math.PI / 2), fm); floor.receiveShadow = true; scene.add(floor);

    for (const k of ['gob', 'vif', 'gros', 'crache', 'gelee', 'mini']) pool(k, 420, geo(k), skinMat); pool('boss', 12, geo('boss'), skinMat); for (const k in inst) inst[k].receiveShadow = true;
    pool('ombre', 420, new T.SphereGeometry(1, 9, 7), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), true); // seule géométrie à projeter l'ombre des monstres
    for (const [k, n] of [['tomate', 260], ['pizza', 26], ['piment', 60], ['baguette', 60], ['gaz', 8], ['coin', 260], ['spit', 300], ['repas', 20], ['aimant', 20], ['chunk', 420], ['oeil', 80]]) pool(k, n, 0, 0, k === 'gaz' || k === 'pizza' || (!LOW && k !== 'spit' && k !== 'coin'));
    pool('nouille', 600); pool('grille', 40);
    const flat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), tx = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
    const deco = (k, n, m, o) => { pool(k, n, o && o.g || flat, m); inst[k].renderOrder = 1; inst[k].receiveShadow = !!(o && o.s); };
    deco('burn', 30, new T.MeshBasicMaterial({ map: tx(burn), transparent: true, opacity: .5, depthWrite: false }));
    deco('splat', 190, new T.MeshStandardMaterial({ map: tx(splat), transparent: true, depthWrite: false, roughness: .3, envMapIntensity: .35, opacity: .85 }), { s: 1 });
    deco('ring', 200, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending }), { g: new T.RingGeometry(.955, 1, 56).rotateX(-Math.PI / 2) });
    deco('charge', 12, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: .45 }));
    soup = new T.Mesh(new T.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#e8560a', transparent: true, opacity: .6, roughness: .32, envMapIntensity: .35, bumpMap: new T.CanvasTexture(canvas(256, (c, n) => { for (let i = 0; i < 90; i++) { const x = i * 97 % n, y = i * 61 % n, r = 12 + i % 22, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#ffffff90'); g.addColorStop(1, '#ffffff00'); c.fillStyle = g; c.fillRect(0, 0, n, n); } })), bumpScale: 1.5, depthWrite: false })); soup.material.bumpMap.wrapS = soup.material.bumpMap.wrapT = T.RepeatWrapping; soup.renderOrder = 2; scene.add(soup);
    particles('smoke', puff); particles('fire', puff, true); particles('spark', dot, true);
    makeChef();
    for (const k in inst) add(k, 0, -60, 0, .01);
    rn.compile(scene, cam);
  }

  // vignettes des cartes, rendues une fois avec les mêmes modèles
  const icons = {};
  function makeIcons(keys) {
    const s = new T.Scene(), c = new T.PerspectiveCamera(26, 1, .1, 50), l = new T.DirectionalLight('#fff0d8', 3.5), m = new T.Mesh(geo('tomate'), mat); s.environment = env; l.position.set(-3, 6, 4); s.add(l, m); rn.setPixelRatio(1); rn.setSize(220, 220, false); rn.setClearColor(0, 0);
    for (const k of keys) {
      const g = geo(k); g.computeBoundingSphere(); const b = g.boundingSphere; m.geometry = g; m.rotation.y = k === 'pizza' ? 2.6 : .5;
      const q = b.center.clone().applyAxisAngle(UP, m.rotation.y); c.position.copy(q).add(V.set(0, .72, .72).multiplyScalar(b.radius * 4.6)); c.lookAt(q); rn.render(s, c);
      icons[k] = canvas(220, x => x.drawImage(rn.domElement, 0, 0));
    }
  }

  function size(w, h, dpr, Z) { // renvoie la zone de jeu visible, en unités de jeu
    W = w; H = h; baseDpr = dpr; rn.setPixelRatio(Math.min(dpr, DPRS[tier])); rn.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    for (const k in sys) sys[k].m.uniforms.h.value = h * rn.getPixelRatio() / (2 * Math.tan(cam.fov * Math.PI / 360));
    camD = h / Z * U * .86 / (2 * Math.tan(cam.fov * Math.PI / 360)); place(0, 0, 0); let vx = 0, vy = 0;
    for (const a of [-1, 1]) for (const b of [-1, 1]) { V.set(a, b, .5).unproject(cam).sub(cam.position); const t = -cam.position.y / Math.min(V.y, -.01); vx = Math.max(vx, Math.abs(cam.position.x + V.x * t)); vy = Math.max(vy, Math.abs(cam.position.z + V.z * t)); }
    const e = Math.max(vx, vy) + 2, c = sun.shadow.camera; c.left = c.bottom = -e; c.right = c.top = e; c.near = 1; c.far = 80; c.updateProjectionMatrix();
    return { vw: vx * 2 / U, vh: vy * 2 / U };
  }
  function place(x, z, s) {
    const d = camD * (1 - kick * .03); const a = Math.sin(time * 47) * s, b = Math.sin(time * 39 + 2) * s; cam.position.set(x + a, Math.sin(TILT) * d + b, z + .5 + Math.cos(TILT) * d); cam.lookAt(x + a * .4, .4, z + .5); cam.updateMatrixWorld();
  }
  function project(x, y, h) { V.set(x * U, h, y * U).project(cam); return [(V.x + 1) / 2 * W, (1 - V.y) / 2 * H]; }
  const hsh = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };

  // dt : temps des effets (0 = figé) ; raw : durée réelle de l'image, pour adapter la qualité
  function draw(G, dt, raw, calm) {
    time += dt; const p = G.p, px = p.x * U, pz = p.y * U, fever = G.ft > 0;
    if (raw > .024 && raw < .1) slow++; else if (slow > 0) slow--;
    if (slow > 70 && tier < 3) { tier++; slow = 0; rn.setPixelRatio(Math.min(baseDpr, DPRS[tier])); rn.setSize(W, H, false); for (const k in sys) sys[k].m.uniforms.h.value = H * rn.getPixelRatio() / (2 * Math.tan(cam.fov * Math.PI / 360)); if (tier === 3) sun.castShadow = false; }
    kick = Math.max(0, kick - dt * 2.6); if (Math.hypot(px - camX, pz - camZ) > 5) { camX = px; camZ = pz; }
    const fo = 1 - Math.exp(-dt * 11); camX += (px - camX) * fo; camZ += (pz - camZ) * fo; place(camX, camZ, calm ? 0 : kick * .16);
    sun.position.set(px - 9, 24, pz + 7); sun.target.position.set(px, 0, pz);
    floor.position.set(px, 0, pz); const TS = 1 / 10.4; for (const t of [floorT, floorB]) { t.repeat.set(130 * TS, 130 * TS); t.offset.set(((px - 65) * TS) % 1, ((-pz - 65) * TS) % 1); }
    for (const k in inst) inst[k].count = 0;

    // monstres
    for (const e of G.e) {
      const s = e.r * U * 1.12, dx = e.st === 2 ? e.dx : p.x - e.x, dy = e.st === 2 ? e.dy : p.y - e.y, a = Math.atan2(dx, dy), f = G.t * (e.k === 'vif' ? 15 : 8) + e.id * 1.7, w = Math.sin(f), j = e.st === 1 ? rd(.12, -.12) : 0, hop = Math.abs(Math.cos(f)) * s * (e.k === 'gelee' || e.k === 'mini' ? .55 : .16);
      const t = .85 + e.id * .37 % .3, fl = e.fl > 0 ? 3.4 : 1, sl = e.slow > 0 ? 1.35 : 1;
      add(e.k, e.x * U + j, hop, e.y * U + j, [s * (1 - w * .05), s * (1 + w * .07), s * (1 - w * .05)], e.st === 2 ? 0 : -.24, a, w * .12, t * fl * sl, t * fl, t * fl * (sl > 1 ? .75 : 1));
      add('ombre', e.x * U, hop + s * .85, e.y * U, [s * .78, s * .8, s * .7], 0, a, 0);
      if (e.tie > 0) add('ring', e.x * U, .06, e.y * U, e.r * U * 1.35, 0, 0, 0, 1, .75, .25); // ligoté par la bolognaise
      if (e.st === 1) { const l = 290 * U; add('charge', e.x * U + e.dx * l / 2, .03, e.y * U + e.dy * l / 2, [e.r * U * 1.7, 1, l], 0, a, 0, 1, .12, .04); }
    }
    pops = pops.filter(k => { if ((k.l -= dt) <= 0) { burst(k); return false; } const u = 1 - k.l / k.L, s = k.r * U * (1.12 + u * .75), q = 1 + u * 3; add(k.k, k.x * U, u * .3, k.y * U, [s * 1.1, s, s * 1.1], 0, Math.atan2(p.x - k.x, p.y - k.y), 0, q * 1.3, q * .9, q * .6); return true; });

    // plats
    const ar = G.s.area;
    if (G.w.pizza) pizzas(G).forEach((o, i) => { const sig = G.w.pizza >= SIGNATURE; add('pizza', o.x * U, .85 + Math.sin(G.t * 5 + i) * .1, o.y * U, 21 * ar * U, .25, -o.a * 1 + G.ang * 2, 0, ...(sig ? [1.9, 1.5, 1] : [1.1, 1.1, 1.1])); if (dt && (sig || fever) && Math.random() < .35) emit('fire', o.x * U, .85, o.y * U, 0, .8, 0, .35, .5, .2, FIRE, .5); });
    for (const b of G.b) {
      const sig = G.w[b.k] >= SIGNATURE, x = b.x * U, z = b.y * U, s = b.r * U * (b.k === 'tomate' ? 1.15 : 1), c = sig ? 1.8 : 1.15;
      b.k === 'tomate' ? add('tomate', x, .9, z, s, G.t * 14, b.vx, 0, c, c, c) : add('baguette', x, .9, z, s * 1.1, 0, G.t * 16, 0, c, c, c * .9);
      if (dt && (sig || fever) && Math.random() < .5) emit('fire', x, .9, z, 0, .6, 0, .3, s * 2.4, s, FIRE, .55);
    }
    for (const b of G.bombs) {
      const u = b.t / b.T, x = (b.x0 + (b.x - b.x0) * u) * U, z = (b.y0 + (b.y - b.y0) * u) * U, y = 1 + Math.sin(u * Math.PI) * 3.4;
      add('piment', x, y, z, .5, G.t * 9, G.t * 5, 0, 1.6, 1.3, 1.3); add('ring', b.x * U, .04, b.y * U, b.r * U * u, 0, 0, 0, .7, .22, .04);
      if (dt) emit('fire', x, y, z, rd(.5, -.5), .3, rd(.5, -.5), .35, .55, .2, FIRE, .7);
    }
    for (const q of G.spit) add('spit', q.x * U, .8, q.y * U, .27 + Math.sin(G.t * 18 + q.x) * .03, G.t * 5, 0, 0, 1.2, 1.2, 1.2);
    for (const c of G.coins) add('coin', c.x * U, .42 + Math.sin(G.t * 3 + c.x) * .06, c.y * U, (c.v >= 10 ? 13 : c.v >= 3 ? 10 : 7.5) * U, 0, G.t * 3 + c.x, 0, 1.5, 1.4, 1.2);
    for (const i of G.items) { add(i.k, i.x * U, i.k === 'aimant' ? .9 : .4, i.y * U, .7, 0, G.t * 1.5, 0, 1.3, 1.3, 1.3); add('ring', i.x * U, .04, i.y * U, 1 + Math.sin(G.t * 4) * .12, 0, 0, 0, .9, .7, .3); }
    for (const c of G.gas) {
      const lit = c.f > 0, b = lit ? 1.4 + Math.sin(G.t * 40) * 1.2 : 1, s = lit ? .74 + Math.sin(G.t * 40) * .03 : .7; add('gaz', c.x * U, 0, c.y * U, s, 0, c.x, 0, b * 1.2, b, b);
      add('ring', c.x * U, .04, c.y * U, lit ? 175 * U : 1, 0, 0, 0, lit ? .6 : .35, lit ? .13 : .1, .02);
      if (dt && lit) emit('spark', c.x * U, 1.35, c.y * U, rd(3, -3), rd(6, 2), rd(3, -3), .4, .22, .05, SPARK, 1, 12);
    }

    // débris, éclaboussures, ondes
    bits = bits.filter(b => {
      b.l -= dt; b.vy -= 24 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.w * dt;
      if (b.y < b.s) { b.y = b.s; b.vy *= b.k === 'oeil' ? -.68 : -.4; b.vx *= .7; b.vz *= .7; b.w *= .6; }
      const s = b.s * Math.min(1, b.l * 3); if (b.l > 0) b.c ? add('chunk', b.x, b.y, b.z, s, b.a, b.a * .7, 0, b.c.r * 1.3, b.c.g * 1.3, b.c.b * 1.3) : add('oeil', b.x, b.y, b.z, s, b.a, b.a * .4, 0); return b.l > 0;
    });
    splats = splats.filter(s => { s.l -= dt; const q = s.s * Math.min(1, s.l / 2, (s.L - s.l) * 9 + .3); add('splat', s.x, .012 + s.a * .001, s.z, q, 0, s.a, 0, s.c.r * .6, s.c.g * .6, s.c.b * .6); return s.l > 0; });
    for (const q of G.tr || []) add('splat', q.x * U, .02, q.y * U, 58 * G.s.area * U * Math.min(1, q.l * 1.5), 0, q.x + q.y, 0, .75, .07, .02); // sauce arrabbiata
    burns = burns.filter(s => { s.l -= dt; add('burn', s.x, .01, s.z, s.s * Math.min(1, s.l / 3) * 1.6, 0, s.a, 0); return s.l > 0; });
    rings = rings.filter(r => { r.l -= dt; const u = 1 - r.l / r.L, k = (1 - u) * 1.3; add('ring', r.x, .1, r.z, r.r * (.2 + u * .9), 0, 0, 0, k, k * .6, k * .25); return r.l > 0; });
    noodles = noodles.filter(n => {
      n.l -= dt; const i = inst.nouille; if (i.count < i.max) { O.position.set((n.a[0] + n.b[0]) / 2, (n.a[1] + n.b[1]) / 2, (n.a[2] + n.b[2]) / 2); V.set(n.b[0] - n.a[0], n.b[1] - n.a[1], n.b[2] - n.a[2]); const l = V.length() || .01, r = .075 * Math.min(1, n.l * 8); O.quaternion.setFromUnitVectors(UP, V.divideScalar(l)); O.scale.set(r, l * 1.06, r); O.updateMatrix(); i.setMatrixAt(i.count, O.matrix); i.setColorAt(i.count++, COL.set(1, 1, 1)); } return n.l > 0;
    });
    const C = 11; for (let i = Math.floor(px / C) - 2; i <= px / C + 2; i++) for (let j = Math.floor(pz / C) - 2; j <= pz / C + 2; j++) if (hsh(i, j) < .35) add('grille', (i + hsh(j, i)) * C, .02, (j + hsh(i + 3, j)) * C, .62, 0, hsh(i, j) * 9, 0);

    // chef
    const tx = G.b.length ? G.b[G.b.length - 1] : null, want = p.mv > .05 ? Math.atan2(p.ix || 0, p.iy || 0) : tx ? Math.atan2(tx.x - p.x, tx.y - p.y) : heading;
    heading += Math.atan2(Math.sin(want - heading), Math.cos(want - heading)) * Math.min(1, dt * 14);
    const run = p.mv > .05 ? Math.sin(G.t * 13) : 0; chef.position.set(px, Math.abs(run) * .09, pz); chef.rotation.set(p.mv * .12, heading, 0); chef.scale.setScalar(.82);
    legs[0].rotation.x = run * .8; legs[1].rotation.x = -run * .8; arms[0].rotation.x = -run * .6; arms[1].rotation.x = run * .25 + Math.sin(time * 12) * .12; body.rotation.z = run * .05; body.scale.y = 1 + Math.sin(time * 3) * .012;
    chef.visible = !(p.inv > 0 && p.inv < .55 && Math.sin(G.t * 45) > 0);
    glow.position.set(px, 2.4, pz + .6); glow.intensity = fever ? 45 + Math.sin(time * 30) * 10 : 14; glow.color.set(fever ? '#ff6a1c' : '#ffc890');
    if (dt && fever) for (let i = 0; i < 2; i++) emit('fire', px + rd(.35, -.35), rd(1.4, .1), pz + rd(.3, -.3), 0, rd(2.5, 1), 0, .4, .75, .2, FIRE, .5);
    if (dt && p.mv > .5 && Math.random() < .25) emit('smoke', px, .1, pz, rd(.5, -.5), .4, rd(.5, -.5), .5, .25, .7, STEAM, .12);
    soup.visible = !!G.w.soupe;
    if (G.w.soupe) { const r = soupR(G) * U * (1 + Math.sin(time * 3) * .015); add('ring', px, .05, pz, r, 0, 0, 0, .8, .35, .06); soup.position.set(px, .03, pz); soup.scale.set(r, 1, r); soup.material.opacity = G.f.soupe ? .62 - .06 * G.f.soupe : .6; soup.material.bumpMap.offset.set(time * .06, time * .04); soup.material.emissive.set(G.w.soupe >= SIGNATURE ? '#7a2400' : '#2a0c00'); if (dt && Math.random() < .3) { const a = rd(TAU), d = Math.sqrt(Math.random()) * r; emit('smoke', px + Math.cos(a) * d, .1, pz + Math.sin(a) * d, 0, 1.1, 0, 1, .3, 1, STEAM, .13); } }

    for (const l of lights) { l.u *= Math.exp(-dt * 9); l.intensity = l.u < .5 ? 0 : l.u; }
    stepParticles(dt);
    for (const k in inst) { const i = inst[k]; i.visible = i.count > 0; if (i.visible) for (const b of [i.instanceMatrix, i.instanceColor]) { b.clearUpdateRanges(); b.addUpdateRange(0, i.count * b.itemSize); b.needsUpdate = true; } }
    rn.render(scene, cam);
  }
  return { init, size, draw, event, clear, project, makeIcons, icons, get info() { return { tier, calls: rn.info.render.calls, tris: rn.info.render.triangles, parts: Object.values(sys).map(s => s.l.length) }; } };
})();
