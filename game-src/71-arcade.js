/* ------------------------------------------------------------------ « Livraison Tarpin Chaud »: the arcade delivery mode (5 December 2026, for the Steam release)
   The owner: a second pillar, very accessible, in the spirit of Crazy Taxi, for players who are not into FPV time trials. Three minutes on the
   clock and a chain of orders across the centre of Marseille global: each order is a pick-up at a real restaurant (ARC_PLACES, kind "r") then a drop at
   a landmark (kind "l"); a delivery adds seconds to the clock, pays a fare (by the distance), a speed tip (against the leg's par) and multiplies both by
   the chain: ×1, ×1.25… up to ×4 for deliveries in a row without a crash; a crash drops it back to ×1. The clock at zero ends the run.
   The drone (any flight mode) and the scooter have boards of their own (device: `tarpin-arcade`; server: POST /api/arcade, server/arcade.ts).
   The places are the centre district's and the Catalans' (global-c1, a neighbour built on the way there): no far district is built mid-run.
   The scoring is one function, ARC_CALC, that the server reads from this file and runs on the deliveries a run sends (from, to, times,
   crashes): what the device shows is what the server computes, and the server checks each leg against the craft's top speed.
   Costs nothing unless a run is on: arcTick and arcFrame return at once; one zone group (ring, disc, beam, sign) built at the first run.
   All top-level names: arc… / ARC… */
/* [id, name, x, z, ground y, kind, label] in game units of Marseille global (1 unit = 4 m). Kind "l": a landmark, where orders are
   delivered (a point on the roadway or the square found by livStreet on the centre's own roads; the Catalans: the start the place link
   gives). Kind "r": a restaurant, café, snack or bakery of OpenStreetMap in the centre pack (`restaurants`, ODbL), where orders are picked
   up, snapped to the nearest road, keeping only those 26 units apart and with at least two landmarks DROP away. y is a hint until the
   ground under the point is read (iaSurf). The first place is the start (Vieux-Port). */
const ARC_PLACES = [
  ["vieux-port", "Vieux-Port · quai des Belges", -83.74, 75.92, -3.34, "l", ""], ["hotel-de-ville", "Hôtel de Ville", -150.32, 38.21, -3.22, "l", ""],
  ["panier", "Le Panier", -229.51, -45.99, 1.71, "l", ""], ["major", "La Major", -281.9, -21.54, -0.86, "l", ""], ["mucem", "MUCEM · fort Saint-Jean", -325.75, 46.39, -2.95, "l", ""],
  ["cours-julien", "Cours Julien", 97.94, 126.96, 6.12, "l", ""], ["la-plaine", "La Plaine", 148.87, 90.27, 7.9, "l", ""], ["canebiere", "La Canebière", 8.4, 25.9, -1.59, "l", ""],
  ["saint-charles", "Gare Saint-Charles", 27.46, -121.03, 7.09, "l", ""], ["opera", "Opéra", -46.84, 127.58, -2.76, "l", ""], ["prefecture", "Préfecture", 14.04, 235.91, -0.05, "l", ""],
  ["castellane", "Place Castellane", 118.23, 328.34, 1.98, "l", ""], ["reformes", "Les Réformés", 139.17, -41.54, 2.69, "l", ""], ["porte-d-aix", "Porte d’Aix", -84.28, -97.66, 2.17, "l", ""],
  ["refuge", "Place du Refuge", -232.81, -17.4, 2.63, "l", ""], ["pharo", "Palais du Pharo", -384.9, 129.23, 0.6, "l", ""], ["noailles", "Marché de Noailles", 26.71, 58.68, -0.67, "l", ""],
  ["belsunce", "Belsunce · Alcazar", -40.64, -24.07, -1.83, "l", ""], ["rive-neuve", "Quai de Rive-Neuve", -118.92, 132.88, -3.12, "l", ""],
  ["saint-victor", "Abbaye Saint-Victor", -248.67, 169.7, -3.01, "l", ""], ["notre-dame-du-mont", "Notre-Dame-du-Mont", 145.89, 183.4, 6.22, "l", ""],
  ["catalans", "Plage des Catalans", -456.88, 214.27, -2.28, "l", ""], ["estienne-d-orves", "Cours d’Estienne-d’Orves", -95.1, 109.72, -3.26, "l", ""],
  ["joliette", "La Joliette", -249.17, -149.85, -2.52, "l", ""],
  ["r-shawarmax", "Shawarmax", -149.7, -226.85, 2.16, "r", "Snack"], ["r-o-max-grillades", "O’ Max Grillades", -127.93, -210.52, 3.45, "r", "Restaurant"],
  ["r-cafeteria-du-c-r-o-u-s", "Caféteria du C.R.O.U.S.", -30.19, -201.82, 6.72, "r", "Café"], ["r-k-nafa", "K'nafa", -215.42, -185.91, -1.57, "r", "Restaurant"],
  ["r-fournil-le-racati", "Fournil le Racati", -65.19, -185.57, 6, "r", "Boulangerie"], ["r-le-hippie-chic-cafe", "Le Hippie Chic Café", -279.92, -170.59, -3.23, "r", "Restaurant"],
  ["r-cafe-de-la-republique", "Café de la République", -225.26, -159.33, -2.1, "r", "Café"], ["r-le-printemps", "Le Printemps", -1.63, -148.01, 7.81, "r", "Restaurant"],
  ["r-arrosoir", "Arrosoir", -257.94, -139.44, -2.6, "r", "Restaurant"], ["r-la-dilligence", "La Dilligence", 117.42, -138.23, 7.72, "r", "Restaurant"],
  ["r-sur-le-pouce", "Sur le pouce", -192.02, -137.46, -1.21, "r", "Restaurant"], ["r-bistrot-baya", "Bistrot Baya", 163.25, -124.58, 5.4, "r", "Restaurant"],
  ["r-restaurant-des-amis", "Restaurant des amis", -100.07, -117.59, 2.12, "r", "Restaurant"], ["r-populo", "Populo", -284.83, -115.84, -3.12, "r", "Bar"],
  ["r-cafe-de-france", "Café de France", 12.67, -115.78, 5.43, "r", "Café"], ["r-au-pagalio", "Au pagalio", -255.73, -112.91, -1.75, "r", "Restaurant"],
  ["r-bam-la-terrasse", "BāM | La Terrasse", -214.61, -111.22, -1.09, "r", "Restaurant"], ["r-el-chourouk", "El Chourouk", -19.64, -110.36, 4.48, "r", "Restaurant"],
  ["r-pizzeria-della-stazione", "Pizzeria Della Stazione", 138.78, -108.37, 5.48, "r", "Snack"], ["r-l-ecomotive", "L'écomotive", 38.73, -102.44, 4.56, "r", "Café"],
  ["r-babel-community", "Babel Community", -178.21, -93.17, -0.84, "r", "Bar"], ["r-le-special", "Le Special", -76.03, -91.54, 1.68, "r", "Snack"],
  ["r-le-laetitia", "Le Laetitia", 95.05, -91.25, 5.16, "r", "Café"], ["r-mir-boulangerie", "Mir Boulangerie", 67.73, -88.08, 4.26, "r", "Boulangerie"],
  ["r-le-royal", "Le Royal", -35.67, -83.38, 1.73, "r", "Restaurant"], ["r-chez-maestro", "Chez Maestro", -261.92, -67.08, -0.79, "r", "Snack"],
  ["r-les-minots-de-republique", "Les Minots de République", -160.03, -64.65, -0.62, "r", "Boulangerie"],
  ["r-olla-la-vieille-charite", "OLLā | La Vieille Charité", -212.33, -61.25, 2.42, "r", "Restaurant"], ["r-le-planete", "Le Planète", -51.32, -58.31, -0.09, "r", "Restaurant"],
  ["r-ripaille", "Ripaille", -185.1, -56.39, 1.45, "r", "Restaurant"], ["r-casa-consolat", "Casa Consolat", 149.53, -53.4, 2.77, "r", "Restaurant"],
  ["r-oriental-delices", "Oriental Delices", 80.45, -51.59, 1.65, "r", "Snack"], ["r-pain-artisanal", "Pain artisanal", 41.13, -45.71, 0.73, "r", "Boulangerie"],
  ["r-snack-hanane", "Snack Hanane", -105.01, -43.89, -0.72, "r", "Snack"], ["r-le-grain-de-sable", "Le Grain de Sable", -25.92, -41.86, -0.9, "r", "Restaurant"],
  ["r-le-bar-a-vrac", "Le Bar à Vrac", 116.56, -38.59, 1.86, "r", "Restaurant"], ["r-le-four-et-le-moulin", "Le four et le moulin", 208.9, -38.56, 8.77, "r", "Boulangerie"],
  ["r-le-douze", "Le douze", -79.47, -35.48, -1.37, "r", "Bar"], ["r-au-coeur-du-panier", "Au coeur du Panier", -209.69, -34.92, 4.01, "r", "Restaurant"],
  ["r-spok", "spok.", -139.73, -30.66, -0.64, "r", "Restaurant"], ["r-volodia", "Volodia", -253.96, -28.54, 0.02, "r", "Restaurant"],
  ["r-green-bear-coffee", "Green Bear Coffee", 83.95, -20.6, 0.84, "r", "Restaurant"], ["r-bodrum-city", "Bodrum city", -33.92, -13.47, -2.01, "r", "Snack"],
  ["r-bar-dugommier", "Bar Dugommier", 41.92, -12.94, -0.35, "r", "Bar"], ["r-l-alcyone", "l'Alcyone", -170.45, -12.14, 2.11, "r", "Restaurant"],
  ["r-cine-bar", "Cine Bar", 113.09, -11.98, 1.77, "r", "Bar"], ["r-le-refuge", "Le Refuge", -227.98, -5.68, 3.6, "r", "Restaurant"],
  ["r-bracelet-d-argent", "Bracelet d'argent", -146.11, 1.83, -1.59, "r", "Restaurant"], ["r-seazon", "Seazon", -97.83, 5.78, -2.05, "r", "Snack"],
  ["r-vinoneo", "Vinoneo", -187.84, 7.76, -0.91, "r", "Restaurant"], ["r-glaces-artisanales", "Glaces artisanales", 20.39, 12.16, -1.25, "r", "Snack"],
  ["r-regard-cafe", "Regard Café", -303, 12.48, -1.89, "r", "Restaurant"], ["r-soul", "Soul", 74.98, 16, 0.74, "r", "Restaurant"],
  ["r-le-glacier-du-roi", "Le Glacier du Roi", -259.71, 18.88, 0.25, "r", "Café"], ["r-melan-grill", "Melan Grill", -17.26, 24.59, -2.23, "r", "Restaurant"],
  ["r-manifesten", "Manifesten", 138.84, 25.31, 5.82, "r", "Café"], ["r-la-panetteria", "La Panetteria", -142.46, 28.09, -2.89, "r", "Boulangerie"],
  ["r-norma", "Norma", 244.81, 29.93, 5.02, "r", "Restaurant"], ["r-bring-me-my-coffee", "Bring Me My Coffee", -284.23, 32.14, 0.64, "r", "Restaurant"],
  ["r-manufactory", "Manufactory", -191.57, 33.7, -2.8, "r", "Café"], ["r-la-boite-a-panisse", "La boite a panisse", -228.19, 34.34, -0.77, "r", "Restaurant"],
  ["r-michel", "MICHEL", -367.65, 35.18, -2.91, "r", "Café"], ["r-flashback", "FlashBack", -94.02, 40.23, -3.15, "r", "Bar"],
  ["r-capuccino-pizzeria", "Capuccino Pizzeria", 34.6, 43.02, -0.35, "r", "Snack"], ["r-le-relais-50", "Le Relais 50", -120.5, 43.97, -3.26, "r", "Restaurant"],
  ["r-la-cantine", "La Cantine", 157.52, 45.16, 8.61, "r", "Café"], ["r-bar-de-la-mairie", "Bar de la Mairie", -167.54, 46.4, -3.33, "r", "Snack"],
  ["r-baltis", "baltis", -44.49, 52.09, -2.84, "r", "Glacier"], ["r-kaz-kreol", "Kaz Kréol", 68.83, 54.65, 2.62, "r", "Snack"], ["r-le-souk", "Le souk", -205.66, 57.86, -3.39, "r", "Restaurant"],
  ["r-maison-des-nines", "Maison des Nines", 6.19, 58.67, -1.57, "r", "Restaurant"], ["r-mezzo-di-pasta", "Mezzo Di Pasta", -20.84, 63.8, -2.45, "r", "Snack"],
  ["r-le-dernier-metro", "Le dernier métro", 244.18, 64.74, 4.72, "r", "Bar"], ["r-au-doyen", "Au doyen", -242.06, 66.41, -3.31, "r", "Restaurant"],
  ["r-le-comptoir-31", "Le Comptoir 31", 175.94, 67.83, 8.3, "r", "Café"], ["r-so-marseille", "So... Marseille", -269.01, 74.5, -3.23, "r", "Restaurant"],
  ["r-chez-mama-africa", "Chez Mama Africa", 86.53, 74.8, 5.12, "r", "Restaurant"], ["r-o-provencal", "O’Provencal", 10.8, 88, -1.66, "r", "Restaurant"],
  ["r-bonne-miette", "Bonne Miette", -58.36, 88.52, -3.04, "r", "Boulangerie"], ["r-cali-kitchen", "Cali Kitchen", -32.25, 92.5, -2.73, "r", "Restaurant"],
  ["r-le-fournil-de-la-place", "Le Fournil de la Place", 137.85, 92.92, 7.83, "r", "Boulangerie"], ["r-le-tchouck", "Le TchoucK", 108.54, 93.06, 6.77, "r", "Snack"],
  ["r-bar-de-la-fontaine", "Bar de la Fontaine", 47.57, 100.5, 1.17, "r", "Pub"], ["r-josie", "Josie", 209.93, 104.96, 6, "r", "Café"], ["r-l-angle", "L’Angle", -85.61, 106.21, -3.25, "r", "Snack"],
  ["r-le-baraki", "Le Baraki", 182.44, 112.43, 7.23, "r", "Bar"], ["r-l-escalie", "L'Escalié", 89.3, 116.66, 7.24, "r", "Restaurant"],
  ["r-le-comptoir-de-l-opera", "Le Comptoir de l'Opéra", -61.2, 120.47, -2.89, "r", "Bar"], ["r-le-poste-a-galene", "Le Poste à Galène", 268.61, 121.41, 4.21, "r", "Bar"],
  ["r-chez-loury", "Chez Loury", -100.31, 130.14, -3.21, "r", "Restaurant"], ["r-organic-burger-house", "Organic Burger House", 136.83, 131.92, 7.18, "r", "Snack"],
  ["r-nul-part-ailleurs", "Nul Part Ailleurs", -165.56, 136.46, -3.25, "r", "Restaurant"], ["r-la-marmite", "La Marmite", -16.25, 136.79, -2.53, "r", "Restaurant"],
  ["r-corner-cafe", "Corner café", 29.36, 137.54, -1.19, "r", "Restaurant"], ["r-l-oliveraie", "L’Oliveraie", -138.22, 140.24, -3.17, "r", "Restaurant"],
  ["r-rowing-club", "Rowing Club", -355.22, 146.1, -3.38, "r", "Bar"], ["r-brasserie-bar-argent", "Brasserie Bar Argent", 280.72, 147.41, 4.19, "r", "Bar"],
  ["r-la-bonne-bouffe-traiteur", "La bonne bouffe - traiteur", -73.42, 147.62, -2.69, "r", "Snack"], ["r-elyssa", "Elyssa", -196.67, 148.36, -2.97, "r", "Restaurant"],
  ["r-ginseng", "Ginseng", -114.14, 152.87, -3.23, "r", "Restaurant"], ["r-baskawai", "Baskawaï", 105.35, 153.24, 6.65, "r", "Restaurant"],
  ["r-sushi-shop", "Sushi Shop", -42.86, 154.59, -2.27, "r", "Snack"], ["r-tripletta", "Tripletta", 134.02, 161.85, 6.64, "r", "Restaurant"],
  ["r-fada-bike-cafe", "Fada Bike Café", -220.51, 168.76, -1.13, "r", "Bar"], ["r-toma", "Toma", -86.19, 170.42, -1.39, "r", "Restaurant"],
  ["r-victor-cafe", "Victor Café", -378.98, 171.02, -0.32, "r", "Restaurant"], ["r-l-atelier-du-sandwich", "L'atelier du Sandwich", 24.92, 171.84, -1.4, "r", "Snack"],
  ["r-mercato-by-winesucker", "Mercato by winesucker", 175.18, 176.13, 6.33, "r", "Restaurant"], ["r-fine-cocott", "Fine Cocott", 59.81, 177.94, 0.03, "r", "Restaurant"],
  ["r-pipette", "Pipette", -151.64, 179.92, 0.05, "r", "Bar"], ["r-santa-pizza", "Santa Pizza", -177.93, 187.57, 0.85, "r", "Snack"],
  ["r-la-coutellerie", "La Coutellerie", 203.82, 188.74, 4.95, "r", "Pâtisserie"], ["r-pizza-rella", "Pizza Rella", 95.35, 188.99, 3.69, "r", "Snack"],
  ["r-le-petit-cafe", "Le Petit Café", -128.64, 192.13, 0.65, "r", "Café"], ["r-la-boite-a-bouffe", "La Boîte à Bouffe", -17.71, 202.45, -0.99, "r", "Snack"],
  ["r-ourea", "Ourea", -98.6, 203.33, 0.42, "r", "Restaurant"], ["r-manneken-pis", "Manneken-Pis", -193.71, 213.22, 3.2, "r", "Bar"],
  ["r-bar-le-berlioz", "Bar le Berlioz", 142.61, 219.76, 5.12, "r", "Restaurant"], ["r-l-ecaillerie", "L'écaillerie", -247.85, 221.17, 3.3, "r", "Restaurant"],
  ["r-oh-faon-la-patisserie", "Oh Faon ! La Pâtisserie", 28.56, 225.21, -0.22, "r", "Pâtisserie"], ["r-the-must", "The Must", 108.93, 227.97, 2.9, "r", "Snack"],
  ["r-la-cave-d-alexandre", "La Cave d'Alexandre", 187.94, 228.31, 5.71, "r", "Restaurant"], ["r-shuriken-sushi", "Shuriken Sushi", 72.75, 231.82, 0.2, "r", "Restaurant"],
  ["r-sepia", "Sepia", -201.9, 240, 8.41, "r", "Restaurant"], ["r-fleur-de-sel", "Fleur de Sel", -53.18, 240.26, 1.35, "r", "Restaurant"], ["r-barbotyne", "Barbotyne", 6.1, 242.62, -0.02, "r", "Café"],
  ["r-dolce-pizza", "Dolce Pizza", -110.11, 245.8, 3.23, "r", "Snack"], ["r-the-reset", "The Reset", 204.77, 258.23, 5.24, "r", "Restaurant"],
  ["r-cafe-hotel-edmond", "Café Hôtel Edmond", 42.13, 267.85, 0.98, "r", "Café"], ["r-y-a-un-resto", "Y'a un Resto", 110.53, 269.41, 0.97, "r", "Restaurant"],
  ["r-the-jungle", "The Jungle", -32.9, 270.33, 2.38, "r", "Restaurant"], ["r-pizza-la-patronne", "Pizza La Patronne", 82.34, 278.61, 1.11, "r", "Restaurant"],
  ["r-au-pain-d-autrefois", "Au Pain d'Autrefois", 21.3, 287.89, 1.82, "r", "Boulangerie"], ["r-thaiwoke", "Thaiwoke", 173.94, 298.91, 3, "r", "Restaurant"],
  ["r-tartes-gourmandises", "Tartes & gourmandises", 233.21, 299.17, 5.14, "r", "Boulangerie"], ["r-la-royale", "La Royale", 147.91, 308.7, 1.75, "r", "Café"],
  ["r-new-delhi", "New Delhi", 98.28, 309.19, 1.74, "r", "Restaurant"], ["r-montevideo", "Montevideo", 4.68, 318.61, 6.66, "r", "Restaurant"],
  ["r-busan", "Busan", 137.12, 332.55, 1.57, "r", "Restaurant"], ["r-brasserie-le-gallia", "Brasserie Le Gallia", -9, 343.1, 6.66, "r", "Bar"],
  ["r-biohack-salon-de-the", "Biohack Salon de thé", -29.35, 360.63, 8.4, "r", "Café"], ["r-le-petit-amandier", "Le Petit Amandier", 47.83, 371.5, 5.29, "r", "Pâtisserie"],
  ["r-le-24", "Le 24", 92.4, 372.72, 3.11, "r", "Restaurant"]];
/* the rules (read by the server too: plain values only). Distances in game units, times in seconds, money in cents.
   START: the place of the start (the first pick-up is PICK away from it); PICK: a pick-up's (a restaurant, chosen among the NEAR nearest) distance from the last drop; DROP: a drop's (a landmark's)
   distance from its pick-up; R, HMAX, VSLOW, HOLD: inside the zone's column (radius, height over its ground), slower than VSLOW, for HOLD;
   BONUS: seconds = clamp((a + d / b) × max(BONUS_MIN, 1 − DECAY × i) × (TROTT on the scooter), lo, hi), i the delivery's index: the bonus
   shrinks along the run, so that a fast pilot's run still ends; FARE: a + b × d cents; PAR: (a + d / b) s, × TROTT on the scooter; TIP: up to
   that share of the fare for a leg flown in half its par (none past 1.5 par); MULT: the chain's step (×1 + MULT × chain, chain ≤ MULT_MAX);
   V: top speeds (soft: suspect, hard: refused) the server allows a leg, drone and scooter */
const ARC_RULES = { T0: 180, TMAX: 600, CD: 3, START: 0, PICK: [15, 110], DROP: [50, 160], NEAR: 4, R: 1.4, HMAX: 3, VSLOW: 2, HOLD: 0.3,
  BONUS: [4, 8, 4, 22], BONUS_MIN: 0.3, DECAY: 0.05, TROTT: 1.3, FARE: [300, 4], PAR: [6, 4.2], TIP: 0.6, MULT: 0.25, MULT_MAX: 12,
  V: { quad: [20, 45], car: [9.5, 14] }, MAX_N: 120 };
/* the score of a run from its deliveries [[from, to, tPick, tDrop, crashes since the last drop], …]: the same function runs on the server
   (server/arcade.ts reads it from this file and evaluates it alone: it must use nothing but its arguments and Math) */
const ARC_CALC = [function (P, R, trott, L) {
  let score = 0, fares = 0, chain = 0, best = 0, bonus = 0; const legs = [];
  for (let i = 0; i < L.length; i++) {
    const e = L[i], pa = P[e[0]], pb = P[e[1]], d = Math.round(Math.hypot(pb[2] - pa[2], pb[3] - pa[3])), t = Math.round((e[3] - e[2]) * 100) / 100;
    if (e[4] > 0) chain = 0;
    const k = trott ? R.TROTT : 1, fare = R.FARE[0] + R.FARE[1] * d, par = (R.PAR[0] + d / R.PAR[1]) * k;
    const tip = Math.round(fare * R.TIP * Math.min(1, Math.max(0, 1.5 - t / par))), mult = 1 + R.MULT * Math.min(chain, R.MULT_MAX), total = Math.round((fare + tip) * mult);
    const sec = Math.min(R.BONUS[3], Math.max(R.BONUS[2], Math.round((R.BONUS[0] + d / R.BONUS[1]) * Math.max(R.BONUS_MIN, 1 - R.DECAY * i) * k)));
    score += total; fares += fare; bonus += sec; chain++; if (chain > best) best = chain;
    legs.push([d, fare, tip, mult, total, sec, par]);
  }
  return { score, fares, tips: score - fares, bonus, best, chain, legs };
}][0];
const ARC_KEY = 'tarpin-arcade', ARC_COL = { pick: 0xff7a1a, drop: 0x35d07f };
const arc = { on: false, busy: false, craft: 'quad', phase: 'off', cd: 0, cdShown: -1, t: 0, list: [], crashes: 0, crashTotal: 0, chain: 0, calc: null, order: null, anchor: 0, recent: [], recentL: [],
  hold: 0, zone: null, zoneAt: new V3(), zy: null, zyT: 0, prev: null, flight: 'assist', tickS: -1, hudT: 0, sig: '', over: false, sent: null, result: null, n: 0, knockCd: 0, warned: 0 };
const arcOn = () => arc.on;
const arcClock = () => (arc.calc ? ARC_RULES.T0 + arc.calc.bonus : ARC_RULES.T0) - arc.t;
const arcEur = (c) => (c / 100).toFixed(2).replace('.', ',') + ' €';
const arcMultTxt = (m) => '×' + (Math.round(m * 100) / 100).toString().replace('.', ',');
const arcMult = () => 1 + ARC_RULES.MULT * Math.min(arc.chain, ARC_RULES.MULT_MAX);
const arcDist = (i, j) => Math.hypot(ARC_PLACES[i][2] - ARC_PLACES[j][2], ARC_PLACES[i][3] - ARC_PLACES[j][3]);
const arcBoard = () => (arc.craft === 'car' ? 'trott' : 'drone');
function arcStore() { try { const o = JSON.parse(store.get(ARC_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } }
function arcBest(craft) { const L = arcStore()[craft] || []; return L.length ? L[0] : null; }
function arcEvent(type, detail) {
  try { window.dispatchEvent(new CustomEvent('tarpin:arcade', { detail: { type, ...detail } })); } catch { /* no events */ }
  try { if ((type === 'start' || type === 'fin') && window.goatcounter && typeof window.goatcounter.count === 'function') window.goatcounter.count({ path: `arcade/livraison/${type}/${arcBoard()}`, title: 'Livraison Tarpin Chaud', event: true }); } catch { /* counter off */ }
}

/* ---- the zone: a ring on the ground, a translucent disc that fills while the craft holds, a column of light, a sign with the place's name */
function arcZoneBuild() {
  if (arc.zone) return arc.zone;
  const g = new THREE.Group(), R = ARC_RULES.R, basic = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, ...o });
  const ring = new THREE.Mesh(new THREE.RingGeometry(R - 0.14, R, 48).rotateX(-Math.PI / 2), basic({ color: ARC_COL.pick, opacity: 0.95 })); ring.position.y = 0.03;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R - 0.14, 48).rotateX(-Math.PI / 2), basic({ color: ARC_COL.pick, opacity: 0.2 })); disc.position.y = 0.02;
  const fill = new THREE.Mesh(new THREE.CircleGeometry(R - 0.14, 48).rotateX(-Math.PI / 2), basic({ color: 0xffffff, opacity: 0.55 })); fill.position.y = 0.035; fill.scale.setScalar(0.001);
  const bg = new THREE.CylinderGeometry(R * 0.3, R * 0.75, 16, 24, 1, true); bg.translate(0, 8, 0);
  const beam = new THREE.Mesh(bg, basic({ color: ARC_COL.pick, opacity: 0.2, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const cv = newCanvas(640, 160), tex = toTex(cv, true, false);
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, fog: false })); sign.scale.set(3.2, 0.8, 1); sign.position.y = 3.4; sign.renderOrder = 20;
  for (const m of [ring, disc, fill, beam, sign]) { m.userData.noAO = true; m.renderOrder = m.renderOrder || 8; g.add(m); }
  g.userData = { ring, disc, fill, beam, sign, cv, tex }; g.visible = false; scene.add(g); arc.zone = g; return g;
}
function arcZoneSet(i, kind) {
  const g = arcZoneBuild(), U = g.userData, p = ARC_PLACES[i], col = ARC_COL[kind], hex = '#' + col.toString(16).padStart(6, '0');
  for (const m of [U.ring, U.disc, U.beam]) m.material.color.setHex(col);
  const x = U.cv.getContext('2d'); x.clearRect(0, 0, 640, 160); x.fillStyle = 'rgba(12,24,34,0.9)'; x.beginPath(); x.roundRect(4, 4, 632, 152, 28); x.fill(); x.lineWidth = 8; x.strokeStyle = hex; x.stroke();
  x.fillStyle = hex; x.font = '700 40px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(kind === 'pick' ? 'RETRAIT' : 'LIVRAISON', 320, 46);
  x.fillStyle = '#f3efe4'; let fs = 62; const name = p[1]; x.font = `800 ${fs}px system-ui, sans-serif`; while (x.measureText(name).width > 590 && fs > 26) { fs -= 4; x.font = `800 ${fs}px system-ui, sans-serif`; } x.fillText(name, 320, 106);
  U.tex.needsUpdate = true; arc.zy = null; arc.zyT = 0; arcZoneY(); g.visible = true; U.fill.scale.setScalar(0.001);
}
/* the ground under the zone: the district's own once it is built there (iaSurf), else the table's hint */
function arcZoneY() {
  const o = arc.order; if (!o || !arc.zone) return; const i = arc.phase === 'drop' ? o.to : o.from, p = ARC_PLACES[i];
  const s = iaSurf(p[2], p[3]), y = s > -1e8 ? s : p[4]; if (s > -1e8) arc.zy = s;
  arc.zone.position.set(p[2], y, p[3]); arc.zoneAt.set(p[2], y + 0.6, p[3]);
}
function arcZoneFree() { if (arc.zone) { const U = arc.zone.userData; disposeTree(arc.zone); scene.remove(arc.zone); U.tex.dispose(); arc.zone = null; } }

/* ---- orders */
function arcPick(from, kind, lo, hi, avoid, near) {
  // the places of that kind in range, not given lately; the pick-ups among the nearest few (short hops keep the chain going)
  const ok = (j) => j !== from && ARC_PLACES[j][5] === kind && arcDist(from, j) >= lo && arcDist(from, j) <= hi;
  let pool = []; for (let j = 0; j < ARC_PLACES.length; j++) if (ok(j) && !avoid.includes(j)) pool.push(j);
  if (!pool.length) for (let j = 0; j < ARC_PLACES.length; j++) if (ok(j)) pool.push(j);
  if (near && pool.length > near) pool = pool.sort((p, q) => arcDist(from, p) - arcDist(from, q)).slice(0, near);
  return pool.length ? pool[(Math.random() * pool.length) | 0] : -1;
}
function arcNextOrder() {
  const R = ARC_RULES, a = arc.anchor, from = arcPick(a, 'r', R.PICK[0] + 0.5, R.PICK[1] - 0.5, arc.recent, R.NEAR);
  const to = from < 0 ? -1 : arcPick(from, 'l', R.DROP[0] + 0.5, R.DROP[1] - 0.5, [a, ...arc.recentL], 0);
  if (from < 0 || to < 0) { arc.order = null; arcEnd(); return; }
  arc.order = { from, to, tPick: 0, plat: livPick(LIV_PLATS[ARC_PLACES[from][6]] || LIV_PLATS.Cuisine) }; arc.phase = 'pick'; arc.hold = 0;
  arc.recent.push(from); if (arc.recent.length > 6) arc.recent.shift(); arc.recentL.push(to); if (arc.recentL.length > 3) arc.recentL.shift();
  arcZoneSet(from, 'pick');
  showBanner(`Commande · ${ARC_PLACES[from][1]}`, `${livCap(arc.order.plat)} → ${ARC_PLACES[to][1]}`, 2.4);
  blip(880, 0.08, 'triangle', 0.15); blip(1175, 0.1, 'triangle', 0.15, 0, 0.09);
}
function arcPicked() {
  const o = arc.order; o.tPick = +arc.t.toFixed(2); arc.phase = 'drop'; arc.hold = 0; arcZoneSet(o.to, 'drop');
  arcPop(`${ARC_PLACES[o.from][1]} ✓`, 'pick'); showBanner(`À livrer · ${ARC_PLACES[o.to][1]}`, `${livCap(o.plat)} à bord · ${Math.round(arcDist(o.from, o.to) * 4 / 10) * 10} m`, 1.8, 'good');
  blip(660, 0.09, 'triangle', 0.16); blip(990, 0.12, 'triangle', 0.16, 0, 0.08);
  if (livPackage) livPackage(true);
}
function arcDelivered() {
  const o = arc.order, row = [o.from, o.to, o.tPick, +Math.max(o.tPick + 0.01, arc.t).toFixed(2), arc.crashes]; arc.list.push(row); arc.crashes = 0; arc.anchor = o.to;
  arc.calc = ARC_CALC(ARC_PLACES, ARC_RULES, arc.craft === 'car', arc.list); arc.chain = arc.calc.chain; const L = arc.calc.legs[arc.calc.legs.length - 1];
  quartierAdd('eur', L[4] / 100); succ('livraison');
  arcPop(`+${L[5]} s`, 'time'); arcPop(`+${arcEur(L[4])}`, 'money'); if (arc.chain >= 2) arcPop(arcMultTxt(arcMult()), 'mult');
  showBanner(`Livré · ${ARC_PLACES[o.to][1]}`, `+ ${arcEur(L[4])}${L[2] ? ` · pourboire ${arcEur(L[4] - L[1])}` : ''} · ${arcMultTxt(L[3])} · +${L[5]} s`, 1.6, 'good');
  [1319, 1760, 2093].forEach((fr, i) => blip(fr, 0.11, 'triangle', 0.15, 0, i * 0.07)); blip(2637, 0.3, 'sine', 0.1, 0, 0.22);
  const z = arc.zoneAt; burst(fxSpark, z, 70, { speed: 3.2, life: 1, size: [0.05, 0.012], c0: [0.6, 2.2, 1.0], c1: [1.6, 1.4, 0.3], drag: 1.4, up: 2.6 });
  if (livPackage) livPackage(false);
  if (arc.chain === 10) succ('arcade-serie-10');
  arcEvent('livraison', { n: arc.list.length, score: arc.calc.score, chain: arc.chain, bonus: L[5] });
  arcNextOrder();
}
/* a crash: the chain is lost (the multiplier back to ×1) and counted for the next delivery */
function arcKnock(hard) {
  if (!arc.on || !hard || arc.over || arc.phase === 'cd' || arc.phase === 'off' || arc.knockCd > 0) return;
  arc.knockCd = 1; arc.crashes++; arc.crashTotal++; const had = arc.chain; arc.chain = 0;
  if (had >= 1) { arcPop('×1', 'lost'); blip(300, 0.3, 'sawtooth', 0.12, -120); toast(`Crash : multiplicateur perdu (${arcMultTxt(1 + ARC_RULES.MULT * Math.min(had, ARC_RULES.MULT_MAX))} → ×1)`); }
}

/* ---- the run: from resetRun (take-off, « Recommencer », the instant restart) */
function arcReset() {
  if (!arc.on) return;
  Object.assign(arc, { phase: 'cd', cd: ARC_RULES.CD, cdShown: -1, t: 0, list: [], crashes: 0, crashTotal: 0, chain: 0, calc: null, order: null, anchor: ARC_RULES.START, recent: [], recentL: [], hold: 0,
    over: false, sent: null, result: null, tickS: -1, sig: '', flight: chronoMode(), knockCd: 0, warned: 0 });
  if (arc.zone) arc.zone.visible = false; $('arc-fin').hidden = true; arcHudShow(true);
}
function arcEnd() {
  if (arc.over) return; arc.over = true; arc.phase = 'over'; if (arc.zone) arc.zone.visible = false; hudArrowCls($('arrow'), 0); $('arrow').hidden = true;
  const calc = arc.calc || ARC_CALC(ARC_PLACES, ARC_RULES, arc.craft === 'car', arc.list), n = arc.list.length, craft = arc.craft, all = arcStore(), L = all[craft] || [];
  const run = { s: calc.score, n, best: calc.best, tips: calc.tips, t: +arc.t.toFixed(2), flight: arc.flight, at: new Date().toISOString().slice(0, 10) };
  const old = L[0] || null, isRec = calc.score > 0 && (!old || calc.score > old.s);
  if (calc.score > 0) { L.push(run); L.sort((a, b) => b.s - a.s); all[craft] = L.slice(0, 10); store.set(ARC_KEY, JSON.stringify(all)); }
  arc.result = { ...run, isRec, old, craft };
  recPush(); rec.on = false; game.state = 'finished'; unlockMouse();
  [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.16, 'triangle', 0.14, 0, i * 0.09)); if (isRec && old) setTimeout(fanfare, 450);
  if (calc.score >= 15000) succ('arcade-150');
  arcFin(); arcHudShow(false);
  arcEvent('fin', { score: calc.score, n, best: calc.best, tips: calc.tips, t: run.t, record: isRec, craft, flight: arc.flight });
  if (calc.score > 0) arcSend(calc);
}
/* the run to the server's board of its craft (POST /api/arcade); without a server it stays on the device */
async function arcSend(calc) {
  const body = { ...commMe(), craft: arcBoard(), flight: arc.flight, scoreCents: calc.score, bestChain: calc.best, elapsed: +arc.t.toFixed(2), deliveries: arc.list.map((r) => r.slice()) };
  arc.sent = 'envoi'; arcFinServer();
  let r; try { r = await commCall('POST', 'arcade', body); } catch { r = { ok: false, reason: 'hors-ligne' }; }
  arc.sent = r; arcFinServer();
  if (r.ok && r.data.pilotId && r.data.pilotId !== viral.sync.pilotId && typeof commAdopt === 'function') commAdopt(r.data.pilotId);
  arcEvent('envoi', { ok: !!r.ok, status: r.ok ? r.data.status : r.reason, rank: r.ok ? r.data.rank : 0 });
}
/* give everything back: the way of playing, the craft, the options, the rivals, the start chosen before */
function arcGiveBack() {
  const P = arc.prev; arc.prev = null; if (!P) return null; ia.n = P.ia; if (P.delivery) setDelivery(true); if (P.combat) setCombat(true);
  if (P.craft !== settings.craft) setCraft(P.craft); setPlay(P.play, true); return P;
}
function arcStop(stay) {
  if (!arc.on) return; arc.on = false; arc.over = false; arc.phase = 'off'; arcZoneFree(); document.body.classList.remove('arc-on');
  arcHudShow(false); $('arc-fin').hidden = true; $('arc-cd').hidden = true; hudArrowCls($('arrow'), 0); if (livPackage) livPackage(false);
  const P = arcGiveBack(); arcEvent('quit', {}); arcUi();
  if (stay) return;
  if (game.state !== 'menu') goHome();
  if (P && world.cityId === 'global') departApply(P.at);
}
function arcFail(why) { arcGiveBack(); toast('Livraison Tarpin Chaud : ' + why, 8000); try { scanStatus('Livraison Tarpin Chaud : ' + why); } catch { /* no status line */ } return false; }
async function arcStart(opt) {
  if (arc.on || arc.busy) return false;
  if (typeof tuto !== 'undefined' && tuto.on) { toast('Livraison Tarpin Chaud : termine ou passe d\'abord le tutoriel.', 6000); return false; }
  if (sec.on || (typeof feug !== 'undefined' && feug.on)) { toast('Livraison Tarpin Chaud : quitte d\'abord la mission en cours.', 6000); return false; }
  const o = typeof opt === 'string' ? { craft: opt } : opt || {}, craft = o.craft === 'car' || o.craft === 'trott' ? 'car' : 'quad';
  arc.busy = true; let saved;
  try {
    if (game.state === 'replay') stopReplay(); if (game.state === 'play' || game.state === 'paused' || game.state === 'finished') goHome();
    if (!(await tutoLourdOk('global'))) return false;                        // a phone (LITE): the whole city asked for first (« Charger quand même »)
    const S = ARC_PLACES[ARC_RULES.START];
    arc.prev = { play: settings.play, delivery: settings.delivery, combat: settings.combat, craft: settings.craft, ia: ia.n, at: depart.at ? { x: depart.at.x, z: depart.at.z } : null };
    if (world.cityId !== 'global' || !world.city || world.monde) {
      saved = store.get('drone-bureau-depart-global'); if (saved === null || saved === undefined) saved = '';
      store.set('drone-bureau-depart-global', JSON.stringify({ x: S[2], z: S[3] })); if (!freeRoam()) setPlay('libre', true);
      for (let n = 0; levelBusy && n < 240; n++) await new Promise((r) => setTimeout(r, 250));
      await setLevel('global');
      store.set('drone-bureau-depart-global', saved); saved = undefined;
    }
    if (world.cityId !== 'global' || !world.city) return arcFail('Marseille global n\'a pas pu s\'ouvrir.');
    for (let n = 0; (depart.busy || levelBusy) && n < 240; n++) await new Promise((r) => setTimeout(r, 250));
    if (settings.delivery) setDelivery(false); if (settings.combat) setCombat(false); setPlay('libre', true); ia.n = 0;
    if (settings.craft !== craft) setCraft(craft);
    const here = () => !!depart.at && Math.hypot(depart.at.x - S[2], depart.at.z - S[3]) < 6 && (!dist.list || dist.list[dist.cur].id === 'global');
    if (!here()) await departApply({ x: S[2], z: S[3] });
    for (let n = 0; depart.busy && n < 240; n++) await new Promise((r) => setTimeout(r, 250));
    if (!here() || game.state !== 'menu') return arcFail('le départ du Vieux-Port n\'a pas pu se charger. Réessaie.');
    arc.on = true; arc.craft = craft; document.body.classList.add('arc-on');
    startGame();                                                           // → resetRun → arcReset: the countdown
    if (game.state !== 'play') { arc.on = false; document.body.classList.remove('arc-on'); return arcFail('le décollage a été refusé. Réessaie.'); }
    arcEvent('start', { craft });
    return true;
  } catch (e) { console.error(e); arc.on = false; document.body.classList.remove('arc-on'); return arcFail('le mode n\'a pas pu démarrer (' + (e && e.message || e) + ').'); }
  finally { if (saved !== undefined) store.set('drone-bureau-depart-global', saved); arc.busy = false; }
}

/* ---- per physics step (tick, 04-game.js; only in play) */
function arcTick(h) {
  if (!arc.on || arc.over) return;
  const d = drone, R = ARC_RULES;
  if (arc.phase === 'cd') {                                                // 3, 2, 1: the craft waits on the quay
    arc.cd -= h; const sp = world.spawn.pos;
    if (Math.hypot(d.pos.x - sp.x, d.pos.z - sp.z) > 0.02 || d.vel.lengthSq() > 1e-4 || !d.landed) placeDrone(sp, world.spawn.yaw, true);
    if (arc.cd <= 0) { arc.phase = 'go'; arc.t = 0; arcNextOrder(); }
    return;
  }
  arc.t += h; arc.knockCd = Math.max(0, arc.knockCd - h);
  if (arcClock() <= 0 || arc.t >= R.TMAX) { arcEnd(); return; }
  const o = arc.order; if (!o) return;
  const p = ARC_PLACES[arc.phase === 'drop' ? o.to : o.from], zy = arc.zy ?? p[4], dx = d.pos.x - p[2], dz = d.pos.z - p[3], up = d.pos.y - zy;
  const inside = d.state === 'fly' && dx * dx + dz * dz < R.R * R.R && up > -0.6 && up < R.HMAX, slow = d.vel.length() < R.VSLOW;
  arc.hold = inside && slow ? arc.hold + h : Math.max(0, arc.hold - 2 * h);
  if (arc.hold >= R.HOLD) { if (arc.phase === 'pick') arcPicked(); else arcDelivered(); }
}

/* ---- per frame (the frame's hud step) */
function arcFrame(dt) {
  if (!arc.on) return;
  if (!world.city || world.cityId !== 'global' || world.monde) { arcStop(true); return; }      // the level changed under the run
  if (game.state === 'menu') { arcStop(); return; }                                         // « Accueil »
  if (arc.over && game.state === 'play') game.state = 'finished';                           // back from the pause sheet on a finished run: the card again
  const F = $('arc-fin'), fin = arc.over && game.state === 'finished'; if (F.hidden === fin) F.hidden = !fin;
  const play = game.state === 'play';
  { const m = chronoMode(); if (play && !arc.over && m !== arc.flight && (m === 'trott' || arc.flight === 'trott' || CHRONO.RANK[m] < CHRONO.RANK[arc.flight])) arc.flight = m; }      // the most assisted mode of the run, as the boards' badge
  // the countdown
  const C = $('arc-cd'), cdOn = arc.phase === 'cd' || (arc.phase !== 'off' && !arc.over && arc.t < 0.7);
  if (C.hidden === cdOn) C.hidden = !cdOn;
  if (cdOn) { const k = arc.phase === 'cd' ? Math.ceil(arc.cd) : 0; if (k !== arc.cdShown) { arc.cdShown = k; C.textContent = k > 0 ? String(k) : 'Zou !'; C.className = k > 0 ? '' : 'go'; void C.offsetWidth; C.classList.add('pop'); if (play) { if (k > 0) blip(440, 0.14, 'square', 0.12); else { blip(880, 0.4, 'square', 0.13); blip(1320, 0.4, 'triangle', 0.08); } } } }
  // the zone breathes and fills; its ground is read once the district under it is built
  if (arc.zone && arc.zone.visible) {
    const U = arc.zone.userData, t = performance.now() * 0.001, k = 1 + 0.06 * Math.sin(t * 4); U.ring.scale.set(k, 1, k); U.beam.material.opacity = 0.16 + 0.06 * Math.sin(t * 2.3);
    U.fill.scale.setScalar(Math.max(0.001, clamp(arc.hold / ARC_RULES.HOLD, 0, 1)));
    const dc = camera.position.distanceTo(arc.zone.position), s = clamp(dc / 30, 0.7, 4); U.sign.scale.set(3.2 * s, 0.8 * s, 1); U.sign.position.y = 2.2 + 1.2 * s;
    if (arc.zy === null && (arc.zyT -= dt) <= 0) { arc.zyT = 0.5; arcZoneY(); }
  }
  // the last ten seconds tick
  if (play && !arc.over && arc.phase !== 'cd') { const c = arcClock(), s = Math.ceil(c); if (c <= 10 && s !== arc.tickS) { arc.tickS = s; blip(s <= 3 ? 1320 : 1000, 0.05, 'square', 0.08); } }
  if ((arc.hudT -= dt) > 0) return; arc.hudT = 0.1; arcHud();
}
/* the flight screen's own lines: the big clock, the money, the multiplier, the order */
function arcHudShow(on) { const H = $('arc-hud'); if (H.hidden === on) H.hidden = !on; }
function arcHud() {
  const H = $('arc-hud'), show = (game.state === 'play' || game.state === 'paused') && !arc.over; arcHudShow(show); if (!show) return;
  const c = arc.phase === 'cd' ? ARC_RULES.T0 : Math.max(0, arcClock()), o = arc.order, score = arc.calc ? arc.calc.score : 0, m = arcMult();
  const step = !o ? 'Prêt ?' : arc.phase === 'pick' ? 'Retrait' : 'Livraison', from = o ? ARC_PLACES[o.from][1] : ARC_PLACES[ARC_RULES.START][1], to = o ? ARC_PLACES[o.to][1] : '';
  const sig = `${Math.ceil(c)}|${score}|${m}|${arc.list.length}|${step}|${from}|${to}|${Math.round(arc.hold * 20)}`; if (sig === arc.sig) return; arc.sig = sig;
  $('arc-clock').textContent = mmss(c); H.classList.toggle('low', c <= 15 && arc.phase !== 'cd'); H.dataset.phase = arc.phase;
  $('arc-score').textContent = arcEur(score); $('arc-mult').textContent = arcMultTxt(m); $('arc-mult').classList.toggle('hot', m > 1);
  $('arc-n').textContent = `${arc.list.length} livraison${arc.list.length > 1 ? 's' : ''}`;
  $('arc-step').textContent = step; $('arc-from').textContent = from; $('arc-to').textContent = to; $('arc-from').classList.toggle('done', arc.phase === 'drop');
  $('arc-hold').style.width = `${Math.round(clamp(arc.hold / ARC_RULES.HOLD, 0, 1) * 100)}%`;
}
function arcOsd() { return `Livraison arcade · <b>${arc.list.length}</b> livrée${arc.list.length > 1 ? 's' : ''}`; }
/* called from updateHud in the place of the delivery's pointer: true when the run has drawn it */
function arcPoint(arrow, d, unit) {
  if (!arc.on || arc.over || !arc.order || !arc.zone || !arc.zone.visible) return false;
  hudArrowCls(arrow, arc.phase === 'drop' ? 1 : 2);
  const m = arc.zoneAt.distanceTo(d.pos) * unit; pointAt(arrow, arc.zoneAt, m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${m.toFixed(0)} m`, 3); return true;
}
/* a word that jumps out of the clock: « +22 s », « +14,20 € », « ×1,75 », « ×1 » on a crash */
function arcPop(text, kind) {
  const box = $('arc-pops'); if (!box) return; const el = document.createElement('span'); el.className = 'arc-pop ' + kind; el.textContent = text;
  el.addEventListener('animationend', () => el.remove(), { once: true }); box.appendChild(el); while (box.childElementCount > 6) box.firstElementChild.remove();
}
/* the result card */
function arcFin() {
  const r = arc.result; if (!r) return; const car = r.craft === 'car', calc = arc.calc || { tips: 0 };
  $('arc-fin-k').textContent = `Livraison Tarpin Chaud · ${car ? 'trottinette' : 'drone · ' + (MODE_LABEL[r.flight] || 'Assisté')}`;
  $('arc-fin-t').textContent = arcEur(r.s);
  $('arc-fin-d').textContent = r.n ? `${r.n} livraison${r.n > 1 ? 's' : ''} · meilleure série ${r.best} · pourboires ${arcEur(calc.tips)} · ${mmss(r.t)} de service${arc.crashTotal ? ` · ${arc.crashTotal} crash${arc.crashTotal > 1 ? 's' : ''}` : ' · sans un crash'}` : 'Aucune livraison : la prochaine sera la bonne.';
  const R = $('arc-fin-r'); R.className = r.isRec ? 'rec' : ''; R.textContent = r.isRec ? (r.old ? `Nouveau record (avant : ${arcEur(r.old.s)})` : 'Premier record sur cet appareil') : r.old ? `Record : ${arcEur(r.old.s)}` : '';
  const L = (arcStore()[r.craft] || []).slice(0, 5); $('arc-fin-top').innerHTML = L.map((x, i) => `<li${x === L.find((y) => y.s === r.s && y.t === r.t) && r.s ? ' class="me"' : ''}><b>${i + 1}</b><span>${arcEur(x.s)}</span><em>${x.n} liv. · série ${x.best}</em></li>`).join('');
  arcFinServer(); $('arc-fin').hidden = false;
}
function arcFinServer() {
  const el = $('arc-fin-s'); if (!el) return; const s = arc.sent, car = arc.result && arc.result.craft === 'car';
  el.textContent = !s ? '' : s === 'envoi' ? 'Envoi au classement…' : s.ok ? (s.data.status === 'suspect' ? 'Score reçu : en attente de vérification' : s.data.rank ? `Classement ${car ? 'trottinette' : 'drone'} : ${s.data.rank}${s.data.rank === 1 ? 'er' : 'e'}` : 'Score envoyé')
    : s.reason === 'refus' ? (s.status === 422 ? 'Score refusé par le contrôle du serveur' : s.message || 'Refusé par le serveur') : 'Classement en ligne indisponible ici : votre record reste sur cet appareil.';
}

/* ---- the menu's cards, the keys of the result card, the bridge */
function arcUi() {
  for (const [k, id] of [['quad', 'arc-go-drone'], ['car', 'arc-go-trott']]) {
    const b = $(id); if (!b) continue; const best = arcBest(k);
    b.lastElementChild.textContent = `Arcade · 3 min : des commandes en chaîne dans le centre, ${k === 'car' ? 'en trottinette' : 'en drone, tous modes'} ; chaque livraison rajoute du temps${best ? ` · record ${arcEur(best.s)}` : ''}`;
  }
}
{ const M = $('missions');
  if (M) {
    M.hidden = false;
    M.insertAdjacentHTML('afterbegin', '<p class="missions-t">Arcade <small>3 minutes · drone ou trottinette</small></p><button type="button" class="mission arc" id="arc-go-drone"><b>Livraison Tarpin Chaud · drone</b><span></span></button><button type="button" class="mission arc" id="arc-go-trott"><b>Livraison Tarpin Chaud · trottinette</b><span></span></button>');
    $('arc-go-drone').addEventListener('click', () => arcStart('quad')); $('arc-go-trott').addEventListener('click', () => arcStart('car'));
  }
  $('arc-fin-again').addEventListener('click', () => { if (!relanceRun('fin', performance.now())) startGame(); });
  $('arc-fin-quit').addEventListener('click', () => arcStop());
  window.addEventListener('keydown', (e) => {                              // the result card: Entrée plays again, Échap goes home
    if (!arc.on || !arc.over || $('arc-fin').hidden || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); $('arc-fin-again').click(); } else if (e.code === 'Escape') { e.preventDefault(); arcStop(); }
  });
  carnetSection({ id: 'arcade', title: 'Livraison arcade', order: 25, count: () => { const b = arcBest('quad'), t = arcBest('car'); return b || t ? arcEur(Math.max(b ? b.s : 0, t ? t.s : 0)) : ''; }, render(el) {
    const all = arcStore(), row = (k, title) => { const L = all[k] || []; return `<h3>${title}</h3>` + (L.length ? `<ol class="carnet-list">${L.slice(0, 5).map((x) => `<li><b>${arcEur(x.s)}</b> · ${x.n} livraison${x.n > 1 ? 's' : ''} · série ${x.best}${k === 'quad' ? ` · ${MODE_LABEL[x.flight] || 'Assisté'}` : ''} · ${x.at || ''}</li>`).join('')}</ol>` : '<p>Pas encore de score : « Livraison Tarpin Chaud » sur l’accueil.</p>'); };
    el.innerHTML = row('quad', 'Drone') + row('car', 'Trottinette');
  } });
  if (window.__tarpin) window.__tarpin.arcade = { start: (craft) => arcStart(craft), stop: () => arcStop(), best: (craft) => arcBest(craft === 'trott' ? 'car' : craft === 'drone' ? 'quad' : craft), board: (craft) => commCall('GET', 'arcade?craft=' + (craft === 'trott' || craft === 'car' ? 'trott' : 'drone')) };
  /* ?arcade=drone|trott: Marseille global opens on the Vieux-Port, then the run starts by itself */
  let q = null; try { q = new URLSearchParams(location.search); } catch { /* no address */ }
  const boot = q && q.get('arcade');
  if (boot) {
    let dep; const S = ARC_PLACES[ARC_RULES.START];
    if (!LITE || TELEPHONE_GRAND) { store.set('drone-bureau-niveau', 'global'); store.set('drone-bureau-niveau-essai', ''); dep = store.get('drone-bureau-depart-global') || ''; store.set('drone-bureau-depart-global', JSON.stringify({ x: S[2], z: S[3] })); }
    try { q.delete('arcade'); const s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch { /* the address stays */ }
    let n = 0; const iv = setInterval(() => {
      const ready = game.state === 'menu' && !levelRestore.busy && !levelBusy && !depart.busy && $('loading').hidden !== false && (LITE || (world.city && world.cityId === 'global' && city.col));
      if (!ready && ++n < 240) return; clearInterval(iv);
      if (dep !== undefined) store.set('drone-bureau-depart-global', dep);
      arcStart(boot === 'trott' || boot === 'trottinette' ? 'car' : 'quad');
    }, 500);
  }
}
queueMicrotask(() => { arcUi(); if (window.__game) Object.assign(window.__game, { arc, ARC_PLACES, ARC_RULES, ARC_CALC, arcStart, arcStop, arcTick, arcFrame, arcKnock, arcEnd, arcClock, arcStore, arcNextOrder, placeDrone, crashDrone }); });
