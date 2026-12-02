/* ------------------------------------------------------------------ one's own quarter: the personal half of the « guerre des quartiers »
   The player picks a quarter of Marseille to fly for; kilometres covered, euros of deliveries and sardines caught over the city are counted
   for it, on the device. « Partager » sends the tally with a link to the quarter. The other half, the ranking of the quarters against each
   other, needs somewhere to add everyone's tallies up (a server): the figures kept here are what it would be sent. */
const QUARTIERS = [['panier', 'Le Panier'], ['vieux-port', 'Le Vieux-Port'], ['canebiere', 'Noailles · la Canebière'], ['la-plaine', 'La Plaine'], ['cours-julien', 'Le Cours Julien'], ['reformes', 'Les Réformés'], ['saint-charles', 'Saint-Charles'],
  ['friche', 'La Belle de Mai'], ['longchamp', 'Longchamp · les Cinq-Avenues'], ['major', 'La Joliette · la Major'], ['opera', 'L\'Opéra'], ['prefecture', 'Préfecture'], ['castellane', 'Castellane'], ['bonne-mere', 'Vauban · la Bonne Mère'],
  ['pharo', 'Le Pharo'], ['catalans', 'Les Catalans'], ['vallon-des-auffes', 'Endoume · le vallon des Auffes'], ['prophete', 'Le Roucas Blanc · le Prophète'], ['velodrome', 'Saint-Giniez · le Vélodrome'], ['plages-du-prado', 'Le Prado · les plages'], ['borely', 'Bonneveine · Borély'], ['cite-radieuse', 'Sainte-Anne · la Cité radieuse']];
const quartier = { id: '', km: 0, eur: 0, sard: 0, dirty: 0, shown: '' };
(() => { try { const q = JSON.parse(store.get('drone-bureau-quartier') || 'null'); if (q && QUARTIERS.some((k) => k[0] === q.id)) Object.assign(quartier, { id: q.id, km: +q.km || 0, eur: +q.eur || 0, sard: Math.round(+q.sard || 0) }); } catch { /* nothing kept */ } })();
function quartierSave() { quartier.dirty = 0; store.set('drone-bureau-quartier', JSON.stringify({ id: quartier.id, km: +quartier.km.toFixed(3), eur: +quartier.eur.toFixed(2), sard: quartier.sard })); }
const quartierOn = () => !!quartier.id && !!world.city && !world.monde && !!city.col;
function quartierAdd(what, v) { if (!quartierOn() || !(v > 0)) return; quartier[what] += v; if (what !== 'km') quartierSave(); }
/* per frame of a flight: the distance covered, in real kilometres */
function quartierTick(dt) {
  if (!quartierOn() || drone.state !== 'fly') return; const v = drone.vel.length() * city.col.S; if (v < 0.5) return;
  quartier.km += v * dt / 1000; if ((quartier.dirty += dt) > 5) quartierSave();
}
const quartierLine = () => `${quartier.km.toFixed(1).replace('.', ',')} km · ${eur(quartier.eur)} livrés · ${quartier.sard} sardine${quartier.sard > 1 ? 's' : ''}`;
function quartierUi() {
  const row = $('quartier-row'), ok = !!world.city && !world.monde; row.hidden = !ok; $('quartier-tally').hidden = !ok || !quartier.id; if (!ok) return; if (quartier.dirty) quartierSave();
  const sel = $('quartier-select'); if (!sel.options.length) { const o = (v, t) => { const e = document.createElement('option'); e.value = v; e.textContent = t; return e; }; sel.append(o('', 'Aucun pour l\'instant'), ...QUARTIERS.map((q) => o(q[0], q[1]))); }
  sel.value = quartier.id; if (quartier.id) $('quartier-txt').textContent = `Pour ${QUARTIERS.find((q) => q[0] === quartier.id)[1]} : ${quartierLine()}`;
}
async function quartierShare() {
  const q = QUARTIERS.find((k) => k[0] === quartier.id); if (!q) return;
  const u = new URL(location.href); u.search = ''; u.hash = ''; const url = u.toString() + '?lieu=' + q[0], text = `Je vole pour ${q[1]} à Marseille : ${quartierLine()}. Et ton quartier ?`;
  if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) { try { await navigator.share({ title: MARQUE, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text + ' ' + url); toast('Copié : votre quartier, vos chiffres et le lien'); } catch { scanStatus(text + ' ' + url); }
}
$('quartier-select').addEventListener('change', (e) => { const id = e.target.value; if (id === quartier.id) return; quartier.id = QUARTIERS.some((q) => q[0] === id) ? id : ''; quartier.km = 0; quartier.eur = 0; quartier.sard = 0; quartierSave(); quartierUi(); });      // another quarter starts from nothing
$('quartier-share').addEventListener('click', quartierShare);
