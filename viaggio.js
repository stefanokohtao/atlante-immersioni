/* «Il mio viaggio»: pezzo comune a tutti gli atlanti (Metodo Atlanti, 24/12/2026; dotazione punto 39).
   Riunisce il meglio di Vino («Il mio giro») e Immersioni («Il mio diario»):
   - nella scheda un bottone «Aggiungi al viaggio» / «Togli dal viaggio»; le tappe restano solo su questo dispositivo
     (localStorage '<prefisso>-viaggio': solo id, nome, lat, lon validi, al massimo 25 tappe);
   - un pannello con l'elenco: su/giù, togli, svuota, «Percorso più breve» (esatto fino a 11 tappe, poi vicino più vicino + 2-opt;
     la prima tappa resta la prima), distanza totale in linea d'aria;
   - navigatore: Google Maps (al massimo 9 tappe intermedie per link, oltre a tratti numerati), Mappe Apple (daddr con «+to:»),
     Waze solo verso la prima tappa (Waze non ha tappe multiple); con il telefono collegato all'auto compaiono in CarPlay e Android Auto;
   - file GPX (rotta <rte>/<rtept> e punti <wpt>) per Garmin, Suunto, Coros, Polar, Wahoo, Komoot, Strava;
   - stampa pulita (solo il pannello, con @media print in stile.css);
   - calendario: file .ics dalla data scelta (di base il prossimo sabato), un evento per giorno o uno solo con le tappe nella descrizione;
   - condivisione con un link #viaggio=id,id,… che, aperto, propone di caricare le tappe.
   Nessuna rete, nessun dato mandato fuori: i file si creano nel telefono. Ogni testo passa da sicuro().
   Non modificare questo file nell'atlante: le migliorie vanno nel modello del Metodo e poi in tutti gli atlanti.

   Nella scheda:  Viaggio.bottone({ id, nome, lat, lon }, { tr, prefisso })  → HTML (vuoto se le coordinate non valgono)
   All'avvio:     Viaggio.collega({
                    bottone: elemento «Il mio viaggio», tr, lingua: () => 'it', prefisso: 'vino',
                    voci: () => [...], come: { id: v => v.id, nome: v => '…', lat: v => v.lat, lon: v => v.lon },   come: facoltativo
                    apri: id => …,                      apre la scheda di una tappa
                    titolo: 'Il mio giro delle cantine', facoltativo: nome del viaggio nei file
                    data: tappe => 'AAAA-MM-GG',        facoltativo: primo giorno proposto (es. la stagione migliore)
                    testi: { 'Il mio viaggio': 'Il mio giro' }   facoltativo: parole del tema
                  }) → { apri, chiudi, aggiorna, controllaLink, tappe }
   Le funzioni pure si provano con prove/prova_viaggio.mjs. */
var Viaggio = (function () {
  'use strict';
  var MAX = 25, PER_LINK = 9;

  function sicuro(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  /* coordinate vere: numeri dentro il mondo, non il punto 0,0 (di solito è un dato mancante) */
  function valido(lat, lon) {
    if (lat == null || lon == null || lat === '' || lon === '' || typeof lat === 'boolean' || typeof lon === 'boolean') return false;
    lat = Number(lat); lon = Number(lon);
    return isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
  }
  /* una tappa pulita { id, nome, lat, lon } oppure null */
  function tappa(v) {
    if (!v || typeof v !== 'object') return null;
    if (typeof v.id !== 'string' && !(typeof v.id === 'number' && isFinite(v.id))) return null;
    var id = String(v.id).trim();
    if (!id || id.length > 120) return null;
    if (typeof v.nome !== 'string' || !v.nome.trim()) return null;
    if (!valido(v.lat, v.lon)) return null;
    return { id: id, nome: v.nome.trim().slice(0, 200), lat: Number(v.lat), lon: Number(v.lon) };
  }
  /* un elenco pulito: solo tappe valide, senza doppioni, al massimo MAX */
  function pulisci(lista) {
    if (!Array.isArray(lista)) return [];
    var visti = {}, fuori = [];
    lista.forEach(function (v) {
      var t = tappa(v);
      if (!t || visti['#' + t.id] || fuori.length >= MAX) return;
      visti['#' + t.id] = 1; fuori.push(t);
    });
    return fuori;
  }
  /* il salvataggio sul dispositivo: sempre in try/catch (modalità privata, memoria piena, dati rotti) */
  function deposito(store) {
    if (store !== undefined) return store;
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }
  function leggi(prefisso, store) {
    try { var s = deposito(store); return s ? pulisci(JSON.parse(s.getItem(prefisso + '-viaggio') || '[]')) : []; } catch (e) { return []; }
  }
  function scrivi(prefisso, tappe, store) {
    try { var s = deposito(store); if (!s) return false; s.setItem(prefisso + '-viaggio', JSON.stringify(pulisci(tappe))); return true; } catch (e) { return false; }
  }
  /* cambi all'elenco (restituiscono un elenco nuovo) */
  function aggiungi(tappe, v) {
    var t = tappa(v), l = pulisci(tappe);
    if (!t) return { tappe: l, esito: 'non valida' };
    if (l.some(function (x) { return x.id === t.id; })) return { tappe: l, esito: 'gia' };
    if (l.length >= MAX) return { tappe: l, esito: 'piena' };
    return { tappe: l.concat([t]), esito: 'aggiunta' };
  }
  function togli(tappe, id) { id = String(id); return pulisci(tappe).filter(function (x) { return x.id !== id; }); }
  function sposta(tappe, i, d) {
    var l = pulisci(tappe), j = i + d;
    if (i < 0 || i >= l.length || j < 0 || j >= l.length) return l;
    var x = l.splice(i, 1)[0]; l.splice(j, 0, x); return l;
  }

  /* ---------------- distanze e percorso più breve ---------------- */
  function distanza(a, b) {   // km in linea d'aria (emisenoverso)
    var r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
    var x = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.pow(Math.sin(dLon / 2), 2);
    return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(x)));
  }
  function lunghezza(p) { var t = 0; for (var i = 1; i < p.length; i++) t += distanza(p[i - 1], p[i]); return t; }
  /* fino a 10 tappe dopo la prima: il più breve esatto (Held-Karp), percorso aperto che parte dalla prima */
  function esatto(p) {
    var resto = p.slice(1), n = resto.length, tutti = 1 << n, i, m, j, k;
    var costo = new Float64Array(tutti * n).fill(Infinity), da = new Int8Array(tutti * n).fill(-1);
    for (i = 0; i < n; i++) costo[(1 << i) * n + i] = distanza(p[0], resto[i]);
    for (m = 1; m < tutti; m++) for (j = 0; j < n; j++) {
      var c = costo[m * n + j];
      if (!(m & (1 << j)) || c === Infinity) continue;
      for (k = 0; k < n; k++) {
        if (m & (1 << k)) continue;
        var m2 = m | (1 << k), nuovo = c + distanza(resto[j], resto[k]);
        if (nuovo < costo[m2 * n + k]) { costo[m2 * n + k] = nuovo; da[m2 * n + k] = j; }
      }
    }
    var pieno = tutti - 1, fine = 0;
    for (i = 1; i < n; i++) if (costo[pieno * n + i] < costo[pieno * n + fine]) fine = i;
    var via = [], q = fine;
    m = pieno;
    while (q !== -1) { via.unshift(resto[q]); var pr = da[m * n + q]; m &= ~(1 << q); q = pr; }
    return [p[0]].concat(via);
  }
  /* oltre: vicino più vicino, poi 2-opt (si rovescia un pezzo finché qualche rovescio accorcia) */
  function euristico(p) {
    var resto = p.slice(1), via = [p[0]], qui = p[0];
    while (resto.length) {
      var mi = 0;
      for (var i = 1; i < resto.length; i++) if (distanza(qui, resto[i]) < distanza(qui, resto[mi])) mi = i;
      qui = resto.splice(mi, 1)[0]; via.push(qui);
    }
    var meglio = true, giri = 0, n = via.length;
    while (meglio && giri++ < 500) {
      meglio = false;
      for (var a = 1; a < n - 1; a++) for (var b = a + 1; b < n; b++) {
        var ora = distanza(via[a - 1], via[a]) + (b + 1 < n ? distanza(via[b], via[b + 1]) : 0);
        var poi = distanza(via[a - 1], via[b]) + (b + 1 < n ? distanza(via[a], via[b + 1]) : 0);
        if (poi < ora - 1e-9) {
          var pezzo = via.slice(a, b + 1).reverse();
          Array.prototype.splice.apply(via, [a, pezzo.length].concat(pezzo));
          meglio = true;
        }
      }
    }
    return via;
  }
  function piuBreve(tappe) {
    var p = pulisci(tappe);
    if (p.length < 3) return p;
    var nuovo = p.length <= 11 ? esatto(p) : euristico(p);
    return lunghezza(nuovo) < lunghezza(p) - 1e-9 ? nuovo : p;   // se non accorcia, l'ordine resta quello della persona
  }

  /* ---------------- navigatori ---------------- */
  function ll(p) { return p.lat.toFixed(5) + ',' + p.lon.toFixed(5); }
  /* Google Maps: al massimo 9 tappe intermedie per link; il viaggio si spezza in tratti
     (l'ultima tappa di un tratto è la prima del seguente). daQui: il primo tratto parte dalla posizione del telefono.
     → [{ n, da, a, url }]  (da/a: numeri delle tappe; 0 = «da qui») */
  function google(tappe, daQui) {
    var p = pulisci(tappe), seq = (daQui ? [null] : []).concat(p), out = [], inizio = 0;
    if (!p.length) return out;
    if (seq.length === 1) seq.unshift(null);   // una sola tappa: si parte da dove si è
    var base = seq[0] === null ? 0 : 1;
    while (inizio < seq.length - 1) {
      var fine = Math.min(inizio + PER_LINK + 1, seq.length - 1), pezzo = seq.slice(inizio, fine + 1);
      var u = 'https://www.google.com/maps/dir/?api=1&travelmode=driving';
      if (pezzo[0]) u += '&origin=' + ll(pezzo[0]);
      u += '&destination=' + ll(pezzo[pezzo.length - 1]);
      if (pezzo.length > 2) u += '&waypoints=' + pezzo.slice(1, -1).map(ll).join('%7C');
      out.push({ n: out.length + 1, da: inizio + base, a: fine + base, url: u });
      inizio = fine;
    }
    return out;
  }
  /* Mappe Apple: tutte le tappe in daddr, unite da «+to:»; senza saddr parte da dove si è */
  function apple(tappe, daQui) {
    var p = pulisci(tappe);
    if (!p.length) return '';
    var da = daQui || p.length === 1 ? null : p[0], a = da ? p.slice(1) : p;
    return 'https://maps.apple.com/?' + (da ? 'saddr=' + ll(da) + '&' : '') + 'daddr=' + a.map(ll).join('+to:') + '&dirflg=d';
  }
  /* Waze non ha tappe multiple: porta solo alla prima */
  function waze(tappe) {
    var p = pulisci(tappe);
    return p.length ? 'https://waze.com/ul?ll=' + ll(p[0]) + '&navigate=yes' : '';
  }

  /* ---------------- GPX ---------------- */
  function xml(s) {
    return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .replace(/[<>&'"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]; });
  }
  function gpx(tappe, titolo, autore) {
    var p = pulisci(tappe), nome = xml(titolo || 'Il mio viaggio');
    var pt = function (tag, x, rientro) { return rientro + '<' + tag + ' lat="' + x.lat.toFixed(6) + '" lon="' + x.lon.toFixed(6) + '"><name>' + xml(x.nome) + '</name></' + tag + '>'; };
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<gpx version="1.1" creator="' + xml(autore || 'Metodo Atlanti') + '" xmlns="http://www.topografix.com/GPX/1/1">\n' +
      '  <metadata><name>' + nome + '</name></metadata>\n' +
      p.map(function (x) { return pt('wpt', x, '  ') + '\n'; }).join('') +
      '  <rte>\n    <name>' + nome + '</name>\n' +
      p.map(function (x) { return pt('rtept', x, '    ') + '\n'; }).join('') +
      '  </rte>\n</gpx>\n';
  }

  /* ---------------- calendario (RFC 5545) ---------------- */
  function dueCifre(n) { return (n < 10 ? '0' : '') + n; }
  function giornoValido(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }
  /* il prossimo sabato (oggi, se è sabato), come AAAA-MM-GG del calendario locale */
  function prossimoSabato(oggi) {
    var d = oggi ? new Date(oggi.getTime()) : new Date();
    d.setDate(d.getDate() + (6 - d.getDay() + 7) % 7);
    return d.getFullYear() + '-' + dueCifre(d.getMonth() + 1) + '-' + dueCifre(d.getDate());
  }
  function piuGiorni(s, n) {   // 'AAAA-MM-GG' + n giorni → 'AAAAMMGG'
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s), d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n));
    return d.getUTCFullYear() + dueCifre(d.getUTCMonth() + 1) + dueCifre(d.getUTCDate());
  }
  function testoIcs(s) {
    return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
  }
  /* righe lunghe piegate a 75 byte (UTF-8), senza spezzare un carattere: la riga seguente comincia con uno spazio */
  function piega(riga) {
    var out = [], pezzo = '', n = 0, lim = 75;
    for (var ch of riga) {
      var c = ch.codePointAt(0), b = c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
      if (n + b > lim) { out.push(pezzo); pezzo = ' '; n = 1; lim = 75; }
      pezzo += ch; n += b;
    }
    out.push(pezzo);
    return out.join('\r\n');
  }
  /* o = { data: 'AAAA-MM-GG', giorni: 1…14, titolo, giorno: 'Giorno {n} di {tot}', adesso: Date, dominio } */
  function ics(tappe, o) {
    o = o || {};
    var p = pulisci(tappe), data = giornoValido(o.data) ? o.data : prossimoSabato();
    var g = Math.max(1, Math.min(14, Math.floor(Number(o.giorni) || 1), p.length || 1));
    var ora = o.adesso || new Date(), stamp = ora.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    var titolo = o.titolo || 'Il mio viaggio', dominio = String(o.dominio || 'atlante').replace(/[^a-z0-9.-]/gi, '') || 'atlante';
    var righe = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Metodo Atlanti//Il mio viaggio//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    for (var i = 0; i < g; i++) {
      var dal = Math.floor(i * p.length / g), al = Math.floor((i + 1) * p.length / g), oggi = p.slice(dal, al);
      var nome = g > 1 ? titolo + ' — ' + String(o.giorno || 'Giorno {n} di {tot}').split('{n}').join(i + 1).split('{tot}').join(g) : titolo;
      var desc = oggi.map(function (x, k) { return (dal + k + 1) + '. ' + x.nome + ' (' + x.lat.toFixed(5) + ', ' + x.lon.toFixed(5) + ')'; }).join('\n');
      righe.push('BEGIN:VEVENT', 'UID:' + stamp + '-' + (i + 1) + '-' + Math.abs(hash(desc)) + '@' + dominio, 'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + piuGiorni(data, i), 'DTEND;VALUE=DATE:' + piuGiorni(data, i + 1),
        'SUMMARY:' + testoIcs(nome));
      if (oggi.length) righe.push('LOCATION:' + testoIcs(oggi[0].nome), 'GEO:' + oggi[0].lat.toFixed(5) + ';' + oggi[0].lon.toFixed(5), 'DESCRIPTION:' + testoIcs(desc));
      righe.push('TRANSP:TRANSPARENT', 'END:VEVENT');
    }
    righe.push('END:VCALENDAR');
    return righe.map(piega).join('\r\n') + '\r\n';
  }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

  /* ---------------- condivisione ---------------- */
  function link(base, tappe) {
    return String(base || '').split('#')[0] + '#viaggio=' + pulisci(tappe).map(function (t) { return encodeURIComponent(t.id); }).join(',');
  }
  function leggiLink(hash) {
    var m = /[#&]viaggio=([^&]*)/.exec(hash || '');
    if (!m) return null;
    var visti = {}, fuori = [];
    m[1].split(',').forEach(function (x) {
      var id;
      try { id = decodeURIComponent(x).trim(); } catch (e) { return; }
      if (!id || id.length > 120 || visti['#' + id] || fuori.length >= MAX) return;
      visti['#' + id] = 1; fuori.push(id);
    });
    return fuori;
  }

  /* ---------------- nella pagina ---------------- */
  var attivo = null;   // il viaggio collegato (uno per pagina)
  function fmt(tr, s, d) {
    s = tr(s);
    Object.keys(d || {}).forEach(function (k) { s = s.split('{' + k + '}').join(d[k]); });
    return s;
  }
  function scriviKm(d, lingua) {
    /* useGrouping 'always': in italiano anche «9.698», non «9698» (come novita.js); i browser vecchi ricadono su true */
    var f = function (n, dec) {
      var o = { maximumFractionDigits: dec, minimumFractionDigits: dec, useGrouping: 'always' };
      try { return new Intl.NumberFormat(lingua || 'it', o).format(n); } catch (e) {
        try { o.useGrouping = true; return new Intl.NumberFormat(lingua || 'it', o).format(n); } catch (e2) { return n.toFixed(dec); } }
    };
    return d < 10 ? f(Math.round(d * 10) / 10, 1) + ' km' : f(Math.round(d), 0) + ' km';
  }
  /* il bottone nella scheda: voce = { id, nome, lat, lon } (nome già nella lingua scelta) */
  function bottone(voce, opz) {
    opz = opz || {};
    var t = tappa(voce);
    if (!t) return '';
    var tr = opz.tr || (attivo && attivo.tr) || function (s) { return s; };
    var dentro = (attivo ? attivo.tappe() : leggi(opz.prefisso || 'atlante')).some(function (x) { return x.id === t.id; });
    return '<p class="viaggio-posto"><button type="button" class="viaggio-metti" data-vg-metti="1" aria-pressed="' + dentro + '"' +
      ' data-vg-id="' + sicuro(t.id) + '" data-vg-nome="' + sicuro(t.nome) + '" data-vg-lat="' + t.lat + '" data-vg-lon="' + t.lon + '">' +
      sicuro(tr(dentro ? 'Togli dal viaggio' : 'Aggiungi al viaggio')) + '</button> <span class="nota viaggio-esito" role="status"></span></p>';
  }

  function collega(o) {
    var tr0 = o.tr || function (s) { return s; }, tr = function (s) { return tr0((o.testi || {})[s] || s); };
    var f = function (s, d) { return fmt(tr, s, d); };
    var c = o.come || {}, cid = c.id || function (v) { return v.id; };
    var lingua = function () { return o.lingua ? o.lingua() : 'it'; };
    var prefisso = o.prefisso || 'atlante', tappe = leggi(prefisso), proposta = null, ultimo = '';
    var scelte = { daQui: true, data: '', giorni: 1 };
    var fin = document.createElement('section');
    fin.id = 'viaggio'; fin.className = 'viaggio'; fin.hidden = true; fin.setAttribute('role', 'dialog'); fin.setAttribute('aria-label', tr('Il mio viaggio'));
    document.body.appendChild(fin);

    function titolo() { return o.titolo || tr('Il mio viaggio'); }
    function voceDi(id) { var l = (o.voci && o.voci()) || []; for (var i = 0; i < l.length; i++) if (String(cid(l[i])) === String(id)) return l[i]; return null; }
    function daVoce(v) {
      if (!v) return null;
      var nome = c.nome ? c.nome(v) : v.nome;
      return tappa({ id: cid(v), nome: typeof nome === 'string' ? nome : String(cid(v)), lat: c.lat ? c.lat(v) : v.lat, lon: c.lon ? c.lon(v) : v.lon });
    }
    /* il nome nella lingua di adesso, se la voce c'è ancora nei dati */
    function nomeDi(t) { var x = daVoce(voceDi(t.id)); return x ? x.nome : t.nome; }
    function cambia(nuove) { tappe = pulisci(nuove); scrivi(prefisso, tappe); segna(); if (!fin.hidden) disegna(); }
    function segna() {
      if (o.bottone) {
        if (tappe.length) o.bottone.setAttribute('data-n', tappe.length); else o.bottone.removeAttribute('data-n');
        o.bottone.setAttribute('aria-label', tr('Il mio viaggio') + (tappe.length ? ' — ' + f('Tappe nel viaggio: {n}', { n: tappe.length }) : ''));
      }
      Array.prototype.forEach.call(document.querySelectorAll('[data-vg-metti]'), function (b) {
        var dentro = tappe.some(function (x) { return x.id === b.getAttribute('data-vg-id'); });
        b.setAttribute('aria-pressed', String(dentro));
        b.textContent = tr(dentro ? 'Togli dal viaggio' : 'Aggiungi al viaggio');
      });
    }
    function bott(azione, testo, extra) { return '<button type="button" data-vg="' + azione + '"' + (extra || '') + '>' + sicuro(testo) + '</button>'; }
    function esterno(url, testo) { return '<a class="bottone-piccolo" href="' + sicuro(url) + '" target="_blank" rel="noopener noreferrer">' + sicuro(testo) + '</a>'; }
    function disegna(fuoco) {
      var h = '<button type="button" class="chiudi vg-no-stampa" data-vg="chiudi" aria-label="' + sicuro(tr('Chiudi')) + '">×</button>';
      if (proposta) {
        h += '<h2>' + sicuro(tr('Un viaggio condiviso con te')) + '</h2><ol class="vg-tappe">' +
          proposta.map(function (t) { return '<li><span class="vg-nome" translate="no">' + sicuro(t.nome) + '</span></li>'; }).join('') + '</ol><p class="vg-comandi">' +
          bott('prendi', tr('Usa questo viaggio')) + (tappe.length ? ' ' + bott('unisci', tr('Aggiungilo al mio viaggio')) : '') + ' ' + bott('rifiuta', tr('No, grazie')) + '</p>';
      } else {
        h += '<h2>' + sicuro(titolo()) + '</h2>';
        if (!tappe.length) h += '<p class="nota">' + sicuro(tr('Nessuna tappa per ora: apri una scheda e tocca «Aggiungi al viaggio».')) + '</p>';
        else {
          h += '<ol class="vg-tappe">' + tappe.map(function (t, i) {
            var salto = i ? '+' + scriviKm(distanza(tappe[i - 1], t), lingua()) : '';
            return '<li><span class="vg-n">' + (i + 1) + '</span><span class="vg-nome"><button type="button" class="testo" data-vg="apri" data-i="' + i + '" translate="no">' + sicuro(nomeDi(t)) + '</button>' +
              (salto ? ' <small>' + sicuro(salto) + '</small>' : '') + ' <small class="vg-coord">' + t.lat.toFixed(5) + ', ' + t.lon.toFixed(5) + '</small></span>' +
              '<span class="vg-muovi vg-no-stampa">' +
              bott('su', '▲', ' data-i="' + i + '" aria-label="' + sicuro(tr('Sposta prima')) + '"' + (i ? '' : ' disabled')) +
              bott('giu', '▼', ' data-i="' + i + '" aria-label="' + sicuro(tr('Sposta dopo')) + '"' + (i < tappe.length - 1 ? '' : ' disabled')) +
              bott('togli', '✕', ' data-i="' + i + '" aria-label="' + sicuro(tr('Togli dal viaggio')) + '"') + '</span></li>';
          }).join('') + '</ol>';
          h += '<p class="vg-somma">' + sicuro(f('Tappe: {n} · circa {km} in linea d\'aria (su strada saranno di più).', { n: tappe.length, km: scriviKm(lunghezza(tappe), lingua()) })) + '</p>';
          h += '<p class="vg-comandi vg-no-stampa">' + bott('ordina', tr('Percorso più breve')) + ' ' + bott('condividi', tr('Condividi il viaggio')) + ' ' +
            bott('stampa', tr('Stampa')) + ' ' + bott('svuota', tr('Svuota')) + '</p>';
          var g = google(tappe, scelte.daQui);
          h += '<div class="vg-no-stampa"><h3>' + sicuro(tr('Navigatore')) + '</h3>' +
            '<label class="vg-scelta"><input type="checkbox" data-vg="daqui"' + (scelte.daQui ? ' checked' : '') + '> ' + sicuro(tr('Parti da dove sono')) + '</label>' +
            '<p class="vg-link">' + g.map(function (x) {
              return esterno(x.url, g.length > 1 ? f('Google Maps: tratto {n} (tappe {da}–{a})', { n: x.n, da: x.da || tr('qui'), a: x.a }) : f('Apri in {app}', { app: 'Google Maps' }));
            }).join(' ') + ' ' + esterno(apple(tappe, scelte.daQui), f('Apri in {app}', { app: tr('Mappe Apple') })) + ' ' + esterno(waze(tappe), f('Apri in {app}', { app: 'Waze' })) + '</p>' +
            (g.length > 1 ? '<p class="nota">' + sicuro(tr('Google Maps accetta al massimo 9 tappe intermedie per percorso: il viaggio è diviso in tratti da aprire uno dopo l\'altro.')) + '</p>' : '') +
            '<p class="nota">' + sicuro(tr('Waze non accetta tappe multiple: porta solo alla prima.')) + '</p>' +
            '<p class="nota">' + sicuro(tr('Con il telefono collegato all\'auto, il percorso compare da solo in CarPlay o Android Auto.')) + '</p>' +
            '<h3>' + sicuro(tr('Orologi e app sportive')) + '</h3><p>' + bott('gpx', tr('Scarica il percorso (GPX)')) + '</p>' +
            '<p class="nota">' + sicuro(tr('Il file GPX si apre con Garmin, Suunto, Coros, Polar, Wahoo, Komoot e Strava; da lì va sull\'orologio.')) + '</p>' +
            '<h3>' + sicuro(tr('Calendario')) + '</h3><p class="vg-calendario">' +
            '<label>' + sicuro(tr('Primo giorno')) + ' <input type="date" data-vg="data" value="' + sicuro(dataScelta()) + '"></label> ' +
            '<label>' + sicuro(tr('Giorni')) + ' <input type="number" data-vg="giorni" min="1" max="' + Math.min(14, tappe.length) + '" value="' + Math.min(scelte.giorni, tappe.length) + '"></label> ' +
            bott('ics', tr('Aggiungi al calendario (.ics)')) + '</p>' +
            '<p class="nota">' + sicuro(tr('Con un giorno solo, le tappe stanno tutte nella descrizione; con più giorni, un evento per giorno.')) + '</p></div>';
        }
        h += '<p class="nota vg-no-stampa">' + sicuro(tr('Le tappe restano solo su questo dispositivo.')) + '</p>';
      }
      h += '<p class="nota vg-stato vg-no-stampa" role="status">' + sicuro(ultimo) + '</p>';
      fin.innerHTML = h;
      var q = fuoco && fin.querySelector(fuoco);
      if (q && !q.disabled) q.focus(); else if (fuoco) { var x = fin.querySelector('[data-vg=chiudi]'); if (x) x.focus(); }
    }
    function dataScelta() {
      if (giornoValido(scelte.data)) return scelte.data;
      var d = o.data && o.data(tappe.slice());
      return giornoValido(d) ? d : prossimoSabato();
    }
    function stato(t) { ultimo = t || ''; var p = fin.querySelector('.vg-stato'); if (p) p.textContent = ultimo; }
    function nomeFile(est) { return 'viaggio-' + (String(prefisso).toLowerCase().replace(/[^a-z0-9-]/g, '') || 'atlante') + '.' + est; }
    function scarica(testo, tipo, est) {
      try {
        var u = URL.createObjectURL(new Blob([testo], { type: tipo })), a = document.createElement('a');
        a.href = u; a.download = nomeFile(est); a.hidden = true;
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000);
      } catch (e) {}
    }
    function apri() { proposta = proposta || null; ultimo = ''; disegna('[data-vg=chiudi]'); fin.hidden = false; var x = fin.querySelector('[data-vg=chiudi]'); if (x) x.focus(); }
    function chiudi() {
      fin.hidden = true; proposta = null;
      document.documentElement.classList.remove('vg-stampa');
      if (o.bottone) o.bottone.focus();
    }

    /* i clic nel pannello: attributi propri (data-vg) e niente clic che escono (come novita.js) */
    fin.addEventListener('click', function (e) {
      e.stopPropagation();
      var b = e.target.closest('button[data-vg]'); if (!b) return;
      var a = b.getAttribute('data-vg'), i = Number(b.getAttribute('data-i'));
      if (a === 'chiudi') return chiudi();
      if (a === 'apri') { var t = tappe[i]; if (t && o.apri) { fin.hidden = true; o.apri(t.id); } return; }
      if (a === 'su' || a === 'giu') { ultimo = ''; cambia(sposta(tappe, i, a === 'su' ? -1 : 1)); disegna('[data-vg=' + a + '][data-i="' + (a === 'su' ? i - 1 : i + 1) + '"]'); return; }
      if (a === 'togli') { ultimo = ''; cambia(tappe.slice(0, i).concat(tappe.slice(i + 1))); disegna('[data-vg=togli][data-i="' + Math.min(i, tappe.length - 1) + '"]'); return; }
      if (a === 'ordina') {
        var prima = lunghezza(tappe), nuove = piuBreve(tappe), dopo = lunghezza(nuove);
        ultimo = dopo < prima - 1e-9 ? f('Percorso riordinato: da {a} a {b} in linea d\'aria.', { a: scriviKm(prima, lingua()), b: scriviKm(dopo, lingua()) }) : tr('L\'ordine era già il più breve che ho trovato.');
        cambia(nuove); disegna('[data-vg=ordina]'); return;
      }
      if (a === 'svuota') { if (confirm(tr('Togliere tutte le tappe dal viaggio?'))) { ultimo = ''; cambia([]); disegna('[data-vg=chiudi]'); } return; }
      if (a === 'condividi') {
        var u = link(location.href, tappe);
        if (navigator.share) navigator.share({ title: titolo(), url: u }).catch(function () {});
        else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(function () { stato(tr('Collegamento copiato: chi lo apre vede le stesse tappe.')); }, function () { stato(u); });
        else stato(u);
        return;
      }
      if (a === 'stampa') {
        document.documentElement.classList.add('vg-stampa');
        window.addEventListener('afterprint', function via() { document.documentElement.classList.remove('vg-stampa'); window.removeEventListener('afterprint', via); });
        window.print();
        return;
      }
      if (a === 'gpx') { scarica(gpx(tappe.map(function (t) { return { id: t.id, nome: nomeDi(t), lat: t.lat, lon: t.lon }; }), titolo(), document.title), 'application/gpx+xml', 'gpx'); stato(tr('File pronto: lo trovi tra i download.')); return; }
      if (a === 'ics') {
        scarica(ics(tappe.map(function (t) { return { id: t.id, nome: nomeDi(t), lat: t.lat, lon: t.lon }; }),
          { data: dataScelta(), giorni: scelte.giorni, titolo: titolo(), giorno: tr('Giorno {n} di {tot}'), dominio: location.hostname }), 'text/calendar;charset=utf-8', 'ics');
        stato(tr('File pronto: lo trovi tra i download.')); return;
      }
      if (a === 'prendi' || a === 'unisci') {
        var base = a === 'prendi' ? [] : tappe.slice(), piena = false;
        proposta.forEach(function (t) { var r = aggiungi(base, t); base = r.tappe; if (r.esito === 'piena') piena = true; });
        proposta = null; ultimo = piena ? f('Il viaggio può avere al massimo {n} tappe.', { n: MAX }) : tr('Fatto: le tappe sono nel tuo viaggio.');
        cambia(base); togliHash(); disegna('[data-vg=chiudi]'); return;
      }
      if (a === 'rifiuta') { proposta = null; togliHash(); chiudi(); }
    });
    fin.addEventListener('change', function (e) {
      var a = e.target.getAttribute('data-vg');
      if (a === 'daqui') { scelte.daQui = e.target.checked; disegna('[data-vg=daqui]'); }
      else if (a === 'data') scelte.data = giornoValido(e.target.value) ? e.target.value : '';
      else if (a === 'giorni') scelte.giorni = Math.max(1, Math.min(14, Math.floor(Number(e.target.value) || 1)));
    });
    fin.addEventListener('keydown', function (e) { if (e.key === 'Escape') chiudi(); });
    if (o.bottone) o.bottone.addEventListener('click', function () { if (fin.hidden) apri(); else chiudi(); });

    /* il bottone nella scheda (l'HTML lo fa Viaggio.bottone, qui si gestisce il clic) */
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-vg-metti]');
      if (!b) return;
      var id = b.getAttribute('data-vg-id'), esito = b.parentNode && b.parentNode.querySelector('.viaggio-esito');
      if (tappe.some(function (x) { return x.id === id; })) { cambia(togli(tappe, id)); if (esito) esito.textContent = ''; return; }
      var r = aggiungi(tappe, { id: id, nome: b.getAttribute('data-vg-nome'), lat: Number(b.getAttribute('data-vg-lat')), lon: Number(b.getAttribute('data-vg-lon')) });
      if (esito) esito.textContent = r.esito === 'piena' ? f('Il viaggio può avere al massimo {n} tappe.', { n: MAX }) : '';
      cambia(r.tappe);
    });

    /* un viaggio ricevuto con un link: si propone, senza cancellare il proprio */
    function togliHash() { if (/[#&]viaggio=/.test(location.hash)) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} } }
    function controllaLink() {
      var ids = leggiLink(location.hash);
      if (!ids) return false;
      var buone = pulisci(ids.map(function (id) { return daVoce(voceDi(id)); }));
      if (!buone.length) { togliHash(); return false; }
      proposta = buone; ultimo = ''; disegna('[data-vg=prendi]'); fin.hidden = false;
      var x = fin.querySelector('[data-vg=prendi]'); if (x) x.focus();
      return true;
    }
    window.addEventListener('hashchange', controllaLink);

    attivo = { tr: tr, tappe: function () { return tappe.slice(); } };
    segna();
    return {
      apri: apri, chiudi: chiudi, controllaLink: controllaLink,
      aggiorna: function () { fin.setAttribute('aria-label', tr('Il mio viaggio')); segna(); if (!fin.hidden) disegna(); },
      tappe: function () { return tappe.slice(); }
    };
  }

  var TESTI = ["Il mio viaggio", "Aggiungi al viaggio", "Togli dal viaggio", "Il viaggio può avere al massimo {n} tappe.",
    "Nessuna tappa per ora: apri una scheda e tocca «Aggiungi al viaggio».", "Le tappe restano solo su questo dispositivo.",
    "Tappe nel viaggio: {n}", "Sposta prima", "Sposta dopo", "Tappe: {n} · circa {km} in linea d'aria (su strada saranno di più).",
    "Percorso più breve", "Percorso riordinato: da {a} a {b} in linea d'aria.", "L'ordine era già il più breve che ho trovato.",
    "Condividi il viaggio", "Collegamento copiato: chi lo apre vede le stesse tappe.", "Stampa", "Svuota", "Togliere tutte le tappe dal viaggio?",
    "Navigatore", "Parti da dove sono", "Google Maps: tratto {n} (tappe {da}–{a})", "qui", "Apri in {app}", "Mappe Apple",
    "Google Maps accetta al massimo 9 tappe intermedie per percorso: il viaggio è diviso in tratti da aprire uno dopo l'altro.",
    "Waze non accetta tappe multiple: porta solo alla prima.",
    "Con il telefono collegato all'auto, il percorso compare da solo in CarPlay o Android Auto.",
    "Orologi e app sportive", "Scarica il percorso (GPX)",
    "Il file GPX si apre con Garmin, Suunto, Coros, Polar, Wahoo, Komoot e Strava; da lì va sull'orologio.",
    "Calendario", "Primo giorno", "Giorni", "Aggiungi al calendario (.ics)",
    "Con un giorno solo, le tappe stanno tutte nella descrizione; con più giorni, un evento per giorno.", "Giorno {n} di {tot}",
    "File pronto: lo trovi tra i download.", "Un viaggio condiviso con te", "Usa questo viaggio", "Aggiungilo al mio viaggio", "No, grazie",
    "Fatto: le tappe sono nel tuo viaggio.", "Chiudi"];

  return {
    MAX: MAX, PER_LINK: PER_LINK, valido: valido, tappa: tappa, pulisci: pulisci, leggi: leggi, scrivi: scrivi,
    aggiungi: aggiungi, togli: togli, sposta: sposta, distanza: distanza, lunghezza: lunghezza, piuBreve: piuBreve,
    google: google, apple: apple, waze: waze, gpx: gpx, ics: ics, testoIcs: testoIcs, piega: piega, prossimoSabato: prossimoSabato,
    giornoValido: giornoValido, link: link, leggiLink: leggiLink, scriviKm: scriviKm, bottone: bottone, collega: collega, TESTI: TESTI
  };
})();
if (typeof module !== 'undefined') module.exports = Viaggio;
