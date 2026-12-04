/* « Mes données » in the pilots' panel: play on another device (a one-time code and its QR), the devices of this pilot, the privacy notice,
   and the player's own export and erasure (RGPD articles 15 and 17). Talks to the server through the engine's client (window.__tarpin.comm).
   The contact address: VITE_CONTACT_EMAIL at build; until the owner sets it, a visible placeholder. */
import { useEffect, useMemo, useState } from 'react';
import { comm, type CommApi } from './commClient';
import type { CommIdentity } from './types/communaute';
import { qrMatrix, qrPath } from './qr';

export const CONTACT_EMAIL = String(import.meta.env.VITE_CONTACT_EMAIL || '');
const contact = CONTACT_EMAIL || '[adresse de contact à renseigner]';

const btn = 'rounded border border-[#2b4558] bg-[#142736] px-3 py-1.5 font-osd text-[11px] uppercase text-[#f3efe4] hover:border-[#ff7a1a] disabled:opacity-50';

function Qr({ text }: { text: string }) {
  const q = useMemo(() => { try { return qrPath(qrMatrix(text)); } catch { return null; } }, [text]);
  if (!q) return null;
  return (
    <svg viewBox={`0 0 ${q.size} ${q.size}`} width={168} height={168} role="img" aria-label="Code QR du lien" shapeRendering="crispEdges" className="rounded bg-white">
      <path d={q.d} fill="#000" />
    </svg>
  );
}

export function TexteConfidentialite() {
  return (
    <div className="space-y-2 text-xs leading-relaxed text-[#9fb2bf]">
      <p><b className="text-[#f3efe4]">Ce que garde le serveur.</b> Un pilote, c’est un identifiant tiré au hasard par votre appareil, le nom de pilote que vous choisissez et l’empreinte d’une clé secrète de l’appareil (une par appareil lié). Pas de compte, pas d’e-mail, pas de cookie publicitaire.</p>
      <p>Avec lui : vos chiffres (km, livraisons, sardines, style, vitesse et combo maxi), votre quartier, vos temps de course avec un échantillon du vol pour le contrôle anti-triche, le « fantôme » de votre meilleur vol sur chaque parcours, vos circuits publiés, vos « j’aime » et vos signalements.</p>
      <p><b className="text-[#f3efe4]">Combien de temps.</b> Tout est effacé après 2 ans sans vol ; les classements du jour après 400 jours, les fantômes du défi du jour après 3 à 30 jours (ceux des parcours restent tant que le vol est votre meilleur), les temps refusés après 30 jours. Les copies de sauvegarde du serveur gardent ces données jusqu’à 14 jours de plus.</p>
      <p><b className="text-[#f3efe4]">Adresses IP.</b> Elles servent à limiter les abus, en mémoire seulement ; pour un signalement de circuit, une empreinte salée de la partie réseau de l’adresse est gardée 90 jours. Les journaux du serveur web en gardent 14 jours.</p>
      <p><b className="text-[#f3efe4]">Fantômes publics.</b> Quand un vol devient votre meilleur temps sur un parcours (ou au défi du jour), sa trajectoire (la position et l’orientation du drone quatre fois par seconde) est gardée et montrée aux autres pilotes, avec votre nom de pilote et votre temps, sous la forme d’un drone « fantôme » qu’ils peuvent poursuivre. Un seul par parcours : le suivant le remplace. Ils partent avec vos données si vous les effacez.</p>
      <p><b className="text-[#f3efe4]">Parcours publiés.</b> Sont publics : le nom du circuit, les noms de ses portes, votre nom de pilote, les temps et le record. En publiant, vous permettez au jeu d’utiliser librement ce circuit, dans le jeu et pour le faire connaître. Un circuit peut être retiré à votre demande (bouton « Retirer » ou e-mail), ou par la modération, qui vous en donne la raison.</p>
      <p><b className="text-[#f3efe4]">Vos droits.</b> Les boutons ci-dessous téléchargent ou effacent tout ce qui concerne ce pilote. Appareil perdu, question, signalement d’un circuit ou d’un nom depuis l’extérieur du jeu : <span className="text-[#f3efe4]">{contact}</span>.</p>
    </div>
  );
}

export default function PiloteDonnees() {
  const [c, setC] = useState<CommApi | null>(null);
  const [open, setOpen] = useState<'' | 'appareil' | 'confid'>('');
  const [code, setCode] = useState<{ code: string; url: string; expiresAt: string } | null>(null);
  const [entree, setEntree] = useState('');
  const [ids, setIds] = useState<CommIdentity[] | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [left, setLeft] = useState(0);

  useEffect(() => { let alive = true; comm(30000).then((x) => { if (alive) setC(x); }); return () => { alive = false; }; }, []);
  useEffect(() => {
    if (!code) return;
    const tick = () => setLeft(Math.max(0, Math.round((Date.parse(code.expiresAt) - Date.now()) / 1000)));
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [code]);

  const online = !!c && c.online();
  const say = (r: { ok: boolean; message?: string; reason?: string }, ok?: string) => setNote(r.ok ? ok || '' : r.reason === 'hors-ligne' ? 'Pas de serveur ici : rien n’est gardé ailleurs que sur cet appareil.' : r.message || 'Refusé');

  const run = async (f: () => Promise<void>) => { setBusy(true); setNote(''); try { await f(); } finally { setBusy(false); } };
  const montrerCode = () => run(async () => {
    const r = await c!.transfertCode();
    if (r.ok) setCode({ code: r.data.code, url: r.data.url, expiresAt: r.data.expiresAt }); else say(r);
  });
  const lier = () => run(async () => {
    const r = await c!.lier(entree);
    say(r, r.ok ? r.data.message : '');
    if (r.ok) { setEntree(''); window.setTimeout(() => location.reload(), 2500); }
  });
  const chargerIds = () => run(async () => { const r = await c!.identites(); if (r.ok) setIds(r.data.identites); else say(r); });
  const retirer = (id: number) => run(async () => { const r = await c!.retirerIdentite(id); say(r, 'Appareil retiré'); if (r.ok) { const l = await c!.identites(); if (l.ok) setIds(l.data.identites); } });
  const exporter = () => run(async () => {
    const r = await c!.exporter();
    if (!r.ok) return say(r);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' }));
    a.download = 'tarpin-haut-mes-donnees.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setNote('Fichier téléchargé');
  });
  const effacer = () => run(async () => {
    const r = await c!.effacer();
    setConfirm(false);
    if (!r.ok) return say(r);
    try { for (const k of Object.keys(localStorage)) if (/^(tarpin-local-|tarpin-daily-)/.test(k)) localStorage.removeItem(k); } catch { /* storage off */ }
    setNote(r.data.deleted ? 'Tout est effacé. Cet appareil repart avec un nouveau pilote.' : 'Le serveur n’avait rien sur ce pilote.');
    window.setTimeout(() => location.reload(), 2500);
  });

  return (
    <div className="border-t border-[#2b4558] bg-[#0c1822] px-5 py-3 text-[#f3efe4]">
      <div className="flex flex-wrap items-center gap-2 font-osd text-[11px] uppercase">
        <span className="mr-1 text-[#9fb2bf]">Mes données</span>
        <button type="button" className={btn} onClick={() => setOpen(open === 'appareil' ? '' : 'appareil')}>Jouer sur un autre appareil</button>
        <button type="button" className={btn} onClick={() => setOpen(open === 'confid' ? '' : 'confid')}>Confidentialité</button>
        <button type="button" className={btn} disabled={!online || busy} onClick={exporter}>Télécharger mes données</button>
        {!confirm ? (
          <button type="button" className={btn} disabled={!online || busy} onClick={() => setConfirm(true)}>Effacer mes données</button>
        ) : (
          <span className="flex items-center gap-2 normal-case">
            <span className="text-[#ffd23a]">Tout effacer du serveur, sans retour ?</span>
            <button type="button" className={`${btn} border-[#ff3b3b]`} disabled={busy} onClick={effacer}>Oui, effacer</button>
            <button type="button" className={btn} onClick={() => setConfirm(false)}>Non</button>
          </span>
        )}
      </div>
      {!online && c !== null && <div className="mt-2 text-xs text-[#9fb2bf]">Pas de serveur de scores ici : vos chiffres restent sur cet appareil.</div>}
      {note && <div className="mt-2 text-xs text-[#86dba8]">{note}</div>}

      {open === 'appareil' && (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 text-xs text-[#9fb2bf]">
            <p>Sur cet appareil : un code à usage unique, valable 15 minutes. Sur l’autre appareil, scannez le QR code ou tapez le code ci-contre.</p>
            {!code || left === 0 ? (
              <button type="button" className={btn} disabled={!online || busy} onClick={montrerCode}>Afficher un code</button>
            ) : (
              <div className="flex items-start gap-3">
                <Qr text={code.url} />
                <div>
                  <div className="font-osd text-2xl tracking-widest text-[#ff7a1a]">{code.code}</div>
                  <div className="mt-1">encore {Math.floor(left / 60)} min {String(left % 60).padStart(2, '0')}</div>
                </div>
              </div>
            )}
          </div>
          <div className="space-y-2 text-xs text-[#9fb2bf]">
            <p>Vous avez un code d’un autre appareil ? Cet appareil volera pour ce pilote ; son pilote actuel le rejoint (chiffres, temps, circuits).</p>
            <div className="flex gap-2">
              <input value={entree} onChange={(e) => setEntree(e.target.value.toUpperCase())} onKeyDown={(e) => e.stopPropagation()} onKeyUp={(e) => e.stopPropagation()}
                placeholder="K7Q-M2X-9P" maxLength={12}
                className="w-36 rounded border border-[#2b4558] bg-[#091118] px-2 py-1.5 font-osd text-sm tracking-widest text-[#f3efe4] focus:border-[#ff7a1a] focus:outline-none" />
              <button type="button" className={btn} disabled={!online || busy || entree.replace(/[\s-]/g, '').length !== 8} onClick={lier}>Lier</button>
            </div>
            <button type="button" className={btn} disabled={!online || busy} onClick={chargerIds}>Appareils de ce pilote</button>
            {ids && (
              <ul className="space-y-1">
                {ids.map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-2">
                    <span>{x.kind === 'device' ? 'Appareil' : x.kind} · depuis le {new Date(x.createdAt).toLocaleDateString('fr-FR')}{x.current ? ' · celui-ci' : ''}</span>
                    {ids.length > 1 && <button type="button" className={btn} disabled={busy} onClick={() => retirer(x.id)}>Retirer</button>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      {open === 'confid' && <div className="mt-3"><TexteConfidentialite /></div>}
    </div>
  );
}
