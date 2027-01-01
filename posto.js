/* «Tutto su questo posto»: pezzo comune a tutti gli atlanti (Metodo Atlanti, 24/12/2026; dotazione punto 37).
   Nella scheda di un luogo una sezione richiudibile (<details>) che raccoglie ciò che il web libero sa di quel posto.
   Si riempie SOLO quando la persona la apre: aprire la scheda non fa nessuna richiesta in rete.
   L'atlante sceglie le parti secondo il suo tema (opzione parti):
   - guida:   riassunto e link della guida di Wikivoyage (lingua scelta, se no inglese; dal Qid di Wikidata o dai dintorni);
   - meteo:   previsioni dei prossimi 5 giorni da Open-Meteo;
   - sito:    sito ufficiale e accessibilità in sedia a rotelle (dai dati dell'atlante o da Wikidata P856 / P2846);
   - natura:  le 5 specie più osservate entro 10 km da iNaturalist (nome comune nella lingua, link alla specie, niente foto);
   - strada:  link alle foto libere a livello strada (Mapillary, Panoramax);
   - musei:   link di ricerca a Europeana (la loro API vuole una chiave: non si usa);
   - webcam:  link alla mappa pubblica delle webcam di Windy (niente incorporamenti).
   ATTENZIONE LICENZA: Open-Meteo è gratuito SOLO per uso non commerciale (e chiede di citarlo, CC BY 4.0).
   Prima di vendere un atlante la parte «meteo» va tolta o va preso il piano commerciale di Open-Meteo.
   Niente «stagione migliore»: l'API climatica di Open-Meteo dà valori giornalieri di 30 anni (circa 250 KB a ogni apertura) ed è
   anch'essa non commerciale; se servirà, le medie dei 12 mesi si calcolano una volta in costruisci.py, non nel browser.
   Riservatezza: alle API vanno solo le coordinate DEL LUOGO arrotondate a 2 decimali (circa 1 km), mai la posizione della persona;
   niente cookie (credentials: 'omit') e niente indirizzo di provenienza (referrerPolicy: 'no-referrer').
   Ogni richiesta: 8 secondi al massimo, se fallisce la parte sparisce in silenzio; risposte tenute in memoria per tutta la visita.
   Come si usa (app.js, dentro disegnaScheda):
     html += Posto.blocco({ lat, lon, nome, qid, sito, sedia }, { tr: tr, lingua: lingua, parti: [...] });
     ... dopo aver messo l'html nella pagina: Posto.collega(contenitore, { lat, lon, nome, qid, sito, sedia }, { tr, lingua, parti });
   Le funzioni pure si provano con prove/prova_posto.mjs (risposte vere salvate una volta, niente rete). */
var Posto = (function () {
  'use strict';
  /* tutte le frasi che passano da tr(): servono a prove/prova_lingue.py e vanno in lingue.js */
  var TESTI = ["Tutto su questo posto", "Sto cercando…", "Per questo posto non ho trovato altro.",
    "Guida di viaggio", "in inglese", "Leggi la guida su Wikivoyage",
    "Meteo dei prossimi giorni", "Oggi", "Previsioni di Open-Meteo", "Probabilità di pioggia",
    "Sereno", "Poco nuvoloso", "Nuvoloso", "Nebbia", "Pioviggine", "Pioggia", "Neve", "Rovesci", "Temporale",
    "Sito ufficiale", "Accessibile in sedia a rotelle", "Accessibile in sedia a rotelle con aiuto", "Non accessibile in sedia a rotelle", "secondo Wikidata",
    "Specie osservate nei dintorni", "Tutte le osservazioni su iNaturalist",
    "Foto a livello strada", "Oggetti dei musei", "Cerca «{nome}» su Europeana", "Webcam dal vivo nei dintorni", "Mappa delle webcam su Windy"];
  var TUTTE = ['guida', 'meteo', 'sito', 'natura', 'strada', 'musei', 'webcam'];
  var WIKIVOYAGE = ['it', 'en', 'es', 'fr', 'de', 'nl', 'pt', 'pl', 'ru', 'sv', 'zh', 'ja', 'he', 'fa', 'uk', 'vi', 'fi', 'el', 'tr', 'ro', 'eo', 'hi', 'bn'];   // il catalano non c'è
  var EUROPEANA = ['it', 'en', 'es', 'fr', 'de', 'nl', 'pt', 'pl', 'sv', 'fi', 'el', 'ro', 'cs', 'da', 'et', 'hu', 'lt', 'lv', 'sk', 'sl', 'bg', 'hr', 'ga', 'mt', 'eu'];
  var ATTESA = 8000, RAGGIO_KM = 10;

  function sicuro(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function valido(p) {
    var lat = Number(p && p.lat), lon = Number(p && p.lon);
    return p != null && p.lat !== '' && p.lon !== '' && p.lat != null && p.lon != null && isFinite(lat) && isFinite(lon) &&
      Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
  }
  /* 2 decimali = circa 1 km: alle API non va il punto preciso */
  function arrotonda(n) { var x = Number(n).toFixed(2); return x === '-0.00' ? '0.00' : x; }
  /* per i link che la persona apre da sé (foto a livello strada, webcam): 4 decimali = circa 10 m, se no la foto è di un'altra via */
  function fine(n) { return Number(n).toFixed(4); }
  function qidBuono(q) { return /^Q[1-9]\d*$/.test(String(q || '')); }
  /* solo indirizzi http(s) interi, senza spazi né caratteri che rompono la pagina */
  function urlBuono(u) {
    u = String(u == null ? '' : u).trim();
    if (!/^https?:\/\/[^\s"'<>`\\]+$/i.test(u)) return '';
    try { if (typeof URL !== 'undefined') { var x = new URL(u); if (!/^https?:$/.test(x.protocol) || !x.hostname || x.hostname.indexOf('.') < 0) return ''; } } catch (e) { return ''; }
    return u;
  }
  function dominio(u) { var m = /^https?:\/\/(?:www\.)?([^\/:?#]+)/i.exec(u); return m ? m[1].toLowerCase() : u; }
  function link(u, testo) {
    u = urlBuono(u);
    return u ? '<a href="' + sicuro(u) + '" target="_blank" rel="noopener noreferrer">' + sicuro(testo) + '</a>' : sicuro(testo);
  }
  function corto(t, n) {
    t = String(t || '').replace(/\s+/g, ' ').trim(); n = n || 320;
    if (t.length <= n) return t;
    var c = t.slice(0, n), s = c.lastIndexOf(' ');
    return (s > n * 0.6 ? c.slice(0, s) : c).replace(/[\s,;:.–-]+$/, '') + '…';
  }
  function lin(o) { return String((o && o.lingua) || 'it').slice(0, 2).toLowerCase(); }
  function linguaGuida(l) { return WIKIVOYAGE.indexOf(l) >= 0 ? l : 'en'; }
  function titoloUrl(t) { return encodeURIComponent(String(t).replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%3A/g, ':'); }

  /* ---------- indirizzi dei servizi (funzioni pure) ---------- */
  var url = {
    guidaVicino: function (l, lat, lon) {
      return 'https://' + l + '.wikivoyage.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=' + arrotonda(lat) + '%7C' + arrotonda(lon) +
        '&ggsradius=10000&ggslimit=5&prop=extracts%7Cinfo%7Ccoordinates&colimit=max&inprop=url&exintro=1&explaintext=1&exlimit=5';
    },
    guidaTitolo: function (l, titolo) {
      return 'https://' + l + '.wikivoyage.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=extracts%7Cinfo&inprop=url&exintro=1&explaintext=1&titles=' + encodeURIComponent(titolo);
    },
    collegamenti: function (qid, l) {
      var siti = [linguaGuida(l) + 'wikivoyage']; if (siti[0] !== 'enwikivoyage') siti.push('enwikivoyage');
      return 'https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=sitelinks&ids=' + qid + '&sitefilter=' + siti.join('%7C');
    },
    proprieta: function (qid, prop) { return 'https://www.wikidata.org/w/api.php?action=wbgetclaims&format=json&origin=*&entity=' + qid + '&property=' + prop; },
    meteo: function (lat, lon) {
      return 'https://api.open-meteo.com/v1/forecast?latitude=' + arrotonda(lat) + '&longitude=' + arrotonda(lon) +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5';
    },
    natura: function (lat, lon, l, taxa) {
      return 'https://api.inaturalist.org/v1/observations/species_counts?lat=' + arrotonda(lat) + '&lng=' + arrotonda(lon) + '&radius=' + RAGGIO_KM +
        '&per_page=5&quality_grade=research&locale=' + encodeURIComponent(l) + (taxa ? '&iconic_taxa=' + encodeURIComponent(taxa) : '');
    },
    /* link che la persona apre da sé */
    mapillary: function (lat, lon) { return 'https://www.mapillary.com/app/?lat=' + fine(lat) + '&lng=' + fine(lon) + '&z=17'; },
    panoramax: function (lat, lon) { return 'https://api.panoramax.xyz/#focus=map&map=17/' + fine(lat) + '/' + fine(lon); },
    europeana: function (nome, l) { return 'https://www.europeana.eu/' + (EUROPEANA.indexOf(l) >= 0 ? l + '/' : '') + 'search?query=' + encodeURIComponent(nome); },
    /* strato «webcam» (p:cams) della mappa di Windy; visto il 24/12/2026: chi rifiuta le statistiche anonime viene invitato ad accedere */
    webcam: function (lat, lon) { return 'https://www.windy.com/?' + Number(lat).toFixed(3) + ',' + Number(lon).toFixed(3) + ',11,p:cams'; },
    inaturalist: function (lat, lon) { return 'https://www.inaturalist.org/observations?lat=' + arrotonda(lat) + '&lng=' + arrotonda(lon) + '&radius=' + RAGGIO_KM + '&view=species'; },
    specie: function (id) { return 'https://www.inaturalist.org/taxa/' + id; },
    wikidata: function (qid) { return 'https://www.wikidata.org/wiki/' + qid; }
  };

  /* ---------- lettura e pulizia delle risposte (funzioni pure) ---------- */
  var leggi = {
    /* risposta di Wikivoyage (per titolo o dai dintorni): la pagina più vicina al punto, con testo corto e link rifatto da noi.
       L'«index» di geosearch NON è in ordine di distanza (Pompei: Scafati prima di Pompei): si misura con le coordinate delle pagine */
    guida: function (j, l, lat, lon, nome) {
      var pagine = j && j.query && j.query.pages; if (!pagine || typeof pagine !== 'object') return null;
      var el = Object.keys(pagine).map(function (k) { return pagine[k]; }).filter(function (x) {
        return x && typeof x.title === 'string' && x.title && x.missing === undefined && x.invalid === undefined && (x.ns === 0 || x.ns === undefined);
      });
      if (!el.length) return null;
      var dist = function (x) {
        var c = Array.isArray(x.coordinates) && x.coordinates[0];
        if (!c || !isFinite(Number(c.lat)) || !isFinite(Number(c.lon)) || lat == null) return Infinity;
        var dy = Number(c.lat) - Number(lat), dx = (Number(c.lon) - Number(lon)) * Math.cos(Number(lat) * Math.PI / 180);
        return dx * dx + dy * dy;
      };
      /* la pagina che si chiama come il posto vince sulla più vicina (Firenze: «Firenze», non «Visita al Corridoio vasariano»; Personaggi) */
      var piano = function (t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); };
      var cercato = piano(nome), altro = function (x) { return cercato && piano(x.title) === cercato ? 0 : 1; };
      el.sort(function (a, b) { return (altro(a) - altro(b)) || (dist(a) - dist(b)) || ((Number(a.index) || 0) - (Number(b.index) || 0)); });
      var p = el[0];
      return { titolo: p.title, testo: corto(p.extract || ''), url: 'https://' + l + '.wikivoyage.org/wiki/' + titoloUrl(p.title), lingua: l };
    },
    /* da wbgetentities: il titolo della guida di Wikivoyage in quella lingua ('' se non c'è) */
    collegamento: function (j, qid, l) {
      var s = j && j.entities && j.entities[qid] && j.entities[qid].sitelinks, x = s && s[l + 'wikivoyage'];
      return x && typeof x.title === 'string' ? x.title : '';
    },
    /* valori di una proprietà da wbgetclaims: prima quelli «preferiti», mai quelli «deprecati» */
    valori: function (j, prop) {
      var c = j && j.claims && j.claims[prop]; if (!Array.isArray(c)) return [];
      var peso = { preferred: 0, normal: 1 };
      return c.filter(function (x) { return x && x.rank !== 'deprecated' && x.mainsnak && x.mainsnak.snaktype === 'value' && x.mainsnak.datavalue; })
        .sort(function (a, b) { return (peso[a.rank] == null ? 1 : peso[a.rank]) - (peso[b.rank] == null ? 1 : peso[b.rank]); })
        .map(function (x) { var v = x.mainsnak.datavalue.value; return v && typeof v === 'object' ? v.id : v; });
    },
    sito: function (j) { var v = leggi.valori(j, 'P856'); for (var i = 0; i < v.length; i++) { var u = urlBuono(v[i]); if (u) return u; } return ''; },
    /* P2846 di Wikidata: accessibile / con aiuto / no */
    sedia: function (j) {
      var m = { Q24192067: 'si', Q24192068: 'aiuto', Q24192069: 'no' }, v = leggi.valori(j, 'P2846');
      for (var i = 0; i < v.length; i++) if (m[v[i]]) return m[v[i]];
      return '';
    },
    /* il valore scritto dall'atlante (anche alla maniera di OpenStreetMap: yes, limited, no) */
    sediaAtlante: function (v) {
      if (v === true) return 'si'; if (v === false) return 'no';
      v = String(v == null ? '' : v).trim().toLowerCase();
      if (/^(si|sì|yes|true|1|designated)$/.test(v)) return 'si';
      if (/^(aiuto|limited|parziale|in parte)$/.test(v)) return 'aiuto';
      if (/^(no|false|0)$/.test(v)) return 'no';
      return '';
    },
    /* Open-Meteo: giorni con codice e temperature numeriche */
    meteo: function (j) {
      var d = j && j.daily; if (!d || !Array.isArray(d.time)) return [];
      var out = [];
      for (var i = 0; i < d.time.length && out.length < 5; i++) {
        var g = { giorno: String(d.time[i]), codice: num(d.weather_code, i), max: num(d.temperature_2m_max, i), min: num(d.temperature_2m_min, i), pioggia: num(d.precipitation_probability_max, i) };
        if (/^\d{4}-\d{2}-\d{2}$/.test(g.giorno) && g.max != null && g.min != null) out.push(g);
      }
      return out;
    },
    /* iNaturalist species_counts: id intero, nome scientifico, nome comune nella lingua se c'è */
    natura: function (j) {
      var r = j && Array.isArray(j.results) ? j.results : [];
      return r.map(function (x) {
        var t = x && x.taxon; if (!t || !/^\d+$/.test(String(t.id)) || typeof t.name !== 'string' || !t.name) return null;
        var c = typeof t.preferred_common_name === 'string' ? t.preferred_common_name.trim() : '';
        if (c) c = c.charAt(0).toUpperCase() + c.slice(1);   // iNaturalist a volte li scrive in minuscolo («urraca común»)
        return { id: Number(t.id), scientifico: t.name, comune: c && c.toLowerCase() !== t.name.toLowerCase() ? c : '', conta: Number(x.count) || 0 };
      }).filter(Boolean).slice(0, 5);
    }
  };
  function num(a, i) { var v = Array.isArray(a) ? a[i] : null; return v === null || v === undefined || v === '' || !isFinite(Number(v)) ? null : Number(v); }

  /* codici del tempo WMO (quelli di Open-Meteo) → simbolo e parola */
  function tempo(c) {
    if (c === 0) return ['☀️', 'Sereno'];
    if (c === 1 || c === 2) return ['🌤️', 'Poco nuvoloso'];
    if (c === 3) return ['☁️', 'Nuvoloso'];
    if (c === 45 || c === 48) return ['🌫️', 'Nebbia'];
    if (c >= 51 && c <= 57) return ['🌦️', 'Pioviggine'];
    if ((c >= 61 && c <= 67)) return ['🌧️', 'Pioggia'];
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return ['❄️', 'Neve'];
    if (c >= 80 && c <= 82) return ['🌦️', 'Rovesci'];
    if (c >= 95 && c <= 99) return ['⛈️', 'Temporale'];
    return ['', ''];
  }
  function giornoCorto(g, l) {
    try { return new Intl.DateTimeFormat(l, { weekday: 'short', timeZone: 'UTC' }).format(new Date(g + 'T12:00:00Z')); } catch (e) { return g.slice(5); }
  }

  /* ---------- html di ogni parte (funzioni pure); '' = la parte non si mostra ---------- */
  function T(o) { return (o && o.tr) || function (s) { return s; }; }
  /* in francese prima dei due punti va uno spazio (Archeologico, 26/12/2026) */
  function duePunti() { return typeof document !== 'undefined' && /^fr/i.test((document.documentElement || {}).lang || '') ? '\u00a0: ' : ': '; }
  function sezione(nome, titolo, corpo) { return '<section class="posto-parte posto-' + nome + '"><h3 class="posto-titolo">' + sicuro(titolo) + '</h3>' + corpo + '</section>'; }
  var html = {
    guida: function (g, o) {
      var tr = T(o); if (!g || !g.titolo || !urlBuono(g.url)) return '';
      var inglese = g.lingua === 'en' && lin(o) !== 'en';
      return sezione('guida', tr('Guida di viaggio') + duePunti() + g.titolo + (inglese ? ' (' + tr('in inglese') + ')' : ''),
        (g.testo ? '<p class="posto-testo"' + (inglese ? ' lang="en"' : '') + '>' + sicuro(g.testo) + '</p>' : '') +
        '<p class="posto-link">' + link(g.url, tr('Leggi la guida su Wikivoyage')) + '</p>');
    },
    meteo: function (giorni, o) {
      var tr = T(o), l = lin(o); if (!giorni || !giorni.length) return '';
      var celle = giorni.map(function (g, i) {
        var t = tempo(g.codice), parola = t[1] ? tr(t[1]) : '';
        return '<li class="posto-giorno"><span class="posto-quando">' + sicuro(i === 0 ? tr('Oggi') : giornoCorto(g.giorno, l)) + '</span>' +
          (t[0] ? '<span class="posto-cielo" role="img" aria-label="' + sicuro(parola) + '" title="' + sicuro(parola) + '">' + t[0] + '</span>' : '') +
          '<span class="posto-gradi">' + Math.round(g.max) + '° <small>' + Math.round(g.min) + '°</small></span>' +
          (g.pioggia != null && g.pioggia >= 20 ? '<span class="posto-pioggia" title="' + sicuro(tr('Probabilità di pioggia')) + '">💧' + Math.round(g.pioggia) + '%</span>' : '') + '</li>';
      }).join('');
      return sezione('meteo', tr('Meteo dei prossimi giorni'), '<ul class="posto-giorni">' + celle + '</ul>' +
        '<p class="posto-fonte">' + link('https://open-meteo.com/', tr('Previsioni di Open-Meteo')) + '</p>');
    },
    sito: function (s, o) {
      var tr = T(o); s = s || {};
      var u = urlBuono(s.sito), frasi = { si: 'Accessibile in sedia a rotelle', aiuto: 'Accessibile in sedia a rotelle con aiuto', no: 'Non accessibile in sedia a rotelle' };
      var righe = [];
      if (u) righe.push('<p class="posto-link">' + sicuro(tr('Sito ufficiale')) + duePunti() + link(u, dominio(u)) + '</p>');
      if (frasi[s.sedia]) righe.push('<p class="posto-sedia"><span aria-hidden="true">♿</span> ' + sicuro(tr(frasi[s.sedia])) + '</p>');
      if (!righe.length) return '';
      if (s.qid && qidBuono(s.qid)) righe.push('<p class="posto-fonte">' + link(url.wikidata(s.qid), tr('secondo Wikidata')) + '</p>');
      return '<section class="posto-parte posto-sito">' + righe.join('') + '</section>';
    },
    natura: function (specie, p, o) {
      var tr = T(o); if (!specie || !specie.length || !valido(p)) return '';
      return sezione('natura', tr('Specie osservate nei dintorni') + ' (' + RAGGIO_KM + ' km)', '<ul class="posto-specie">' + specie.map(function (s) {
        /* i nomi scientifici non passano dal traduttore del browser (translate="no"): «Larus michahellis» resta com'è (Immersioni) */
        return '<li>' + (s.comune ? link(url.specie(s.id), s.comune) + ' <i translate="no">' + sicuro(s.scientifico) + '</i>'
          : '<i translate="no">' + link(url.specie(s.id), s.scientifico) + '</i>') + '</li>';
      }).join('') + '</ul><p class="posto-fonte">' + link(url.inaturalist(p.lat, p.lon), tr('Tutte le osservazioni su iNaturalist')) + '</p>');
    },
    strada: function (p, o) {
      var tr = T(o); if (!valido(p)) return '';
      return sezione('strada', tr('Foto a livello strada'), '<p class="posto-link">' + link(url.mapillary(p.lat, p.lon), 'Mapillary') + ' · ' + link(url.panoramax(p.lat, p.lon), 'Panoramax') + '</p>');
    },
    musei: function (p, o) {
      var tr = T(o), n = String((p && p.nome) || '').trim(); if (!n) return '';
      return sezione('musei', tr('Oggetti dei musei'), '<p class="posto-link">' + link(url.europeana(n, lin(o)), tr('Cerca «{nome}» su Europeana').replace('{nome}', n)) + '</p>');
    },
    webcam: function (p, o) {
      var tr = T(o); if (!valido(p)) return '';
      return sezione('webcam', tr('Webcam dal vivo nei dintorni'), '<p class="posto-link">' + link(url.webcam(p.lat, p.lon), tr('Mappa delle webcam su Windy')) + '</p>');
    }
  };

  /* ---------- rete: 8 secondi, niente cookie, niente provenienza, memoria per tutta la visita ---------- */
  var memoria = {};
  function prendi(u, o) {
    if (memoria[u]) return memoria[u];
    var f = (o && o.fetch) || (typeof fetch !== 'undefined' ? fetch : null), attesa = (o && o.attesa) || ATTESA;
    if (!f) return Promise.reject(new Error('niente rete'));
    var pr = new Promise(function (ok, no) {
      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var t = setTimeout(function () { if (ctl) ctl.abort(); no(new Error('tempo scaduto')); }, attesa);
      Promise.resolve().then(function () { return f(u, { signal: ctl ? ctl.signal : undefined, credentials: 'omit', referrerPolicy: 'no-referrer' }); })
        .then(function (r) { if (!r || !r.ok) throw new Error('risposta ' + (r && r.status)); return r.json(); })
        .then(function (j) { clearTimeout(t); ok(j); }, function (e) { clearTimeout(t); no(e); });
    });
    memoria[u] = pr;
    pr.catch(function () { delete memoria[u]; });   // un errore non resta in memoria: alla prossima scheda si riprova
    return pr;
  }
  function zitto(pr) { return pr.then(function (x) { return x; }, function () { return null; }); }

  /* ogni parte restituisce una promessa di html ('' se non c'è niente) */
  function guidaDaTitolo(l, titolo, o) { return prendi(url.guidaTitolo(l, titolo), o).then(function (j) { return leggi.guida(j, l); }); }
  function guidaVicina(l, p, o) { return prendi(url.guidaVicino(l, p.lat, p.lon), o).then(function (j) { return leggi.guida(j, l, arrotonda(p.lat), arrotonda(p.lon), p.nome); }); }
  var raccogli = {
    /* in ordine: la guida del luogo nella lingua (dal Qid), quella dei dintorni nella lingua, poi le stesse in inglese */
    guida: function (p, o) {
      var l = linguaGuida(lin(o)), lingue = l === 'en' ? ['en'] : [l, 'en'];
      var link = qidBuono(p.qid) ? zitto(prendi(url.collegamenti(p.qid, lin(o)), o)) : Promise.resolve(null);
      return link.then(function (j) {
        var passi = [];
        lingue.forEach(function (x) {
          var t = j ? leggi.collegamento(j, p.qid, x) : '';
          if (t) passi.push(function () { return zitto(guidaDaTitolo(x, t, o)); });
          passi.push(function () { return zitto(guidaVicina(x, p, o)); });
        });
        var i = 0;
        function prova(g) { return g || i >= passi.length ? g : passi[i++]().then(prova); }
        return prova(null);
      }).then(function (g) { return html.guida(g, o); });
    },
    meteo: function (p, o) { return zitto(prendi(url.meteo(p.lat, p.lon), o)).then(function (j) { return html.meteo(leggi.meteo(j), o); }); },
    sito: function (p, o) {
      var s = { sito: urlBuono(p.sito), sedia: leggi.sediaAtlante(p.sedia) };
      if ((s.sito && s.sedia) || !qidBuono(p.qid)) return Promise.resolve(html.sito(s, o));
      return Promise.all([s.sito ? null : zitto(prendi(url.proprieta(p.qid, 'P856'), o)), s.sedia ? null : zitto(prendi(url.proprieta(p.qid, 'P2846'), o))]).then(function (r) {
        var dati = s.sito || s.sedia ? false : true;   // «secondo Wikidata» solo se tutto viene da lì
        var w = { sito: s.sito || (r[0] ? leggi.sito(r[0]) : ''), sedia: s.sedia || (r[1] ? leggi.sedia(r[1]) : '') };
        if (dati) w.qid = p.qid;
        return html.sito(w, o);
      });
    },
    natura: function (p, o) { return zitto(prendi(url.natura(p.lat, p.lon, lin(o), o && o.taxa), o)).then(function (j) { return html.natura(leggi.natura(j), p, o); }); },
    strada: function (p, o) { return Promise.resolve(html.strada(p, o)); },
    musei: function (p, o) { return Promise.resolve(html.musei(p, o)); },
    webcam: function (p, o) { return Promise.resolve(html.webcam(p, o)); }
  };
  function parti(o) {
    var x = (o && Array.isArray(o.parti)) ? o.parti : TUTTE;
    return x.filter(function (n, i) { return TUTTE.indexOf(n) >= 0 && x.indexOf(n) === i; });
  }
  function parte(nome, p, o) {
    if (!raccogli[nome] || !valido(p)) return Promise.resolve('');
    return raccogli[nome](p, o).then(function (h) { return h || ''; }, function () { return ''; });
  }

  /* ---------- nella pagina ---------- */
  /* l'html del <details> chiuso e vuoto: nessuna richiesta finché non si apre */
  function blocco(p, o) {
    var tr = T(o); if (!valido(p) || !parti(o).length) return '';
    return '<details class="posto" data-posto=""><summary class="posto-apri">' + sicuro(tr('Tutto su questo posto')) + '</summary>' +
      '<div class="posto-corpo" aria-live="polite"></div></details>';
  }
  /* riempie il <details>: ogni parte nel suo posto, nell'ordine scelto; quelle vuote spariscono */
  function riempi(d, p, o) {
    var tr = T(o), corpo = d.querySelector('.posto-corpo'), nomi = parti(o);
    if (!corpo) return Promise.resolve();
    d.setAttribute('data-posto', 'pieno');
    corpo.innerHTML = nomi.map(function (n) { return '<div data-posto-parte="' + n + '"></div>'; }).join('') + '<p class="posto-attesa">' + sicuro(tr('Sto cercando…')) + '</p>';
    var mostrate = 0;
    return Promise.all(nomi.map(function (n) {
      return parte(n, p, o).then(function (h) {
        var s = corpo.querySelector('[data-posto-parte="' + n + '"]'); if (!s) return;
        if (h) { s.innerHTML = h; mostrate++; } else if (s.parentNode) s.parentNode.removeChild(s);
      });
    })).then(function () {
      var a = corpo.querySelector('.posto-attesa'); if (a && a.parentNode) a.parentNode.removeChild(a);
      if (!mostrate) corpo.innerHTML = '<p class="posto-vuoto">' + sicuro(tr('Per questo posto non ho trovato altro.')) + '</p>';
    });
  }
  /* aggancia il <details> che sta nel contenitore: si riempie la prima volta che si apre */
  function collega(contenitore, p, o) {
    var d = contenitore && contenitore.querySelector ? contenitore.querySelector('details.posto') : null;
    if (!d || d.getAttribute('data-posto-collegato')) return d;
    d.setAttribute('data-posto-collegato', '1');
    d.addEventListener('click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); });   // i clic qui dentro non arrivano agli ascoltatori dell'atlante
    d.addEventListener('toggle', function () { if (d.open && d.getAttribute('data-posto') !== 'pieno') riempi(d, p, o); });
    if (d.open && d.getAttribute('data-posto') !== 'pieno') riempi(d, p, o);
    return d;
  }
  return { TESTI: TESTI, PARTI: TUTTE, valido: valido, arrotonda: arrotonda, urlBuono: urlBuono, corto: corto, url: url, leggi: leggi, html: html, tempo: tempo,
    parte: parte, blocco: blocco, riempi: riempi, collega: collega, _svuota: function () { memoria = {}; } };
})();
if (typeof module !== 'undefined') module.exports = Posto;
