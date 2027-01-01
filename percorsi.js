/* «Percorsi guidati»: pezzo comune a tutti gli atlanti (Metodo Atlanti, 26/12/2026; dotazione punto 50).
   Da 5 a 8 tappe con un filo («La Catalogna romana»): ogni tappa sposta la mappa, racconta due o tre frasi e apre la scheda se si vuole.
   Dati in dati/percorsi.json, controllati da strumenti/percorsi.py (tutte le lingue, luoghi che esistono, una fonte per tappa):
     { "percorsi": [{ "id": "catalogna-romana", "nome": {"it": "…", …}, "intro": {…}, "ia": true,
                      "tappe": [{ "id": "codice del luogo", "testo": {"it": "…", …}, "fonte": {"nome": "…", "url": "https://…"} }] }] }
   Come si usa: Percorsi.collega({ bottone, tr, lingua: () => 'it', nome: id => nome del luogo, vola: id => sposta la mappa, apri: id => apre la scheda,
     percorsi: promessa o elenco }) → { apri, chiudi, disegna, controllaLink }   link: #percorso=<id>   Prova: prove/prova_percorsi.mjs */
var Percorsi = (function () {
  'use strict';
  /* in francese prima dei due punti va uno spazio (Archeologico, 26/12/2026) */
  function duePunti() { return typeof document !== 'undefined' && /^fr/i.test((document.documentElement || {}).lang || '') ? '\u00a0: ' : ': '; }
  function sicuro(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nella(t, l) { return typeof t === 'string' ? t : t ? t[l] || t.en || t.it || '' : ''; }
  /* solo percorsi interi, con le tappe che l'atlante conosce davvero */
  function buoni(l, esiste) {
    return (Array.isArray(l) ? l : []).filter(function (p) {
      return p && typeof p.id === 'string' && p.nome && Array.isArray(p.tappe) && p.tappe.length > 1 && p.tappe.every(function (t) { return t && t.testo && (!esiste || esiste(t.id)); });
    });
  }
  function dalLink(h) { var m = String(h || '').match(/[#&]percorso=([^&]+)/); if (!m) return null; try { return decodeURIComponent(m[1]); } catch (e) { return null; } }
  function collega(o, w) {
    w = w || window; if (!o.bottone) return null;
    var doc = w.document, tr = o.tr || String, box = null, voce = null, tutti = [], per = null, n = 0; o.bottone.hidden = true;
    function lingua() { return o.lingua ? o.lingua() : 'it'; }
    function fonte(f) { return !f || !f.nome ? '' : '<p class="percorsi-nota">' + sicuro(tr('Fonte')) + duePunti() + (/^https:\/\//.test(f.url || '') ? '<a href="' + sicuro(f.url) + '" target="_blank" rel="noopener">' + sicuro(f.nome) + '</a>' : sicuro(f.nome)) + '</p>'; }
    function b(a, t, c) { return '<button type="button" data-a="' + a + '"' + (c ? ' class="' + c + '"' : '') + '>' + sicuro(tr(t)) + '</button>'; }
    function disegna() {
      if (voce) voce.ferma();
      if (!box || box.hidden) return;
      var h = '<button type="button" class="chiudi" data-a="chiudi" aria-label="' + sicuro(tr('Chiudi')) + '">×</button>', l = lingua();
      if (!per) h += '<h2 id="percorsi-titolo">' + sicuro(tr('Percorsi guidati')) + '</h2><ul class="percorsi-elenco">' + tutti.map(function (p, i) {
        return '<li><button type="button" data-p="' + i + '"><strong>' + sicuro(nella(p.nome, l)) + '</strong><small>' + sicuro(nella(p.intro, l)) + ' ' + sicuro(tr('Tappe: {n}').replace('{n}', p.tappe.length)) + '</small></button></li>'; }).join('') + '</ul>';
      else {
        var t = per.tappe[n], ultima = n === per.tappe.length - 1;
        h += '<p class="percorsi-nota">' + sicuro(nella(per.nome, l)) + ' · ' + sicuro(tr('Tappa {n} di {m}').replace('{n}', n + 1).replace('{m}', per.tappe.length)) + '</p><h2 id="percorsi-titolo">' + sicuro(o.nome(t.id)) + '</h2><p class="da-leggere">' + sicuro(nella(t.testo, l)) + '</p>' + (voce ? voce.bottone() : '') + fonte(t.fonte) +
          (per.ia !== false ? '<p class="percorsi-nota">' + sicuro(tr('Testo scritto con l\'intelligenza artificiale, non ancora riletto da un esperto.')) + '</p>' : '') +
          '<p class="percorsi-comandi">' + (n ? b('indietro', 'Indietro') : b('elenco', 'Tutti i percorsi')) + b('scheda', 'Apri la scheda') + (ultima ? b('elenco', 'Fine', 'avanti') : b('avanti', 'Avanti', 'avanti')) + '</p>';
      }
      box.classList.toggle('in-viaggio', !!per); box.innerHTML = h;
    }
    function link() { try { w.history.replaceState(null, '', per ? '#percorso=' + encodeURIComponent(per.id) : w.location.pathname + w.location.search); } catch (e) {} }
    function mostra() { disegna(); link(); if (per) o.vola(per.tappe[n].id); box.focus(); }
    function crea() {
      if (box) return;
      box = doc.createElement('section'); box.className = 'percorsi'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'percorsi-titolo'); box.tabIndex = -1; doc.body.appendChild(box);
      box.addEventListener('click', function (e) {
        var x = e.target.closest('button'); if (!x) return; var a = x.dataset.a;
        if (x.dataset.p != null) { per = tutti[Number(x.dataset.p)]; n = 0; mostra(); }
        else if (a === 'chiudi') chiudi(); else if (a === 'elenco') { per = null; mostra(); }
        else if (a === 'avanti') { n++; mostra(); } else if (a === 'indietro') { n--; mostra(); }
        else if (a === 'scheda') { var id = per.tappe[n].id; box.hidden = true; if (voce) voce.ferma(); o.bottone.setAttribute('data-ripresa', '1'); o.apri(id); }
      });
      if (typeof w.Voce !== 'undefined') voce = w.Voce.collega({ radice: box, selettore: 'h2, .da-leggere', tr: tr, locale: o.locale || lingua, corto: true });   /* la tappa si può ascoltare camminando (voce.js) */
      box.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); chiudi(); } });
    }
    /* dopo «Apri la scheda» il bottone riporta alla tappa dove si era */
    function apri() { crea(); if (!o.bottone.getAttribute('data-ripresa')) per = null; o.bottone.removeAttribute('data-ripresa'); box.hidden = false; mostra(); }
    function chiudi() { if (!box || box.hidden) return; box.hidden = true; if (voce) voce.ferma(); per = null; link(); o.bottone.focus(); }
    function controllaLink() { var id = dalLink(w.location.hash), p = tutti.filter(function (x) { return x.id === id; })[0]; if (!p) return false; crea(); per = p; n = 0; box.hidden = false; mostra(); return true; }
    var arrivati = Promise.resolve(o.percorsi).then(function (l) { tutti = buoni(l, o.esiste); o.bottone.hidden = !tutti.length; }).catch(function () {});
    o.bottone.addEventListener('click', apri);
    return { apri: apri, chiudi: chiudi, disegna: disegna, controllaLink: function () { return arrivati.then(controllaLink); } };
  }
  var TESTI = ['Percorsi guidati', 'Tappe: {n}', 'Tappa {n} di {m}', 'Tutti i percorsi', 'Indietro', 'Avanti', 'Fine', 'Apri la scheda', 'Fonte', 'Chiudi', 'Testo scritto con l\'intelligenza artificiale, non ancora riletto da un esperto.'];
  return { buoni: buoni, nella: nella, dalLink: dalLink, collega: collega, TESTI: TESTI };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Percorsi;
