/* «I miei ricordi»: pezzo comune a tutti gli atlanti (Metodo Atlanti, 26/12/2026; dotazione punto 44).
   Album, preferiti, note, viaggi e diario stanno solo sul dispositivo: se il telefono li cancella, si perdono. Questo pezzo
   - chiede al browser di non cancellarli (navigator.storage.persist), solo se c'è qualcosa da conservare;
   - «Salva una copia»: un file da tenere dove si vuole (anche sul foglio di condivisione del telefono);
   - «Ripristina da una copia»: UNISCE la copia a ciò che c'è già. Non cancella mai niente; se una cosa è diversa resta quella del dispositivo.
   Non parte nessun dato: il file lo salva la persona, dove vuole.
   Come si usa: Ricordi.collega({ contenitore, prefisso: 'sigla', nome: 'Atlante …', tr, lingua: () => 'it',
     chiavi: ['sigla-album', …]     TUTTE le chiavi di localStorage che contengono cose fatte dalla persona (non lingua, musica, copie di dati).
                                    Gli atlanti vivono sullo stesso indirizzo: qui solo le proprie.
     unisci: { 'chiave': (ora, copia) => nuovo }   facoltativo, dove unire «per nome» non basta (es. numeri che sono somme di segni)
     valida: { 'chiave': valore => true/false } }) facoltativo, controllo in più sulla forma
   Dopo un ripristino la pagina si ricarica: l'atlante aperto ha in memoria i dati di prima e li riscriverebbe sopra.
   ATTENZIONE: una copia è un file che può arrivare da chiunque: ogni valore va comunque scritto nella pagina con esc().
   Le funzioni pure si provano con prove/prova_ricordi.mjs. */
var Ricordi = (function () {
  'use strict';
  var FORMATO = 'atlanti-ricordi', MASSIMO = 5e6;
  function vietata(k) { return k === '__proto__' || k === 'constructor' || k === 'prototype'; }
  function oggetto(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function json(t) { try { return JSON.parse(t); } catch (e) { return undefined; } }
  function vuoto(v) { return v == null || v === '' || v === '{}' || v === '[]' || v === 'null'; }
  /* che cosa rende uguali due voci di un elenco: il loro codice, se c'è; altrimenti tutto il contenuto */
  function codice(x) { return oggetto(x) && (typeof x.id === 'string' || typeof x.id === 'number') ? 'id:' + x.id : 'v:' + JSON.stringify(x); }
  /* unisce senza togliere; conta.diverse = cose presenti in tutti e due ma diverse (resta quella di adesso) */
  function unisci(ora, copia, conta) {
    if (ora === undefined || ora === null) return copia;
    if (copia === undefined || copia === null) return ora;
    if (Array.isArray(ora) && Array.isArray(copia)) {
      var posto = Object.create(null), r = ora.slice(); r.forEach(function (x, i) { posto[codice(x)] = i; });
      copia.forEach(function (x) {
        var c = codice(x);
        if (c in posto) { if (c.indexOf('id:') === 0) r[posto[c]] = unisci(r[posto[c]], x, conta); }
        else { posto[c] = r.length; r.push(x); }
      });
      return r;
    }
    if (oggetto(ora) && oggetto(copia)) {
      var o = {}; Object.keys(ora).forEach(function (k) { if (!vietata(k)) o[k] = ora[k]; });
      Object.keys(copia).forEach(function (k) {
        if (vietata(k)) return;
        o[k] = Object.prototype.hasOwnProperty.call(o, k) ? unisci(o[k], copia[k], conta) : copia[k];
      });
      return o;
    }
    if (JSON.stringify(ora) !== JSON.stringify(copia) && conta) conta.diverse++;
    return ora;
  }
  function leggi(chiavi, d) {
    var r = {}; chiavi.forEach(function (k) { var v = null; try { v = d.getItem(k); } catch (e) {} if (!vuoto(v)) r[k] = v; });
    return r;
  }
  function crea(o, d, quando) {
    return { formato: FORMATO, versione: 1, atlante: o.prefisso, data: (quando || new Date()).toISOString(), ricordi: leggi(o.chiavi, d) };
  }
  /* dal testo di un file ai ricordi buoni, o { errore } */
  function controlla(testo, o) {
    if (typeof testo !== 'string' || testo.length > MASSIMO) return { errore: 'file' };
    var c = json(testo);
    if (!oggetto(c) || c.formato !== FORMATO || !oggetto(c.ricordi)) return { errore: 'file' };
    if (c.versione !== 1) return { errore: 'versione' };
    if (c.atlante !== o.prefisso) return { errore: 'atlante' };
    var buoni = {}, scartati = 0;
    Object.keys(c.ricordi).forEach(function (k) {
      var v = c.ricordi[k], ok = o.chiavi.indexOf(k) >= 0 && typeof v === 'string';
      if (ok && o.valida && o.valida[k]) { try { ok = !!o.valida[k](json(v)); } catch (e) { ok = false; } }
      if (ok) buoni[k] = v; else scartati++;
    });
    return Object.keys(buoni).length ? { ricordi: buoni, scartati: scartati } : { errore: 'vuoto' };
  }
  /* scrive tutto o niente: se la memoria è piena rimette com'era */
  function ripristina(ricordi, o, d) {
    var prima = {}, conta = { diverse: 0 }, nuovi = {};
    try {
      Object.keys(ricordi).forEach(function (k) {
        var v = d.getItem(k); prima[k] = v;
        if (vuoto(v)) { nuovi[k] = ricordi[k]; return; }
        var a = json(v), b = json(ricordi[k]);
        if (a === undefined || b === undefined) { if (v !== ricordi[k]) conta.diverse++; return; }   // testo semplice: resta quello di adesso
        var u = o.unisci && o.unisci[k] ? o.unisci[k](a, b) : unisci(a, b, conta);
        nuovi[k] = JSON.stringify(u);
      });
      Object.keys(nuovi).forEach(function (k) { d.setItem(k, nuovi[k]); });
      return { fatto: true, diverse: conta.diverse };
    } catch (e) {
      Object.keys(nuovi).forEach(function (k) { try { if (prima[k] == null) d.removeItem(k); else d.setItem(k, prima[k]); } catch (e2) {} });
      return { fatto: false, diverse: 0 };
    }
  }
  function nomeFile(prefisso, quando) { return prefisso + '-ricordi-' + (quando || new Date()).toISOString().slice(0, 10) + '.json'; }
  /* chiede al browser di non cancellare: in silenzio dove non fa domande (Firefox ne fa una: solo dopo un tocco) */
  function conserva(w, conTocco) {
    var s = w.navigator && w.navigator.storage;
    if (!s || !s.persist || (!conTocco && /firefox/i.test(w.navigator.userAgent || ''))) return Promise.resolve(false);
    return Promise.resolve().then(function () { return s.persisted ? s.persisted() : false; }).then(function (gia) { return gia || s.persist(); }).catch(function () { return false; });
  }
  function collega(o, w) {
    w = w || window;
    var box = o.contenitore, doc = w.document, tr = o.tr || function (s) { return s; }, kCopia = o.prefisso + '-ultima-copia', d;
    if (!box) return null;
    try { d = w.localStorage; d.getItem(kCopia); } catch (e) { box.hidden = true; return null; }
    function el(t, testo, classe) { var x = doc.createElement(t); if (testo) x.textContent = testo; if (classe) x.className = classe; return x; }
    var titolo = el('h3'), testo = el('p', '', 'nota'), quando = el('p', '', 'nota'), riga = el('p', '', 'ricordi-bottoni'), stato = el('p', '', 'nota ricordi-stato');
    var salva = el('button'), carica = el('button'), file = el('input');
    salva.type = carica.type = 'button'; file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true;
    stato.setAttribute('role', 'status');
    riga.appendChild(salva); riga.appendChild(carica); riga.appendChild(file);
    box.textContent = ''; [titolo, testo, riga, quando, stato].forEach(function (x) { box.appendChild(x); });
    function ci() { return Object.keys(leggi(o.chiavi, d)).length > 0; }
    function disegna() {
      titolo.textContent = tr('I miei ricordi');
      testo.textContent = tr('Preferiti, note, viaggi e album stanno solo su questo dispositivo, che può anche cancellarli. Salva ogni tanto una copia.');
      salva.textContent = tr('Salva una copia'); carica.textContent = tr('Ripristina da una copia');
      file.setAttribute('aria-label', tr('Ripristina da una copia'));
      var u = null, l = o.lingua ? o.lingua() : undefined; try { u = d.getItem(kCopia); } catch (e) {}
      var g = u && !isNaN(new Date(u)) ? new Date(u) : null, scritta = '';
      if (g) { try { scritta = g.toLocaleDateString(l, { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { scritta = u.slice(0, 10); } }
      quando.textContent = g ? tr('Ultima copia: {data}.').replace('{data}', scritta) : ci() ? tr('Non hai ancora salvato una copia.') : '';
    }
    function di(t) { stato.textContent = t; }
    function scarica(blob, nome) {
      var a = doc.createElement('a'), u = w.URL.createObjectURL(blob); a.href = u; a.download = nome;
      doc.body.appendChild(a); a.click(); a.remove(); w.setTimeout(function () { w.URL.revokeObjectURL(u); }, 60000);
    }
    function salvaCopia() {
      conserva(w, true);
      if (!ci()) { di(tr('Non c\'è ancora niente da salvare.')); return Promise.resolve(false); }
      var nome = nomeFile(o.prefisso), blob = new w.Blob([JSON.stringify(crea(o, d), null, 1)], { type: 'application/json' }), f = null;
      function fatto() { try { d.setItem(kCopia, new Date().toISOString()); } catch (e) {} disegna(); di(tr('Copia pronta: tieni il file in un posto sicuro.')); return true; }
      try { f = new w.File([blob], nome, { type: 'application/json' }); } catch (e) {}
      var tocco = w.matchMedia && w.matchMedia('(pointer: coarse)').matches;   // sul telefono il foglio di condivisione, sul computer il file
      if (f && tocco && w.navigator.canShare && w.navigator.canShare({ files: [f] })) {
        return w.navigator.share({ files: [f] }).then(fatto, function (e) {
          if (e && e.name === 'AbortError') { di(tr('Copia non salvata.')); return false; }
          scarica(blob, nome); return fatto();
        });
      }
      scarica(blob, nome); return Promise.resolve(fatto());
    }
    var ERRORI = { file: 'Questo file non è una copia dei ricordi.', versione: 'Questa copia viene da una versione più nuova: aggiorna l\'atlante e riprova.',
      atlante: 'Questa copia è di un altro atlante: aprila lì.', vuoto: 'In questa copia non c\'è niente da ripristinare.' };
    function ripristinaDa(f) {
      if (!f) return Promise.resolve(false);
      if (f.size > MASSIMO) { di(tr(ERRORI.file)); return Promise.resolve(false); }
      return f.text().then(function (t) {
        var c = controlla(t, o); if (c.errore) { di(tr(ERRORI[c.errore])); return false; }
        var r = ripristina(c.ricordi, o, d);
        if (!r.fatto) { di(tr('La memoria del dispositivo è piena: non ho cambiato niente.')); return false; }
        di(tr('Ricordi ripristinati.') + (r.diverse ? ' ' + tr('Dove erano diversi ho tenuto quelli di questo dispositivo: {n}.').replace('{n}', r.diverse) : ''));
        salva.disabled = carica.disabled = true;
        w.setTimeout(function () { w.location.reload(); }, r.diverse ? 4000 : 1500);
        return true;
      }).catch(function () { di(tr(ERRORI.file)); return false; });
    }
    salva.addEventListener('click', salvaCopia);
    carica.addEventListener('click', function () { file.value = ''; file.click(); });
    file.addEventListener('change', function () { ripristinaDa(file.files && file.files[0]); });
    disegna(); if (ci()) conserva(w, false);
    return { disegna: disegna, salva: salvaCopia, ripristina: ripristinaDa };   // disegna(): dopo un cambio di lingua
  }
  var TESTI = ['I miei ricordi', 'Preferiti, note, viaggi e album stanno solo su questo dispositivo, che può anche cancellarli. Salva ogni tanto una copia.',
    'Salva una copia', 'Ripristina da una copia', 'Ultima copia: {data}.', 'Non hai ancora salvato una copia.', 'Non c\'è ancora niente da salvare.',
    'Copia pronta: tieni il file in un posto sicuro.', 'Copia non salvata.', 'Questo file non è una copia dei ricordi.',
    'Questa copia viene da una versione più nuova: aggiorna l\'atlante e riprova.', 'Questa copia è di un altro atlante: aprila lì.',
    'In questa copia non c\'è niente da ripristinare.', 'La memoria del dispositivo è piena: non ho cambiato niente.', 'Ricordi ripristinati.',
    'Dove erano diversi ho tenuto quelli di questo dispositivo: {n}.'];
  return { unisci: unisci, crea: crea, controlla: controlla, ripristina: ripristina, nomeFile: nomeFile, conserva: conserva, collega: collega, TESTI: TESTI };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Ricordi;
