/* Atlante delle immersioni — funzioni pure, senza DOM: provate da prove/prova_logica.mjs. */
(function (radice) {
  'use strict';

  var TIPI = [
    { id: 's', colore: '#36c5f0', icona: '🌊', nome: 'Siti in mare' },
    { id: 'l', colore: '#7bd88f', icona: '🏞️', nome: 'Laghi, cave e fiumi' },
    { id: 'g', colore: '#c792ea', icona: '🕳️', nome: 'Grotte e cenote' },
    { id: 'r', colore: '#ffb86c', icona: '⚓', nome: 'Relitti' },
    { id: 'c', colore: '#ff6b8b', icona: '🤿', nome: 'Centri immersioni' }
  ];

  var CERTIFICAZIONI = [
    { id: 'nessuna', prof: 0, nome: 'Nessun brevetto' },
    { id: 'ow', prof: 18, nome: 'Open Water (fino a 18 m)' },
    { id: 'aow', prof: 30, nome: 'Advanced (fino a 30 m)' },
    { id: 'deep', prof: 40, nome: 'Deep / ricreativo profondo (fino a 40 m)' },
    { id: 'tec', prof: 100, nome: 'Tecnico (oltre i 40 m)' }
  ];

  var SERVIZI = ['courses', 'rental', 'filling', 'air_filling', 'nitrox_filling', 'trimix_filling', 'oxygen_filling', 'repair', 'boat', 'snorkeling'];

  /* Un record dell'indice (array compatto) diventa un oggetto. fid: le 5 voci del punteggio di fiducia (solo centri). */
  /* Il viaggio come file GPX (Metodo Atlanti, punto 39): punti e percorso nell'ordine del viaggio, per Garmin, Suunto, Komoot, navigatori */
  function xml(s) { return String(s == null ? '' : s).replace(/[<>&'"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]; }); }
  function gpx(nome, punti) {
    var p = punti.filter(function (x) { return isFinite(x.lat) && isFinite(x.lon); });
    var wpt = p.map(function (x) { return '  <wpt lat="' + x.lat.toFixed(6) + '" lon="' + x.lon.toFixed(6) + '"><name>' + xml(x.nome) + '</name>' + (x.desc ? '<desc>' + xml(x.desc) + '</desc>' : '') + '</wpt>'; }).join('\n');
    var rte = p.map(function (x) { return '    <rtept lat="' + x.lat.toFixed(6) + '" lon="' + x.lon.toFixed(6) + '"><name>' + xml(x.nome) + '</name></rtept>'; }).join('\n');
    return '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Atlante delle Immersioni" xmlns="http://www.topografix.com/GPX/1/1">\n' +
      '  <metadata><name>' + xml(nome) + '</name></metadata>\n' + wpt + '\n  <rte><name>' + xml(nome) + '</name>\n' + rte + '\n  </rte>\n</gpx>\n';
  }
  /* Percorso nel navigatore: Google Maps accetta fino a 9 tappe intermedie */
  function percorsoMappe(punti) {
    var p = punti.filter(function (x) { return isFinite(x.lat) && isFinite(x.lon); }).map(function (x) { return x.lat.toFixed(5) + ',' + x.lon.toFixed(5); });
    if (!p.length) return '';
    var fine = p[p.length - 1], mezzo = p.slice(0, -1).slice(0, 9);
    return 'https://www.google.com/maps/dir/?api=1&destination=' + fine + (mezzo.length ? '&waypoints=' + encodeURIComponent(mezzo.join('|')) : '');
  }

  function daIndice(a) {
    return { id: a[0], tipo: a[1], lat: a[2], lon: a[3], nome: a[4], paese: a[5], mare: a[6], prof: a[7] || 0, wiki: !!a[8], apnea: !!a[9],
      fid: Array.isArray(a[10]) && a[10].length === 5 ? a[10] : null, liv: Number(a[11]) || 0, et: a[12] ? String(a[12]).split(' ') : [],
      presso: a[13] && typeof a[13] === 'object' ? a[13] : null };   // luoghi senza nome: centro abitato vicino (strumenti/vicino_a.py)
  }

  /* Maree indicative di un giorno (29/12/2026): dall'altezza oraria del mare di Open-Meteo (sea_level_height_msl, marea compresa,
     griglia di circa 8 km: vicino alla costa è imprecisa e non vale per la navigazione). Massimi e minimi orari del giorno chiesto;
     un estremo al primo o all'ultimo dato non si conta (manca l'ora prima o dopo). Sotto 15 cm di escursione: marea quasi assente. */
  function maree(ore, livelli, giorno) {
    var punti = [], vals = [];
    for (var i = 0; i < (ore || []).length; i++) {
      if (String(ore[i]).slice(0, 10) !== giorno || livelli[i] == null) continue;
      vals.push(livelli[i]);
      if (i === 0 || i === ore.length - 1 || livelli[i - 1] == null || livelli[i + 1] == null) continue;
      var v = livelli[i];
      if (v >= livelli[i - 1] && v > livelli[i + 1]) punti.push({ tipo: 'alta', ora: String(ore[i]).slice(11, 16), livello: v });
      else if (v <= livelli[i - 1] && v < livelli[i + 1]) punti.push({ tipo: 'bassa', ora: String(ore[i]).slice(11, 16), livello: v });
    }
    if (!vals.length) return null;
    var esc = Math.max.apply(null, vals) - Math.min.apply(null, vals);
    return { punti: punti, escursione: Math.round(esc * 100) / 100, quasiAssente: esc < 0.15 };
  }

  /* Livelli di difficoltà (0 = non indicato). */
  var LIVELLI = [
    { id: 1, nome: 'Principiante', nota: 'fino a circa 12 m, adatto anche ai primi brevetti' },
    { id: 2, nome: 'Open Water', nota: 'fino a circa 18 m' },
    { id: 3, nome: 'Avanzato', nota: 'fino a circa 30 m, o corrente' },
    { id: 4, nome: 'Esperto o tecnico', nota: 'oltre 30 m, grotte e cenote, o corrente forte' }
  ];

  /* Muta consigliata dalla temperatura dell'acqua (indicazioni comuni nei manuali; ognuno sente il freddo a modo suo). */
  function mutaConsigliata(c) {
    if (c == null || !isFinite(c)) return '';
    if (c >= 29) return 'Lycra o muta da 1–2 mm';
    if (c >= 26) return 'Muta da 3 mm';
    if (c >= 22) return 'Muta da 5 mm';
    if (c >= 18) return 'Muta da 7 mm';
    if (c >= 10) return 'Semistagna o stagna';
    return 'Muta stagna';
  }

  var UTILI = ['Ingresso facile da riva', 'Serve la barca', 'Parcheggio vicino', 'Docce o spogliatoi', 'Corrente forte', 'Ottima visibilità', 'Adatto ai principianti', 'Molto affollato'];

  /* Punteggio di fiducia: media pesata delle 5 voci calcolate da strumenti/costruisci.py. I pesi li può cambiare l'utente. */
  var VOCI_FIDUCIA = [
    { id: 'identita', nome: 'Identità verificabile', peso: 30 },
    { id: 'freschezza', nome: 'Dati recenti', peso: 25 },
    { id: 'servizi', nome: 'Servizi e sicurezza dichiarati', peso: 20 },
    { id: 'riscontri', nome: 'Riscontri da altre fonti', peso: 15 },
    { id: 'siti', nome: 'Siti d\'immersione vicini', peso: 10 }
  ];
  function pesiBase() { var p = {}; VOCI_FIDUCIA.forEach(function (v) { p[v.id] = v.peso; }); return p; }
  function normalizzaPesi(p) {
    p = p && typeof p === 'object' ? p : {};
    var out = {}, tot = 0;
    VOCI_FIDUCIA.forEach(function (v) { var x = Number(p[v.id]); out[v.id] = isFinite(x) && x >= 0 ? Math.min(100, Math.round(x)) : v.peso; tot += out[v.id]; });
    return tot > 0 ? out : pesiBase();
  }
  function punteggio(fid, pesi) {
    if (!fid) return null;
    var w = normalizzaPesi(pesi), tot = 0, somma = 0;
    VOCI_FIDUCIA.forEach(function (v, i) { tot += w[v.id]; somma += (Number(fid[i]) || 0) * w[v.id]; });
    return Math.round(somma / tot);
  }

  function senzaAccenti(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  /* Distanza in km sul globo. */
  function km(lat1, lon1, lat2, lon2) {
    var r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /* filtro: { tipi: {s:true,...}, testo, paese, profMin, profMax, soloWiki, soloApnea, preferiti: Set|null }
     nomePaese(iso) e nomeMare(n) servono a cercare «Egitto» o «Mar Rosso» nella lingua dell'app. */
  function filtra(luoghi, filtro, nomePaese, nomeMare) {
    var q = senzaAccenti(filtro.testo || '').trim();
    var parole = q ? q.split(/\s+/) : [];
    return luoghi.filter(function (l) {
      if (filtro.tipi && !filtro.tipi[l.tipo]) return false;
      if (filtro.paese && l.paese !== filtro.paese) return false;
      if (filtro.soloWiki && !l.wiki) return false;
      if (filtro.soloApnea && !l.apnea) return false;
      if (filtro.preferiti && !filtro.preferiti.has(l.id)) return false;
      if (filtro.profMin && !(l.prof >= filtro.profMin)) return false;
      if (filtro.livelloMax && (l.tipo === 'c' || !l.liv || l.liv > filtro.livelloMax)) return false;
      if (filtro.segni && !filtro.segni(l.id)) return false;
      if (filtro.fiduciaMin && l.tipo === 'c' && !(punteggio(l.fid, filtro.pesi) >= filtro.fiduciaMin)) return false;
      if (filtro.profMax && l.prof && l.prof > filtro.profMax) return false;
      if (filtro.centro && (l.tipo !== 'c' || !l.et || l.et.indexOf(filtro.centro) < 0)) return false;
      if (filtro.anni && !nelTempo(l, filtro.anni)) return false;   // linea del tempo: solo i relitti affondati in quegli anni
      if (!parole.length) return true;
      var dove = senzaAccenti(l.nome + ' ' + (l.an ? l.an.join(' ') + ' ' : '') + (l.presso ? Object.keys(l.presso).map(function (k) { return l.presso[k]; }).join(' ') + ' ' : '') + (nomePaese ? nomePaese(l.paese) : l.paese) + ' ' + l.paese + ' ' + (nomeMare ? nomeMare(l.mare) : ''));
      return parole.every(function (p) { return dove.indexOf(p) >= 0; });
    });
  }

  /* I più vicini a un punto, del tipo dato (o di tutti), escluso l'id dato. */
  function vicini(luoghi, lat, lon, quanti, tipo, escludi, raggioKm) {
    var out = [];
    for (var i = 0; i < luoghi.length; i++) {
      var l = luoghi[i];
      if ((tipo && l.tipo !== tipo) || l.id === escludi) continue;
      if (Math.abs(l.lat - lat) > (raggioKm || 200) / 111) continue;
      var d = km(lat, lon, l.lat, l.lon);
      if (d <= (raggioKm || 200)) out.push({ luogo: l, km: d });
    }
    out.sort(function (a, b) { return a.km - b.km; });
    return out.slice(0, quanti);
  }

  /* Completezza dei dati di un centro: quanti campi utili sono presenti, spiegata voce per voce.
     Non è un giudizio sulla qualità del centro: dice solo quanto sappiamo. */
  function completezza(det) {
    det = det || {};
    var voci = [
      ['Sito web', !!det.web], ['Telefono', !!det.tel], ['Email', !!det.mail], ['Orari', !!det.orari],
      ['Città', !!det.citta], ['Servizi dichiarati', !!(det.serv && det.serv.length)]
    ];
    var si = voci.filter(function (v) { return v[1]; }).length;
    return { punti: Math.round(si / voci.length * 100), voci: voci };
  }

  /* «Adatto a me?»: confronta la profondità nota del sito con il brevetto e l'esperienza dichiarati. */
  function adatto(luogo, profilo) {
    if (!profilo || !profilo.cert) return { esito: 'profilo', motivi: [] };
    var cert = CERTIFICAZIONI.filter(function (c) { return c.id === profilo.cert; })[0] || CERTIFICAZIONI[0];
    var limite = Math.min(cert.prof, Number(profilo.profMax) || cert.prof);
    var motivi = [];
    if (cert.id === 'nessuna') return { esito: 'no', motivi: [['Serve un brevetto, o un battesimo con un istruttore', 'no']] };
    if (!luogo.prof) motivi.push(['Profondità del sito sconosciuta: chiedi al centro', 'forse']);
    else if (luogo.prof <= limite) motivi.push(['Profondità massima segnata ' + luogo.prof + ' m, entro il tuo limite di ' + limite + ' m', 'si']);
    else motivi.push(['Profondità massima segnata ' + luogo.prof + ' m, oltre il tuo limite di ' + limite + ' m', 'no']);
    if (luogo.tipo === 'g') motivi.push(['Grotta o cenote: in ambiente chiuso servono brevetto e guida specifici', cert.id === 'tec' ? 'forse' : 'no']);
    if (luogo.tipo === 'r' && luogo.prof > 18 && cert.id === 'ow') motivi.push(['Relitto profondo: serve almeno un Advanced', 'no']);
    if ((Number(profilo.immersioni) || 0) < 20) motivi.push(['Meno di 20 immersioni registrate: meglio con una guida', 'forse']);
    var peggiore = motivi.some(function (m) { return m[1] === 'no'; }) ? 'no' : motivi.some(function (m) { return m[1] === 'forse'; }) ? 'forse' : 'si';
    return { esito: peggiore, motivi: motivi };
  }

  /* Mesi migliori da un conteggio di osservazioni per mese (1..12): i mesi sopra la media. */
  function mesiMigliori(conti) {
    var tot = 0, n = 0;
    for (var m = 1; m <= 12; m++) { tot += conti[m] || 0; n++; }
    if (!tot) return [];
    var media = tot / n, out = [];
    for (var k = 1; k <= 12; k++) if ((conti[k] || 0) >= media * 1.15) out.push(k);
    return out;
  }

  /* Tempo prima di volare dopo le immersioni (linee guida DAN/UHMS per immersioni senza decompressione). */
  function oreVolo(immersioni, giorniDiFila, decompressione) {
    if (decompressione) return { ore: 18, oltre: true, nota: 'Immersioni con decompressione: ben oltre 18 ore.' };
    if (immersioni > 1 || giorniDiFila > 1) return { ore: 18, nota: 'Più immersioni al giorno o più giorni di fila.' };
    return { ore: 12, nota: 'Una sola immersione senza decompressione.' };
  }

  /* Conversioni. */
  function piedi(m) { return Math.round(m * 3.28084); }
  function fahrenheit(c) { return Math.round(c * 9 / 5 + 32); }

  /* Indice della scheda (file dati/schede/NNN.json) in cui sta il record di posizione i. */
  function fileScheda(pos, perScheda) { return ('00' + Math.floor(pos / perScheda)).slice(-3); }

  /* Backup: valida e normalizza ciò che arriva da un file. Mai fidarsi del contenuto. */
  function idSicuro(v) { v = String(v == null ? '' : v); return /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : ''; }
  function testoSicuro(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').slice(0, n || 200); }
  /* Lingua all'avvio (Metodo Atlanti, catalano, 25/12/2026): ?lingua=xx in un link vince su tutto; poi la lingua scelta e salvata;
     poi ?avvio=xx, che apre l'app installata (su iPhone l'icona ha una memoria separata da Safari); poi il dispositivo; poi l'inglese. */
  function linguaIniziale(domanda, salvata, dispositivo, valide) {
    var m = String(domanda || '').match(/[?&]lingua=([a-z]{2})(?=[&#]|$)/), a = String(domanda || '').match(/[?&]avvio=([a-z]{2})(?=[&#]|$)/);
    return [m && m[1], salvata, a && a[1], String(dispositivo || '').slice(0, 2).toLowerCase(), 'en'].filter(function (l) { return l && (valide || []).indexOf(l) >= 0; })[0] || 'en';
  }
  /* Giochi propri (punto 35, 25/12/2026), funzioni pure provate da prove/prova_giochi_nuovi.py.
     «Il più profondo»: fra 3 (piccoli) o 4 siti, quale arriva più giù? Le profondità distano almeno 15, 8 o 3 metri secondo l'età;
     solo siti con una profondità credibile (1-200 m), mai i centri. */
  function giocoProfondo(voci, fascia, rng, mescola) {
    var n = fascia === 'piccoli' ? 3 : 4, salto = fascia === 'piccoli' ? 15 : fascia === 'ragazzi' ? 8 : 3, scelti = [];
    var c = mescola(voci.filter(function (l) { return l && l.tipo !== 'c' && l.prof >= 1 && l.prof <= 200 && l.nome; }), rng);
    for (var i = 0; i < c.length && scelti.length < n; i++) {
      if (scelti.every(function (s) { return Math.abs(s.prof - c[i].prof) >= salto; })) scelti.push(c[i]);
    }
    if (scelti.length < n) return null;
    var giu = scelti.reduce(function (a, b) { return b.prof > a.prof ? b : a; });
    return { tipo: 'profondo', testo: 'Qual è il più profondo?', dati: {}, soggetto: giu.id, prof: giu.prof,
      scelte: scelti.map(function (l) { return { id: l.id, testo: l.nome, paese: l.paese, giusta: l === giu }; }) };
  }
  /* «Il nome scientifico»: solo ragazzi e grandi; le risposte sbagliate sono dello stesso gruppo (pesci con pesci…) */
  function giocoScientifico(specie, fascia, rng, mescola, lingua) {
    if (fascia === 'piccoli') return null;
    var c = specie.filter(function (s) { return s && s.sci && s.nomi && s.nomi[lingua]; }); if (!c.length) return null;
    var v = c[Math.floor(rng() * c.length)];
    var altri = mescola(specie.filter(function (s) { return s && s.sci && s.id !== v.id && s.gruppo === v.gruppo && s.sci !== v.sci; }), rng).slice(0, 3);
    if (altri.length < 3) return null;
    return { tipo: 'scientifico', testo: 'Qual è il nome scientifico di {nome}?', dati: { nome: v.nomi[lingua] }, soggetto: v.id,
      scelte: mescola([v].concat(altri), rng).map(function (s) { return { testo: s.sci, giusta: s === v }; }) };
  }
  /* i valori di OpenStreetMap per i relitti (wreck:type, seamark:wreck:category) in parole italiane, poi tradotte con tr()
     (25/12/2026, visto su iPhone: «Tipus de vaixell: ship»). Le categorie nautiche dicono lo stato del relitto, non il tipo di nave.
     Un valore che non c'è resta com'è, con gli spazi al posto dei trattini bassi. */
  var VALORI_NAVE = { ship: 'Nave', boat: 'Barca', submarine: 'Sottomarino', aircraft: 'Aereo', plane: 'Aereo', airplane: 'Aereo',
    battleship: 'Corazzata', barge: 'Chiatta', schooner: 'Goletta', yacht: 'Yacht', sailboat: 'Barca a vela', helicopter: 'Elicottero',
    destroyer: 'Cacciatorpediniere', light_cruiser: 'Incrociatore leggero', cruiser: 'Incrociatore', steamer: 'Piroscafo',
    'paddle steamer': 'Piroscafo a ruote', tug: 'Rimorchiatore', ferry: 'Traghetto', fishing_vessel: 'Peschereccio', tanker: 'Petroliera',
    cargo: 'Nave da carico', car: 'Automobile', train: 'Treno', van: 'Furgone', tractor: 'Trattore', motorbike: 'Motocicletta', digger: 'Escavatore' };
  var VALORI_STATO = { hull_showing: 'Scafo che affiora', hull_visible: 'Scafo visibile', mast_showing: 'Albero che affiora',
    'non-dangerous': 'Non pericoloso per la navigazione', dangerous: 'Pericoloso per la navigazione', distributed_remains: 'Resti sparsi',
    beached: 'Arenato', 'intact_(moored)': 'Intatto, ormeggiato', wrecked: 'Naufragato', protected: 'Protetto' };
  function valoriNave(v) {
    var out = { nave: [], stato: [] };
    String(v == null ? '' : v).split(/[;,]/).forEach(function (x) {
      x = x.trim().replace(/^_+|_+$/g, ''); var k = x.toLowerCase();
      if (!k) return;
      if (VALORI_STATO[k]) out.stato.push(VALORI_STATO[k]);
      else out.nave.push(VALORI_NAVE[k] || x.replace(/_/g, ' '));
    });
    return out;
  }
  /* aerei ed elicotteri sott'acqua o nella palude non «affondano» (25/12/2026, Mi-6 di Charampur): per loro «Data dell'incidente»
     e niente giochi o linea del tempo dei relitti. Vero se uno dei valori di OSM (wreck:type) è un velivolo. */
  function velivolo(v) {
    if (v === 1 || v === true) return true;   // det.velivolo, deciso da strumenti/costruisci.py (tag, nome, descrizione) o a mano
    return String(v == null ? '' : v).split(/[;,]/).some(function (x) { return /^(aircraft|plane|airplane|helicopter)$/.test(x.trim().toLowerCase()); });
  }
  /* una data di OpenStreetMap o Wikidata (AAAA-MM-GG, AAAA-MM o AAAA) scritta nella lingua: «31 maggio 1942», «31 de maig de 1942» */
  var MESI_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  /* le altre forme che si trovano su OSM («13.11.1943», «21-01-1944», «13 July 1994», «January 21, 1944») diventano AAAA-MM-GG;
     con la barra solo se giorno e mese non si possono scambiare (12/03/1944 resta com'è: può essere americano) */
  function dataIso(s) {
    var p = function (n) { return (n < 10 ? '0' : '') + n; }, m;
    if ((m = s.match(/^(\d{4})\.(\d{1,2})\.(\d{1,2})$/))) return m[1] + '-' + p(+m[2]) + '-' + p(+m[3]);
    if ((m = s.match(/^(\d{1,2})[.-](\d{1,2})[.-](\d{4})$/))) return m[3] + '-' + p(+m[2]) + '-' + p(+m[1]);
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) {
      if (+m[1] > 12 && +m[2] <= 12) return m[3] + '-' + p(+m[2]) + '-' + p(+m[1]);
      if (+m[2] > 12 && +m[1] <= 12) return m[3] + '-' + p(+m[1]) + '-' + p(+m[2]);
      return s;
    }
    if ((m = s.match(/^(\d{1,2}) ([A-Za-z]+) (\d{4})$/)) && MESI_EN.indexOf(m[2].toLowerCase()) >= 0) return m[3] + '-' + p(MESI_EN.indexOf(m[2].toLowerCase()) + 1) + '-' + p(+m[1]);
    if ((m = s.match(/^([A-Za-z]+) (\d{1,2}), (\d{4})$/)) && MESI_EN.indexOf(m[1].toLowerCase()) >= 0) return m[3] + '-' + p(MESI_EN.indexOf(m[1].toLowerCase()) + 1) + '-' + p(+m[2]);
    return s;
  }
  function dataNellaLingua(s, lingua) {
    var orig = String(s == null ? '' : s).trim();
    s = dataIso(orig.replace(/^\+/, ''));
    var m = s.match(/^(\d{3,4})-(\d{2})(?:-(\d{2}))?$/);
    if (!m) return orig.replace(/^\+/, '');
    try {
      var d = new Date(Date.UTC(+m[1], +m[2] - 1, m[3] ? +m[3] : 15, 12));
      if (+m[2] < 1 || +m[2] > 12 || (m[3] && d.getUTCDate() !== +m[3])) return orig.replace(/^\+/, '');
      return new Intl.DateTimeFormat(lingua, m[3] ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } : { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
    } catch (e) { return orig.replace(/^\+/, ''); }
  }
  /* quanto resta in vista un avviso (25/12/2026, provato su iPhone): 70 ms per carattere, da 3,2 a 12 secondi */
  function durataAvviso(testo) { return Math.min(12000, Math.max(3200, String(testo == null ? '' : testo).length * 70)); }
  /* perché un invio alla comunità non è riuscito (25/12/2026): «rete» (fetch fallita, segnata da comunita.js), «occupato» (429 e 5xx,
     riprovare più tardi), «rifiutato» (altri 4xx: riprovare subito non basta), «programma» (un nostro errore: mai detto «manca la rete») */
  function motivoErrore(e) {
    if (e && e.rete) return 'rete';
    var s = e && typeof e.stato === 'number' ? e.stato : 0;
    if (s === 429 || s >= 500) return 'occupato';
    if (s >= 400) return 'rifiutato';
    return 'programma';
  }
  /* ciò che va su «Dalla comunità»: solo consiglio, voto, consigli utili e soprannome, mai la nota privata */
  function datiDaPubblicare(s, soprannome, lingua) {
    s = s || {};
    var acqua = etichetteAcqua(s.acqua);
    return { nome: testoSicuro(soprannome, 30), testo: testoSicuro(s.consiglio, 600), utili: (s.utili || []).slice(0, 8 - acqua.length).concat(acqua),
      voto: Math.max(0, Math.min(5, s.voto | 0)), visto: !!s.visto, lingua: String(lingua || '') };
  }
  /* Copie del diario fatte prima del 26/12/2026 («Scarica una copia», formato ocean-atlas-2): si leggono ancora, trasformate nel
     formato del pezzo comune ricordi.js (che le UNISCE a ciò che c'è, invece di sostituire). Ritorna il testo nuovo, o null. */
  function copiaVecchia(testo) {
    var x; try { x = JSON.parse(testo); } catch (e) { return null; }
    if (!x || typeof x !== 'object' || Array.isArray(x) || x.formato !== 'ocean-atlas-2' || !x.dati || typeof x.dati !== 'object' || Array.isArray(x.dati)) return null;
    var st = normalizzaStato(x.dati); delete st.revisione;
    return JSON.stringify({ formato: 'atlanti-ricordi', versione: 1, atlante: 'ocean-atlas-2', data: /^\d{4}-\d{2}-\d{2}/.test(x.creato) ? String(x.creato).slice(0, 30) : '', ricordi: { 'oceanatlas-v2': JSON.stringify(st) } });
  }
  function normalizzaStato(x) {
    x = x && typeof x === 'object' ? x : {};
    var viaggi = Array.isArray(x.viaggi) ? x.viaggi.slice(0, 50).map(function (v) {
      v = v && typeof v === 'object' ? v : {};
      return {
        id: idSicuro(v.id) || ('v' + Math.random().toString(36).slice(2, 9)),
        nome: testoSicuro(v.nome, 80) || 'Viaggio',
        dal: /^\d{4}-\d{2}-\d{2}$/.test(v.dal) ? v.dal : '', al: /^\d{4}-\d{2}-\d{2}$/.test(v.al) ? v.al : '',
        luoghi: Array.isArray(v.luoghi) ? v.luoghi.map(idSicuro).filter(Boolean).slice(0, 100) : [],
        note: testoSicuro(v.note, 2000),
        lista: Array.isArray(v.lista) ? v.lista.slice(0, 60).map(function (c) { return { t: testoSicuro(c && c.t, 120), ok: !!(c && c.ok) }; }).filter(function (c) { return c.t; }) : []
      };
    }) : [];
    var p = x.profilo && typeof x.profilo === 'object' ? x.profilo : null;
    var segni = {}, n = 0, sx = x.segni && typeof x.segni === 'object' && !Array.isArray(x.segni) ? x.segni : {};
    Object.keys(sx).forEach(function (k) {
      var id = idSicuro(k), v = sx[k];
      if (!id || !v || typeof v !== 'object' || n >= 5000) return;
      var s = { visto: !!v.visto, voglio: !!v.voglio, data: /^\d{4}-\d{2}-\d{2}$/.test(v.data) ? v.data : '',
        voto: Math.max(0, Math.min(5, parseInt(v.voto, 10) || 0)), nota: testoSicuro(v.nota, 1000),
        utili: Array.isArray(v.utili) ? v.utili.filter(function (u) { return UTILI.indexOf(u) >= 0; }) : [], condiviso: !!v.condiviso,
        /* dal 25/12/2026 la nota è privata; online va solo il consiglio scritto apposta. Una condivisione di prima aveva pubblicato
           la nota: lo si ricorda (notaPubblica) finché non la si toglie o non la si sostituisce col consiglio, mai copiandola */
        consiglio: testoSicuro(v.consiglio, 600),
        acqua: acquaPulita(v.acqua),
        notaPubblica: typeof v.notaPubblica === 'boolean' ? v.notaPubblica : !!v.condiviso && !!v.nota && typeof v.consiglio !== 'string' };
      if (s.visto || s.voglio || s.voto || s.nota || s.consiglio || s.utili.length || s.data || etichetteAcqua(s.acqua).length) { segni[id] = s; n++; }
    });
    return {
      versione: 2,
      preferiti: Array.isArray(x.preferiti) ? x.preferiti.map(idSicuro).filter(Boolean).slice(0, 2000) : [],
      confronto: Array.isArray(x.confronto) ? x.confronto.map(idSicuro).filter(Boolean).slice(0, 3) : [],
      viaggi: viaggi,
      segni: segni,
      attrezzatura: Array.isArray(x.attrezzatura) ? x.attrezzatura.slice(0, 200).map(normalizzaAttrezzo).filter(Boolean) : [],
      registro: limitaProfili(Array.isArray(x.registro) ? x.registro.slice(0, 5000).map(normalizzaImmersione).filter(Boolean) : []),
      profilo: p ? {
        cert: CERTIFICAZIONI.some(function (c) { return c.id === p.cert; }) ? p.cert : 'ow',
        immersioni: Math.max(0, Math.min(100000, parseInt(p.immersioni, 10) || 0)),
        profMax: Math.max(0, Math.min(200, parseInt(p.profMax, 10) || 0)),
        nome: testoSicuro(p.nome, 60)
      } : null,
      impostazioni: {
        unita: x.impostazioni && x.impostazioni.unita === 'imperiale' ? 'imperiale' : 'metrico',
        tema: x.impostazioni && x.impostazioni.tema === 'chiaro' ? 'chiaro' : 'scuro',
        pesi: normalizzaPesi(x.impostazioni && x.impostazioni.pesi),
        soprannome: testoSicuro(x.impostazioni && x.impostazioni.soprannome, 30),
        regoleAccettate: !!(x.impostazioni && x.impostazioni.regoleAccettate)
      },
      revisione: Math.max(0, parseInt(x.revisione, 10) || 0)
    };
  }

  /* Nomi propri protetti dal traduttore del browser (Metodo Atlanti, punto 3, 25/12/2026): siti, relitti, centri, paesi, mari e
     nomi scientifici vanno in <span translate="no" class="notranslate">, così Chrome o Safari non li traducono («Secca dei Mori»
     non diventa «Moors Shoal»). nomeProtetto: un nome solo; proteggiNomi: un testo (già letto come testo semplice) in cui ogni
     comparsa dei nomi dati, di almeno 3 lettere, resta com'è. Rendono HTML con ogni carattere già sostituito (come esc in app.js). */
  function escH(v) { return String(v == null ? '' : v).replace(/[&<>'"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]; }); }
  function nomeProtetto(n) { return '<span translate="no" class="notranslate">' + escH(n) + '</span>'; }
  function proteggiNomi(testo, nomi) {
    testo = String(testo == null ? '' : testo);
    var lista = (nomi || []).map(function (n) { return String(n == null ? '' : n).trim(); })
      .filter(function (n, i, a) { return n.length >= 3 && a.indexOf(n) === i; })
      .sort(function (x, y) { return y.length - x.length; });
    if (!lista.length || !testo) return escH(testo);
    var re = new RegExp('(' + lista.map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'g');
    return testo.split(re).map(function (pezzo, i) { return i % 2 ? nomeProtetto(pezzo) : escH(pezzo); }).join('');
  }

  /* Linea del tempo dei relitti (punto 40, 25/12/2026). anni = { dal, al, di: { id: anno } } (dati/anni.json).
     Con la linea attiva restano solo i relitti con l'anno fra dal e al; chi non ha l'anno manca solo dalla linea, non dall'atlante. */
  var PRIMA_DEL = 1800;   // prima del 1800 i relitti sono pochi: un gruppo solo
  function nelTempo(l, anni) {
    var a = anni && anni.di ? anni.di[l.id] : null;
    return l.tipo === 'r' && typeof a === 'number' && a >= anni.dal && a <= anni.al;
  }
  /* gruppi per la barra: [{ da, a, n }] — prima del 1800 tutti insieme, poi un gruppo per decennio fino all'ultimo con relitti */
  function decenni(di) {
    var conta = {}, max = PRIMA_DEL - 10, min = Infinity;
    Object.keys(di || {}).forEach(function (k) {
      var a = di[k]; if (typeof a !== 'number' || !isFinite(a)) return;
      var d = a < PRIMA_DEL ? 0 : Math.floor(a / 10) * 10;
      conta[d] = (conta[d] || 0) + 1; if (d > max) max = d; if (a < min) min = a;
    });
    var r = [];
    if (conta[0]) r.push({ da: min, a: PRIMA_DEL - 1, n: conta[0] });
    for (var d = PRIMA_DEL; d <= max; d += 10) r.push({ da: d, a: d + 9, n: conta[d] || 0 });
    return r;
  }

  /* semaforo del mare (27/12/2026). Onde: scala Douglas dell'OMM (fino a 0,5 m «calmo/quasi calmo», fino a 1,25 m «poco mosso»,
     oltre «mosso»). Vento: scala Beaufort (da forza 4, 20 km/h, brezza tesa; da forza 6, 39 km/h, vento fresco); raffiche da 50 km/h.
     È un giudizio sul mare di superficie, non dice se un'immersione si può fare: lo decide il centro. */
  function numeroVero(x) { return typeof x === 'number' && isFinite(x) ? x : null; }
  function statoMare(onde, vento, raffiche) {
    var o = numeroVero(onde), v = numeroVero(vento), r = numeroVero(raffiche);
    if (o === null && v === null) return null;
    if ((o !== null && o > 1.25) || (v !== null && v >= 39) || (r !== null && r >= 50)) return 'mosso';
    if ((o !== null && o > 0.5) || (v !== null && v >= 20)) return 'poco';
    return 'calmo';
  }
  /* le previsioni si chiedono per celle di 0,1 gradi (circa 11 km): siti vicini condividono la stessa domanda */
  function cellaMare(lat, lon) {
    function g(x) { var y = Math.round(x * 10) / 10; return (y === 0 ? 0 : y).toFixed(1); }
    return g(lat) + ',' + g(lon);
  }

  /* ---------- registro delle immersioni (28/12/2026) ----------
     Ogni immersione: { id, luogo (codice dell'atlante o ''), nomeLuogo, lat, lon (se il luogo non è nell'atlante), data, prof (m),
     durata (min), temp (°C sul fondo), vis (m), compagno, note }. Sta nel diario (oceanatlas-v2) e quindi nei «Miei ricordi». */
  function numeroIn(v, min, max, cifre) {
    var x = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(',', '.'));
    if (!isFinite(x) || x < min || x > max) return null;
    var k = Math.pow(10, cifre || 0); return Math.round(x * k) / k;
  }
  function normalizzaImmersione(v) {
    if (!v || typeof v !== 'object') return null;
    var lat = numeroIn(v.lat, -90, 90, 5), lon = numeroIn(v.lon, -180, 180, 5);
    return {
      id: idSicuro(v.id) || ('i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
      luogo: idSicuro(v.luogo), nomeLuogo: testoSicuro(v.nomeLuogo, 120),
      lat: lat !== null && lon !== null ? lat : null, lon: lat !== null && lon !== null ? lon : null,
      data: /^\d{4}-\d{2}-\d{2}$/.test(v.data) ? v.data : '',
      prof: numeroIn(v.prof, 0, 330, 1) || 0, durata: numeroIn(v.durata, 0, 1440, 0) || 0,
      temp: numeroIn(v.temp, -2, 40, 0), vis: numeroIn(v.vis, 0, 100, 0) || 0,
      compagno: testoSicuro(v.compagno, 60), note: testoSicuro(v.note, 600),
      profilo: profiloPulito(v.profilo)
    };
  }
  /* profilo dell'immersione: coppie [secondi, metri], in ordine di tempo, al massimo 200 punti (si salva nel browser e nei «Miei
     ricordi»: deve restare leggero). Se sono di più se ne tiene uno ogni tanto, sempre con il punto più profondo */
  /* lo spazio del browser (circa 5 MB) è comune a tutti gli atlanti dello stesso sito: in tutto il registro al massimo 40.000 punti
     di profilo (circa 400 KB). Fino a 200 immersioni ognuna ne tiene 200; con più immersioni ognuna ne tiene meno, mai meno di 10 */
  var PUNTI_REGISTRO = 40000;
  function limitaProfili(r) {
    var conProfilo = r.filter(function (d) { return d.profilo && d.profilo.length; }).length;
    if (!conProfilo) return r;
    var per = Math.max(10, Math.min(200, Math.floor(PUNTI_REGISTRO / conProfilo)));
    r.forEach(function (d) { if (d.profilo && d.profilo.length > per) d.profilo = profiloPulito(d.profilo, per); });
    return r;
  }
  function profiloPulito(p, massimo) {
    if (!Array.isArray(p)) return [];
    var q = p.filter(function (x) { return Array.isArray(x) && x.length === 2 && isFinite(x[0]) && isFinite(x[1]) && x[0] >= 0 && x[0] <= 86400 && x[1] >= 0 && x[1] <= 330; })
      .map(function (x) { return [Math.round(x[0]), Math.round(x[1] * 10) / 10]; }).sort(function (a, b) { return a[0] - b[0]; });
    var n = Math.max(10, Math.min(200, massimo || 200));
    if (q.length <= n) return q;
    var passo = Math.ceil((q.length - 1) / (n - 3)), fuori = [], fondo = q.reduce(function (m, x) { return x[1] > m[1] ? x : m; }, q[0]);
    q.forEach(function (x, i) { if (i % passo === 0 || i === q.length - 1 || x === fondo) fuori.push(x); });
    return fuori;
  }
  function totaliRegistro(r) {
    var t = { n: 0, minuti: 0, profMax: 0 };
    (r || []).forEach(function (d) { t.n++; t.minuti += d.durata || 0; if ((d.prof || 0) > t.profMax) t.profMax = d.prof; });
    return t;
  }
  /* CSV per Excel, Numbers, Fogli Google: UTF-8 con BOM, virgole, righe CRLF; una cella che comincia con = + - @ diventa testo */
  function cellaCSV(v) {
    var x = String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ');
    if (/^[=+\-@]/.test(x)) x = "'" + x;
    return /[",;]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x;
  }
  function registroCSV(r, nomeDi) {
    var righe = ['numero,data,luogo,profondita_m,durata_min,temperatura_c,visibilita_m,compagno,note'];
    (r || []).forEach(function (d, i) {
      righe.push([i + 1, d.data, nomeDi(d), d.prof || '', d.durata || '', d.temp == null ? '' : d.temp, d.vis || '', d.compagno, d.note].map(cellaCSV).join(','));
    });
    return '\uFEFF' + righe.join('\r\n') + '\r\n';
  }
  /* UDDF 3.2 (Universal Dive Data Format), letto da Subsurface, MacDive, DiveMate e altri: profondità in metri, durata in secondi,
     temperature in kelvin */
  function xml(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function registroUDDF(r, luogoDi, generatore) {
    var siti = {}, nSiti = 0, tuffi = '';
    (r || []).forEach(function (d, i) {
      var l = luogoDi(d) || {}, chiave = (l.nome || '') + '|' + (l.lat == null ? '' : l.lat) + '|' + (l.lon == null ? '' : l.lon), rif = '';
      if (l.nome || l.lat != null) {
        if (!siti[chiave]) siti[chiave] = { id: 'sito' + (++nSiti), l: l };
        rif = '<link ref="' + siti[chiave].id + '"/>';
      }
      tuffi += '<dive id="' + xml(d.id) + '"><informationbeforedive>' + rif + (d.data ? '<datetime>' + d.data + 'T00:00:00</datetime>' : '') +
        '<divenumber>' + (i + 1) + '</divenumber></informationbeforedive><informationafterdive>' +
        (d.prof ? '<greatestdepth>' + d.prof + '</greatestdepth>' : '') + (d.durata ? '<diveduration>' + d.durata * 60 + '</diveduration>' : '') +
        (d.temp != null ? '<lowesttemperature>' + (Math.round((d.temp + 273.15) * 100) / 100) + '</lowesttemperature>' : '') +
        (d.vis ? '<visibility>' + d.vis + '</visibility>' : '') +
        (d.note || d.compagno ? '<notes>' + (d.note ? '<para>' + xml(d.note) + '</para>' : '') + (d.compagno ? '<para>' + xml(d.compagno) + '</para>' : '') + '</notes>' : '') +
        '</informationafterdive>' +   // UDDF 3.2: <samples> sta dentro <dive>, dopo <informationafterdive>
        ((d.profilo || []).length ? '<samples>' + d.profilo.map(function (x) { return '<waypoint><depth>' + x[1] + '</depth><divetime>' + x[0] + '</divetime></waypoint>'; }).join('') + '</samples>' : '') +
        '</dive>\n';
    });
    var sezSiti = Object.keys(siti).map(function (k) {
      var x = siti[k], l = x.l;
      return '<site id="' + x.id + '"><name>' + xml(l.nome || '') + '</name>' + (l.lat != null ? '<geography><latitude>' + l.lat + '</latitude><longitude>' + l.lon + '</longitude></geography>' : '') + '</site>';
    }).join('\n');
    return '<?xml version="1.0" encoding="UTF-8"?>\n<uddf version="3.2.3">\n<generator><name>' + xml(generatore) + '</name><type>logbook</type></generator>\n' +
      '<divesite>\n' + sezSiti + '\n</divesite>\n<profiledata><repetitiongroup id="gruppo1">\n' + tuffi + '</repetitiongroup></profiledata>\n</uddf>\n';
  }
  function deXml(v) { return String(v == null ? '' : v).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'); }
  function tag(t, nome) { var m = t.match(new RegExp('<' + nome + '\\b[^>]*>([\\s\\S]*?)</' + nome + '>')); return m ? deXml(m[1].trim()) : ''; }
  /* legge le immersioni di un file UDDF (anche di altri programmi), con il profilo punto per punto se c'è */
  function leggiUDDF(testo) {
    testo = String(testo || '');
    if (!/<uddf\b/.test(testo)) return [];
    var siti = {};
    (testo.match(/<site\b[\s\S]*?<\/site>/g) || []).forEach(function (s) {
      var id = (s.match(/<site\b[^>]*\bid="([^"]*)"/) || [])[1];
      if (id) siti[id] = { nome: tag(s, 'name'), lat: parseFloat(tag(s, 'latitude')), lon: parseFloat(tag(s, 'longitude')) };
    });
    return (testo.match(/<dive\b[\s\S]*?<\/dive>/g) || []).map(function (t) {
      var dopo = tag(t, 'informationafterdive') || t, ref = (t.match(/<link\s+ref="([^"]*)"/) || [])[1], sito = siti[ref] || {};
      var k = parseFloat(tag(dopo, 'lowesttemperature')), sec = parseFloat(tag(dopo, 'diveduration'));
      var note = (tag(dopo, 'notes').match(/<para>([\s\S]*?)<\/para>/g) || []).map(function (p) { return deXml(p.replace(/<\/?para>/g, '')); }).join(' · ') || tag(dopo, 'notes');
      return normalizzaImmersione({
        data: (tag(t, 'datetime').match(/^\d{4}-\d{2}-\d{2}/) || [''])[0], prof: tag(dopo, 'greatestdepth'),
        durata: isFinite(sec) ? Math.round(sec / 60) : '', temp: isFinite(k) ? Math.round(k - 273.15) : '', vis: tag(dopo, 'visibility'),
        nomeLuogo: sito.nome || '', lat: sito.lat, lon: sito.lon, note: note,
        profilo: (t.match(/<waypoint\b[\s\S]*?<\/waypoint>/g) || []).map(function (w) { return [parseFloat(tag(w, 'divetime')), parseFloat(tag(w, 'depth'))]; })
      });
    }).filter(Boolean);
  }

  /* Subsurface (.ssrf o «esporta XML»): siti in <divesites>, immersioni con durata «42:30 min», profondità «21.4 m», temperatura
     «18.0 C» e campioni <sample time='5:00 min' depth='21.4 m'/> del primo computer subacqueo (29/12/2026) */
  function attr(t, nome) { var m = String(t).match(new RegExp('\\b' + nome + "\\s*=\\s*(['\"])([\\s\\S]*?)\\1")); return m ? deXml(m[2]) : ''; }
  function minSec(v) { var m = String(v || '').match(/(\d+):(\d{2})/); return m ? +m[1] * 60 + +m[2] : (isFinite(parseFloat(v)) ? parseFloat(v) * 60 : NaN); }
  function leggiSubsurface(testo) {
    testo = String(testo || '');
    if (!/<divelog\b/.test(testo)) return [];
    var siti = {};
    (testo.match(/<site\b[^>]*>/g) || []).forEach(function (s) {
      var gps = attr(s, 'gps').split(/\s+/).map(parseFloat);
      siti[attr(s, 'uuid')] = { nome: attr(s, 'name'), lat: gps[0], lon: gps[1] };
    });
    return (testo.match(/<dive\b[\s\S]*?<\/dive>/g) || []).map(function (t) {
      var apri = t.match(/<dive\b[^>]*>/)[0], dc = (t.match(/<divecomputer\b[\s\S]*?<\/divecomputer>/) || [t])[0], sito = siti[attr(apri, 'divesiteid')] || {};
      var profilo = (dc.match(/<sample\b[^>]*>/g) || []).map(function (c) { return [minSec(attr(c, 'time')), parseFloat(attr(c, 'depth'))]; })
        .filter(function (x) { return isFinite(x[0]) && isFinite(x[1]); });
      var maxP = parseFloat(attr((dc.match(/<depth\b[^>]*>/) || [''])[0], 'max')) || profilo.reduce(function (m, x) { return Math.max(m, x[1]); }, 0);
      var acqua = parseFloat(attr((dc.match(/<temperature\b[^>]*>/) || [''])[0], 'water')), sec = minSec(attr(apri, 'duration'));
      return normalizzaImmersione({
        data: attr(apri, 'date'), prof: maxP, durata: isFinite(sec) ? Math.round(sec / 60) : '', temp: isFinite(acqua) ? Math.round(acqua) : '',
        nomeLuogo: sito.nome || '', lat: sito.lat, lon: sito.lon, compagno: tag(t, 'buddy'), note: tag(t, 'notes'), profilo: profilo
      });
    }).filter(Boolean);
  }
  /* Suunto (29/12/2026). Le app nuove (Ocean, EON, D5 nella Suunto app) esportano FIT: li legge leggiFIT. Suunto Dive Manager:
     .sde = zip con un XML <SUUNTO> per immersione (DATE gg.mm.aaaa, TIME, DIVETIMESEC, MAXDEPTH, WATERTEMPMAXDEPTH in °C, SAMPLE con
     SAMPLETIME, DEPTH, TEMPERATURE); DM5 .sml = XML <sml> (DateTime, Duration in secondi, Depth/Max, Sample con Time, Depth e Temperature
     in kelvin; i campioni senza Depth sono di altri sensori). Nomi dei campi dal convertitore pubblico nradov/sdetofit (letto il 29/12/2026). */
  function leggiSuunto(testo) {
    testo = String(testo || '');
    if (/<SUUNTO\b/.test(testo)) return (testo.match(/<SUUNTO\b[\s\S]*?<\/SUUNTO>/g) || []).map(function (t) {
      var d = tag(t, 'DATE').match(/^(\d{1,2})\D(\d{1,2})\D(\d{4})/), sec = parseFloat(tag(t, 'DIVETIMESEC'));
      if (!isFinite(sec)) sec = (parseFloat(tag(t, 'SAMPLECNT')) || 0) * (parseFloat(tag(t, 'SAMPLEINTERVAL')) || 0);
      var acqua = parseFloat(tag(t, 'WATERTEMPMAXDEPTH'));
      return normalizzaImmersione({
        data: d ? d[3] + '-' + ('0' + d[2]).slice(-2) + '-' + ('0' + d[1]).slice(-2) : '', prof: tag(t, 'MAXDEPTH'), durata: sec ? Math.round(sec / 60) : '',
        temp: isFinite(acqua) ? Math.round(acqua) : '',
        profilo: (t.match(/<SAMPLE\b[\s\S]*?<\/SAMPLE>/g) || []).map(function (c) { return [parseFloat(tag(c, 'SAMPLETIME')), parseFloat(tag(c, 'DEPTH'))]; })
      });
    }).filter(Boolean);
    if (/<sml\b/.test(testo)) {
      var testa = tag(testo, 'Header') || testo, campioni = [], temps = [];
      (testo.match(/<Sample\b[\s\S]*?<\/Sample>/g) || []).forEach(function (c) {
        var p = parseFloat(tag(c, 'Depth')), k = parseFloat(tag(c, 'Temperature'));
        if (isFinite(p)) campioni.push([parseFloat(tag(c, 'Time')), p]);
        if (isFinite(p) && isFinite(k) && k > 200) temps.push(k - 273.15);
      });
      var sec = parseFloat(tag(testa, 'Duration')), maxP = parseFloat(tag(tag(testa, 'Depth'), 'Max'));
      return [normalizzaImmersione({
        data: (tag(testa, 'DateTime').match(/^\d{4}-\d{2}-\d{2}/) || [''])[0],
        prof: isFinite(maxP) ? maxP : campioni.reduce(function (m, x) { return Math.max(m, x[1]); }, 0), durata: isFinite(sec) ? Math.round(sec / 60) : '',
        temp: temps.length ? Math.round(Math.min.apply(null, temps)) : '', profilo: campioni
      })].filter(Boolean);
    }
    return [];
  }
  /* uno zip (.sde) aperto nel browser senza librerie: la directory centrale dice nome, metodo (0 salvato, 8 deflate) e posizione di ogni
     voce; le voci compresse le apre DecompressionStream('deflate-raw'). Torna [{ nome, testo }]; [] se non è uno zip leggibile.
     Al massimo 2.000 voci e 20 MB per voce. */
  function apriZip(buffer) {
    try {
      var dv = new DataView(buffer), fine = -1;
      for (var i = dv.byteLength - 22; i >= Math.max(0, dv.byteLength - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { fine = i; break; }
      if (fine < 0) return Promise.resolve([]);
      var quante = Math.min(2000, dv.getUint16(fine + 10, true)), pos = dv.getUint32(fine + 16, true), voci = [];
      for (var k = 0; k < quante; k++) {
        if (dv.getUint32(pos, true) !== 0x02014b50) break;
        var metodo = dv.getUint16(pos + 10, true), compresso = dv.getUint32(pos + 20, true), aperto = dv.getUint32(pos + 24, true), lungN = dv.getUint16(pos + 28, true),
          lungX = dv.getUint16(pos + 30, true), lungC = dv.getUint16(pos + 32, true), locale = dv.getUint32(pos + 42, true);
        var nome = new TextDecoder().decode(new Uint8Array(buffer, pos + 46, lungN));
        pos += 46 + lungN + lungX + lungC;
        if (/\/$/.test(nome) || (metodo !== 0 && metodo !== 8) || compresso > 20 * 1024 * 1024 || aperto > 50 * 1024 * 1024) continue;   // uno zip che dichiara di gonfiarsi troppo non si apre
        var inizio = locale + 30 + dv.getUint16(locale + 26, true) + dv.getUint16(locale + 28, true);
        voci.push({ nome: nome, metodo: metodo, dati: new Uint8Array(buffer, inizio, compresso) });
      }
      return Promise.all(voci.map(function (v) {
        var b = v.metodo === 0 ? Promise.resolve(v.dati) : new Response(new Blob([v.dati]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
        return b.then(function (x) { return { nome: v.nome, testo: new TextDecoder('utf-8').decode(x) }; }, function () { return null; });
      })).then(function (x) { return x.filter(Boolean); }, function () { return []; });
    } catch (e) { return Promise.resolve([]); }
  }

  /* Garmin e altri computer che scrivono FIT (protocollo FIT di Garmin, file binario): dai messaggi «record» (20) profondità (campo 92,
     in mm), temperatura (13) e ora (253); dalla «session» (18) inizio (2) e posizione di partenza (3 e 4, in semicerchi).
     Un file FIT è un'attività: un'immersione per file. Date in UTC (secondi dal 31/12/1989). */
  function leggiFIT(buffer) {
    try {
      var dv = new DataView(buffer), hs = dv.getUint8(0);
      if (dv.byteLength < 14 || (hs !== 12 && hs !== 14) || String.fromCharCode(dv.getUint8(8), dv.getUint8(9), dv.getUint8(10), dv.getUint8(11)) !== '.FIT') return [];
      var fine = Math.min(dv.byteLength, hs + dv.getUint32(4, true)), pos = hs, def = {}, ultimoTs = 0, campioni = [], sessione = {}, fuso = 0;
      var LETTORI = { 0: [1, 'u8'], 1: [1, 's8'], 2: [1, 'u8'], 0x83: [2, 's16'], 0x84: [2, 'u16'], 0x85: [4, 's32'], 0x86: [4, 'u32'], 0x0A: [1, 'u8'], 0x8B: [2, 'u16'], 0x8C: [4, 'u32'] };
      var NULLI = { u8: 0xFF, s8: 0x7F, u16: 0xFFFF, s16: 0x7FFF, u32: 0xFFFFFFFF, s32: 0x7FFFFFFF };
      function valore(p, f, le) {
        var l = LETTORI[f.tipo]; if (!l || l[0] !== f.size) return null;
        var v = l[1] === 'u8' ? dv.getUint8(p) : l[1] === 's8' ? dv.getInt8(p) : l[1] === 'u16' ? dv.getUint16(p, le) : l[1] === 's16' ? dv.getInt16(p, le) : l[1] === 'u32' ? dv.getUint32(p, le) : dv.getInt32(p, le);
        return v === NULLI[l[1]] || (f.tipo >= 0x0A && f.tipo <= 0x8C && f.tipo !== 0x83 && f.tipo !== 0x84 && f.tipo !== 0x85 && f.tipo !== 0x86 && v === 0) ? null : v;
      }
      while (pos < fine) {
        var h = dv.getUint8(pos++), locale, ts = null;
        if (h & 0x80) { locale = (h >> 5) & 3; var off = h & 0x1F; ts = (ultimoTs & ~0x1F) + off + (off < (ultimoTs & 0x1F) ? 32 : 0); }
        else if (h & 0x40) {   // definizione
          var le = dv.getUint8(pos + 1) === 0, glob = dv.getUint16(pos + 2, le), n = dv.getUint8(pos + 4), campi = [];
          pos += 5;
          for (var i = 0; i < n; i++, pos += 3) campi.push({ num: dv.getUint8(pos), size: dv.getUint8(pos + 1), tipo: dv.getUint8(pos + 2) });
          var dev = 0;
          if (h & 0x20) { var nd = dv.getUint8(pos++); for (var j = 0; j < nd; j++, pos += 3) dev += dv.getUint8(pos + 1); }
          def[h & 0x0F] = { le: le, glob: glob, campi: campi, dev: dev };
          continue;
        } else locale = h & 0x0F;
        var d = def[locale]; if (!d) return [];
        var v = {};
        d.campi.forEach(function (f) { v[f.num] = valore(pos, f, d.le); pos += f.size; });
        pos += d.dev;
        if (v[253] != null) { ts = v[253]; } if (ts != null) ultimoTs = ts;
        if (d.glob === 20 && ts != null && v[92] != null) campioni.push({ ts: ts, prof: v[92] / 1000, temp: v[13] });
        if (d.glob === 20 && v[0] != null && v[1] != null && sessione.lat == null) { sessione.lat = v[0]; sessione.lon = v[1]; }
        if (d.glob === 34 && v[5] != null && v[253] != null && Math.abs(v[5] - v[253]) <= 14 * 3600) fuso = v[5] - v[253];   // activity: ora del posto
        if (d.glob === 18) { if (v[2] != null) sessione.inizio = v[2]; if (v[3] != null && v[4] != null) { sessione.lat = v[3]; sessione.lon = v[4]; } }
      }
      if (!campioni.length) return [];
      var t0 = campioni[0].ts, semi = 180 / 2147483648, temps = campioni.map(function (c) { return c.temp; }).filter(function (x) { return x != null; });
      return [normalizzaImmersione({
        data: new Date((t0 + fuso + 631065600) * 1000).toISOString().slice(0, 10),   // la data del posto, se il file la dà
        prof: campioni.reduce(function (m, c) { return Math.max(m, c.prof); }, 0),
        durata: Math.round((campioni[campioni.length - 1].ts - t0) / 60),
        temp: temps.length ? Math.min.apply(null, temps) : '',
        lat: sessione.lat != null ? Math.round(sessione.lat * semi * 1e5) / 1e5 : null, lon: sessione.lon != null ? Math.round(sessione.lon * semi * 1e5) / 1e5 : null,
        profilo: campioni.map(function (c) { return [c.ts - t0, c.prof]; })
      })].filter(Boolean);
    } catch (e) { return []; }
  }

  /* ---------- libretto dell'attrezzatura (29/12/2026) ----------
     Ogni voce: { id, nome, tipo, ultima (data dell'ultimo controllo o rinnovo), ogniMesi (0 = nessuna scadenza), note }. La scadenza è
     ultima + ogniMesi. Gli intervalli proposti sono solo un punto di partenza: valgono il manuale del produttore e la legge del paese. */
  var TIPI_ATTREZZO = [
    { id: 'erogatore', nome: 'Erogatore', mesi: 12 }, { id: 'jacket', nome: 'Jacket (GAV)', mesi: 12 }, { id: 'computer', nome: 'Computer subacqueo', mesi: 12 },
    { id: 'bombola', nome: 'Bombola', mesi: 12 }, { id: 'muta', nome: 'Muta', mesi: 0 }, { id: 'torcia', nome: 'Torcia', mesi: 0 },
    { id: 'visita', nome: 'Visita medica', mesi: 12 }, { id: 'assicurazione', nome: 'Assicurazione subacquea', mesi: 12 }, { id: 'altro', nome: 'Altro', mesi: 0 }
  ];
  function normalizzaAttrezzo(v) {
    if (!v || typeof v !== 'object') return null;
    var tipo = TIPI_ATTREZZO.some(function (t) { return t.id === v.tipo; }) ? v.tipo : 'altro';
    return {
      id: idSicuro(v.id) || ('a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
      nome: testoSicuro(v.nome, 80), tipo: tipo,
      ultima: /^\d{4}-\d{2}-\d{2}$/.test(v.ultima) ? v.ultima : '',
      ogniMesi: Math.min(120, numeroIn(v.ogniMesi, 0, 1e9, 0) || 0),
      note: testoSicuro(v.note, 300)
    };
  }
  /* aggiunge i mesi a una data: il 31 gennaio + 1 mese è l'ultimo giorno di febbraio */
  function piuMesi(data, mesi) {
    var a = +data.slice(0, 4), m = +data.slice(5, 7) - 1 + mesi, g = +data.slice(8, 10);
    a += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    var ultimo = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
    return a + '-' + String(m + 1).padStart(2, '0') + '-' + String(Math.min(g, ultimo)).padStart(2, '0');
  }
  function prossimaScadenza(a) { return a && a.ultima && a.ogniMesi ? piuMesi(a.ultima, a.ogniMesi) : ''; }
  /* 'scaduto', 'presto' (entro 30 giorni), 'ok' o '' se non ha scadenza; oggi è 'AAAA-MM-GG' */
  function statoScadenza(a, oggi) {
    var s = prossimaScadenza(a); if (!s) return '';
    if (s < oggi) return 'scaduto';
    return (Date.parse(s + 'T00:00:00Z') - Date.parse(oggi + 'T00:00:00Z')) / 86400000 <= 30 ? 'presto' : 'ok';
  }
  /* promemoria per il calendario (iCalendar, RFC 5545): un evento di un giorno per ogni scadenza, con un avviso 14 giorni prima.
     Righe CRLF piegate a 75 byte senza spezzare le lettere; ; , e \ protetti */
  function testoICS(v) { return String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function piegaICS(riga) {
    var fuori = [], ora = '', byte = 0;
    Array.from(riga).forEach(function (c) {
      var k = c.codePointAt(0), b = k < 0x80 ? 1 : k < 0x800 ? 2 : k < 0x10000 ? 3 : 4;   // byte in UTF-8, anche per mezza emoji tagliata (3)
      if (byte + b > (fuori.length ? 74 : 75)) { fuori.push(ora); ora = ''; byte = 0; }
      ora += c; byte += b;
    });
    fuori.push(ora);
    return fuori.join('\r\n ');
  }
  function attrezzaturaICS(lista, titoloDi, generatore, adesso) {
    var r = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//' + testoICS(generatore) + '//IT', 'CALSCALE:GREGORIAN'];
    (lista || []).forEach(function (a) {
      var s = prossimaScadenza(a); if (!s) return;
      var giorno = s.replace(/-/g, ''), dopo = piuGiorni(s, 1).replace(/-/g, ''), titolo = testoICS(titoloDi(a));
      r.push('BEGIN:VEVENT', 'UID:' + a.id + '-' + giorno + '@atlante-immersioni', 'DTSTAMP:' + adesso, 'DTSTART;VALUE=DATE:' + giorno, 'DTEND;VALUE=DATE:' + dopo,
        'SUMMARY:' + titolo, a.note ? 'DESCRIPTION:' + testoICS(a.note) : '', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P14D', 'DESCRIPTION:' + titolo, 'END:VALARM', 'END:VEVENT');
    });
    r.push('END:VCALENDAR');
    return r.filter(Boolean).map(piegaICS).join('\r\n') + '\r\n';
  }
  function piuGiorni(data, n) { return new Date(Date.parse(data + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }

  /* ---------- corallo sotto stress (29/12/2026) ----------
     NOAA Coral Reef Watch, livello d'allerta per lo sbiancamento (Bleaching Alert Area, massimo degli ultimi 7 giorni, griglia di 5 km)
     letto da ERDDAP di PacIOOS. Si chiede un quadratino intorno al sito e vale il livello più alto fra i punti d'acqua: 0 nessuno
     stress, 1 sorveglianza, 2 avviso, 3 allerta 1, 4 allerta 2; 251 è terra o dato mancante. */
  function allertaCorallo(j) {
    var t = j && j.table; if (!t || !Array.isArray(t.columnNames) || !Array.isArray(t.rows)) return null;
    var k = -1; t.columnNames.forEach(function (c, i) { if (/^CRW_BAA/.test(c)) k = i; });
    var it = t.columnNames.indexOf('time'); if (k < 0 || it < 0) return null;
    var meglio = null;
    t.rows.forEach(function (r) { var v = r[k]; if (typeof v === 'number' && v >= 0 && v <= 4 && (!meglio || v > meglio.livello)) meglio = { livello: v, data: String(r[it]).slice(0, 10) }; });
    return meglio && /^\d{4}-\d{2}-\d{2}$/.test(meglio.data) ? meglio : null;
  }

  /* fondale nella zona secondo GEBCO (griglia di circa 450 m): profondità in metri, null se la griglia dice terra o la risposta è strana */
  function fondaleGebco(testo) {
    var m = String(testo || '').match(/value_list\s*=\s*'(-?\d+(?:\.\d+)?)'/);
    if (!m) return null;
    var v = -parseFloat(m[1]);
    return v >= 1 && v <= 10994 ? Math.round(v) : null;
  }

  /* «Com'era l'acqua» (28/12/2026): visibilità, corrente e temperatura sul fondo. Nel diario stanno in segno.acqua; online vanno come
     etichette leggibili dentro «utili» del consiglio (le regole di Firestore accettano già fino a 8 testi), così non si cambia il server.
     Un'app di prima le mostra come testo italiano; questa le riconosce e le traduce. */
  var VIS_ACQUA = ['meno di 5 m', '5–10 m', '10–20 m', '20–30 m', 'oltre 30 m'], CORR_ACQUA = ['nessuna', 'debole', 'forte'];
  function acquaPulita(a) {
    a = a && typeof a === 'object' ? a : {};
    var v = parseInt(a.vis, 10), c = parseInt(a.corr, 10), t = numeroIn(a.temp, -2, 40, 0);
    return { vis: v >= 0 && v < VIS_ACQUA.length ? v : '', corr: c >= 0 && c < CORR_ACQUA.length ? c : '', temp: t };
  }
  function etichetteAcqua(a) {
    a = acquaPulita(a); var r = [];
    if (a.vis !== '') r.push('Visibilità: ' + VIS_ACQUA[a.vis]);
    if (a.corr !== '') r.push('Corrente: ' + CORR_ACQUA[a.corr]);
    if (a.temp != null) r.push('Acqua sul fondo: ' + a.temp + ' °C');
    return r;
  }
  function leggiAcqua(utili) {
    var a = { vis: '', corr: '', temp: null }, trovato = false;
    (utili || []).forEach(function (u) {
      u = String(u); var m;
      if ((m = u.match(/^Visibilità: (.+)$/)) && VIS_ACQUA.indexOf(m[1]) >= 0) { a.vis = VIS_ACQUA.indexOf(m[1]); trovato = true; }
      else if ((m = u.match(/^Corrente: (.+)$/)) && CORR_ACQUA.indexOf(m[1]) >= 0) { a.corr = CORR_ACQUA.indexOf(m[1]); trovato = true; }
      else if ((m = u.match(/^Acqua sul fondo: (-?\d+) °C$/)) && numeroIn(m[1], -2, 40, 0) !== null) { a.temp = +m[1]; trovato = true; }
    });
    return trovato ? a : null;
  }
  function soloUtili(utili) { return (utili || []).filter(function (u) { return !/^(Visibilità|Corrente|Acqua sul fondo): /.test(String(u)); }); }

  var API = {
    TIPI: TIPI, CERTIFICAZIONI: CERTIFICAZIONI, SERVIZI: SERVIZI, VOCI_FIDUCIA: VOCI_FIDUCIA,
    LIVELLI: LIVELLI, UTILI: UTILI, mutaConsigliata: mutaConsigliata,
    pesiBase: pesiBase, normalizzaPesi: normalizzaPesi, punteggio: punteggio,
    daIndice: daIndice, gpx: gpx, percorsoMappe: percorsoMappe, senzaAccenti: senzaAccenti, km: km, filtra: filtra, vicini: vicini,
    completezza: completezza, adatto: adatto, mesiMigliori: mesiMigliori, oreVolo: oreVolo,
    piedi: piedi, fahrenheit: fahrenheit, fileScheda: fileScheda,
    idSicuro: idSicuro, normalizzaStato: normalizzaStato, copiaVecchia: copiaVecchia, datiDaPubblicare: datiDaPubblicare, motivoErrore: motivoErrore, durataAvviso: durataAvviso, valoriNave: valoriNave, velivolo: velivolo, dataNellaLingua: dataNellaLingua, linguaIniziale: linguaIniziale, giocoProfondo: giocoProfondo, giocoScientifico: giocoScientifico, nomeProtetto: nomeProtetto, proteggiNomi: proteggiNomi,
    nelTempo: nelTempo, decenni: decenni, PRIMA_DEL: PRIMA_DEL, statoMare: statoMare, cellaMare: cellaMare, maree: maree,
    normalizzaImmersione: normalizzaImmersione, totaliRegistro: totaliRegistro, registroCSV: registroCSV, registroUDDF: registroUDDF, leggiUDDF: leggiUDDF, leggiSubsurface: leggiSubsurface, leggiFIT: leggiFIT, leggiSuunto: leggiSuunto, apriZip: apriZip, TIPI_ATTREZZO: TIPI_ATTREZZO, normalizzaAttrezzo: normalizzaAttrezzo, prossimaScadenza: prossimaScadenza, statoScadenza: statoScadenza, attrezzaturaICS: attrezzaturaICS, allertaCorallo: allertaCorallo, profiloPulito: profiloPulito, fondaleGebco: fondaleGebco,
    VIS_ACQUA: VIS_ACQUA, CORR_ACQUA: CORR_ACQUA, etichetteAcqua: etichetteAcqua, leggiAcqua: leggiAcqua, soloUtili: soloUtili
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else radice.L = API;
})(this);
