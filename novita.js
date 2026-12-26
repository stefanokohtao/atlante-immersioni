/* Pezzo comune del Metodo Atlanti (punto 41): «Novità del mese» dentro l'app.
   Legge dati/novita_mese.json, scritto dal giro mensile con strumenti/novita_mese.py: per ogni mese quante voci sono entrate,
   quante sono state corrette, quante tolte, quali (per id) e le note scritte a mano nelle lingue dell'atlante (es. un gioco nuovo).
   I nomi non stanno nel file: si prendono dai dati di adesso, nella lingua scelta. Una voce che non c'è più non si mostra.
   Il bottone resta nascosto finché non c'è nessuna novità; ha un pallino finché questo dispositivo non ha visto l'ultimo mese.
   Non modificare questo file nell'atlante: le migliorie vanno nel modello del Metodo e poi in tutti gli atlanti.

   Novita.collega({
     bottone: elemento,                       il bottone «Novità» (nascosto finché il file non ha niente)
     tr, lingua: () => 'it', prefisso: 'vino',
     voci: () => [...], come: { id: v => v.id, nome: v => '…' },
     apri: id => …,                           apre la scheda
     giochi: () => …,                         facoltativo: apre i giochi («Carte nuove da vincere»)
     carte: v => true/false,                  facoltativo: quali voci nuove sono carte dei giochi (es. Archeologico: solo i siti noti)
     file: 'dati/novita_mese.json',           facoltativo
     testi: { 'Nuovi: {n}': 'Cantine nuove: {n}', 'Nuovi': 'Cantine nuove' }   facoltativo: parole del tema al posto di quelle generiche
                                              (vale per ogni testo di TESTI, anche i titoli «Nuovi» e «Corretti» delle liste)
   }) → { apri, chiudi, carica } */
var Novita = (function () {
  'use strict';

  /* le voci del file, pulite: solo mesi validi, dal più recente, al massimo 12 */
  function pulisci(x) {
    if (!Array.isArray(x)) return [];
    return x.filter(function (m) { return m && /^\d{4}-\d{2}$/.test(m.mese || ''); })
      .map(function (m) {
        var lista = function (a) { return Array.isArray(a) ? a.map(String) : []; }, num = function (n) { return Math.max(0, Number(n) || 0); };
        return { mese: m.mese, nuovi: lista(m.nuovi), corretti: lista(m.corretti), quantiNuovi: num(m.quanti_nuovi), quantiCorretti: num(m.quanti_corretti),
          tolti: num(m.tolti), rifatto: !!m.rifatto, note: Array.isArray(m.note) ? m.note.filter(function (n) { return n && typeof n === 'object'; }) : [] };
      })
      .sort(function (a, b) { return a.mese < b.mese ? 1 : a.mese > b.mese ? -1 : 0; }).slice(0, 12);
  }
  function vuoto(m) { return !m.quantiNuovi && !m.quantiCorretti && !m.tolti && !m.note.length; }
  /* c'è un mese che questo dispositivo non ha ancora visto? */
  function daVedere(elenco, visto) { return !!(elenco[0] && elenco[0].mese > (visto || '')); }
  /* solo gli id che esistono ancora nei dati */
  function presenti(ids, dove) { return ids.filter(function (id) { return Object.prototype.hasOwnProperty.call(dove, id); }); }
  /* quante voci contare: quelle della lista che ci sono ancora, più quelle oltre la lista salvata (che non si possono controllare) */
  function conta(quanti, ids, presentiN) { return ids.length ? presentiN + Math.max(0, quanti - ids.length) : quanti; }
  /* numeri come si scrivono nella lingua: 9.515, 9,515, 9 515 (Archeologico) */
  function numero(n, lingua) { try { return Number(n).toLocaleString(lingua || 'it', { useGrouping: 'always' }); } catch (e) { return String(n); } }
  function nota(n, lingua) { return n[lingua] || n.it || ''; }
  function nomeMese(mese, lingua) {
    try { return new Intl.DateTimeFormat(lingua, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(mese + '-15T12:00:00Z')); } catch (e) { return mese; }
  }

  function collega(o) {
    var tr0 = o.tr || function (s) { return s; }, tr = function (s) { return tr0((o.testi || {})[s] || s); };
    var f = function (s, d) { s = tr(s); if (typeof Elisione !== 'undefined') s = Elisione.prima(s, d, lingua()); Object.keys(d || {}).forEach(function (k) { s = s.split('{' + k + '}').join(typeof d[k] === 'number' ? numero(d[k], lingua()) : d[k]); }); return s; };
    var sicuro = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var elenco = [], chiave = o.prefisso + '-novita', fin = document.createElement('section');
    fin.id = 'novita'; fin.className = 'novita'; fin.hidden = true; fin.setAttribute('role', 'dialog'); fin.setAttribute('aria-label', tr('Novità del mese'));
    document.body.appendChild(fin);
    if (o.bottone) o.bottone.hidden = true;
    function lingua() { return o.lingua ? o.lingua() : 'it'; }
    function visto(x) { try { if (x) localStorage.setItem(chiave, x); else return localStorage.getItem(chiave) || ''; } catch (e) { return ''; } }
    function segna() {
      if (!o.bottone) return;
      o.bottone.hidden = !elenco.length;
      var si = daVedere(elenco, visto());
      o.bottone.classList.toggle('con-novita', si);
      o.bottone.setAttribute('aria-label', tr('Novità') + (si ? ' (' + tr('da vedere') + ')' : ''));
    }
    function carica() {
      return fetch(o.file || 'dati/novita_mese.json').then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; })
        .then(function (x) { elenco = pulisci(x).filter(function (m) { return !vuoto(m); }); segna(); return elenco; });
    }
    function nomi(ids, quanti) {
      var c = o.come || {}, id = c.id || function (v) { return v.id; }, dove = {};
      (o.voci() || []).forEach(function (v) { dove[String(id(v))] = v; });
      return presenti(ids, dove).slice(0, quanti || 30).map(function (k) { return { id: k, nome: c.nome ? c.nome(dove[k]) : k }; });
    }
    /* carte nuove: le voci nuove ancora presenti che i giochi usano davvero */
    function carte(m, qn) {
      if (!o.carte) return qn;
      if (m.nuovi.length < m.quantiNuovi) return 0;   // lista tagliata (al massimo 200 id): col filtro il numero vero non si sa, la riga non si mostra (Archeologico)
      var c = o.come || {}, id = c.id || function (v) { return v.id; }, dove = {};
      (o.voci() || []).forEach(function (v) { dove[String(id(v))] = v; });
      return presenti(m.nuovi, dove).filter(function (k) { try { return !!o.carte(dove[k]); } catch (e) { return false; } }).length;
    }
    function bottoni(lista) {
      return '<ul class="novita-voci">' + lista.map(function (x) { return '<li><button type="button" class="testo" data-nv-voce="' + sicuro(x.id) + '">' + sicuro(x.nome) + '</button></li>'; }).join('') + '</ul>';
    }
    function mese(m, primo) {
      var righe = [], qn = conta(m.quantiNuovi, m.nuovi, nomi(m.nuovi, Infinity).length), qc = conta(m.quantiCorretti, m.corretti, nomi(m.corretti, Infinity).length);
      if (qn) righe.push(f('Nuovi: {n}', { n: qn }));   // le voci tolte nel frattempo non contano (Fauna)
      if (qc) righe.push(f('Corretti: {n}', { n: qc }));
      if (m.tolti) righe.push(f('Tolti: {n}', { n: m.tolti }));
      var h = '<h3>' + sicuro(nomeMese(m.mese, lingua())) + '</h3>';
      if (m.note.length) h += '<ul class="novita-note">' + m.note.map(function (n) { return '<li>' + sicuro(nota(n, lingua())) + '</li>'; }).join('') + '</ul>';
      if (righe.length) h += '<p class="novita-numeri">' + sicuro(righe.join(' · ')) + '</p>';
      if (!primo || m.rifatto) return h;
      var nuovi = nomi(m.nuovi), corretti = nomi(m.corretti);
      if (nuovi.length) h += '<h4>' + sicuro(tr('Nuovi')) + '</h4>' + bottoni(nuovi);
      if (corretti.length) h += '<h4>' + sicuro(tr('Corretti')) + '</h4>' + bottoni(corretti);
      var qk = carte(m, qn);
      if (qk && o.giochi) h += '<p>' + sicuro(f('Carte nuove da vincere: {n}', { n: qk })) + ' <button type="button" data-nv="gioca">' + sicuro(tr('Gioca')) + '</button></p>';
      return h;
    }
    function apri() {
      if (!elenco.length) return;
      fin.innerHTML = '<button type="button" class="chiudi" data-nv="chiudi" aria-label="' + sicuro(tr('Chiudi')) + '">×</button>' +
        '<h2>' + sicuro(tr('Novità del mese')) + '</h2>' + elenco.map(function (m, i) { return mese(m, i === 0); }).join('') +
        '<p class="novita-piede">' + sicuro(tr('L\'atlante si aggiorna da solo ogni mese dalle sue fonti.')) + '</p>';
      fin.hidden = false; visto(elenco[0].mese); segna();
      fin.querySelector('[data-nv=chiudi]').focus();
    }
    function chiudi() { fin.hidden = true; if (o.bottone) o.bottone.focus(); }
    /* attributi propri (data-nv) e niente clic che escono dalla finestra: un ascoltatore dell'atlante su data-g o data-voce
       li prenderebbe per suoi (Personaggi, scuola.js) */
    fin.addEventListener('click', function (e) {
      e.stopPropagation();
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.nvVoce) { fin.hidden = true; if (o.apri) o.apri(b.dataset.nvVoce); return; }
      if (b.dataset.nv === 'chiudi') return chiudi();
      if (b.dataset.nv === 'gioca') { fin.hidden = true; if (o.giochi) o.giochi(); }
    });
    fin.addEventListener('keydown', function (e) { if (e.key === 'Escape') chiudi(); });
    if (o.bottone) o.bottone.addEventListener('click', apri);
    carica();
    return { apri: apri, chiudi: chiudi, carica: carica };
  }

  var TESTI = ["Novità", "Novità del mese", "da vedere", "Nuovi", "Corretti", "Nuovi: {n}", "Corretti: {n}", "Tolti: {n}",
    "Carte nuove da vincere: {n}", "Gioca", "Chiudi", "L'atlante si aggiorna da solo ogni mese dalle sue fonti."];
  return { pulisci: pulisci, conta: conta, numero: numero, daVedere: daVedere, presenti: presenti, nota: nota, nomeMese: nomeMese, collega: collega, TESTI: TESTI };
})();
if (typeof module !== 'undefined') module.exports = Novita;
