/* «Ponte fra gli atlanti»: pezzo comune a tutti gli atlanti (Metodo Atlanti, dotazione punto 36, 24/12/2026).
   Nella scheda di un luogo, «Nei dintorni, dagli altri atlanti»: per ogni ALTRO atlante della serie, le voci più vicine
   entro un raggio, con nome, distanza e link che apre quella voce nell'altro atlante.
   - I dati: ogni atlante pubblica dati/ponte.json (lo scrive strumenti/ponte.py): {"atlante", "link", "voci": [[id, nome, lat, lon], ...]}.
   - Si scaricano solo all'apertura della prima scheda, una volta per sessione (cache in memoria), con 8 secondi al massimo;
     se la rete manca o un file non c'è, quell'atlante semplicemente non compare: nessun errore.
   - Predisposto per la vendita: possiede(sigla) dice se la persona ha quell'atlante (per ora sempre sì, salvo una lista in
     localStorage 'atlanti-posseduti', che vale per tutti gli atlanti perché stanno sullo stesso sito). Per quelli che non ha:
     solo un assaggio (quante voci e la più vicina, senza link), «Disponibile nell'Atlante …» e l'offerta a pacchetto.
   - Nessun dato personale esce: si scaricano file pubblici, la posizione del luogo resta nel telefono.
   Come si usa, in disegnaScheda: '<div id="ponte" class="ponte"></div>' nell'HTML, poi
     Ponte.collega({ contenitore: $('ponte'), tr: tr, lingua: lingua, atlante: 'vino', raggio: 30, lat: l.lat, lon: l.lon });
   Le funzioni pure si provano con prove/prova_ponte.mjs. Non adattarlo nell'atlante: le migliorie vanno nel modello del Metodo. */
var Ponte = (function () {
  'use strict';
  var ATLANTI = [
    { sigla: 'archeologico', colore: '#ff8f4f', url: 'https://stefanokohtao.github.io/atlante-archeologico/',
      nome: { it: 'Atlante Archeologico', en: 'Archaeological Atlas', es: 'Atlas Arqueológico', fr: 'Atlas archéologique', ca: 'Atles Arqueològic' } },
    { sigla: 'fauna', colore: '#7dff4a', url: 'https://stefanokohtao.github.io/atlante-fauna/',
      nome: { it: 'Atlante della Fauna', en: 'Wildlife Atlas', es: 'Atlas de la Fauna', fr: 'Atlas de la faune', ca: 'Atles de la Fauna' } },
    { sigla: 'vino', colore: '#ff4a80', url: 'https://stefanokohtao.github.io/atlante-del-vino/',
      nome: { it: 'Atlante del Vino', en: 'Wine Atlas', es: 'Atlas del Vino', fr: 'Atlas du vin', ca: 'Atles del Vi' } },
    { sigla: 'personaggi', colore: '#5fa8ff', url: 'https://stefanokohtao.github.io/atlante-personaggi/',
      nome: { it: 'Atlante dei Personaggi Storici', en: 'Atlas of Historical Figures', es: 'Atlas de Personajes Históricos', fr: 'Atlas des personnages historiques', ca: 'Atles dels Personatges Històrics' } },
    { sigla: 'immersioni', colore: '#27d6e8', url: 'https://stefanokohtao.github.io/atlante-immersioni/',
      nome: { it: 'Atlante delle Immersioni', en: 'Diving Atlas', es: 'Atlas del Buceo', fr: 'Atlas de la plongée', ca: 'Atles del Busseig' } },
    { sigla: 'terra-viva', colore: '#b070ff', url: 'https://stefanokohtao.github.io/atlante-terra-viva/',
      nome: { it: 'Atlante della Terra Viva', en: 'Living Earth Atlas', es: 'Atlas de la Tierra Viva', fr: 'Atlas de la Terre vivante', ca: 'Atles de la Terra Viva' } },
    { sigla: 'giochi-del-mondo', colore: '#fff04a', url: 'https://stefanokohtao.github.io/atlante-giochi-del-mondo/',
      nome: { it: 'Atlante dei Giochi del Mondo', en: 'Atlas of the World\'s Games', es: 'Atlas de los Juegos del Mundo', fr: 'Atlas des jeux du monde', ca: 'Atles dels Jocs del Món' } }
  ];
  /* tutte le frasi che passano da tr(): vanno in lingue.js di ogni atlante */
  var TESTI = [
    'Nei dintorni, dagli altri atlanti',
    'Si apre nell\'{atlante}',
    '1 voce entro {km} km',
    '{n} voci entro {km} km',
    'La più vicina: {nome}, a {distanza}',
    'Disponibile nell\'{atlante}',
    'Offerta: 3 atlanti al prezzo di 2'
  ];
  var CHIAVE = 'atlanti-posseduti', ATTESA = 8000, MODELLO = '#luogo={id}';
  var cache = {};   // sigla → Promise dei dati (o di null)

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function valido(lat, lon) {
    lat = Number(lat); lon = Number(lon);
    return isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
  }
  /* distanza in km sul globo (haversine) */
  function distanza(lat1, lon1, lat2, lon2) {
    var r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  /* le voci [id, nome, lat, lon] entro raggio km, dalla più vicina; restituisce { vicini: [{id, nome, km}] (al massimo quanti), totale } */
  function vicini(voci, lat, lon, raggio, quanti) {
    lat = Number(lat); lon = Number(lon); raggio = Number(raggio) > 0 ? Number(raggio) : 30; quanti = quanti > 0 ? quanti : 3;
    if (!valido(lat, lon) || !Array.isArray(voci)) return { vicini: [], totale: 0 };
    var dLat = raggio / 110.5, fuori = [];   // prima una scrematura veloce per latitudine
    for (var i = 0; i < voci.length; i++) {
      var v = voci[i];
      if (!Array.isArray(v) || v.length < 4 || v[0] == null || v[0] === '' || !valido(v[2], v[3]) || Math.abs(v[2] - lat) > dLat) continue;
      var km = distanza(lat, lon, Number(v[2]), Number(v[3]));
      if (km <= raggio) fuori.push({ id: v[0], nome: v[1], km: km });
    }
    fuori.sort(function (a, b) { return a.km - b.km; });
    return { vicini: fuori.slice(0, quanti), totale: fuori.length };
  }
  function trova(sigla) {
    sigla = String(sigla || '').toLowerCase();
    for (var i = 0; i < ATLANTI.length; i++) if (ATLANTI[i].sigla === sigla) return ATLANTI[i];
    return null;
  }
  /* gli altri atlanti della serie: mai il proprio */
  function altri(propria) {
    var p = String(propria || '').toLowerCase();
    return ATLANTI.filter(function (a) { return a.sigla !== p; });
  }
  function nomeAtlante(a, lingua) { return a.nome[lingua] || a.nome.it; }
  /* il nome di una voce: testo, oppure {it, en, ...} (manca la lingua → italiano → inglese → il primo che c'è) */
  function nomeVoce(n, lingua) {
    if (n && typeof n === 'object') {
      if (n[lingua]) return String(n[lingua]);
      if (n.it) return String(n.it);
      if (n.en) return String(n.en);
      for (var k in n) if (Object.prototype.hasOwnProperty.call(n, k) && n[k]) return String(n[k]);
      return '';
    }
    return n == null ? '' : String(n);
  }
  /* indirizzo della voce nell'altro atlante: sempre e solo sull'indirizzo della serie.
     Il modello di link (da ponte.json) deve essere relativo e cominciare con # o ? (o pagina.html# / pagina.html?); se no, quello di serie */
  function linkVoce(atlante, id, modello) {
    var a = typeof atlante === 'string' ? trova(atlante) : (atlante && trova(atlante.sigla));
    if (!a || id == null || id === '') return '';
    var m = typeof modello === 'string' && modello.indexOf('{id}') >= 0 && /^([A-Za-z0-9_-]+\.html)?[#?][^\s:\\]*$/.test(modello) ? modello : MODELLO;
    return a.url + m.split('{id}').join(encodeURIComponent(String(id)));
  }
  /* la persona ha questo atlante? Per ora sì per tutti; se c'è la lista 'atlanti-posseduti' (JSON, es. ["vino","fauna"]) decide lei */
  function possiede(sigla, archivio) {
    var lista = null;
    try {
      archivio = archivio || (typeof localStorage !== 'undefined' ? localStorage : null);
      var s = archivio && archivio.getItem(CHIAVE);
      if (s) { var x = JSON.parse(s); if (Array.isArray(x)) lista = x.map(function (v) { return String(v).toLowerCase(); }); }
    } catch (e) { lista = null; }
    return lista ? lista.indexOf(String(sigla || '').toLowerCase()) >= 0 : true;
  }
  function decimali(km, lingua) {
    if (km < 1) return Math.max(10, Math.round(km * 100) * 10) + ' m';
    var t = km < 10 ? (Math.round(km * 10) / 10).toFixed(1) : String(Math.round(km));
    return (lingua === 'en' ? t : t.replace('.', ',')) + ' km';
  }
  /* l'HTML del blocco. gruppi = [{ atlante: {sigla,...}, link, vicini: [{id,nome,km}], totale }]; o = { tr, lingua, raggio, archivio } */
  function blocco(gruppi, o) {
    o = o || {};
    var tr = o.tr || function (s) { return s; }, lingua = o.lingua || 'it', raggio = Number(o.raggio) > 0 ? Number(o.raggio) : 30;
    var pieni = (gruppi || []).filter(function (g) { return g && g.atlante && trova(g.atlante.sigla) && g.vicini && g.vicini.length; });
    if (!pieni.length) return '';
    var offerta = false;
    var righe = pieni.map(function (g) {
      var a = trova(g.atlante.sigla), na = nomeAtlante(a, lingua);
      var testa = '<h4 class="ponte-atlante">' + esc(na) + '</h4>';
      if (!possiede(a.sigla, o.archivio)) {
        offerta = true;
        var p = g.vicini[0], tot = g.totale || g.vicini.length;
        return '<div class="ponte-gruppo ponte-assaggio" style="--ponte-colore:' + esc(a.colore) + '">' + testa +
          '<p class="nota">' + esc((tot === 1 ? tr('1 voce entro {km} km') : tr('{n} voci entro {km} km')).replace('{n}', tot).replace('{km}', raggio)) + '</p>' +
          /* il nome proprio non passa dal traduttore del browser (translate="no"), il resto della frase sì (Immersioni) */
          '<p class="nota">' + tr('La più vicina: {nome}, a {distanza}').replace('{distanza}', decimali(p.km, lingua)).split('{nome}').map(esc)
            .join('<span translate="no">' + esc(nomeVoce(p.nome, lingua)) + '</span>') + '</p>' +
          '<p class="ponte-disponibile">' + esc(tr('Disponibile nell\'{atlante}').replace('{atlante}', na)) + '</p></div>';
      }
      var titolo = tr('Si apre nell\'{atlante}').replace('{atlante}', na);
      return '<div class="ponte-gruppo" style="--ponte-colore:' + esc(a.colore) + '">' + testa + '<ul class="ponte-voci">' +
        g.vicini.map(function (v) {
          var u = linkVoce(a, v.id, g.link);
          return u ? '<li><a href="' + esc(u) + '" target="_blank" rel="noopener" title="' + esc(titolo) + '"><span translate="no">' + esc(nomeVoce(v.nome, lingua)) + '</span>' +
            '</a> <span class="ponte-km">' + esc(decimali(v.km, lingua)) + '</span></li>' : '';
        }).join('') + '</ul></div>';
    });
    return '<section class="ponte-blocco"><h3>' + esc(tr('Nei dintorni, dagli altri atlanti')) + '</h3>' + righe.join('') +
      (offerta ? '<p class="ponte-offerta">' + esc(tr('Offerta: 3 atlanti al prezzo di 2')) + '</p>' : '') + '</section>';
  }
  /* scarica dati/ponte.json di un atlante (una volta per sessione). Un 404 (atlante che non l'ha ancora pubblicato) si ricorda per la sessione
     e non si richiede a ogni scheda (Vino); rete assente, attesa scaduta o file rotto: la volta dopo si riprova */
  function carica(a, prendi) {
    if (cache[a.sigla]) return cache[a.sigla];
    var assente = false;
    var p = new Promise(function (fatto) {
      var finito = false, ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var t = setTimeout(function () { if (!finito) { finito = true; if (ctl) try { ctl.abort(); } catch (e) {} fatto(null); } }, ATTESA);
      function fine(x) { if (!finito) { finito = true; clearTimeout(t); fatto(x); } }
      try {
        /* no-cache, non force-cache: il browser chiede «è cambiato?» (304 se uguale) e non tiene per sempre un 404 vecchio o il file del mese prima (Archeologico) */
        prendi(a.url + 'dati/ponte.json', ctl ? { cache: 'no-cache', signal: ctl.signal } : { cache: 'no-cache' })
          .then(function (r) { if (r && r.status === 404) assente = true; return r && r.ok ? r.json() : null; })
          .then(function (d) { fine(d && Array.isArray(d.voci) ? d : null); }, function () { fine(null); });
      } catch (e) { fine(null); }
    });
    cache[a.sigla] = p;
    p.then(function (d) { if (!d && !assente) delete cache[a.sigla]; });
    return p;
  }
  /* riempie il contenitore della scheda; restituisce una Promise con l'HTML messo ('' se niente). Non lancia mai errori. */
  function collega(o) {
    o = o || {};
    var c = o.contenitore, segno = {};
    try {
      if (!c) return Promise.resolve('');
      c.innerHTML = '';
      c._ponte = segno;   // se nel frattempo si apre un'altra scheda, questa risposta si butta
      var prendi = o.fetch || (typeof fetch !== 'undefined' ? fetch.bind(typeof window !== 'undefined' ? window : this) : null);
      if (!prendi || !valido(o.lat, o.lon)) return Promise.resolve('');
      var lista = altri(o.atlante), raggio = Number(o.raggio) > 0 ? Number(o.raggio) : 30, quanti = o.quanti > 0 ? o.quanti : 3;
      return Promise.all(lista.map(function (a) { return carica(a, prendi); })).then(function (tutti) {
        var gruppi = [];
        tutti.forEach(function (d, i) {
          if (!d) return;
          var v = vicini(d.voci, o.lat, o.lon, raggio, quanti);
          if (v.totale) gruppi.push({ atlante: lista[i], link: d.link, vicini: v.vicini, totale: v.totale });
        });
        var html = blocco(gruppi, { tr: o.tr, lingua: o.lingua, raggio: raggio, archivio: o.archivio });
        if (c._ponte !== segno) return '';
        c.innerHTML = html;
        return html;
      }).catch(function () { return ''; });
    } catch (e) { return Promise.resolve(''); }
  }
  function _svuota() { cache = {}; }   // solo per le prove
  return { ATLANTI: ATLANTI, TESTI: TESTI, esc: esc, distanza: distanza, vicini: vicini, altri: altri, trova: trova, nomeVoce: nomeVoce,
    linkVoce: linkVoce, possiede: possiede, decimali: decimali, blocco: blocco, collega: collega, _svuota: _svuota };
})();
if (typeof module !== 'undefined') module.exports = Ponte;
