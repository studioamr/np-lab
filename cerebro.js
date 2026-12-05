/* NORTHPOINT LAB · cerebro eléctrico (three.js r149, global THREE)
   Red de neuronas con forma de cerebro: dos hemisferios con circunvoluciones + cerebelo.
   Las sinapsis disparan pulsos de luz por las conexiones. API: Cerebro(el, {n, mini}) → { pulso(color, fuerza), rafaga(color) } */
(function () {
  'use strict';
  function rng(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  window.Cerebro = function (el, o) {
    o = Object.assign({ n: 1600, mini: false, giro: 0.0025, z: 3.35 }, o || {});
    const W = () => el.clientWidth, H = () => el.clientHeight;
    const R = new THREE.WebGLRenderer({ antialias: true, alpha: true }); R.setPixelRatio(Math.min(2, devicePixelRatio)); R.setSize(W(), H()); el.appendChild(R.domElement);
    const S = new THREE.Scene(), C = new THREE.PerspectiveCamera(o.mini ? 38 : 42, W() / H(), 0.1, 100); C.position.set(0, 0.25, o.mini ? 4.2 : o.z);
    const G = new THREE.Group(); S.add(G); G.rotation.x = 0.18;
    const r = rng(11), P = [];
    // hemisferios
    for (let i = 0; i < o.n; i++) {
      const cer = i < o.n * 0.1, s = r() < 0.5 ? -1 : 1;
      const u = r() * 2 - 1, t = r() * Math.PI * 2, q = Math.sqrt(1 - u * u);
      let x = q * Math.cos(t), y = u, z = q * Math.sin(t);
      if (cer) { x *= 0.55; y = y * 0.38 - 0.62; z = z * 0.5 - 0.72; }
      else {
        const th = Math.atan2(z, x), ph = Math.acos(y), gy = 1 + 0.07 * Math.sin(9 * th + 3 * ph) * Math.sin(7 * ph) + 0.03 * Math.sin(17 * th);
        x *= 0.62 * gy; y *= 0.78 * gy; z *= 1.08 * gy;
        if (x * s < 0) x *= 0.25;   // cara interna plana
        x += s * 0.58; if (y < -0.35) y = -0.35 + (y + 0.35) * 0.45;
      }
      const k = cer ? 1 : 0.92 + r() * 0.1; P.push(new THREE.Vector3(x * k, y * k, z * k));
    }
    // puntos
    const pg = new THREE.BufferGeometry().setFromPoints(P), col = new Float32Array(P.length * 3);
    for (let i = 0; i < P.length; i++) { const a = 0.55 + r() * 0.45; col[i * 3] = 0.25 * a; col[i * 3 + 1] = 0.62 * a + 0.2; col[i * 3 + 2] = 1 * a; }
    pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(160,210,255,.9)'); g.addColorStop(1, 'rgba(60,120,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: o.mini ? 0.07 : 0.06, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    G.add(pts); if (!o.mini) G.rotation.y = 0.9;
    // conexiones (3 vecinos cercanos)
    const E = [], seg = [];
    for (let i = 0; i < P.length; i++) {
      const d = []; for (let j = 0; j < P.length; j++) if (j !== i) { const dd = P[i].distanceToSquared(P[j]); if (dd < 0.05) d.push([dd, j]); }
      d.sort((a, b) => a[0] - b[0]); for (const [, j] of d.slice(0, o.mini ? 2 : 3)) if (j > i) { E.push([i, j]); seg.push(P[i], P[j]); }
    }
    const lg = new THREE.BufferGeometry().setFromPoints(seg);
    const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x3d7bff, transparent: true, opacity: o.mini ? 0.32 : 0.24, blending: THREE.AdditiveBlending, depthWrite: false }));
    G.add(lines);
    const adj = P.map(() => []); E.forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });
    // pulsos que viajan por las conexiones
    const MAXP = o.mini ? 24 : 160, pp = new Float32Array(MAXP * 3), pc = new Float32Array(MAXP * 3);
    const pgeo = new THREE.BufferGeometry(); pgeo.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pgeo.setAttribute('color', new THREE.BufferAttribute(pc, 3));
    G.add(new THREE.Points(pgeo, new THREE.PointsMaterial({ size: o.mini ? 0.22 : 0.13, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    const pulsos = [];
    function pulso(color, fuerza) {
      const c = new THREE.Color(color || 0x5ab0ff); let n = Math.max(1, Math.round((fuerza || 1)));
      while (n-- > 0 && pulsos.length < MAXP) { let a = (r() * P.length) | 0; if (!adj[a].length) continue; pulsos.push({ a, b: adj[a][(r() * adj[a].length) | 0], t: 0, v: 0.04 + r() * 0.05, vida: 6 + ((r() * 10) | 0), c }); }
    }
    const rafaga = c => { for (let k = 0; k < (o.mini ? 8 : 60); k++) pulso(c, 1); };
    // arrastrar para girar
    let drag = null, vx = 0, vy = 0;
    if (!o.mini) {
      el.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); });
      el.addEventListener('pointermove', e => { if (!drag) return; vy = (e.clientX - drag[0]) * 0.005; vx = (e.clientY - drag[1]) * 0.005; G.rotation.y += vy; G.rotation.x += vx; drag = [e.clientX, e.clientY]; });
      el.addEventListener('pointerup', () => drag = null);
    }
    addEventListener('resize', () => { R.setSize(W(), H()); C.aspect = W() / H(); C.updateProjectionMatrix(); });
    let t0 = 0;
    (function loop(t) {
      requestAnimationFrame(loop);
      if (!drag) { G.rotation.y += o.giro + vy; vy *= 0.94; vx *= 0.94; G.rotation.x += vx; G.rotation.x += (0.18 - G.rotation.x) * 0.01; }
      if (t - t0 > (o.mini ? 260 : 70)) { t0 = t; pulso(r() < 0.2 ? 0x22d3ee : 0x5ab0ff, 1); }
      let k = 0;
      for (let i = pulsos.length - 1; i >= 0; i--) {
        const p = pulsos[i]; p.t += p.v;
        if (p.t >= 1) { p.vida--; if (p.vida <= 0 || !adj[p.b].length) { pulsos.splice(i, 1); continue; } p.a = p.b; p.b = adj[p.b][(r() * adj[p.b].length) | 0]; p.t = 0; }
        const A = P[p.a], B = P[p.b]; if (k < MAXP) { pp[k * 3] = A.x + (B.x - A.x) * p.t; pp[k * 3 + 1] = A.y + (B.y - A.y) * p.t; pp[k * 3 + 2] = A.z + (B.z - A.z) * p.t; pc[k * 3] = p.c.r; pc[k * 3 + 1] = p.c.g; pc[k * 3 + 2] = p.c.b; k++; }
      }
      for (let j = k; j < MAXP; j++) pp[j * 3] = pp[j * 3 + 1] = pp[j * 3 + 2] = 999;
      pgeo.attributes.position.needsUpdate = pgeo.attributes.color.needsUpdate = true;
      lines.material.opacity = (o.mini ? 0.3 : 0.14) + Math.min(0.25, pulsos.length / MAXP * 0.25);
      R.render(S, C);
    })(0);
    return { pulso, rafaga };
  };
})();
