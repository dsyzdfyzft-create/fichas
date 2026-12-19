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
