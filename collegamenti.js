/* «Collegamenti» e «Correggi alla fonte»: pezzo comune a tutti gli atlanti (Metodo Atlanti, quarta fase, 24/12/2026; dotazione punti 38 e 43).
   - Collegamenti.app(...): i link alle app migliori, uguali in ogni scheda: Wikipedia nella lingua scelta (anche solo dal codice Wikidata,
     con Special:GoToLinkedPage, se manca il titolo); se in quella lingua la voce non c'è, un'altra lingua SCRITTA nel link: «Wikipedia (English)». Wikidata, iNaturalist (animali e piante osservati lì intorno), secondo il tema;
     eBird per gli uccelli, se l'atlante dà il codice della specie (ebird: 'eurrob1', da Wikidata P3444).
     Le mappe (Google, Apple, Waze, OpenStreetMap, trasporti pubblici) sono già in «Portami lì» (portami.js): qui non si ripetono.
   - Collegamenti.correggi(...): accanto a «Segnala un errore», il link per correggere il dato DOVE NASCE (Wikidata, OpenStreetMap,
     iNaturalist). La nota promette che la correzione torna nell'atlante al giro mensile SOLO con ritorna: true, cioè dove il giro rilegge
     davvero quei dati dalla fonte (Archeologico, 30/12/2026: lo prometteva e non era vero). Niente link se l'identificativo non è valido.
   Semplici link: nessuna affiliazione, nessuna richiesta in rete, nessun dato mandato fuori.
   Come si usa: Collegamenti.app({ qid, wikipedia: { it: 'Titolo', … }, lingueWiki: 'it en', lat, lon, temi: ['inaturalist'] }, tr, lingua)
                lingueWiki = in quali lingue la voce c'è davvero ('' = in nessuna): lo dà strumenti/wiki.py, lingue_voci(). Con il solo qid non si può
                sapere, e chi tocca il link può finire su una pagina d'errore (Terra Viva, 29/12/2026: 65 volte su 100 in italiano): va sempre dato.
                Collegamenti.correggi({ qid, osm: 'node/123' | { tipo: 'way', id: 45 }, inaturalist: 12345, ritorna: true se il giro mensile rilegge quei dati }, tr)
   Le funzioni pure si provano con prove/prova_collegamenti.mjs. */
var Collegamenti = (function () {
  'use strict';
  function sicuro(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  var LINGUE_WIKI = /^[a-z]{2,3}(-[a-z]+)?$/;
  function qidValido(q) { return typeof q === 'string' && /^Q[1-9]\d{0,11}$/.test(q); }
  /* «node/123», «way 45», { tipo: 'relation', id: 7 } → { tipo, id } oppure null */
  function osmValido(o) {
    var tipo, id;
    if (o && typeof o === 'object') { tipo = o.tipo || o.type; id = o.id; }
    else { var m = String(o == null ? '' : o).trim().match(/^(node|way|relation)[\/ ](\d{1,12})$/); if (!m) return null; tipo = m[1]; id = m[2]; }
    tipo = String(tipo || '').toLowerCase(); id = String(id == null ? '' : id);
    return /^(node|way|relation)$/.test(tipo) && /^[1-9]\d{0,11}$/.test(id) ? { tipo: tipo, id: id } : null;
  }
  function taxonValido(t) { return /^[1-9]\d{0,9}$/.test(String(t == null ? '' : t)); }
  /* codice eBird della specie (Wikidata P3444, licenza CC0): lettere minuscole e numeri, es. «eurrob1» */
  function ebirdValido(c) { return typeof c === 'string' && /^[a-z][a-z0-9-]{2,14}$/.test(c); }
  function coordinate(p) {
    var lat = Number(p && p.lat), lon = Number(p && p.lon);
    return p && p.lat != null && p.lon != null && p.lat !== '' && p.lon !== '' && isFinite(lat) && isFinite(lon) &&
      Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0) ? { lat: lat.toFixed(4), lon: lon.toFixed(4) } : null;
  }
  /* Wikipedia nella lingua scelta: il titolo se c'è, altrimenti il salto da Wikidata; se manca nella lingua, nessun link (non si manda in un'altra lingua di nascosto) */
  function wikipedia(p, lingua) {
    lingua = String(lingua || 'it').toLowerCase();
    if (!LINGUE_WIKI.test(lingua)) return '';
    var t = p && p.wikipedia && typeof p.wikipedia === 'object' ? p.wikipedia[lingua] : null;
    if (typeof t === 'string' && t.trim()) return 'https://' + lingua + '.wikipedia.org/wiki/' + encodeURIComponent(t.trim().replace(/ /g, '_'));
    if (p && qidValido(p.qid)) return 'https://www.wikidata.org/wiki/Special:GoToLinkedPage/' + lingua + 'wiki/' + p.qid;
    return '';
  }
  /* le lingue che il link sa nominare, in ordine di preferenza: con le prime dodici, 156 luoghi della Terra Viva restavano senza link (voci solo in persiano,
     slovacco, ceco, indonesiano; 30/12/2026). Fuori apposta le Wikipedie fatte quasi solo di voci automatiche (ceb, war, arz) */
  var NOMI_LINGUE = { it: 'Italiano', en: 'English', es: 'Español', fr: 'Français', ca: 'Català', de: 'Deutsch', pt: 'Português', nl: 'Nederlands', ja: '日本語', zh: '中文', ru: 'Русский', ar: 'العربية',
    fa: 'فارسی', pl: 'Polski', cs: 'Čeština', sk: 'Slovenčina', uk: 'Українська', sv: 'Svenska', no: 'Norsk', da: 'Dansk', fi: 'Suomi', hu: 'Magyar', ro: 'Română', bg: 'Български',
    hr: 'Hrvatski', sr: 'Српски', sl: 'Slovenščina', el: 'Ελληνικά', tr: 'Türkçe', he: 'עברית', hi: 'हिन्दी', ko: '한국어', id: 'Bahasa Indonesia', ms: 'Bahasa Melayu', eu: 'Euskara', gl: 'Galego' };
  function lingueDate(p) {
    var x = p && p.lingueWiki;
    return typeof x === 'string' ? x.split(/[ ,]+/).filter(Boolean) : Array.isArray(x) ? x : null;
  }
  /* la voce da aprire: { nome, url, lingua }, oppure null. Nella lingua scelta se c'è; altrimenti in un'altra, e il nome del link lo dice */
  function voceWikipedia(p, lingua) {
    lingua = String(lingua || 'it').toLowerCase();
    var date = lingueDate(p), titoli = p && p.wikipedia && typeof p.wikipedia === 'object' ? Object.keys(p.wikipedia).filter(function (l) { return typeof p.wikipedia[l] === 'string' && p.wikipedia[l].trim(); }) : [];
    var ci = date ? date.concat(titoli) : titoli, w;
    if (ci.indexOf(lingua) >= 0 || (!date && !titoli.length)) { w = wikipedia(p, lingua); return w ? { nome: 'Wikipedia', url: w, lingua: lingua } : null; }
    var ordine = (lingua === 'ca' ? ['es', 'en'] : ['en', 'es']).concat(['fr', 'it', 'ca'], Object.keys(NOMI_LINGUE));
    for (var i = 0; i < ordine.length; i++) if (ci.indexOf(ordine[i]) >= 0 && (w = wikipedia(p, ordine[i]))) return { nome: 'Wikipedia (' + NOMI_LINGUE[ordine[i]] + ')', url: w, lingua: ordine[i] };
    return null;
  }
  /* tutti gli indirizzi delle app, in ordine; [nome, url, lingua della pagina se è un'altra] */
  function indirizziApp(p, lingua, tr) {
    tr = tr || function (s) { return s; };
    var r = [], w = voceWikipedia(p, lingua), c = coordinate(p), temi = (p && p.temi) || [];
    if (w) r.push([w.nome, w.url, w.nome === 'Wikipedia' ? '' : w.lingua]);
    if (p && qidValido(p.qid)) r.push(['Wikidata', 'https://www.wikidata.org/wiki/' + p.qid]);
    if (c && temi.indexOf('inaturalist') >= 0) r.push([tr('Natura intorno (iNaturalist)'), 'https://www.inaturalist.org/observations?lat=' + c.lat + '&lng=' + c.lon + '&radius=5&subview=grid']);
    if (p && taxonValido(p.inaturalist) && temi.indexOf('specie') >= 0) r.push(['iNaturalist', 'https://www.inaturalist.org/taxa/' + p.inaturalist]);
    if (p && ebirdValido(p.ebird)) r.push(['eBird', 'https://ebird.org/species/' + p.ebird]);
    return r;
  }
  /* in francese prima dei due punti va uno spazio (Archeologico, 26/12/2026) */
  function duePunti() { return typeof document !== 'undefined' && /^fr/i.test((document.documentElement || {}).lang || '') ? '\u00a0: ' : ': '; }
  function app(p, tr, lingua) {
    tr = tr || function (s) { return s; };
    var r = indirizziApp(p, lingua, tr);
    if (!r.length) return '';
    return '<p class="nota collegamenti">' + sicuro(tr('Scopri di più su')) + duePunti() + r.map(function (x) {
      return '<a href="' + sicuro(x[1]) + '"' + (x[2] ? ' hreflang="' + sicuro(x[2]) + '"' : '') + ' target="_blank" rel="noopener noreferrer">' + sicuro(x[0]) + '</a>';
    }).join(' · ') + '</p>';
  }
  /* dove correggere il dato alla fonte; [nome, url] */
  function indirizziCorreggi(p) {
    var r = [], o = osmValido(p && p.osm);
    if (p && qidValido(p.qid)) r.push(['Wikidata', 'https://www.wikidata.org/wiki/' + p.qid]);
    if (o) r.push(['OpenStreetMap', 'https://www.openstreetmap.org/edit?' + o.tipo + '=' + o.id]);
    if (p && taxonValido(p.inaturalist)) r.push(['iNaturalist', 'https://www.inaturalist.org/taxa/' + p.inaturalist]);
    return r;
  }
  function correggi(p, tr) {
    tr = tr || function (s) { return s; };
    var r = indirizziCorreggi(p);
    if (!r.length) return '';
    return '<div class="correggi"><p class="nota">' + sicuro(tr('Correggi alla fonte')) + duePunti() + r.map(function (x) {
      return '<a href="' + sicuro(x[1]) + '" target="_blank" rel="noopener noreferrer">' + sicuro(x[0]) + '</a>';
    }).join(' · ') + '</p><p class="nota correggi-come">' + sicuro(tr(p.ritorna === true ? 'Chiunque può migliorare questi archivi liberi: al prossimo aggiornamento mensile la correzione arriva anche qui.'
      : 'Chiunque può migliorare questi archivi liberi: la correzione serve a tutti quelli che li usano.')) + '</p></div>';
  }
  var TESTI = ['Scopri di più su', 'Natura intorno (iNaturalist)', 'Correggi alla fonte',
    'Chiunque può migliorare questi archivi liberi: al prossimo aggiornamento mensile la correzione arriva anche qui.',
    'Chiunque può migliorare questi archivi liberi: la correzione serve a tutti quelli che li usano.'];
  var Collegamenti = { qidValido: qidValido, osmValido: osmValido, ebirdValido: ebirdValido, wikipedia: wikipedia, voceWikipedia: voceWikipedia, indirizziApp: indirizziApp, app: app,
    indirizziCorreggi: indirizziCorreggi, correggi: correggi, TESTI: TESTI };
  if (typeof module !== 'undefined' && module.exports) module.exports = Collegamenti;
  return Collegamenti;
})();
