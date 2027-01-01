/* Atlante delle Immersioni — senza rete e con poca linea: la copia salvata. Le regole stanno nel pezzo comune rete_o_copia.js
   (Metodo Atlanti, COMPITO-RETE-LENTA.md): pagina con un limite di 3 s e poi la copia; la copia della pagina si scrive solo
   all'installazione, con tutti i suoi file; una pagina nuova passa solo con i suoi file.
   Se cambi un file aumenta NOME (e ?v= in index.html). Niente skipWaiting: una versione nuova non toglie i file a una pagina aperta.
   Parti nostre: i pezzi della mappa (MAPPA) e le schede salvate (SCHEDE) restano fra una versione e l'altra. */
'use strict';
importScripts('rete_o_copia.js');
var NOME = 'atlante-immersioni-v117';
var MAPPA = 'atlante-immersioni-mappa';  /* pezzi della mappa già visti */
var MAPPA_MAX = 3000;
var HOST_MAPPA = ['tiles.maps.eox.at', 'tiles.openfreemap.org'];
var SCHEDE = 'atlante-immersioni-schede';  /* schede aperte o salvate con «Salva per l'uso senza rete»: una sola impronta per file */
var GUSCIO = ['./', './index.html', './stile.css?v=60', './logica.js?v=30', './lingue.js?v=73', './ricerca.js?v=4', './portami.js?v=4', './collegamenti.js?v=7', './affidabilita.js?v=3', './omonimi.js?v=2', './ponte.js?v=6', './posto.js?v=5', './vicino.js?v=3', './viaggio.js?v=2', './suoni.js?v=4', './giochi.js?v=22', './novita.js?v=8', './comunita.js?v=4', './musica.js?v=2', './elisione.js?v=3', './nomi_mappa.js?v=2', './ricordi.js?v=2', './avvertenze.js?v=3', './testo.js?v=3', './per_scuola.js?v=3', './percorsi.js?v=4', './voce.js?v=2', './globo.js?v=2', './versione.js?v=2', './app.js?v=105',
  './lib/maplibre-gl.js', './lib/scritture.js', './lib/maplibre-gl.css', './lib/caratteri/Comfortaa.ttf', './lib/decori/tipo-s.svg', './lib/decori/tipo-l.svg', './lib/decori/tipo-g.svg', './lib/decori/tipo-r.svg', './lib/decori/tipo-c.svg', './lib/decori/onde.svg', './lib/decori/finale.svg', './app.webmanifest', './app.ca.webmanifest', './icone/icona.svg', './icone/icona.svg?v=3', './icone/icona-192.png', './dati/luoghi.json', './dati/novita_mese.json', './dati/versi.json', './dati/soccorsi.json', './dati/ponte.json', './dati/anni.json', './dati/nomi.json', './dati/percorsi.json', './dati/accessi.json'];
/* lib/scritture.js contiene lib/mapbox-gl-rtl-text.js (arabo ed ebraico) e le scritture indiane, birmane e khmer: si carica con setRTLTextPlugin */
var AMBIENTE = { caches: caches, fetch: function (r) { return fetch(r); }, Request: Request, nome: NOME,
  attesa: function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }, errore: function () { return Response.error(); } };
self.addEventListener('install', function (e) { e.waitUntil(ReteOCopia.installa(AMBIENTE, NOME, GUSCIO)); });
/* attivazione: le schede salvate nelle copie vecchie (fino alla v93 stavano lì) traslocano in SCHEDE, poi le copie vecchie si cancellano */
function trasloca(n) {
  return Promise.all([caches.open(n), caches.open(SCHEDE)]).then(function (cc) {
    return cc[0].keys().then(function (k) {
      return Promise.all(k.filter(function (x) { return /\/dati\/schede\//.test(x.url); }).map(function (x) {
        return cc[1].match(x).then(function (gia) { return gia || cc[0].match(x).then(function (v) { return v && cc[1].put(x, v); }); });
      }));
    });
  }).catch(function () {}).then(function () { return caches.delete(n); });
}
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (n) { return n.indexOf('atlante-immersioni-') === 0 && n !== NOME && n !== MAPPA && n !== SCHEDE; }).map(trasloca)); }));
});
/* schede: la copia con la stessa impronta (?v=), subito; se manca, la rete, e la copia prende il posto di quella vecchia dello stesso file */
function scheda(r) {
  return caches.open(SCHEDE).then(function (c) {
    return c.match(r).then(function (gia) {
      if (gia) return gia;
      return caches.match(r).then(function (vecchia) {   // una copia lasciata dalla versione di prima
        if (vecchia) return vecchia;
        return fetch(r).then(function (risp) {
          if (risp.ok) {
            var copia = risp.clone(), via = r.url.split('?')[0];
            c.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x.url.split('?')[0] === via && x.url !== r.url; }).map(function (x) { return c.delete(x); })); })
              .then(function () { return c.put(r, copia); }).catch(function () {});
          }
          return risp;
        });
      });
    });
  });
}
self.addEventListener('fetch', function (e) {
  var r = e.request; if (r.method !== 'GET') return;
  var u = new URL(r.url);
  if (HOST_MAPPA.indexOf(u.hostname) >= 0) {  /* mappa: copia salvata prima, poi la rete (così funziona anche senza rete) */
    e.respondWith(caches.open(MAPPA).then(function (c) {
      return c.match(r).then(function (vecchia) {
        if (vecchia) return vecchia;
        return fetch(r).then(function (risp) {
          if (risp.ok) { c.put(r, risp.clone()); c.keys().then(function (k) { if (k.length > MAPPA_MAX) k.slice(0, k.length - MAPPA_MAX).forEach(function (x) { c.delete(x); }); }); }
          return risp;
        });
      });
    }));
    return;
  }
  if (u.origin !== location.origin) return;
  if (/\/dati\/schede\//.test(u.pathname)) { e.respondWith(scheda(r)); return; }
  e.respondWith(ReteOCopia.rispondi(r, Object.assign({}, AMBIENTE, { waitUntil: function (p) { e.waitUntil(p); } })));
});
