// A later batch of panoramax9.js, downloaded from a new tab of https://panoramax.ign.fr/api/ (one automatic download a tab): set window.DL9 = ['n', 1] (district letter, batch number) and run.
(async () => { const [tag, n] = window.DL9, r = await (await caches.open('bb9p')).match('/' + tag + '-batch-' + n); if (!r) { window.DL9R = 'no such batch'; return; }
  const b = await r.blob(), a = document.createElementNS('http://www.w3.org/1999/xhtml', 'a'); a.href = URL.createObjectURL(b); a.download = 'panoramax-bb9' + tag + '-' + n + '.bin'; (document.body || document.documentElement).appendChild(a); a.click(); window.DL9R = 'clicked ' + b.size; })().catch((e) => { window.DL9R = 'error ' + String(e).slice(0, 200); });
'started';
