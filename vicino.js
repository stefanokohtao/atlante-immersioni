/* «Vicino a me»: pezzo comune a tutti gli atlanti (Metodo Atlanti, seconda fase, 23/12/2026; dotazione punto 13).
   Riunisce il meglio di Archeologico, Vino e Immersioni:
   - chiede la posizione al telefono solo quando tocchi il bottone; la posizione non lascia mai il telefono;
   - mette un pallino azzurro «Sei qui» e porta la mappa in modo da vedere te e i luoghi più vicini;
   - l'elenco va dal più vicino, con la distanza scritta nella lingua scelta («350 m», «2,4 km»);
   - se non c'è niente nei dintorni lo dice, e mostra comunque i più vicini anche se lontani;
   - messaggi chiari quando la posizione non arriva (permesso negato, troppo tempo, pagina non sicura).
   Come si usa: Vicino.collega({...}) (vedi app.js del modello). Le funzioni pure si provano con prove/prova_vicino.mjs. */
var Vicino = (function () {
  'use strict';
  var R = 6371.0088;   // raggio medio della Terra in km
  function rad(x) { return x * Math.PI / 180; }
  /* distanza in km lungo la superficie della Terra (formula dell'emisenoverso) */
  function km(lat1, lon1, lat2, lon2) {
    var a = Math.pow(Math.sin(rad(lat2 - lat1) / 2), 2) + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.pow(Math.sin(rad(lon2 - lon1) / 2), 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  function valido(lat, lon) {
    lat = Number(lat); lon = Number(lon);
    return lat !== null && isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  }
  /* voci ordinate dalla più vicina al centro: [{ voce, km }]. come: { lat: v => …, lon: v => …, quanti, entroKm } */
  function ordina(voci, centro, come) {
    come = come || {};
    var la = come.lat || function (v) { return v.lat; }, lo = come.lon || function (v) { return v.lon; }, fuori = [];
    (voci || []).forEach(function (v) {
      var a = la(v), b = lo(v);
      if (a == null || b == null || a === '' || b === '' || !valido(a, b)) return;
      var d = km(centro.lat, centro.lon, Number(a), Number(b));
      if (come.entroKm == null || d <= come.entroKm) fuori.push({ voce: v, km: d });
    });
    fuori.sort(function (x, y) { return x.km - y.km; });
    return come.quanti ? fuori.slice(0, come.quanti) : fuori;
  }
  /* «350 m», «2,4 km», «38 km», «1.250 km» nella lingua scelta */
  function scriviKm(d, lingua) {
    var f = function (n, dec) {
      try { return new Intl.NumberFormat(lingua || 'it', { maximumFractionDigits: dec, minimumFractionDigits: dec }).format(n); } catch (e) { return n.toFixed(dec); }
    };
    if (!isFinite(d)) return '';
    if (d < 1) return f(Math.max(10, Math.round(d * 100) * 10), 0) + ' m';
    if (d < 10) return f(Math.round(d * 10) / 10, 1) + ' km';
    return f(Math.round(d), 0) + ' km';
  }
  /* i limiti della mappa che contengono te e i primi luoghi (per fitBounds) */
  function limiti(centro, vicini) {
    var pt = [[centro.lon, centro.lat]].concat((vicini || []).map(function (x) { return [Number(x.lon), Number(x.lat)]; }));
    var o = [Infinity, Infinity], e = [-Infinity, -Infinity];
    pt.forEach(function (p) { o[0] = Math.min(o[0], p[0]); o[1] = Math.min(o[1], p[1]); e[0] = Math.max(e[0], p[0]); e[1] = Math.max(e[1], p[1]); });
    if (e[0] - o[0] > 180) return null;   // a cavallo del cambio di data: meglio volare solo su di te
    return [o, e];
  }
  /* quali luoghi far stare nella mappa insieme a te: sempre il più vicino, poi gli altri dei primi «quanti»
     solo se non sono molto più lontani (al massimo 3 volte il primo, e comunque entro 30 km vanno sempre bene):
     così un luogo dall'altra parte del mondo non fa vedere tutto il globo */
  function inquadra(lista, quanti) {
    if (!lista.length) return [];
    var tetto = Math.max(30, lista[0].km * 3);
    return lista.slice(0, quanti).filter(function (x, i) { return i === 0 || x.km <= tetto; });
  }
  /* il perché, quando la posizione non arriva: 'manca' (apparecchio), 'sicura' (pagina non https), 'negato', 'tempo', 'altro' */
  function motivo(err, ambiente) {
    ambiente = ambiente || {};
    if (!ambiente.geolocalizzazione) return 'manca';
    if (ambiente.sicura === false) return 'sicura';
    if (!err) return 'altro';
    return err.code === 1 ? 'negato' : err.code === 3 ? 'tempo' : 'altro';
  }
  var MESSAGGI = {
    manca: 'Questo apparecchio non sa dire dove si trova.',
    sicura: 'La posizione si può chiedere solo dal sito vero (https), non da questa copia.',
    negato: 'Non ho il permesso di leggere la posizione: puoi darlo nelle impostazioni del browser.',
    tempo: 'La posizione non arriva. Riprova all\'aperto o fra poco.',
    altro: 'Non riesco a sapere dove sei. Riprova fra poco.'
  };

  /* o = {
       bottone: <button>, stato: <p> dove scrivere i messaggi (facoltativo),
       tr: testo => traduzione, lingua: () => 'it',
       mappa: () => mappa MapLibre (o null),
       voci: () => [...], lat: v => …, lon: v => …   (come per ordina),
       mostra: (lista [{voce, km}], centro) => …     l'atlante riordina l'elenco e scrive le distanze
       quanti: 5                                      luoghi da far stare nella mappa insieme a te
       maxZoom: 13                                    zoom massimo; più basso (per esempio 9) se i luoghi sono il centro di una città
     } */
  function collega(o) {
    var tr = o.tr || function (s) { return s; }, segno = null, giro = 0;
    function scrivi(t) { if (o.stato) o.stato.textContent = t ? tr(t) : ''; }
    function sicura() { return typeof window === 'undefined' || window.isSecureContext !== false; }
    function segnaQui(c) {
      var m = o.mappa && o.mappa();
      if (!m || typeof maplibregl === 'undefined') return;
      if (!segno) {
        var el = document.createElement('div');
        el.className = 'sei-qui'; el.title = tr('Sei qui'); el.setAttribute('role', 'img'); el.setAttribute('aria-label', tr('Sei qui'));
        segno = new maplibregl.Marker({ element: el });
      }
      segno.setLngLat([c.lon, c.lat]).addTo(m);
    }
    function usa(c) {
      var lista = ordina(o.voci(), c, { lat: o.lat, lon: o.lon });
      var primi = inquadra(lista, o.quanti || 5).map(function (x) { return { lat: o.lat ? o.lat(x.voce) : x.voce.lat, lon: o.lon ? o.lon(x.voce) : x.voce.lon }; });
      segnaQui(c);
      var m = o.mappa && o.mappa(), lim = limiti(c, primi);
      if (m) {
        if (lim && primi.length) m.fitBounds(lim, { padding: 70, maxZoom: o.maxZoom || 13, duration: 1500 });
        else m.flyTo({ center: [c.lon, c.lat], zoom: Math.min(10, o.maxZoom || 13), duration: 1500 });
      }
      scrivi(!lista.length ? 'Nessun luogo con la posizione nell\'atlante.' :
        lista[0].km > 100 ? 'Niente qui intorno: ecco i più vicini, anche se lontani.' : 'Elenco ordinato dal più vicino a te.');
      o.mostra(lista, c);
    }
    o.bottone.addEventListener('click', function () {
      var io = ++giro, amb = { geolocalizzazione: typeof navigator !== 'undefined' && !!navigator.geolocation, sicura: sicura() };
      if (!amb.geolocalizzazione || !amb.sicura) { scrivi(MESSAGGI[motivo(null, amb)]); return; }
      scrivi('Cerco la tua posizione…');
      o.bottone.setAttribute('aria-busy', 'true');
      navigator.geolocation.getCurrentPosition(function (p) {
        o.bottone.removeAttribute('aria-busy');
        if (io !== giro) return;
        usa({ lat: p.coords.latitude, lon: p.coords.longitude, precisione: p.coords.accuracy });
      }, function (err) {
        o.bottone.removeAttribute('aria-busy');
        if (io === giro) scrivi(MESSAGGI[motivo(err, amb)]);
      }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
    });
    /* togli(): l'atlante la chiama quando torna all'elenco normale (per esempio «Togli i filtri»): via il pallino «Sei qui» e il messaggio */
    function togli() { if (segno) segno.remove(); if (o.stato) o.stato.textContent = ''; giro++; }
    return { usa: usa, togli: togli };
  }
  return { km: km, ordina: ordina, inquadra: inquadra, scriviKm: scriviKm, limiti: limiti, motivo: motivo, MESSAGGI: MESSAGGI, collega: collega };
})();
if (typeof module !== 'undefined') module.exports = Vicino;
