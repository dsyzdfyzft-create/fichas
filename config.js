// Adresse du relais qui envoie tes scores de QCM vers Notion (Cloudflare Worker).
// Laisse vide pour désactiver. Exemple : "https://fichas-scores.ton-compte.workers.dev"
window.FICHAS_RELAY = "https://fichas.valentinvaissie.workers.dev";

// Hors ligne : enregistre le service worker (sw.js à la racine, quel que soit le dossier de la page).
(function () {
  const racine = new URL('.', document.currentScript.src).href;
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register(racine + 'sw.js').catch(() => { });
    // Récupère les fiches publiées depuis la dernière visite ; tout rafraîchir au plus une fois par jour.
    if (navigator.onLine) navigator.serviceWorker.ready.then(reg => {
      let ultima = 0; try { ultima = +localStorage.getItem('sw-todo') || 0; } catch (e) { }
      const todo = Date.now() - ultima > 864e5;
      if (todo) try { localStorage.setItem('sw-todo', Date.now()); } catch (e) { }
      reg.active && reg.active.postMessage({ tipo: 'precargar', todo });
    }).catch(() => { });
  }

  // File d'attente des scores non envoyés (hors ligne) : renvoyés dès le retour du réseau.
  const K = 'cola-scores';
  const leer = () => { try { return JSON.parse(localStorage.getItem(K)) || []; } catch (e) { return []; } };
  const escribir = l => { try { localStorage.setItem(K, JSON.stringify(l)); } catch (e) { } };
  let enCurso = false;
  async function vaciar() {
    if (enCurso || !window.FICHAS_RELAY || !navigator.onLine) return;
    enCurso = true;
    try {
      for (const item of leer()) {
        try {
          const r = await fetch(window.FICHAS_RELAY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item) });
          if (r.status >= 500) break; // relais en panne : on garde tout pour plus tard (un 4xx ne passera jamais : on le jette)
          escribir(leer().filter(x => x.t !== item.t));
        } catch (e) { break; } // toujours hors ligne
      }
    } finally { enCurso = false; }
  }
  window.FICHAS_COLA = { poner(item) { escribir([...leer(), { ...item, t: Date.now() }]); }, vaciar, pendientes: () => leer().length };
  addEventListener('online', vaciar);
  vaciar();
})();

// Plein écran (comme le Cockpit) : la page couvre tout l'écran, sans barre. Bouton en bas à droite.
// shortcut: changer de page fait sortir du plein écran (règle du navigateur) ; on y revient au premier clic sur la nouvelle page.
(function () {
  const d = document, el = d.documentElement;
  const entrer = el.requestFullscreen ? () => el.requestFullscreen() : el.webkitRequestFullscreen ? () => el.webkitRequestFullscreen() : null;
  if (!entrer) return;
  const actif = () => !!(d.fullscreenElement || d.webkitFullscreenElement);
  const sortir = () => (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  const voulu = v => { try { if (v === undefined) return localStorage.getItem('plein-ecran') === '1'; localStorage.setItem('plein-ecran', v ? '1' : '0'); } catch (e) { } };
  const b = d.createElement('button');
  b.type = 'button';
  b.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:50;font:600 13px/1 system-ui,sans-serif;padding:9px 12px;border-radius:10px;border:1px solid var(--linea,#ddd);background:var(--hoja,#fff);color:var(--tinta,#222);box-shadow:0 2px 10px rgba(0,0,0,.12);cursor:pointer;opacity:.85';
  const maj = () => { b.textContent = actif() ? '⤡ Quitter le plein écran' : '⛶ Plein écran'; b.setAttribute('aria-pressed', actif()); };
  b.onclick = e => { e.stopPropagation(); if (actif()) { voulu(false); sortir(); } else { voulu(true); entrer().catch(() => { }); } };
  d.addEventListener('fullscreenchange', maj); d.addEventListener('webkitfullscreenchange', maj);
  // Revenir en plein écran au premier clic après un changement de page (sauf sur un lien, qui changerait encore de page).
  d.addEventListener('click', e => { if (voulu() && !actif() && !e.target.closest('a')) entrer().catch(() => { }); }, true);
  // Sortie par Échap ou par le bouton vert : on ne relance plus. Sortie due au changement de page : on garde le choix.
  let partant = false; addEventListener('beforeunload', () => { partant = true; }); addEventListener('pagehide', () => { partant = true; });
  const surSortie = () => { if (!actif() && !partant) voulu(false); };
  d.addEventListener('fullscreenchange', surSortie); d.addEventListener('webkitfullscreenchange', surSortie);
  const poser = () => { maj(); d.body.appendChild(b); };
  d.body ? poser() : d.addEventListener('DOMContentLoaded', poser);
})();
