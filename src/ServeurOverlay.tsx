/* Over the home screen and the flight: the server's short messages (avis() of serveur.ts) and, when the page was opened with
   ?transfert=CODE (the QR code of « Jouer sur un autre appareil »), the question « Lier cet appareil au pilote … ? ». */
import { useEffect, useState } from 'react';
import { comm, type CommResult } from './commClient';

export default function ServeurOverlay() {
  const [msg, setMsg] = useState<{ text: string; tone: string; id: number } | null>(null);
  const [lien, setLien] = useState<{ code: string; pilotName: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let n = 0, timer = 0;
    const on = (ev: Event) => {
      const d = (ev as CustomEvent<{ message: string; tone: string }>).detail;
      if (!d?.message) return;
      setMsg({ text: d.message, tone: d.tone, id: ++n });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMsg(null), 6500);
    };
    window.addEventListener('tarpin:avis-serveur', on);
    return () => { window.removeEventListener('tarpin:avis-serveur', on); window.clearTimeout(timer); };
  }, []);

  useEffect(() => {
    const code = new URLSearchParams(location.search).get('transfert');
    if (!code) return;
    const drop = () => { const u = new URL(location.href); u.searchParams.delete('transfert'); history.replaceState(null, '', u.toString()); };
    let alive = true;
    (async () => {
      const c = await comm();
      if (!alive || !c) return;
      const r = (await c.voirCode(code)) as CommResult<{ pilotName: string }>;
      if (!alive) return;
      if (r.ok) setLien({ code, pilotName: r.data.pilotName });
      else { drop(); show(r.reason === 'hors-ligne' ? 'Pas de serveur ici : le lien d’appareil ne marche que sur le site du jeu.' : r.message); }
    })();
    return () => { alive = false; };
  }, []);

  const show = (text: string, tone = 'refus') => window.dispatchEvent(new CustomEvent('tarpin:avis-serveur', { detail: { message: text, tone } }));

  const lier = async () => {
    if (!lien) return;
    setBusy(true);
    const c = await comm();
    const r = c ? ((await c.lier(lien.code)) as CommResult<{ message: string }>) : null;
    setBusy(false);
    setLien(null);
    const u = new URL(location.href); u.searchParams.delete('transfert'); history.replaceState(null, '', u.toString());
    if (r?.ok) { show(r.data.message, 'info'); window.setTimeout(() => location.reload(), 2500); }
    else show(r ? r.message : 'Le jeu n’est pas encore prêt : rouvrez le lien.');
  };

  return (
    <>
      {lien && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4" onKeyDown={(e) => e.stopPropagation()}>
          <div className="w-full max-w-md rounded border border-[#ff7a1a] bg-[#091118] p-5 text-[#f3efe4] shadow-2xl">
            <div className="font-osd text-xs uppercase tracking-[0.14em] text-[#ff7a1a]">Jouer sur un autre appareil</div>
            <div className="mt-2 font-osd text-lg">Lier cet appareil au pilote « {lien.pilotName} » ?</div>
            <p className="mt-2 text-sm text-[#9fb2bf]">
              Cet appareil volera pour ce pilote : mêmes chiffres, mêmes temps, même nom. Si cet appareil avait déjà son propre pilote, ses kilomètres, ses courses et ses circuits le rejoignent.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => { setLien(null); const u = new URL(location.href); u.searchParams.delete('transfert'); history.replaceState(null, '', u.toString()); }}
                className="rounded border border-[#2b4558] px-4 py-2 font-osd text-xs uppercase text-[#9fb2bf] hover:text-[#f3efe4]">Non merci</button>
              <button type="button" disabled={busy} onClick={lier}
                className="rounded bg-[#ff7a1a] px-4 py-2 font-osd text-xs font-bold uppercase text-[#091118] hover:bg-[#ff9447] disabled:opacity-50">{busy ? 'Liaison…' : 'Lier cet appareil'}</button>
            </div>
          </div>
        </div>
      )}
      {msg && (
        <div key={msg.id} role="status"
          className={`pointer-events-none fixed left-1/2 top-4 z-[70] max-w-[90vw] -translate-x-1/2 rounded border px-4 py-2 font-osd text-sm shadow-xl ${
            msg.tone === 'info' ? 'border-[#86dba8] bg-[#0c1822] text-[#86dba8]' : 'border-[#ffd23a] bg-[#0c1822] text-[#ffd23a]'}`}>
          {msg.text}
        </div>
      )}
    </>
  );
}
