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
      fid: Array.isArray(a[10]) && a[10].length === 5 ? a[10] : null, liv: Number(a[11]) || 0, et: a[12] ? String(a[12]).split(' ') : [] };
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
      var dove = senzaAccenti(l.nome + ' ' + (l.an ? l.an.join(' ') + ' ' : '') + (nomePaese ? nomePaese(l.paese) : l.paese) + ' ' + l.paese + ' ' + (nomeMare ? nomeMare(l.mare) : ''));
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
    return { nome: testoSicuro(soprannome, 30), testo: testoSicuro(s.consiglio, 600), utili: (s.utili || []).slice(0, 8),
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
        notaPubblica: typeof v.notaPubblica === 'boolean' ? v.notaPubblica : !!v.condiviso && !!v.nota && typeof v.consiglio !== 'string' };
      if (s.visto || s.voglio || s.voto || s.nota || s.consiglio || s.utili.length || s.data) { segni[id] = s; n++; }
    });
    return {
      versione: 2,
      preferiti: Array.isArray(x.preferiti) ? x.preferiti.map(idSicuro).filter(Boolean).slice(0, 2000) : [],
      confronto: Array.isArray(x.confronto) ? x.confronto.map(idSicuro).filter(Boolean).slice(0, 3) : [],
      viaggi: viaggi,
      segni: segni,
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

  var API = {
    TIPI: TIPI, CERTIFICAZIONI: CERTIFICAZIONI, SERVIZI: SERVIZI, VOCI_FIDUCIA: VOCI_FIDUCIA,
    LIVELLI: LIVELLI, UTILI: UTILI, mutaConsigliata: mutaConsigliata,
    pesiBase: pesiBase, normalizzaPesi: normalizzaPesi, punteggio: punteggio,
    daIndice: daIndice, gpx: gpx, percorsoMappe: percorsoMappe, senzaAccenti: senzaAccenti, km: km, filtra: filtra, vicini: vicini,
    completezza: completezza, adatto: adatto, mesiMigliori: mesiMigliori, oreVolo: oreVolo,
    piedi: piedi, fahrenheit: fahrenheit, fileScheda: fileScheda,
    idSicuro: idSicuro, normalizzaStato: normalizzaStato, copiaVecchia: copiaVecchia, datiDaPubblicare: datiDaPubblicare, motivoErrore: motivoErrore, durataAvviso: durataAvviso, valoriNave: valoriNave, velivolo: velivolo, dataNellaLingua: dataNellaLingua, linguaIniziale: linguaIniziale, giocoProfondo: giocoProfondo, giocoScientifico: giocoScientifico, nomeProtetto: nomeProtetto, proteggiNomi: proteggiNomi,
    nelTempo: nelTempo, decenni: decenni, PRIMA_DEL: PRIMA_DEL
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else radice.L = API;
})(this);
