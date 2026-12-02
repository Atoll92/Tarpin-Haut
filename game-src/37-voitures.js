/* ------------------------------------------------------------------ real cars in the streets
   Four low-poly models of cars one meets in Marseille (Renault Clio II, Peugeot 206, Peugeot 208, Renault Mégane I; Sketchfab, CC BY 4.0,
   credits in vendor/cars/CREDITS.md and in the menu) take the place of the boxes, parked along the kerbs and in the traffic.
   vendor/cars/cars.json holds their shapes (metres, +Z forward, wheels on y = 0) and cars.webp one picture per model and per paint: the
   ten paints of CAR_COLORS, a column each (tools/pipeline/cars/mkcars.py). One material draws them all: the paint of an instance is its
   column, passed in the red of its instance colour. Until the two files have come, or if they do not, the boxes stay. */
const voit = { models: null, tex: null, n: 10, loading: null, near: 260 };                   // near: metres within which a parked car is its model; beyond, the box it used to be
function voituresLoad() {
  if (!voit.loading) voit.loading = (async () => {
    try {
      const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' : ' + r.status); return r; };
      const [j, bmp] = await Promise.all([get('vendor/cars/cars.json').then((r) => r.json()), get('vendor/cars/cars.webp').then((r) => r.blob()).then((b) => createImageBitmap(b))]);
      const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.needsUpdate = true; voit.tex = t; voit.n = j.paints;
      voit.models = j.models.map((m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2)); g.setIndex(m.i); g.computeVertexNormals(); return { geo: g, name: m.name, author: m.author, size: m.size }; });
    } catch (e) { console.error(e); voit.models = null; }
  })();
  return voit.loading;
}
/* the four shapes at the scale of a level (u: game units to the metre), nose to +Z, or to +X for the traffic, and the material that paints them */
function voitKit(u, alongX) {
  if (!voit.models) return null;
  const mat = new THREE.MeshStandardMaterial({ map: voit.tex, roughness: 0.4, metalness: 0.22, side: THREE.DoubleSide }), step = (1 / voit.n).toFixed(6);
  mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n\t#ifdef USE_INSTANCING_COLOR\n\tvMapUv.x += floor(instanceColor.r + 0.5) * ' + step + ';\n\t#endif').replace('#include <color_vertex>', '#include <color_vertex>\n\t#ifdef USE_INSTANCING_COLOR\n\tvColor.xyz = vec3(1.0);\n\t#endif'); };
  mat.customProgramCacheKey = () => 'voit' + voit.n;
  return { mat, geos: voit.models.map((m) => { const g = m.geo.clone(); if (alongX) g.rotateY(Math.PI / 2); g.scale(u, u, u); return g; }) };
}
const voitPaint = (col) => Math.max(0, CAR_COLORS.indexOf(col));
