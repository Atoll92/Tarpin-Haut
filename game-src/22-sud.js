/* ------------------------------------------------------------------ southern districts of Marseille global: the David of the Prado beaches
   A white marble copy of Michelangelo's David stands on a tall pedestal in the middle of the roundabout where the avenue du Prado
   meets the sea. Written in real metres, +X is the way he faces; M.ped = height of the pedestal, M.fig = height of the figure. */
function buildDavid(M, g, K) {
  const { std, box, capsule, obb } = K, ped = M.ped, h = M.fig, marble = std(0xf2efe8, 0.5), stone = std(0xe4dfd3, 0.85), up = new THREE.Vector3(0, 1, 0);
  box(g, 5.6, 0.45, 5.6, 0, 0, 0, stone); box(g, 4.2, 0.45, 4.2, 0, 0.45, 0, stone); box(g, 2.9, 0.5, 2.9, 0, 0.9, 0, stone);
  box(g, 2.3, ped - 2.0, 2.3, 0, 1.4, 0, marble); box(g, 2.8, 0.3, 2.8, 0, ped - 0.6, 0, stone); box(g, 2.0, 0.3, 2.0, 0, ped - 0.3, 0, marble);
  const F = new THREE.Group(); F.position.y = ped; F.scale.setScalar(h); g.add(F);
  const limb = (a, b, r, sx = 1, sz = 1) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(), m = new THREE.Mesh(new THREE.CapsuleGeometry(r, L, 4, 10), marble);
    m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(up, d.normalize()); m.scale.set(sx, 1, sz); m.castShadow = true; F.add(m); return m; };
  const ball = (p, r, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), marble); m.position.set(...p); m.scale.set(sx, sy, sz); m.castShadow = true; F.add(m); return m; };
  // he stands on the right leg (+Z is his right), the left one eased forward; the head turned to his left
  ball([0, 0.012, 0], 0.13, 1, 0.1, 1);                                                                                      // the rock he stands on
  limb([0.0, 0.05, 0.055], [0.005, 0.27, 0.06], 0.036); limb([0.005, 0.27, 0.06], [0.0, 0.5, 0.05], 0.05);                 // right leg: shin, thigh
  limb([0.05, 0.05, -0.085], [0.03, 0.27, -0.065], 0.035); limb([0.03, 0.27, -0.065], [0.0, 0.5, -0.045], 0.048);           // left leg
  limb([0.02, 0.022, 0.055], [0.07, 0.022, 0.06], 0.022); limb([0.07, 0.022, -0.09], [0.12, 0.022, -0.1], 0.022);             // feet
  limb([-0.07, 0.03, 0.09], [-0.06, 0.2, 0.085], 0.03);                                                                      // the stump behind the right leg
  ball([0, 0.515, 0], 0.085, 0.8, 0.75, 1.15);                                                                               // hips
  limb([0, 0.55, 0], [0.0, 0.74, -0.005], 0.07, 0.72, 1.25); ball([0.005, 0.76, -0.005], 0.1, 0.72, 0.62, 1.42);             // trunk, chest and shoulders
  limb([0, 0.8, -0.005], [0.005, 0.85, -0.012], 0.03); ball([0.01, 0.905, -0.02], 0.058, 1.05, 1.15, 0.92); ball([0.0, 0.93, -0.015], 0.062, 1, 0.8, 1);   // neck, head, hair
  limb([0, 0.775, 0.135], [-0.01, 0.62, 0.15], 0.03); limb([-0.01, 0.62, 0.15], [0.03, 0.47, 0.14], 0.026); ball([0.04, 0.44, 0.135], 0.032);                // right arm, down along the thigh
  limb([0, 0.775, -0.135], [0.02, 0.64, -0.17], 0.03); limb([0.02, 0.64, -0.17], [0.045, 0.78, -0.11], 0.026); ball([0.05, 0.8, -0.1], 0.03);                // left arm, the hand at the shoulder (the sling)
  obb(M, 0, 0, 4.4, 4.4, 0, 0.9); obb(M, 0, 0, 2.4, 2.4, 0.9, ped); capsule(M, 0, 0, 0, 0, ped, ped + h, 0.65);
}
