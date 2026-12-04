/* ------------------------------------------------------------------ landmarks of the large Marseille level
   What a footprint pushed up to its eaves cannot say: the boats of the Vieux-Port (one per berth the aerial photo shows taken,
   along the pontoons of OpenStreetMap), the mirror canopy of the quai des Belges, and Notre-Dame de la Garde on its hill.
   Sizes are real metres divided by the level's scale S; positions come from the pack. */
function buildLandmarks(D, G, groundAt, segs, spheres, S) { for (const _ of buildLandmarksGen(D, G, groundAt, segs, spheres, S)) { /* all at once */ } }
function* buildLandmarksGen(D, G, groundAt, segs, spheres, S) {
  const L = D.head.landmarks; if (!L) return;
  const std = (color, rough = 0.8, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3(), p = new V3(), eu = new THREE.Euler(), c3 = new THREE.Color();
  // ---- boats
  if (D.boats && D.boats.length) {
    const B = D.boats, nb = B.length / 7, sh = new THREE.Shape();
    sh.moveTo(-0.5, -0.13); sh.lineTo(-0.5, 0.13); sh.quadraticCurveTo(-0.05, 0.19, 0.2, 0.13); sh.quadraticCurveTo(0.42, 0.07, 0.5, 0); sh.quadraticCurveTo(0.42, -0.07, 0.2, -0.13); sh.quadraticCurveTo(-0.05, -0.19, -0.5, -0.13);
    const hullGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 5 }); hullGeo.rotateX(-Math.PI / 2);
    const deckGeo = new THREE.ShapeGeometry(sh, 5); deckGeo.rotateX(-Math.PI / 2); deckGeo.scale(0.9, 1, 0.86); deckGeo.translate(0, 0.114, 0);
    const hulls = new THREE.InstancedMesh(hullGeo, std(0xffffff, 0.35), nb), decks = new THREE.InstancedMesh(deckGeo, std(0xb9a27c, 0.9), nb), cabins = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xf4f4f0, 0.4), nb);
    const ns = Array.from({ length: nb }, (_, i) => B[i * 7 + 4]).filter(Boolean).length, masts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.7, 1, 6), std(0xd9dcdf, 0.3, 0.6), ns), booms = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 6), std(0xffffff, 0.8), ns), glass = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0x1c2a33, 0.15, 0.4), nb - ns);
    const HULLS = [0xffffff, 0xf7f4ec, 0xffffff, 0x1d2f4f, 0xfafafa, 0xe9e2d0, 0x9b1c1c, 0xffffff], COVERS = [0x1f3f77, 0xf2f2ee, 0x7a1f1f, 0x1f3f77, 0x2f5d3a]; let si = 0, mi = 0;
    for (let i = 0; i < nb; i++) {
      const x = B[i * 7] / S, z = -B[i * 7 + 1] / S, a = B[i * 7 + 2], len = B[i * 7 + 3] / S, sail = B[i * 7 + 4] > 0, mast = B[i * 7 + 5] / S, r = B[i * 7 + 6], y = groundAt(x, z) - 0.02 * len;
      q.setFromEuler(eu.set(0, a, (r - 0.5) * 0.05)); const fwd = new V3(Math.cos(a), 0, -Math.sin(a));
      hulls.setMatrixAt(i, m4.compose(p.set(x, y, z), q, sc.set(len, len, len * (sail ? 1 : 1.15)))); hulls.setColorAt(i, c3.set(HULLS[(r * 97 | 0) % HULLS.length])); decks.setMatrixAt(i, m4.compose(p.set(x, y, z), q, sc.set(len, len, len * (sail ? 1 : 1.15))));
      if (sail) {
        cabins.setMatrixAt(i, m4.compose(p.set(x, y + 0.145 * len, z).addScaledVector(fwd, -0.02 * len), q, sc.set(0.34 * len, 0.06 * len, 0.17 * len)));
        const mp = new V3(x, y + 0.11 * len, z).addScaledVector(fwd, 0.08 * len); masts.setMatrixAt(si, m4.compose(p.copy(mp).setY(mp.y + mast / 2), q, sc.set(0.014 * len, mast, 0.014 * len)));
        const bq = new THREE.Quaternion().setFromEuler(eu.set(0, a, Math.PI / 2)); booms.setMatrixAt(si, m4.compose(p.copy(mp).setY(mp.y + 0.13 * len).addScaledVector(fwd, -0.19 * len), bq, sc.set(0.035 * len, 0.36 * len, 0.035 * len))); booms.setColorAt(si, c3.set(COVERS[(r * 53 | 0) % COVERS.length])); si++;
        segs.push([mp.x, mp.z, mp.x, mp.z, y, mp.y + mast, 0.2 / S]);
      } else {
        cabins.setMatrixAt(i, m4.compose(p.set(x, y + 0.2 * len, z).addScaledVector(fwd, 0.02 * len), q, sc.set(0.36 * len, 0.17 * len, 0.25 * len)));
        glass.setMatrixAt(mi++, m4.compose(p.set(x, y + 0.235 * len, z).addScaledVector(fwd, 0.05 * len), q, sc.set(0.32 * len, 0.07 * len, 0.255 * len)));
      }
      spheres.push([x, y + 0.1 * len, z, 0.2 * len]);
    }
    for (const m of [hulls, decks, cabins, masts, booms, glass]) { m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; G.add(m); }
    yield;
  }
  // ---- the Ombrière: a mirror on eight slender posts, open underneath
  city.mirror = null;
  if (L.ombriere) {
    const O = L.ombriere, top = O.top / S, pts = O.ring.map(([x, z]) => new THREE.Vector2(x / S, -z / S)), slab = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.3 / S, bevelEnabled: false });
    slab.rotateX(-Math.PI / 2); const cx = O.ring.reduce((s, v) => s + v[0], 0) / O.ring.length / S, cz = O.ring.reduce((s, v) => s + v[1], 0) / O.ring.length / S, gy = groundAt(cx, cz), ty = Math.max(top, gy + 5.5 / S);
    const mesh = new THREE.Mesh(slab, new THREE.MeshStandardMaterial({ color: 0xe8eef2, metalness: 1, roughness: 0.05, envMapIntensity: 1.3 })); mesh.position.y = ty - 0.3 / S; mesh.castShadow = true; G.add(mesh);
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13 / S, 0.13 / S, 1, 8), std(0xcfd6da, 0.2, 0.9), 8); let k = 0;
    for (let i = 0; i < O.ring.length && k < 8; i++) { const a = O.ring[i], b = O.ring[(i + 1) % O.ring.length]; for (const t of [0.12, 0.62]) { const x = ((a[0] + (b[0] - a[0]) * t) / S - cx) * 0.86 + cx, z = ((a[1] + (b[1] - a[1]) * t) / S - cz) * 0.86 + cz, g = groundAt(x, z); posts.setMatrixAt(k++, m4.compose(p.set(x, (g + ty) / 2, z), q.identity(), sc.set(1, ty - g, 1))); segs.push([x, z, x, z, g, ty, 0.2 / S]); } }
    posts.count = k; posts.castShadow = true; G.add(posts); L.ombriere.y = ty;
    // the underside is a real mirror, as on the quay: the scene is drawn once more from below the plane, only when the canopy is near and seen from under
    const mirror = new Reflector(new THREE.ShapeGeometry(new THREE.Shape(O.ring.map(([x, z]) => new THREE.Vector2(x / S, z / S)))), { textureWidth: 1024, textureHeight: 1024, color: 0xc4ccd2, multisample: 0, clipBias: 0.003 });
    mirror.rotation.x = Math.PI / 2; mirror.position.y = ty - 0.3 / S - 0.004; mirror.userData.noAO = true; G.add(mirror); city.mirror = { mesh: mirror, x: cx, z: cz, y: mirror.position.y };
    yield;
  }
  // ---- Notre-Dame de la Garde: striped tower, gilded statue, nave, dome and apse, on the terrace the LiDAR gives
  if (L.ndg) {
    const N = L.ndg, g = new THREE.Group(), k = (N.top - N.base) / 64.7 / S, base = N.base / S;
    const stripes = (h) => { const c = newCanvas(64, 64), x = c.getContext('2d'); x.fillStyle = '#ece5d2'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#8a9a8c'; x.fillRect(0, 0, 64, 20); x.fillStyle = 'rgba(90,80,60,0.12)'; for (let i = 0; i < 64; i += 16) x.fillRect(i, 20, 1, 44); const t = toTex(c, true); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, Math.max(1, Math.round(h / 1.6))); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }); };
    const box = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w * k, h * k, d * k), mat); m.position.set(x * k, (y + h / 2) * k, z * k); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    const stone = std(0xe9e1cd, 0.85), dark = std(0x39403c, 0.6), lead = std(0x8d948f, 0.6, 0.2), gold = new THREE.MeshStandardMaterial({ color: 0xe0b23c, metalness: 1, roughness: 0.28, emissive: 0x3a2a05 }); amb.night.push({ mat: gold, key: 'emissiveIntensity', day: 1, night: 14 });
    box(9.5, 32, 9.5, 0, 0, 0, stripes(32)); box(10.3, 1.2, 10.3, 0, 32, 0, stone); box(7.6, 9, 7.6, 0, 33.2, 0, stripes(9)); for (const [dx, dz] of [[3.85, 0], [-3.85, 0], [0, 3.85], [0, -3.85]]) box(dx ? 0.3 : 3.2, 6, dx ? 3.2 : 0.3, dx, 34.5, dz, dark);      // tower, belfry, its openings
    box(8.4, 1, 8.4, 0, 42.2, 0, stone); const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.2 * k, 2.9 * k, 10.5 * k, 12), stone); ped.position.y = (43.2 + 5.25) * k; ped.castShadow = true; g.add(ped);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.75 * k, 1.9 * k, 8.4 * k, 12), gold); body.position.y = (53.7 + 4.2) * k; const head = new THREE.Mesh(new THREE.SphereGeometry(0.85 * k, 12, 8), gold); head.position.y = (53.7 + 9.2) * k;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.7 * k, 1.3 * k, 8), gold); crown.position.y = (53.7 + 10.5) * k; const child = new THREE.Mesh(new THREE.SphereGeometry(0.6 * k, 10, 8), gold); child.position.set(0.9 * k, (53.7 + 7.2) * k, 0.5 * k); for (const m of [body, head, crown, child]) { m.castShadow = true; g.add(m); }
    box(31, 14, 15, 21, 0, 0, stripes(14)); box(31, 7.5, 23, 21, 0, 0, stripes(8));                                                    // nave and its aisles
    const gable = new THREE.Shape([new THREE.Vector2(-7.9, 0), new THREE.Vector2(7.9, 0), new THREE.Vector2(0, 5)]), roof = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 31.5 * k / k, bevelEnabled: false }), lead);
    roof.scale.setScalar(k); roof.rotation.y = Math.PI / 2; roof.position.set(5.2 * k, 14 * k, 0); roof.castShadow = true; g.add(roof);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(5.2 * k, 5.2 * k, 7 * k, 8), stripes(7)); drum.position.set(31 * k, 17.5 * k, 0); const dome = new THREE.Mesh(new THREE.SphereGeometry(5.3 * k, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), lead); dome.position.set(31 * k, 21 * k, 0);
    const lant = new THREE.Mesh(new THREE.CylinderGeometry(0.8 * k, 0.8 * k, 2.6 * k, 8), stone); lant.position.set(31 * k, 27.3 * k, 0); const apse = new THREE.Mesh(new THREE.CylinderGeometry(6.2 * k, 6.2 * k, 12 * k, 14, 1, false, 0, Math.PI), stripes(12)); apse.position.set(36.5 * k, 6 * k, 0);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(6.2 * k, 14, 6, 0, Math.PI, 0, Math.PI / 2), lead); cap.position.set(36.5 * k, 12 * k, 0); for (const m of [drum, dome, lant, apse, cap]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    g.position.set(N.x / S, base, N.z / S); g.rotation.y = Math.atan2(-N.ax[1], N.ax[0]); G.add(g);
  }
}
/* The canopy holds what lands on it and lets through what flies under. Its height is kept over the ring's own rectangle of the grid
   (C.ceilBox: rows r0.., columns c0.., w × h cells, NaN outside the ring; read by cityCollide). It was two whole grids of the level, `ceil`
   and a `flr` that stayed empty: 37 MB of NaN for the centre. The world level (10-monde.js) still sets whole `ceil` and `flr` grids, which
   cityCollide reads first. */
function landmarkCollision(D, C, S) {
  const O = D.head.landmarks && D.head.landmarks.ombriere; if (!O || O.y === undefined) return;
  const P = O.ring.map(([x, z]) => [x / S, z / S]), xs = P.map((v) => v[0]), zs = P.map((v) => v[1]);
  const r0 = Math.max(0, Math.floor((Math.min(...zs) + C.hg) / C.cg)), r1 = Math.min(C.n - 1, Math.ceil((Math.max(...zs) + C.hg) / C.cg)), c0 = Math.max(0, Math.floor((Math.min(...xs) + C.hg) / C.cg)), c1 = Math.min(C.n - 1, Math.ceil((Math.max(...xs) + C.hg) / C.cg));
  if (r1 < r0 || c1 < c0) return;
  const w = c1 - c0 + 1, h = r1 - r0 + 1, a = new Float32Array(w * h).fill(NaN);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (inPoly(P, -C.hg + (c + 0.5) * C.cg, -C.hg + (r + 0.5) * C.cg)) a[(r - r0) * w + c - c0] = O.y;
  C.ceilBox = { r0, c0, w, h, a };
}
