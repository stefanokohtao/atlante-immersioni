/* Giochi e carte da collezionare: pezzo comune a tutti gli atlanti (Metodo Atlanti, seconda fase, 23/12/2026; dotazione punto 35).
   Il motore è uguale per tutti; ogni atlante gli dice solo com'è fatto il suo elenco e può aggiungere giochi suoi.
   - Tre fasce: piccoli (6-8 anni: 3 risposte, la voce legge la domanda), ragazzi (9-12: 4 risposte), grandi (4 risposte più difficili).
   - Giochi pronti per ogni atlante: «In che paese?» (con bandierine), «Più a nord», «Più antico» (se ci sono gli anni),
     «Caccia sul globo» (tocca la mappa: fuochino o acqua, con la direzione), «Mistero del giorno» (tre indizi, uguale per tutti quel giorno).
   - Album di carte: comuni, non comuni, rare, leggendarie. La rarità viene dai dati veri (l'atlante dice quanto è rara ogni voce).
   - Da soli o fino a 4 squadre; sfida un amico con un link che contiene solo la sfida.
   - Mai acquisti, pubblicità, premi in denaro, classifiche online; punti e album restano sul dispositivo.
   Come si usa: Giochi.collega({...}) (vedi app.js del modello). Le funzioni pure si provano con prove/prova_giochi.mjs. */
var Giochi = (function () {
  'use strict';

  /* ---------- caso ripetibile: la stessa sfida dà le stesse domande ---------- */
  /* in francese prima dei due punti va uno spazio (Archeologico, 26/12/2026) */
  function duePunti() { return typeof document !== 'undefined' && /^fr/i.test((document.documentElement || {}).lang || '') ? '\u00a0: ' : ': '; }
  function caso(seme) {
    var a = (Number(seme) >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function mescola(lista, rng) {
    var l = (lista || []).slice(), i, j, x;
    for (i = l.length - 1; i > 0; i--) { j = Math.floor(rng() * (i + 1)); x = l[i]; l[i] = l[j]; l[j] = x; }
    return l;
  }
  function numeroDelGiorno(d) {
    d = d || new Date();
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  }

  /* ---------- rarità dai dati veri ----------
     quanto: v => numero (più alto = più raro: per esempio 1 / osservazioni, oppure anni di età).
     Dal più comune al più raro: 60% comuni, 25% non comuni, 12% rare, 3% leggendarie. Le voci senza numero sono comuni.
     Chi non ha il dato dà null, mai 0: se più della metà delle voci ha lo stesso numero diventano tutte rare (Terra Viva: 1.597 vulcani senza eruzioni note). */
  var QUOTE = [0.60, 0.85, 0.97];
  function rarita(voci, quanto, id) {
    id = id || function (v) { return v.id; };
    var con = [], fuori = {};
    voci.forEach(function (v) { var q = Number(quanto(v)); fuori[id(v)] = 0; if (quanto(v) != null && quanto(v) !== '' && isFinite(q)) con.push({ k: id(v), q: q }); });
    con.sort(function (a, b) { return a.q - b.q; });
    con.forEach(function (x, i) {
      var p = (i + 0.5) / con.length;
      fuori[x.k] = p < QUOTE[0] ? 0 : p < QUOTE[1] ? 1 : p < QUOTE[2] ? 2 : 3;
    });
    /* a pari numero, pari rarità: si prende la più alta (nessuno resta comune per caso d'ordine) */
    var perValore = {};
    con.forEach(function (x) { perValore[x.q] = Math.max(perValore[x.q] || 0, fuori[x.k]); });
    con.forEach(function (x) { fuori[x.k] = perValore[x.q]; });
    return fuori;
  }
  var RARITA = ['Comune', 'Non comune', 'Rara', 'Leggendaria'];

  /* ---------- bandierine e paesi (come nella ricerca, senza dipendere da ricerca.js) ---------- */
  function sigla(c) { c = String(c || '').trim().toLowerCase(); return /^[a-z]{2}$/.test(c) ? c : ''; }
  function emoji(c) { c = sigla(c); return c ? String.fromCodePoint(0x1F1E6 + c.charCodeAt(0) - 97, 0x1F1E6 + c.charCodeAt(1) - 97) : ''; }
  var nomi = {};
  function nomePaese(c, lingua) {
    c = sigla(c); if (!c) return '';
    try { nomi[lingua] = nomi[lingua] || new Intl.DisplayNames([lingua], { type: 'region' }); return nomi[lingua].of(c.toUpperCase()); } catch (e) { return c.toUpperCase(); }
  }
  /* continente di un paese (codice ISO), per il traguardo «tutti i continenti». Centro America e Caraibi stanno col Nord America;
     i paesi a cavallo stanno dove li mette l'ONU (Russia in Europa; Turchia, Cipro e Caucaso in Asia). L'Antartide non conta. */
  var CONTINENTI = {
    africa: 'dz ao bj bw bf bi cv cm cf td km cg cd ci dj eg gq er sz et ga gm gh gn gw ke ls lr ly mg mw ml mr mu yt ma mz na ne ng re rw sh st sn sc sl so za ss sd tz tg tn ug eh zm zw io',
    asia: 'af am az bh bd bt bn kh cn cy ge hk in id ir iq il jp jo kz kw kg la lb mo my mv mn mm np kp om pk ps ph qa sa sg kr lk sy tw tj th tl tr tm ae uz vn ye',
    europa: 'al ad at by be ba bg hr cz dk ee fo fi fr de gi gr gg hu is ie im it je lv li lt lu mt md mc me nl mk no pl pt ro ru sm rs sk si es sj se ch ua gb va ax xk',
    nordamerica: 'ai ag aw bs bb bz bm bq vg ca ky cr cu cw dm do sv gl gd gp gt ht hn jm mq mx ms ni pa pr bl kn lc mf pm vc sx tt tc us vi',
    sudamerica: 'ar bo br cl co ec fk gf gy py pe sr uy ve gs',
    oceania: 'as au ck fj pf gu ki mh fm nr nc nz nu nf mp pw pg pn ws sb tk to tv vu wf um cx cc'
  }, DOVE = {};
  Object.keys(CONTINENTI).forEach(function (k) { CONTINENTI[k].split(' ').forEach(function (s) { DOVE[s] = k; }); });
  function continente(c) { return DOVE[sigla(c)] || ''; }
  function km(a, b) {
    var r = Math.PI / 180, x = Math.pow(Math.sin((b.lat - a.lat) * r / 2), 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.pow(Math.sin((b.lon - a.lon) * r / 2), 2);
    return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(x)));
  }
  function direzione(da, a) {
    var dy = a.lat - da.lat, dx = ((a.lon - da.lon + 540) % 360 - 180) * Math.cos((da.lat + a.lat) / 2 * Math.PI / 180);
    return ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ovest', 'ovest', 'nord-ovest'][(Math.round(Math.atan2(dx, dy) * 180 / Math.PI / 45) + 8) % 8];
  }

  /* ---------- domande ----------
     come: { id, nome(v), sigla(v), lat(v), lon(v), anno(v) facoltativo, indizi(v) => [3 frasi] facoltativo, lingua }
     Ogni domanda: { tipo, testo, dati, scelte: [{ testo, bandiera?, giusta }], soggetto: id della carta in palio, spiega } */
  var QUANTE = { piccoli: 3, ragazzi: 4, grandi: 4 };
  /* sceglie n voci lontane fra loro almeno «salto» (in gradi o anni); se l'atlante è piccolo, il salto si dimezza fino a 4 volte */
  function distanti(c, n, salto, valore) {
    for (var giro = 0; giro < 5; giro++, salto /= 2) {
      var scelti = [];
      for (var i = 0; i < c.length && scelti.length < n; i++)
        if (scelti.every(function (w) { return Math.abs(valore(w) - valore(c[i])) >= salto; })) scelti.push(c[i]);
      if (scelti.length >= n) return scelti;
    }
    return [];
  }
  function campo(come, k, v) { return come[k] ? come[k](v) : v[k]; }
  function conPosto(voci, come) {
    return voci.filter(function (v) { var a = Number(campo(come, 'lat', v)), b = Number(campo(come, 'lon', v)); return campo(come, 'lat', v) != null && isFinite(a) && isFinite(b); });
  }
  var FARE = {
    /* In che paese si trova? Per i grandi le risposte sbagliate sono i paesi vicini (più difficile). */
    paese: function (voci, fascia, rng, come) {
      var buone = voci.filter(function (v) { return sigla(campo(come, 'sigla', v)); });
      var paesi = {}; buone.forEach(function (v) { var s = sigla(campo(come, 'sigla', v)); (paesi[s] = paesi[s] || []).push(v); });
      var sig = Object.keys(paesi); if (sig.length < QUANTE[fascia]) return null;
      var v = buone[Math.floor(rng() * buone.length)], giusta = sig.indexOf(sigla(campo(come, 'sigla', v))) >= 0 ? sigla(campo(come, 'sigla', v)) : '';
      /* se la voce sta in più paesi (come.paesi, per esempio un animale o un vino), nessuno di questi può uscire come risposta «sbagliata» */
      var suoi = (come.paesi ? come.paesi(v) || [] : []).map(sigla);
      var altri = sig.filter(function (s) { return s !== giusta && suoi.indexOf(s) < 0; });
      if (altri.length < QUANTE[fascia] - 1) return null;
      if (fascia === 'grandi' && isFinite(Number(campo(come, 'lat', v)))) {
        var qui = { lat: Number(campo(come, 'lat', v)), lon: Number(campo(come, 'lon', v)) };
        var vic = function (s) { var w = conPosto(paesi[s], come)[0]; return w ? km(qui, { lat: Number(campo(come, 'lat', w)), lon: Number(campo(come, 'lon', w)) }) : 1e9; };
        altri = altri.map(function (s) { return { s: s, d: vic(s) + rng() * 300 }; }).sort(function (a, b) { return a.d - b.d; }).map(function (x) { return x.s; });
      } else altri = mescola(altri, rng);
      var scelte = mescola([giusta].concat(altri.slice(0, QUANTE[fascia] - 1)), rng);
      return { tipo: 'paese', testo: 'In che paese si trova {nome}?', dati: { nome: campo(come, 'nome', v) }, soggetto: campo(come, 'id', v),
        scelte: scelte.map(function (s) { return { testo: nomePaese(s, come.lingua || 'it'), bandiera: emoji(s), giusta: s === giusta }; }) };
    },
    /* Quale è più a nord? (per i piccoli luoghi molto lontani fra loro, per i grandi vicini) */
    nord: function (voci, fascia, rng, come) {
      var scelti = distanti(mescola(conPosto(voci, come), rng), QUANTE[fascia], fascia === 'piccoli' ? 15 : fascia === 'ragazzi' ? 6 : 1.5,
        function (v) { return Number(campo(come, 'lat', v)); });
      if (scelti.length < QUANTE[fascia]) return null;
      var top = scelti.slice().sort(function (a, b) { return Number(campo(come, 'lat', b)) - Number(campo(come, 'lat', a)); })[0];
      return { tipo: 'nord', testo: 'Quale di questi è più a nord?', dati: {}, soggetto: campo(come, 'id', top),
        scelte: scelti.map(function (v) { return { testo: campo(come, 'nome', v), bandiera: emoji(campo(come, 'sigla', v)), giusta: v === top, id: campo(come, 'id', v) }; }) };
    },
    /* Quale è più antico? Solo se l'atlante dà gli anni. */
    tempo: function (voci, fascia, rng, come) {
      if (!come.anno) return null;
      var c = mescola(voci.filter(function (v) { return come.anno(v) !== null && come.anno(v) !== '' && isFinite(Number(come.anno(v))); }), rng);
      var scelti = distanti(c, QUANTE[fascia], fascia === 'piccoli' ? 500 : fascia === 'ragazzi' ? 150 : 30, function (v) { return Number(come.anno(v)); });
      if (scelti.length < QUANTE[fascia]) return null;
      var primo = scelti.slice().sort(function (a, b) { return Number(come.anno(a)) - Number(come.anno(b)); })[0];
      return { tipo: 'tempo', testo: 'Quale di questi è il più antico?', dati: {}, soggetto: campo(come, 'id', primo),
        scelte: scelti.map(function (v) { return { testo: campo(come, 'nome', v), bandiera: emoji(campo(come, 'sigla', v)), giusta: v === primo, id: campo(come, 'id', v) }; }) };
    },
    /* Caccia sul globo: trova il posto toccando la mappa (3 tentativi) */
    caccia: function (voci, fascia, rng, come) {
      var c = conPosto(voci, come); if (!c.length) return null;
      var v = c[Math.floor(rng() * c.length)];
      return { tipo: 'caccia', testo: 'Trova sulla mappa: {nome}', dati: { nome: campo(come, 'nome', v) }, soggetto: campo(come, 'id', v),
        posto: { lat: Number(campo(come, 'lat', v)), lon: Number(campo(come, 'lon', v)) }, dove: String(campo(come, 'luogo', v) || ''), tentativi: 0, scelte: [] };
    }
  };
  /* Voci adatte alla fascia: ai piccoli solo le carte comuni, ai ragazzi fino alle rare, ai grandi tutte.
     Se ne restano troppo poche (meno di 30) si usano tutte. rar = { id: 0..3 } come da rarita(). */
  var MASSIMA = { piccoli: 0, ragazzi: 2, grandi: 3 };
  function perFascia(voci, rar, fascia, id, scelta) {
    /* l'atlante può dire quali voci conosce la fascia (per esempio la Fauna: animali famosi, non solo molto osservati).
       scelta = la funzione per questa fascia (perPiccoli o perRagazzi) */
    if (scelta && fascia !== 'grandi') { var noti = voci.filter(scelta); if (noti.length >= 30) return noti; }
    if (!rar) return voci;
    var m = MASSIMA[fascia || 'ragazzi'], fuori = voci.filter(function (v) { return (rar[id(v)] || 0) <= m; });
    return fuori.length >= 30 ? fuori : voci;
  }
  /* Mistero del giorno: la stessa voce per tutti in quel giorno, tre indizi, poi le risposte. */
  function mistero(voci, come, giorno, fascia) {
    if (!come.indizi) return null;
    var buone = voci.filter(function (v) { var x = come.indizi(v); return x && x.length >= 3; });
    if (buone.length < QUANTE[fascia || 'ragazzi']) return null;
    var rng = caso(giorno * 7919 + 17), v = buone[Math.floor(rng() * buone.length)];
    /* se l'atlante dice il gruppo (come.gruppo), le risposte sbagliate sono prima dello stesso gruppo: così il primo indizio non basta */
    var gr = come.gruppo ? come.gruppo(v) : null;
    var altri = mescola(buone.filter(function (w) { return w !== v; }), rng);
    if (gr != null) altri = altri.filter(function (w) { return come.gruppo(w) === gr; }).concat(altri.filter(function (w) { return come.gruppo(w) !== gr; }));
    altri = altri.slice(0, QUANTE[fascia || 'ragazzi'] - 1);
    return { tipo: 'mistero', testo: 'Mistero del giorno: chi sono?', dati: {}, indizi: come.indizi(v).slice(0, 3), soggetto: campo(come, 'id', v),
      scelte: mescola([v].concat(altri), rng).map(function (w) { return { testo: campo(come, 'nome', w), giusta: w === v }; }) };   // niente bandierine: svelerebbero il mistero
  }
  /* Una partita: n domande, tipi misti fra quelli scelti, stesse domande con lo stesso seme. */
  /* mai oggetto[nome] con un nome arrivato da un link: «#sfida=constructor.1.grandi» trovava Object.prototype.constructor (Giochi del Mondo, 29/12/2026) */
  function proprio(o, k) { return o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null; }
  function partita(voci, come, o) {
    var rng = caso(o.seme), tipi = o.tipi || Object.keys(FARE), extra = o.extra || {}, fuori = [], prove = 0;
    while (fuori.length < (o.quante || 6) && prove++ < 200) {
      var t = tipi[fuori.length % tipi.length], fn = proprio(extra, t) || proprio(FARE, t);   // un gioco dell'atlante con lo stesso nome sostituisce quello pronto
      var d = fn ? fn(voci, o.fascia || 'ragazzi', rng, come) : null;
      if (d && fuori.every(function (x) { return chiave(x) !== chiave(d); })) fuori.push(d);
    }
    return fuori;
  }
  /* due domande sono «la stessa» se mettono in palio la stessa carta; se non c'è carta (soggetto null, per esempio un quiz di sicurezza) conta il testo */
  function chiave(d) { return d.soggetto != null ? 'c:' + d.soggetto : 't:' + d.testo + JSON.stringify(d.dati || {}); }
  /* Stelle della caccia: più vicino e al primo colpo = più stelle. Per i piccoli il cerchio è più largo. */
  var CERCHIO = { piccoli: 1000, ragazzi: 600, grandi: 250 };
  function caccia(d, tocco, fascia) {
    d.tentativi++;
    var k = Math.round(km(tocco, d.posto)), preso = k <= CERCHIO[fascia || 'ragazzi'];
    if (preso) return { fatto: true, stelle: 4 - d.tentativi, km: k };
    if (d.tentativi >= 3) return { fatto: true, stelle: 0, km: k };
    return { fatto: false, km: k, caldo: k < CERCHIO[fascia || 'ragazzi'] * 3, verso: direzione(tocco, d.posto) };
  }

  /* ---------- album sul dispositivo ---------- */
  function album(prefisso, deposito) {
    deposito = deposito || (typeof localStorage !== 'undefined' ? localStorage : null);
    var k = prefisso + '-album', carte = {};
    try { carte = JSON.parse(deposito.getItem(k)) || {}; } catch (e) { carte = {}; }
    function salva() { try { deposito.setItem(k, JSON.stringify(carte)); } catch (e) {} }
    return {
      vinci: function (id) { if (id == null || carte[id]) return false; carte[id] = Date.now(); salva(); return true; },
      ha: function (id) { return !!carte[id]; },
      quante: function () { return Object.keys(carte).length; },
      tutte: function () { return Object.keys(carte); },
      svuota: function () { carte = {}; salva(); }
    };
  }
  /* Traguardi: paesi e continenti visti con le carte, collezione completa per ogni rarità.
     I continenti possibili sono quelli che hanno almeno una voce nell'atlante: il traguardo si può sempre raggiungere. */
  function traguardi(a, voci, come, rar) {
    var paesi = {}, cont = {}, contTutti = {}, per = [0, 0, 0, 0], tot = [0, 0, 0, 0];
    voci.forEach(function (v) {
      var id = campo(come, 'id', v), r = rar ? rar[id] || 0 : 0, s = sigla(campo(come, 'sigla', v)), k = continente(s); tot[r]++;
      if (k) contTutti[k] = 1;
      if (a.ha(id)) { per[r]++; if (s) paesi[s] = 1; if (k) cont[k] = 1; }
    });
    return { paesi: Object.keys(paesi).length, continenti: Object.keys(cont).length, totContinenti: Object.keys(contTutti).length, perRarita: per, totRarita: tot,
      completa: per.map(function (n, i) { return tot[i] > 0 && n === tot[i]; }) };
  }
  /* Domande «in fila» (d.ordina = true): le scelte hanno posto 0..n-1 (il loro posto nella fila giusta) e, facoltativo, «dopo»
     (testo mostrato dopo la risposta, es. «1452»). filaValida controlla i posti; filaGiusta dice se i tocchi (indici delle scelte) sono nell'ordine giusto. */
  function filaValida(d) {
    if (!d || !d.ordina || !Array.isArray(d.scelte) || d.scelte.length < 2) return false;
    var posti = d.scelte.map(function (s) { return s.posto; }).sort(function (a, b) { return a - b; });
    return posti.every(function (x, i) { return x === i; });
  }
  function filaGiusta(d, tocchi) {
    return tocchi.length === d.scelte.length && tocchi.every(function (i, k) { return d.scelte[i].posto === k; });
  }
  /* Suono di una domanda (per esempio il verso di un animale): d.suono = { src: [{ url, tipo: 'audio/mpeg' }, …], credito: 'testo già tradotto', link: 'pagina della fonte' }.
     Solo indirizzi https; niente si scarica prima del tocco (l'audio si crea al tocco, preload none). Restituisce il pezzo di pagina, o '' se il suono manca o non è valido. */
  function suonoValido(s) {
    if (!s || !Array.isArray(s.src)) return null;
    var src = s.src.filter(function (x) { return x && /^https:\/\/[^\s"'<>]+$/.test(x.url || '') && /^audio\/[a-z0-9.+-]+$/.test(x.tipo || ''); });
    return src.length ? { src: src, credito: s.credito || '', link: /^https:\/\/[^\s"'<>]+$/.test(s.link || '') ? s.link : '' } : null;
  }
  /* un verso di dati/versi.json (strumenti/versi_commons.py, uguale in tutti gli atlanti) come suono di una domanda */
  function dalVerso(v) {
    if (!v) return null;
    return suonoValido({ src: v.src, credito: [v.autore, v.licenza, v.fonte || 'Wikimedia Commons'].filter(Boolean).join(' · '), link: v.pagina });
  }
  function suonoHTML(d, tr, sicuro) {
    var s = suonoValido(d && d.suono); if (!s) return '';
    return '<div class="giochi-suono"><button type="button" class="giochi-ascolta" data-g="suono" aria-pressed="false">🔊 ' + sicuro(tr('Ascolta')) + '</button>' +
      '<p class="giochi-suono-stato" role="status"></p>' +
      (s.credito ? '<p class="giochi-nota giochi-credito">' + (s.link ? '<a href="' + sicuro(s.link) + '" target="_blank" rel="noopener">' + sicuro(s.credito) + '</a>' : sicuro(s.credito)) + '</p>' : '') + '</div>';
  }
  /* Sfida a un amico: il link contiene solo il gioco, il seme e la fascia */
  function sfida(o) { return 'sfida=' + [o.tipo || 'misto', o.seme >>> 0, o.fascia || 'ragazzi'].join('.'); }
  /* solo voci che stanno nel dispositivo: Chrome ne elenca anche di Google, che mandano il testo a un server (28/12/2026, come voce.js).
     null = non c'è una voce di casa in questa lingua: meglio zitti; undefined = il browser non dà un elenco, decide lui */
  function voceDiCasa(voci, lingua) {
    voci = [].slice.call(voci || []); if (!voci.length) return undefined;
    var l = String(lingua || 'it').slice(0, 2).toLowerCase();
    return voci.filter(function (v) { return v.localService !== false && String(v.lang || '').slice(0, 2).toLowerCase() === l; })[0] || null;
  }
  /* che cosa dice la voce: domanda e risposte; il punto si mette solo se la domanda non ha già il suo segno («…Seneca?. Mongolia» no) */
  function daLeggere(testo, scelte) {
    if (!scelte || !scelte.length) return testo;
    return testo + (/[.?!…:。？！؟]["'»”’)]*\s*$/.test(testo) ? ' ' : '. ') + scelte.map(function (s) { return s.testo; }).join(', ');
  }
  function leggiSfida(h) {
    var m = String(h || '').match(/sfida=([a-z]+)\.(\d{1,10})\.(piccoli|ragazzi|grandi)/);
    return m ? { tipo: m[1], seme: Number(m[2]) >>> 0, fascia: m[3] } : null;
  }

  /* ---------- la finestra dei giochi ----------
     o = { bottone, tr, lingua: () => 'it', prefisso: 'sigla dell'atlante', voci: () => [...], come: {...},
           rarita: v => numero (più alto = più raro), mappa: () => mappa MapLibre (dalla creazione, NON solo dopo il load: Personaggi), apri: id => apre la scheda,
           extra: { nomeGioco: fn(voci, fascia, rng, come) }, titoli: { nomeGioco: 'titolo' }, soloAdulti: false,
           testi: { 'frase del motore': 'frase propria' }   frasi proprie per QUALSIASI testo del motore (es. Personaggi: «Chi è nato prima?», Vino: «…da un esperto»); vanno in lingue.js come le altre
           senza: ['nord']                                   giochi pronti da non mostrare
           riletto: true                                     quando un insegnante ha riletto i testi (toglie la nota «scritti con l'IA»)
           perPiccoli: v => true/false                      facoltativo: le voci che i piccoli conoscono (se sono almeno 30 si usano solo quelle)
           perRagazzi: v => true/false                      facoltativo: lo stesso per i ragazzi (es. Personaggi: i 1.200 più noti)
           come.paesi: v => ['it','fr']                     facoltativo: tutti i paesi della voce; in «In che paese?» non escono mai come risposte sbagliate
           d.suono = Giochi.dalVerso(versi['Panthera leo'][0])   un verso di dati/versi.json (strumenti/versi_commons.py), uguale in tutti gli atlanti
           d.suono = { src: [{url,tipo}], credito, link }    facoltativo in una domanda: bottone «Ascolta» (cambialo con testi, es. «Ascolta il verso»), credito e link della licenza
           domande in fila: d.ordina = true, scelte [{ testo, bandiera?, posto: 0..n-1, dopo? }] (3 o 4, già nell'ordine in cui mostrarle): si toccano in ordine, l'ultimo va da solo; 3 tentativi
           evento: (tipo, dati) => …                         facoltativo: 'menu', 'giusta', 'sbagliata', 'tocco' {posto} (in fila), 'riprova' {sbagli} (fila sbagliata, si ricomincia), 'carta' {id, rarita}, 'caccia-inizio' e 'caccia-fine' (per nascondere i nomi sul globo, che svelerebbero la risposta), 'caccia' {caldo, km, verso}, 'fine' {punti, nuove, vince}
           menuExtra: () => '<div>…</div>'                  facoltativo: pezzo di pagina dell'atlante sotto il titolo dell'album (per esempio i gradi); scritto dall'atlante, non passa da sicuro
           come.luogo: v => 'Stagira'                       facoltativo: nome del posto della caccia, detto dopo 3 sbagli («Peccato! Era qui: Stagira.»)
           suoni: 'legno'                                   facoltativo: timbro dei suoni (suoni.js): campane, legno, acqua, cristallo, lira; false = senza suoni
           come.gruppo: v => 'uccelli'                      facoltativo: nel mistero le risposte sbagliate sono dello stesso gruppo
           come.disegno: v => '<svg…>'                       disegno della carta, scritto dall'atlante (non dai dati: non passa da sicuro)
         Ogni domanda può avere «spiega»: una frase (già tradotta) mostrata e letta dopo la risposta.
         «soggetto» null = domanda senza carta in palio. */
  function collega(o) {
    var tr0 = o.tr || function (s) { return s; }, tr = function (s) { return tr0((o.testi || {})[s] || s); }, sicuro = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var f = function (s, d) { s = tr(s); if (typeof Elisione !== 'undefined') s = Elisione.prima(s, d, o.lingua ? o.lingua() : 'it'); Object.keys(d || {}).forEach(function (k) { s = s.split('{' + k + '}').join(d[k]); }); return s; };
    var al = album(o.prefisso), fascia = o.soloAdulti ? 'grandi' : ricorda() || 'ragazzi', squadre = 1, S = null, rar = null, voce = false, ascolto = null, aggancio = null;
    /* suoni dei giochi: pezzo comune suoni.js (se c'è); l'atlante sceglie solo il timbro, o.suoni = false li toglie */
    var sn = typeof Suoni !== 'undefined' && o.suoni !== false ? Suoni.crea({ tema: o.suoni, prefisso: o.prefisso }) : null;
    var fin = document.createElement('section');
    fin.id = 'giochi'; fin.className = 'giochi'; fin.hidden = true; fin.setAttribute('role', 'dialog'); fin.setAttribute('aria-label', tr('Giochi'));
    document.body.appendChild(fin);
    function voci() { return o.voci() || []; }
    /* la fascia scelta si ricorda sul dispositivo */
    function ricorda(x) {
      try { if (x) localStorage.setItem(o.prefisso + '-fascia', x); else x = localStorage.getItem(o.prefisso + '-fascia'); } catch (e) {}
      return /^(piccoli|ragazzi|grandi)$/.test(x || '') ? x : null;
    }
    function adatte() { rarDi(''); return perFascia(voci(), rar, fascia, come().id, { piccoli: o.perPiccoli, ragazzi: o.perRagazzi }[fascia]); }   // ai piccoli le carte comuni
    /* «Il più antico» si mostra solo se almeno 4 voci hanno l'anno (Terra Viva, 28/12/2026) */
    function conAnni() { var a = come().anno, n = 0; return !!a && voci().some(function (v) { var x = a(v); return x !== null && x !== undefined && x !== '' && isFinite(Number(x)) && ++n >= 4; }); }
    function pronti() { return Object.keys(FARE).filter(function (x) { return (o.senza || []).indexOf(x) < 0 && (x !== 'tempo' || conAnni()) && !(o.extra || {})[x]; }); }   // un extra con lo stesso nome prende il suo posto
    /* gli id diventano sempre testo: l'album li rilegge dal dispositivo come testo, e così anche gli id numerici (Vino) si ritrovano */
    function come() {
      var c = Object.assign({ id: function (v) { return v.id; } }, o.come || {}), id = c.id;
      c.id = function (v) { var x = id(v); return x == null ? x : String(x); };
      c.lingua = o.lingua ? o.lingua() : 'it'; return c;
    }
    function rarDi(id) { if (!rar) rar = rarita(voci(), o.rarita || function () { return null; }, come().id); return rar[id] || 0; }
    function cartaHTML(id, piccola) {
      var v = voci().filter(function (x) { return come().id(x) === id; })[0]; if (!v) return '';
      var r = rarDi(id);
      return '<button type="button" class="carta r' + r + (piccola ? ' piccola' : '') + '" data-carta="' + sicuro(id) + '"><span class="carta-rarita">' + sicuro(tr(RARITA[r])) + '</span>' +
        (come().disegno ? '<span class="carta-disegno" aria-hidden="true">' + (come().disegno(v) || '') + '</span>' : '') +
        '<span class="carta-bandiera">' + emoji(campo(come(), 'sigla', v)) + '</span><strong>' + sicuro(campo(come(), 'nome', v)) + '</strong></button>';
    }
    function chiudi() { zitto(); fineCaccia(); fin.hidden = true; S = null; smetti(); }
    try { if (window.speechSynthesis) speechSynthesis.getVoices(); } catch (e) {}   // Chrome prepara l'elenco delle voci alla prima domanda
    function smetti() { try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {} }
    /* il suono della domanda: si crea solo al tocco e si ferma quando si risponde, si va avanti, si torna al menu o si chiude */
    var lettore = null;
    /* ganci per l'atlante (suoni, coriandoli, gradi…): o.evento(tipo, dati) e o.menuExtra() → pezzo di pagina sotto il titolo dell'album.
       Un errore dell'atlante non ferma mai il gioco. */
    function evento(tipo, dati) { if (sn) sn.suona(tipo, dati || {}); if (o.evento) try { o.evento(tipo, dati || {}); } catch (e) {} }
    function bottoneSuoni() {
      return sn ? '<button type="button" class="giochi-suoni" data-g="suoni" aria-pressed="' + sn.acceso() + '" aria-label="' + sicuro(tr('Suoni')) + '" title="' + sicuro(tr('Suoni')) + '">♪</button>' : '';
    }
    /* la caccia finisce (esito, menu, chiusura): niente più ascolto dei tocchi, e l'atlante può rimettere i nomi sul globo */
    function fineCaccia() {
      clearTimeout(aggancio);
      if (ascolto && o.mappa && o.mappa()) o.mappa().off('click', ascolto);
      ascolto = null;
      if (fin.classList.contains('in-caccia')) { fin.classList.remove('in-caccia'); evento('caccia-fine'); }
    }
    /* se la mappa non c'è ancora si riprova: altrimenti la domanda resterebbe ferma per sempre (Personaggi, Android) */
    function agganciaCaccia(n) {
      clearTimeout(aggancio);
      if (!S || fin.hidden || S.n !== n || !S.d[n] || S.d[n].tipo !== 'caccia') return;
      var m = o.mappa && o.mappa();
      if (!m) { aggancio = setTimeout(function () { agganciaCaccia(n); }, 300); return; }
      if (ascolto) m.off('click', ascolto);
      ascolto = function (e) { tocco({ lat: e.lngLat.lat, lon: e.lngLat.lng }); };
      m.on('click', ascolto);
      /* il globo intero all'inizio: lo zoom sulla risposta di prima farebbe da indizio (Personaggi) */
      try { if (m.getZoom() > 1.6) m.easeTo({ zoom: 1.5, duration: 800 }); } catch (e) {}
    }
    function menuExtra() { if (!o.menuExtra) return ''; try { return String(o.menuExtra() || ''); } catch (e) { return ''; } }
    function zitto() {
      if (lettore) { try { lettore.pause(); lettore.removeAttribute('src'); lettore.load(); } catch (e) {} lettore = null; }
      var b = fin.querySelector('.giochi-ascolta'); if (b) { b.setAttribute('aria-pressed', 'false'); b.textContent = '🔊 ' + tr('Ascolta'); }
    }
    function ascolta(b) {
      if (lettore) return zitto();
      var s = suonoValido(S && S.d[S.n] && S.d[S.n].suono); if (!s) return;
      smetti();   // la voce che legge la domanda non parla sopra il suono
      var a = document.createElement('audio'), stato = fin.querySelector('.giochi-suono-stato');
      var buono = s.src.filter(function (x) { try { return a.canPlayType(x.tipo) !== ''; } catch (e) { return false; } })[0] || s.src[0];
      a.preload = 'none'; a.src = buono.url; lettore = a;
      a.addEventListener('ended', zitto);
      a.addEventListener('error', function () { if (lettore !== a) return; zitto(); if (stato) stato.textContent = tr('Il suono non si carica: serve la rete.'); });
      b.setAttribute('aria-pressed', 'true'); b.textContent = '⏹ ' + tr('Ferma');
      if (stato) stato.textContent = '';
      var p = a.play(); if (p && p.catch) p.catch(function () { if (lettore === a) { zitto(); if (stato) stato.textContent = tr('Il suono non si carica: serve la rete.'); } });
    }
    function leggi(t) {
      if (!voce || !window.speechSynthesis) return;
      try { smetti(); var l = o.lingua ? o.lingua() : 'it', casa = voceDiCasa(speechSynthesis.getVoices(), l); if (casa === null) return;
        var u = new SpeechSynthesisUtterance(t); u.lang = l; if (casa) u.voice = casa; u.rate = 0.9; speechSynthesis.speak(u); } catch (e) {}
    }
    function menu() {
      S = null;
      var giorno = numeroDelGiorno(), mis = mistero(adatte(), come(), giorno, fascia), fatto = false;
      try { fatto = localStorage.getItem(o.prefisso + '-mistero') === String(giorno); } catch (e) {}
      var tipi = pronti().concat(Object.keys(o.extra || {}));
      var t = traguardi(al, voci(), come(), rar || (rar = rarita(voci(), o.rarita || function () { return null; }, come().id)));
      fin.innerHTML = '<button type="button" class="giochi-chiudi" data-g="chiudi" aria-label="' + sicuro(tr('Chiudi')) + '">×</button>' + bottoneSuoni() +
        '<h2>' + sicuro(tr('Giochi')) + '</h2>' +
        (o.soloAdulti ? '<p class="giochi-nota">' + sicuro(tr('Giochi per adulti.')) + '</p>' :
          '<div class="giochi-scelta" role="group" aria-label="' + sicuro(tr('Chi gioca?')) + '"><b>' + sicuro(tr('Chi gioca?')) + '</b>' +
          ['piccoli', 'ragazzi', 'grandi'].map(function (x) { return '<button type="button" data-fascia="' + x + '" aria-pressed="' + (fascia === x) + '">' + sicuro(tr({ piccoli: 'Piccoli (6-8)', ragazzi: 'Ragazzi (9-12)', grandi: 'Grandi' }[x])) + '</button>'; }).join('') + '</div>') +
        '<div class="giochi-scelta" role="group" aria-label="' + sicuro(tr('Squadre')) + '"><b>' + sicuro(tr('Squadre')) + '</b>' +
          [1, 2, 3, 4].map(function (n) { return '<button type="button" data-squadre="' + n + '" aria-pressed="' + (squadre === n) + '">' + n + '</button>'; }).join('') + '</div>' +
        (mis ? '<button type="button" class="giochi-giorno" data-g="mistero"' + (fatto ? ' disabled' : '') + '>🔎 <strong>' + sicuro(tr('Mistero del giorno')) + '</strong> ' +
          sicuro(fatto ? tr('Già risolto oggi: torna domani!') : tr('Tre indizi, una risposta.')) + '</button>' : '') +
        '<div class="giochi-elenco"><button type="button" data-g="misto"><strong>' + sicuro(tr('Un po\' di tutto')) + '</strong></button>' +
          tipi.map(function (x) { return '<button type="button" data-g="' + sicuro(x) + '"><strong>' + sicuro(tr((o.titoli || {})[x] || TITOLI[x] || x)) + '</strong></button>'; }).join('') + '</div>' +
        '<h3>' + sicuro(f('Album: {n} carte su {m}', { n: t.perRarita.reduce(function (x, y) { return x + y; }, 0), m: voci().length })) + '</h3>' + menuExtra() +
        '<p class="giochi-nota">' + sicuro(f('Paesi raccolti: {n}', { n: t.paesi })) + (t.paesi >= 50 ? ' ★' : '') + ' · ' +
          (t.totContinenti > 1 ? sicuro(f('Continenti: {n} su {m}', { n: t.continenti, m: t.totContinenti })) + (t.continenti === t.totContinenti ? ' ★' : '') + ' · ' : '') + RARITA.map(function (r, i) { return sicuro(tr(r)) + ' ' + t.perRarita[i] + '/' + t.totRarita[i] + (t.completa[i] ? ' ★' : ''); }).join(' · ') + '</p>' +
        '<div class="album">' + al.tutte().slice(-60).reverse().map(function (id) { return cartaHTML(id, true); }).join('') + '</div>'   /* carte di voci tolte dai dati: restano salvate ma non si contano né si mostrano */ +
        (o.riletto ? '' : '<p class="giochi-nota">' + sicuro(tr('Domande scritte con l\'aiuto dell\'IA, non ancora rilette da un insegnante.')) + '</p>') +
        '<p class="giochi-nota">' + sicuro(tr('Punti e album restano su questo dispositivo: niente acquisti, niente pubblicità, niente classifiche online.')) +
        (al.quante() ? ' <button type="button" class="testo" data-g="svuota">' + sicuro(tr('Svuota l\'album')) + '</button>' : '') + '</p>';
      evento('menu', { carte: t.perRarita.reduce(function (x, y) { return x + y; }, 0), totale: voci().length, paesi: t.paesi, continenti: t.continenti, fascia: fascia });
    }
    function comincia(tipo, seme, attese) {
      seme = seme == null ? Math.floor(Math.random() * 4294967295) : seme;
      /* dati non ancora arrivati (gioco aperto subito dopo l'apertura della pagina): si aspetta fino a 15 s invece di dire che mancano (Vino) */
      attese = attese || 0;
      if (!voci().length && attese < 30) {
        fin.innerHTML = '<p role="status">' + sicuro(tr('Un attimo: sto caricando i dati…')) + '</p>';
        setTimeout(function () { if (!fin.hidden) comincia(tipo, seme, attese + 1); }, 500);
        return;
      }
      var d;
      if (tipo === 'mistero') { var m = mistero(adatte(), come(), numeroDelGiorno(), fascia); d = m ? [m] : []; }
      else d = partita(adatte(), come(), { seme: seme, fascia: fascia, quante: Math.max(6, squadre * 3), tipi: tipo === 'misto' ? pronti().concat(Object.keys(o.extra || {})) : [tipo], extra: o.extra });
      if (!d.length) { fin.innerHTML = '<p>' + sicuro(tr('Per questo gioco mancano i dati.')) + '</p><button type="button" data-g="menu">' + sicuro(tr('Indietro')) + '</button>'; return; }
      S = { tipo: tipo, seme: seme, d: d, n: 0, punti: [0, 0, 0, 0], nuove: [], indizio: 1 };
      voce = fascia === 'piccoli';
      domanda();
    }
    function testa() {
      var q = S.n % squadre;
      return '<button type="button" class="giochi-chiudi" data-g="chiudi" aria-label="' + sicuro(tr('Chiudi')) + '">×</button>' + bottoneSuoni() + '<p class="giochi-conto">' + sicuro(f('Domanda {n} di {m}', { n: S.n + 1, m: S.d.length })) +
        (squadre > 1 ? ' · <b class="sq' + q + '">' + sicuro(f('Tocca alla squadra {n}', { n: q + 1 })) + '</b>' : '') + '</p>';
    }
    function domanda() {
      zitto();
      var d = S.d[S.n], testo = f(d.testo, d.dati);
      if (S.filaDi !== S.n) { S.filaDi = S.n; S.sbagli = 0; }
      S.tocchi = [];
      if (d.tipo === 'caccia') {
        if (!fin.classList.contains('in-caccia')) { fin.classList.add('in-caccia'); evento('caccia-inizio'); }
        fin.innerHTML = testa() + '<h3>' + sicuro(testo) + '</h3><p class="giochi-aiuto" role="status">' + sicuro(tr('Tocca la mappa dove pensi che sia. Hai 3 tentativi.') + ' ' + tr('Il gioco aspetta il tuo tocco.')) + '</p>' +
          '<button type="button" data-g="menu">' + sicuro(tr('Basta così')) + '</button>';
        agganciaCaccia(S.n);
      } else {
        fineCaccia();
        fin.innerHTML = testa() + '<h3>' + sicuro(testo) + '</h3>' + suonoHTML(d, tr, sicuro) +
          (d.indizi ? '<ol class="indizi">' + d.indizi.slice(0, S.indizio).map(function (x) { return '<li>' + sicuro(x) + '</li>'; }).join('') + '</ol>' +
            (S.indizio < d.indizi.length ? '<button type="button" class="testo" data-g="indizio">' + sicuro(tr('Un altro indizio')) + '</button>' : '') : '') +
          (filaValida(d) ? '<p class="giochi-aiuto" role="status">' + sicuro(tr('Tocca in ordine, dal primo all\'ultimo.')) + '</p>' +
            '<div class="giochi-scelte giochi-fila">' + d.scelte.map(function (s, i) { return '<button type="button" data-fila="' + i + '" aria-label="' + sicuro(s.testo) + '">' + (s.bandiera ? '<span class="carta-bandiera">' + s.bandiera + '</span> ' : '') + sicuro(s.testo) + '</button>'; }).join('') + '</div>' :
          '<div class="giochi-scelte">' + d.scelte.map(function (s, i) { return '<button type="button" data-scelta="' + i + '">' + (s.bandiera ? '<span class="carta-bandiera">' + s.bandiera + '</span> ' : '') + sicuro(s.testo) + '</button>'; }).join('') + '</div>') +
          '<button type="button" class="testo" data-g="menu">' + sicuro(tr('Basta così')) + '</button>';
      }
      leggi(daLeggere(testo, d.scelte));
      var primo = fin.querySelector('[data-scelta], [data-fila]'); if (primo) primo.focus();
    }
    function tocco(p) {
      var d = S && S.d[S.n]; if (!d || d.tipo !== 'caccia') return;
      var r = caccia(d, p, fascia);
      if (r.fatto) return esito(r.stelle);
      var aiuto = fin.querySelector('.giochi-aiuto');
      evento('caccia', { caldo: r.caldo, km: r.km, verso: r.verso });
      if (aiuto) aiuto.textContent = f(r.caldo ? 'Fuochino! Sei a {km} km: vai verso {dir}.' : 'Acqua! Sei a {km} km: vai verso {dir}.', { km: r.km, dir: tr(r.verso) });
      leggi(aiuto ? aiuto.textContent : '');
    }
    function inFila(i) {
      var d = S.d[S.n]; if (!filaValida(d) || S.tocchi.indexOf(i) >= 0) return;
      function segna(k) {
        S.tocchi.push(k);
        var b = fin.querySelector('[data-fila="' + k + '"]'), n = S.tocchi.length;
        if (b) { b.disabled = true; b.setAttribute('aria-label', n + ': ' + d.scelte[k].testo); b.insertAdjacentHTML('afterbegin', '<span class="giochi-numero">' + n + '</span> '); }
      }
      segna(i);
      var resto = d.scelte.map(function (_, k) { return k; }).filter(function (k) { return S.tocchi.indexOf(k) < 0; });
      if (resto.length === 1) segna(resto[0]);   // l'ultimo si mette da solo
      if (S.tocchi.length < d.scelte.length) { evento('tocco', { posto: S.tocchi.length - 1 }); var p = fin.querySelector('[data-fila]:not([disabled])'); if (p) p.focus(); return; }
      if (filaGiusta(d, S.tocchi)) return esito(Math.max(1, 3 - S.sbagli));
      S.sbagli++;
      if (S.sbagli >= 3) return esito(0);
      evento('riprova', { sbagli: S.sbagli });
      var stelleOra = 3 - S.sbagli;
      setTimeout(function () {
        if (!S || S.d[S.n] !== d) return;
        domanda();
        var a = fin.querySelector('.giochi-aiuto'); if (a) a.textContent = tr('Quasi! Riprova.') + ' ' + '★'.repeat(stelleOra);
        leggi(tr('Quasi! Riprova.'));
      }, 700);
    }
    function esito(stelle) {
      zitto();
      var d = S.d[S.n], q = S.n % squadre;
      S.punti[q] += stelle;
      fineCaccia();
      var nuova = stelle > 0 && al.vinci(d.soggetto);
      if (nuova) S.nuove.push(d.soggetto);
      if (d.tipo === 'mistero') try { localStorage.setItem(o.prefisso + '-mistero', String(numeroDelGiorno())); } catch (e) {}
      if (d.posto && o.mappa && o.mappa()) o.mappa().flyTo({ center: [d.posto.lon, d.posto.lat], zoom: 5, duration: 1200 });
      var giusta = d.scelte.filter(function (s) { return s.giusta; })[0];
      fin.innerHTML = testa() + '<p class="giochi-esito ' + (stelle ? 'si' : 'no') + '" role="status">' +
        sicuro(stelle ? tr('Giusto!') : giusta ? f('No: era {r}.', { r: giusta.testo }) : (d.dove ? f('Peccato! Era qui: {luogo}.', { luogo: d.dove }) : tr('Peccato!'))) + ' ' + '★'.repeat(stelle) + '</p>' +
        (filaValida(d) ? '<ol class="giochi-fila-giusta">' + d.scelte.slice().sort(function (a, b) { return a.posto - b.posto; }).map(function (s) {
          return '<li>' + (s.bandiera ? '<span class="carta-bandiera">' + s.bandiera + '</span> ' : '') + sicuro(s.testo) + (s.dopo ? ' <span class="giochi-nota">' + sicuro(s.dopo) + '</span>' : '') + '</li>'; }).join('') + '</ol>' : '') +
        (d.spiega ? '<p class="giochi-spiega">' + sicuro(d.spiega) + '</p>' : '') +
        (nuova ? '<p>' + sicuro(tr('Carta nuova per l\'album!')) + '</p>' + cartaHTML(d.soggetto) : '') +
        '<p><button type="button" data-g="avanti">' + sicuro(S.n + 1 < S.d.length ? tr('Avanti') : tr('Fine')) + '</button> ' +
        '<button type="button" class="testo" data-g="menu">' + sicuro(tr('Basta così')) + '</button></p>';
      leggi(fin.querySelector('.giochi-esito').textContent + (d.spiega ? ' ' + d.spiega : ''));
      fin.querySelector('[data-g=avanti]').focus();
      evento(stelle ? 'giusta' : 'sbagliata', { stelle: stelle, tipo: d.tipo, squadra: q + 1 });
      if (nuova) evento('carta', { id: d.soggetto, rarita: rarDi(d.soggetto) });
    }
    function fine() {
      var p = S.punti.slice(0, squadre), M = Math.max.apply(null, p), pari = p.filter(function (x) { return x === M; }).length > 1;
      var link = location.origin + location.pathname + '#' + sfida({ tipo: S.tipo === 'mistero' ? 'misto' : S.tipo, seme: S.seme, fascia: fascia });
      fin.innerHTML = '<button type="button" class="giochi-chiudi" data-g="chiudi" aria-label="' + sicuro(tr('Chiudi')) + '">×</button>' + bottoneSuoni() +   /* anche alla fine: chiudere e spegnere i suoni (Personaggi) */
        '<h3>' + sicuro(squadre > 1 ? (pari ? tr('Pareggio!') : f('Vince la squadra {n}!', { n: p.indexOf(M) + 1 })) : f('Hai fatto {p} punti.', { p: p[0] })) + '</h3>' +
        (squadre > 1 ? '<p>' + p.map(function (x, i) { return sicuro(f('Squadra {n}', { n: i + 1 })) + duePunti() + x + ' ★'; }).join(' · ') + '</p>' : '') +
        (S.nuove.length ? '<p>' + sicuro(f('Carte nuove: {n}', { n: S.nuove.length })) + '</p><div class="album">' + S.nuove.map(function (id) { return cartaHTML(id, true); }).join('') + '</div>' : '') +
        '<p><button type="button" data-g="sfida" data-link="' + sicuro(link) + '">' + sicuro(tr('Sfida un amico')) + '</button> <button type="button" data-g="menu">' + sicuro(tr('Altri giochi')) + '</button></p>';
      smetti();
      evento('fine', { punti: p, nuove: S.nuove.slice(), squadre: squadre, vince: squadre > 1 && !pari ? p.indexOf(M) + 1 : null });
    }
    fin.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.fascia) { fascia = b.dataset.fascia; ricorda(fascia); return menu(); }
      if (b.dataset.squadre) { squadre = Number(b.dataset.squadre); return menu(); }
      if (b.dataset.carta) { chiudi(); if (o.apri) o.apri(b.dataset.carta); return; }
      if (b.dataset.fila != null && S) return inFila(Number(b.dataset.fila));
      if (b.dataset.scelta != null && S) { var s = S.d[S.n].scelte[Number(b.dataset.scelta)]; return esito(s.giusta ? (S.d[S.n].tipo === 'mistero' ? 4 - S.indizio : 3) : 0); }
      var g = b.dataset.g;
      if (g === 'chiudi') return chiudi();
      if (g === 'suoni' && sn) { sn.imposta(!sn.acceso()); fin.querySelectorAll('.giochi-suoni').forEach(function (x) { x.setAttribute('aria-pressed', String(sn.acceso())); }); sn.suona('tocco'); return; }
      if (g === 'suono') return ascolta(b);
      if (g === 'menu') { zitto(); fineCaccia(); return menu(); }
      if (g === 'indizio') { S.indizio++; return domanda(); }
      if (g === 'avanti') { S.n++; S.indizio = 1; return S.n < S.d.length ? domanda() : fine(); }
      if (g === 'svuota') { if (window.confirm(tr('Vuoi davvero svuotare l\'album? Le carte si perdono.'))) { al.svuota(); menu(); } return; }
      if (g === 'sfida') {
        var l = b.dataset.link;
        if (navigator.share) navigator.share({ title: tr('Sfida un amico'), url: l }).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(l).then(function () { b.textContent = tr('Collegamento copiato'); });
        return;
      }
      if (g) return comincia(g);
    });
    fin.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); chiudi(); if (o.bottone) o.bottone.focus(); } });
    function apri() { rar = null; fin.hidden = false; menu(); var x = fin.querySelector('button'); if (x) x.focus(); }
    if (o.bottone) o.bottone.addEventListener('click', apri);
    /* arrivo da un link di sfida */
    var sf = leggiSfida(location.hash);
    if (sf && !/^(misto|mistero)$/.test(sf.tipo) && !proprio(FARE, sf.tipo) && !proprio(o.extra, sf.tipo)) sf = null;   // un gioco che non c'è: la pagina si apre come sempre
    function sfidaPronta() { if (!sf || !voci().length) return false; fascia = o.soloAdulti ? 'grandi' : sf.fascia; fin.hidden = false; comincia(sf.tipo, sf.seme); sf = null; return true; }
    /* durante la caccia l'atlante non deve aprire schede toccando la mappa (svelerebbe la risposta) */
    function inCaccia() { return !!(S && !fin.hidden && S.d[S.n] && S.d[S.n].tipo === 'caccia'); }
    return { apri: apri, chiudi: chiudi, sfidaPronta: sfidaPronta, inCaccia: inCaccia };
  }
  /* Tutti i testi dei giochi: ogni atlante li mette in lingue.js (prova_lingue.py li legge da qui, prova_giochi.mjs controlla che ci siano tutti) */
  var TESTI = [
    "Giochi",
    "Chiudi",
    "Giochi per adulti.",
    "Chi gioca?",
    "Piccoli (6-8)",
    "Ragazzi (9-12)",
    "Grandi",
    "Squadre",
    "Mistero del giorno",
    "Già risolto oggi: torna domani!",
    "Tre indizi, una risposta.",
    "Un po' di tutto",
    "In che paese?",
    "Più a nord",
    "Il più antico",
    "Caccia sul globo",
    "Album: {n} carte su {m}",
    "Paesi raccolti: {n}",
    "Continenti: {n} su {m}",
    "Comune",
    "Non comune",
    "Rara",
    "Leggendaria",
    "Punti e album restano su questo dispositivo: niente acquisti, niente pubblicità, niente classifiche online.",
    "Svuota l'album",
    "Vuoi davvero svuotare l'album? Le carte si perdono.",
    "Per questo gioco mancano i dati.",
    "Un attimo: sto caricando i dati…",
    "Indietro",
    "Domanda {n} di {m}",
    "Tocca alla squadra {n}",
    "In che paese si trova {nome}?",
    "Quale di questi è più a nord?",
    "Quale di questi è il più antico?",
    "Trova sulla mappa: {nome}",
    "Mistero del giorno: chi sono?",
    "Tocca la mappa dove pensi che sia. Hai 3 tentativi.",
    "Basta così",
    "Un altro indizio",
    "Fuochino! Sei a {km} km: vai verso {dir}.",
    "Acqua! Sei a {km} km: vai verso {dir}.",
    "nord",
    "nord-est",
    "est",
    "sud-est",
    "sud",
    "sud-ovest",
    "ovest",
    "nord-ovest",
    "Giusto!",
    "No: era {r}.",
    "Peccato!",
    "Suoni",
    "Peccato! Era qui: {luogo}.",
    "Carta nuova per l'album!",
    "Avanti",
    "Fine",
    "Pareggio!",
    "Vince la squadra {n}!",
    "Hai fatto {p} punti.",
    "Squadra {n}",
    "Carte nuove: {n}",
    "Sfida un amico",
    "Altri giochi",
    "Collegamento copiato",
    "Domande scritte con l'aiuto dell'IA, non ancora rilette da un insegnante.",
    "Il gioco aspetta il tuo tocco.",
    "Ascolta",
    "Ferma",
    "Il suono non si carica: serve la rete.",
    "Tocca in ordine, dal primo all'ultimo.",
    "Quasi! Riprova."];
  var TITOLI = { paese: 'In che paese?', nord: 'Più a nord', tempo: 'Il più antico', caccia: 'Caccia sul globo' };

  return { caso: caso, mescola: mescola, numeroDelGiorno: numeroDelGiorno, rarita: rarita, RARITA: RARITA, emoji: emoji, nomePaese: nomePaese, continente: continente, CONTINENTI: CONTINENTI,
    km: km, direzione: direzione, FARE: FARE, mistero: mistero, partita: partita, caccia: caccia, album: album, traguardi: traguardi,
    sfida: sfida, daLeggere: daLeggere, voceDiCasa: voceDiCasa, leggiSfida: leggiSfida, collega: collega, filaValida: filaValida, filaGiusta: filaGiusta, suonoValido: suonoValido, dalVerso: dalVerso, suonoHTML: suonoHTML, perFascia: perFascia, TITOLI: TITOLI, TESTI: TESTI };
})();
if (typeof module !== 'undefined') module.exports = Giochi;
