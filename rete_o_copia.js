/* «Rete o copia»: pezzo comune a tutti gli atlanti (Metodo Atlanti, 25/12/2026; nato nelle Immersioni). COMPITO-RETE-LENTA.md.
   Con poca linea l'atlante si apre subito dalla copia salvata, invece di restare bianco ad aspettare la rete.
   Si carica in sw.js con importScripts('rete_o_copia.js') e si usa con:
     ReteOCopia.installa(ambiente, NOME, INDISPENSABILI, ALTRI)   nell'evento install
     ReteOCopia.rispondi(richiesta, ambiente)                     nell'evento fetch
   Regole:
   - la PAGINA: rete con un limite (LIMITE), poi la copia. Una pagina di versione nuova passa solo con tutti i suoi file. La copia della pagina si scrive SOLO all'installazione, insieme a tutti i suoi
     file: mai una pagina nuova in copia senza i file nuovi. Senza nessuna copia (prima visita) si aspetta la rete;
   - file con «?v=»: la copia con lo STESSO indirizzo, subito; se manca si aspetta la rete, mai la copia di un'altra versione;
   - lib/: la copia della versione in uso (NOME si alza a ogni pubblicazione);
   - il resto (dati senza «?v=»): rete con il limite, poi la copia; la rete continua e aggiorna la copia per la volta dopo;
   - scaduto un limite, per MEMORIA ms gli altri aspettano solo LIMITE_BREVE: il limite non vale due volte;
   - rete assente: subito la copia.
   Installazione: tutto o niente. I file da salvare si leggono dalla pagina stessa (index.html), così le versioni coincidono sempre;
   se uno manca la versione nuova non entra e resta in uso quella di prima, intera. Niente skipWaiting(): una versione nuova non prende
   il posto della vecchia mentre la pagina è aperta, perché cancellerebbe i file che la pagina sta ancora chiedendo.
   ambiente = { caches, fetch, Request, nome, attesa(ms) => promessa, errore() => risposta, waitUntil(p), ora() }: si prova con Node. */
var ReteOCopia = (function () {
  'use strict';
  var LIMITE = 3000, LIMITE_BREVE = 300, MEMORIA = 30000, lentaFino = 0;
  function versionato(url) { return /[?&]v=[^&]/.test(new URL(url).search); }
  /* i file di casa che la pagina chiede: <script src>, <link href>, <img src>; niente siti esterni, ancore, dati in linea */
  function fileDellaPagina(html) {
    var r = [], visti = {};
    String(html).replace(/<!--[\s\S]*?-->/g, '').replace(/<(?:script|link|img)\b[^>]*?\s(?:src|href)\s*=\s*(?:"([^"]+)"|'([^']+)')/gi, function (m, a, b) {
      var u = (a || b).replace(/&amp;/g, '&');
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u) || visti[u]) return m;
      if (/^<link/i.test(m) && /rel\s*=\s*["']?(?:canonical|alternate)/i.test(m)) return m;
      visti[u] = 1; r.push(u); return m;
    });
    return r;
  }
  /* sempre dalla rete, non dalla memoria del browser: GitHub Pages lascia tenere la pagina vecchia per 10 minuti */
  function fresco(d, u) { return d.fetch(new d.Request(u, { cache: 'reload' })).then(function (x) { if (!x || !x.ok) throw new Error('manca ' + u); return x; }); }
  function installa(d, nome, indispensabili, altri) {
    return d.caches.open(nome).then(function (c) {
      var metti = function (u) { return fresco(d, u).then(function (x) { return c.put(u, x); }); };
      return fresco(d, 'index.html').then(function (pagina) {
        return pagina.clone().text().then(function (html) {
          var suoi = fileDellaPagina(html), nudo = function (u) { return u.replace(/^\.\//, '').replace(/\?.*$/, ''); }, gia = suoi.map(nudo);
          /* un file che la pagina chiede già con la sua versione non si prende due volte */
          var tutti = suoi.concat((indispensabili || []).filter(function (u, i, a) { return a.indexOf(u) === i && nudo(u) && nudo(u) !== 'index.html' && gia.indexOf(nudo(u)) < 0; }));
          return Promise.all(tutti.map(metti)).then(function () {
            return Promise.all((altri || []).map(function (u) { return metti(u).catch(function () {}); }));
          }).then(function () { return Promise.all([c.put('index.html', pagina.clone()), c.put('./', pagina)]); });   // la pagina per ultima
        });
      });
    }).catch(function (e) { return d.caches.delete(nome).then(function () { throw e; }); });
  }
  function rispondi(r, d) {
    var ora = d.ora || Date.now, navigate = r.mode === 'navigate';
    var aperta = d.caches.open(d.nome);
    /* prima la copia di questa versione; poi, ma mai per la pagina, le altre copie dell'atlante (schede e dati salvati dalle persone) */
    var cerca = function (x) { return aperta.then(function (c) { return c.match(x); }).then(function (y) { return y || (navigate ? undefined : d.caches.match(x)); }); };
    var salva = function (x) {
      if (x && x.ok && x.status !== 206) { var copia = x.clone(), p = aperta.then(function (c) { return c.put(r, copia); }).catch(function () {}); if (d.waitUntil) d.waitUntil(p); }
      return x;
    };
    if (!navigate && (versionato(r.url) || /\/lib\//.test(new URL(r.url).pathname))) {
      return cerca(r).then(function (c) { return c || d.fetch(r).then(salva); }).catch(function () { return d.errore(); });
    }
    var copia = cerca(r).then(function (c) { return c || (navigate ? cerca('index.html') : undefined); }).catch(function () {});
    /* pagina di una versione nuova: passa solo quando sono arrivati i suoi file; se tardano si apre la copia intera di prima */
    var pronta = function (x) {
      if (!x || !x.ok) return x;
      return copia.then(function (c) {
        if (!c) return x;
        return x.clone().text().then(function (html) {
          return Promise.all(fileDellaPagina(html).map(function (u) { return new URL(u, r.url).href; }).filter(versionato).map(function (u) {
            return cerca(u).then(function (gia) {
              return gia || d.fetch(u).then(function (y) { if (!y || !y.ok) throw new Error('manca ' + u); return aperta.then(function (k) { return k.put(u, y); }); });
            });
          }));
        }).then(function () { return x; });
      });
    };
    var rete = navigate ? d.fetch(r).then(pronta) : d.fetch(r).then(salva);
    if (d.waitUntil) d.waitUntil(rete.then(function () {}, function () {}));
    var limite = ora() < lentaFino ? LIMITE_BREVE : LIMITE;
    return new Promise(function (ok) {
      var fatto = false, dai = function (x) { if (!fatto && x) { fatto = true; ok(x); } };
      rete.then(function (x) {   // un errore del server (500, 404 di passaggio) non batte una copia buona
        if (x && x.ok) dai(x); else copia.then(function (c) { dai(c || x || d.errore()); });
      }, function () { copia.then(function (c) { dai(c || d.errore()); }); });
      d.attesa(limite).then(function () { return copia; }).then(function (c) { if (!fatto && c) { lentaFino = ora() + MEMORIA; dai(c); } });
    });
  }
  return { installa: installa, rispondi: rispondi, versionato: versionato, fileDellaPagina: fileDellaPagina, azzera: function () { lentaFino = 0; }, LIMITE: LIMITE };
})();
if (typeof module !== 'undefined') module.exports = ReteOCopia;
