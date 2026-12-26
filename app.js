/* Atlante delle Immersioni (prima Ocean Atlas 2). Interfaccia: mappa, elenco, schede, stagioni, diario, sicurezza. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var CHIAVE = 'oceanatlas-v2', CHIAVE_LINGUA = 'oceanatlas-lingua';
  var LINGUE_APP = [['it', 'Italiano'], ['en', 'English'], ['es', 'Español'], ['ca', 'Català'], ['fr', 'Français'], ['ar', 'العربية'], ['zh', '中文'], ['ru', 'Русский']];
  var MAX_ELENCO = 80;

  /* ---------- testi ---------- */
  var lingua = (function () {
    var salvata = null; try { salvata = localStorage.getItem(CHIAVE_LINGUA); } catch (e) {}
    var l = L.linguaIniziale(location.search, salvata, navigator.language, Object.keys(T));
    /* chi apre un link in catalano (?lingua=ca) ritrova il catalano anche dopo, dall'icona */
    if (/[?&]lingua=/.test(location.search)) { try { localStorage.setItem(CHIAVE_LINGUA, l); } catch (e) {} }
    return l;
  })();
  function tr(s) { var d = T[lingua]; return (d && d[s]) || s; }
  function trf(s, valori) { return (typeof Elisione !== 'undefined' ? Elisione.prima(tr(s), valori, lingua) : tr(s)).replace(/\{(\w+)\}/g, function (_, k) { return valori[k] != null ? valori[k] : ''; }); }
  function nomeP(n) { return L.nomeProtetto(n); }   // nome proprio che il traduttore del browser non deve toccare (punto 3)
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>'"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]; }); }
  function urlSicuro(u) { return /^https?:\/\/[^\s"<>]+$/i.test(String(u || '')) ? String(u) : ''; }
  var nomiPaesi = null;
  function nomePaese(iso) {
    if (!iso) return '';
    try { nomiPaesi = nomiPaesi || new Intl.DisplayNames([lingua], { type: 'region' }); return nomiPaesi.of(iso) || iso; } catch (e) { return iso; }
  }
  function bandiera(iso) { return /^[A-Z]{2}$/.test(iso || '') ? String.fromCodePoint.apply(null, iso.split('').map(function (c) { return 127397 + c.charCodeAt(0); })) : ''; }
  var MARI = [];
  var POSIZIONE_LINGUA_MARI = { it: 0, en: 1, es: 2, fr: 3, ca: 4 };
  function nomeMare(n) { var m = MARI[n]; if (!m) return ''; return m[POSIZIONE_LINGUA_MARI[lingua] != null ? POSIZIONE_LINGUA_MARI[lingua] : 1]; }
  function nomeTipo(t) { var x = L.TIPI.filter(function (y) { return y.id === t; })[0]; return x ? tr(x.nome) : ''; }
  function iconaTipo(t) { var x = L.TIPI.filter(function (y) { return y.id === t; })[0]; return x ? x.icona : '•'; }
  function nomeMese(m, forma) { try { return new Intl.DateTimeFormat(lingua, { month: forma || 'long' }).format(new Date(2026, m - 1, 15)); } catch (e) { return String(m); } }
  function numero(n, cifre) { try { return new Intl.NumberFormat(lingua, { maximumFractionDigits: cifre || 0 }).format(n); } catch (e) { return String(n); } }

  /* ---------- stato salvato (solo su questo dispositivo) ---------- */
  var stato = carica(), revisioneLetta = stato.revisione;
  function carica() {
    try { return L.normalizzaStato(JSON.parse(localStorage.getItem(CHIAVE) || '{}')); } catch (e) { return L.normalizzaStato({}); }
  }
  function salva(messaggio) {
    try {
      var suDisco = JSON.parse(localStorage.getItem(CHIAVE) || '{}');
      if ((suDisco.revisione || 0) !== revisioneLetta && suDisco.revisione) {
        /* un'altra finestra ha salvato nel frattempo: si riparte dai suoi dati invece di cancellarli */
        stato = L.normalizzaStato(suDisco); revisioneLetta = stato.revisione; ridisegnaTutto();
        avvisa(tr('I dati sono cambiati in un\'altra finestra: li ho ricaricati. Ripeti l\'ultima azione.'));
        return false;
      }
      stato.revisione = (stato.revisione || 0) + 1;
      localStorage.setItem(CHIAVE, JSON.stringify(stato));
      revisioneLetta = stato.revisione;
      if (messaggio) avvisa(messaggio);
      return true;
    } catch (e) { avvisa(tr('Non riesco a salvare: la memoria del browser potrebbe essere piena.')); return false; }
  }
  window.addEventListener('storage', function (e) {
    if (e.key === CHIAVE && e.newValue) { stato = carica(); revisioneLetta = stato.revisione; ridisegnaTutto(); }
  });

  var timerAvviso;
  function avvisa(testo) {
    var a = $('avviso'); a.textContent = testo; a.classList.add('visibile');
    clearTimeout(timerAvviso); timerAvviso = setTimeout(function () { a.classList.remove('visibile'); }, L.durataAvviso(testo));
  }

  /* ---------- dati ---------- */
  var LUOGHI = [], PER_ID = {}, POS = {}, META = {}, schedeCaricate = {};
  var filtro = { tipi: { s: true, l: true, g: true, r: true, c: true }, testo: '', paese: '', profMin: 0, soloWiki: false, soloApnea: false, preferiti: null };
  var risultati = [], mostrati = MAX_ELENCO, luogoAperto = null;

  /* le schede si chiedono con l'impronta scritta nell'indice (costruisci.py): un indice nuovo non legge mai schede vecchie dalla cache */
  function urlScheda(f) { return 'dati/schede/' + f + '.json' + (META.impronta ? '?v=' + encodeURIComponent(META.impronta) : ''); }
  function scheda(id) {
    var pos = POS[id]; if (pos == null) return Promise.resolve({});
    var f = L.fileScheda(pos, META.perScheda);
    if (!schedeCaricate[f]) {
      schedeCaricate[f] = fetch(urlScheda(f)).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .catch(function (e) { delete schedeCaricate[f]; throw e; });
    }
    return schedeCaricate[f].then(function (b) { return b[id] || {}; });
  }
  /* nome nella lingua scelta, se OpenStreetMap o Wikidata lo danno (dati/nomi.json, per esempio la forma catalana); se no l'originale */
  function nomeLista(l) { return (l.nl && l.nl[lingua]) || l.nome; }
  function nomeLuogo(l, det) {
    var nl = (det && det.nl) || l.nl || {};
    return nl[lingua] || l.nome || nl.en || tr('Senza nome') + ' (' + nomeTipo(l.tipo).toLowerCase() + ')';
  }

  /* le scritte dei bottoni della mappa (MapLibre) nella lingua dell'atlante: alla partenza con l'opzione «locale»; quando si cambia
     lingua MapLibre non le rifà, quindi si riscrivono su title e aria-label dei bottoni già fatti */
  /* stesse parole del pezzo comune testo.js (Testo.COMANDI), che le riscrive al cambio di lingua: un nome solo per ogni bottone */
  var SCRITTE_MAPPA = { 'NavigationControl.ZoomIn': 'Avvicina', 'NavigationControl.ZoomOut': 'Allontana',
    'NavigationControl.ResetBearing': 'Rimetti il nord in alto', 'AttributionControl.ToggleAttribution': 'Mostra o nascondi i crediti',
    'Map.Title': 'Mappa', 'Popup.Close': 'Chiudi', 'Marker.Title': 'Segnaposto' };
  var BOTTONI_MAPPA = { 'NavigationControl.ZoomIn': '.maplibregl-ctrl-zoom-in', 'NavigationControl.ZoomOut': '.maplibregl-ctrl-zoom-out',
    'NavigationControl.ResetBearing': '.maplibregl-ctrl-compass', 'AttributionControl.ToggleAttribution': '.maplibregl-ctrl-attrib-button' };
  function scritteMappa() { var o = {}; Object.keys(SCRITTE_MAPPA).forEach(function (k) { o[k] = tr(SCRITTE_MAPPA[k]); }); return o; }
  function scritteBottoniMappa() {
    if (typeof Testo !== 'undefined') { Testo.comandiMappa($('mappa'), tr); return; }
    Object.keys(BOTTONI_MAPPA).forEach(function (k) {
      document.querySelectorAll(BOTTONI_MAPPA[k]).forEach(function (b) { b.title = tr(SCRITTE_MAPPA[k]); b.setAttribute('aria-label', tr(SCRITTE_MAPPA[k])); });
    });
    var m = document.querySelector('#mappa canvas'); if (m) m.setAttribute('aria-label', tr('Mappa'));
  }

  /* ---------- traduzione dell'interfaccia statica ---------- */
  function traduciPagina() {
    document.documentElement.lang = lingua;
    /* chi installa l'atlante mentre legge in catalano ha nome e avvio in catalano (stesso id: è la stessa app) */
    var man = document.querySelector('link[rel="manifest"]'); if (man) man.setAttribute('href', lingua === 'ca' ? 'app.ca.webmanifest' : 'app.webmanifest');
    document.documentElement.dir = lingua === 'ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-tr]').forEach(function (el) {
      if (!el.dataset.it) el.dataset.it = el.dataset.tr;
      el.textContent = tr(el.dataset.it);
    });
    document.querySelectorAll('[data-tr-ph]').forEach(function (el) { el.placeholder = tr(el.dataset.trPh); });
    document.querySelectorAll('[data-tr-aria]').forEach(function (el) { el.setAttribute('aria-label', tr(el.dataset.trAria)); });
    document.title = tr('Atlante delle Immersioni');
  }

  function preparaLingue() {
    $('lingua').innerHTML = LINGUE_APP.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === lingua ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('');
    $('lingua').onchange = function () {
      lingua = this.value; nomiPaesi = null;
      try { localStorage.setItem(CHIAVE_LINGUA, lingua); } catch (e) {}
      traduciPagina(); preparaFiltri(); ridisegnaTutto(); spazioPannello(); aggiornaNomiMappa(); scritteBottoniMappa(); if (globo) globo.disegna();
      if (ricordi) ricordi.disegna();
      if (testo) testo.disegna();
      if (percorsi) percorsi.disegna();
    };
  }

  /* ---------- filtri ed elenco ---------- */
  function preparaFiltri() {
    var conto = META.conto || {};
    $('tipi').innerHTML = L.TIPI.map(function (t) {
      return '<button type="button" class="gettone" data-tipo="' + t.id + '" aria-pressed="' + (filtro.tipi[t.id] ? 'true' : 'false') + '">' +
        '<span class="pallino" style="background:' + t.colore + '"></span>' + esc(tr(t.nome)) + ' <small>' + numero(conto[t.id] || 0) + '</small></button>';
    }).join('');
    $('tipi').querySelectorAll('.gettone').forEach(function (b) {
      b.onclick = function () { filtro.tipi[b.dataset.tipo] = !filtro.tipi[b.dataset.tipo]; b.setAttribute('aria-pressed', filtro.tipi[b.dataset.tipo]); applica(); };
    });
    var paesi = {};
    LUOGHI.forEach(function (l) { if (l.paese) paesi[l.paese] = (paesi[l.paese] || 0) + 1; });
    var scelto = $('filtro-paese').value;
    $('filtro-paese').innerHTML = '<option value="">' + esc(tr('Tutti')) + '</option>' + Object.keys(paesi)
      .map(function (iso) { return [iso, nomePaese(iso)]; })
      .sort(function (a, b) { return a[1].localeCompare(b[1], lingua); })
      .map(function (x) { return '<option value="' + x[0] + '" translate="no">' + bandiera(x[0]) + ' ' + esc(x[1]) + ' (' + paesi[x[0]] + ')</option>'; }).join('');
    $('filtro-paese').value = scelto;
    /* centri: didattica, tipo, corsi, immersioni e riconoscimenti, con quanti ce ne sono */
    var quanti = {};
    LUOGHI.forEach(function (l) { if (l.tipo === 'c') l.et.forEach(function (e) { quanti[e] = (quanti[e] || 0) + 1; }); });
    var sceltoC = $('filtro-centro').value;
    var giaMostrati = {};  // tecnico, apnea e crociera sono sia un tipo di centro sia un corso o un'immersione: una voce sola
    $('filtro-centro').innerHTML = '<option value="">' + esc(tr('Tutti')) + '</option>' + [
      ['Didattiche', Object.keys(DIDATTICHE)], ['Tipo di centro', Object.keys(VOCI_CENTRO.cat)], ['Riconoscimenti', ['padi_5star', 'padi_idc', 'ssi_diamond', 'eco']],
      ['Corsi proposti', ['prova', 'bambini', 'tecnico', 'grotta', 'rebreather', 'sidemount', 'professionale', 'apnea', 'disabili']],
      ['Immersioni proposte', ['barca', 'riva', 'notturne', 'relitti', 'grotte', 'deriva', 'grandi_animali', 'crociera']]
    ].map(function (g) {
      var opz = g[1].filter(function (k) { if (!quanti[k] || giaMostrati[k]) return false; giaMostrati[k] = 1; return true; }).map(function (k) {
        return '<option value="' + k + '">' + esc(nomeVoceCentro(k)) + ' (' + numero(quanti[k]) + ')</option>';
      }).join('');
      return opz ? '<optgroup label="' + esc(tr(g[0])) + '">' + opz + '</optgroup>' : '';
    }).join('');
    $('filtro-centro').value = sceltoC;
  }

  /* ---------- centri: didattiche, corsi, immersioni (da OpenStreetMap e dal sito del centro) ---------- */
  var DIDATTICHE = {
    padi: ['PADI', 'https://www.padi.com/dive-shops/'], ssi: ['SSI', 'https://www.divessi.com/en/locator/trainingcenters'], cmas: ['CMAS', 'https://www.cmas.org/'],
    naui: ['NAUI', 'https://www.naui.org/'], raid: ['RAID', 'https://www.diveraid.com/'], sdi_tdi: ['SDI / TDI', 'https://www.tdisdi.com/'],
    gue: ['GUE', 'https://www.gue.com/'], iantd: ['IANTD', 'https://www.iantd.com/'], bsac: ['BSAC', 'https://www.bsac.com/'], psai: ['PSAI', 'https://www.psai.com/'],
    utd: ['UTD', 'https://www.utdscubadiving.com/'], iart: ['IART', ''], andi: ['ANDI', 'https://www.andihq.com/'],
    padi_freediver: ['PADI Freediver', 'https://www.padi.com/freediving'], aida: ['AIDA', 'https://www.aidainternational.org/'],
    molchanovs: ['Molchanovs', 'https://molchanovs.com/'], apnea_academy: ['Apnea Academy', '']
  };
  var VOCI_CENTRO = {
    cat: { scuola: 'Scuola e centro immersioni', negozio: 'Negozio di attrezzatura', club: 'Club o associazione', resort: 'Resort con alloggio', tecnico: 'Immersione tecnica', apnea: 'Apnea', crociera: 'Crociere subacquee' },
    qual: { padi_5star: 'Centro PADI 5 stelle', padi_idc: 'Forma istruttori (IDC)', ssi_diamond: 'Centro SSI Diamond', ssi_itc: 'Centro di formazione istruttori SSI', eco: 'Impegno per l\'ambiente (Green Fins, AWARE, Blue Oceans)', dan: 'Legato a DAN (assicurazione e sicurezza)' },
    corsi: { prova: 'Prova (battesimo)', bambini: 'Corsi per bambini', base: 'Primo brevetto (Open Water)', avanzato: 'Avanzato', soccorso: 'Soccorso e primo soccorso', nitrox: 'Corso Nitrox',
      profonda: 'Immersione profonda', relitti_corso: 'Corso relitti', notturna_corso: 'Corso notturna', sidemount: 'Sidemount', muta_stagna: 'Muta stagna', assetto: 'Assetto',
      foto: 'Foto e video subacquei', tecnico: 'Immersione tecnica', grotta: 'Grotte e cenote', rebreather: 'Rebreather', professionale: 'Professionali (Divemaster, istruttore)',
      apnea: 'Apnea', snorkeling: 'Snorkeling', disabili: 'Per persone con disabilità' },
    imm: { barca: 'Dalla barca', riva: 'Da riva', notturne: 'Notturne', relitti: 'Relitti', grotte: 'Grotte e cenote', deriva: 'In corrente', crociera: 'Crociere subacquee',
      reef: 'Barriere e scogliere', macro: 'Macro', grandi_animali: 'Grandi animali (squali, mante, delfini)', ghiaccio: 'Sotto il ghiaccio', altitudine: 'In quota' },
    serv: { noleggio: 'Noleggio attrezzatura', ricariche: 'Ricarica bombole', nitrox_ricarica: 'Nitrox disponibile', ossigeno: 'Ossigeno di emergenza', alloggio: 'Alloggio',
      trasferimenti: 'Trasferimenti', piccoli_gruppi: 'Piccoli gruppi', negozio: 'Negozio', assicurazione: 'Assicurazione subacquea', trimix: 'Trimix' }
  };
  function nomeVoceCentro(k) {
    if (DIDATTICHE[k]) return DIDATTICHE[k][0];
    for (var g in VOCI_CENTRO) if (VOCI_CENTRO[g][k]) return tr(VOCI_CENTRO[g][k]);
    return k;
  }
  function nomeLingua(c) {
    try { return new Intl.DisplayNames([lingua], { type: 'language' }).of(c); } catch (e) { return c; }
  }
  function disegnaCentro(l, det) {
    var box = $('blocco-centro'); if (!box) return;
    var righe = [];
    function chip(testo, classe) { return '<span class="etichetta' + (classe ? ' ' + classe : '') + '">' + esc(testo) + '</span>'; }
    function voci(et, gruppo, lista) {
      var v = (lista || []).filter(function (k) { return VOCI_CENTRO[gruppo][k]; });
      if (v.length) righe.push('<div class="voce-centro"><b>' + esc(tr(et)) + '</b><div>' + v.map(function (k) { return chip(tr(VOCI_CENTRO[gruppo][k])); }).join('') + '</div></div>');
    }
    voci('Tipo di centro', 'cat', det.cat);
    if ((det.did || []).length) {
      righe.push('<div class="voce-centro"><b>' + esc(tr('Didattiche')) + '</b><div>' + det.did.map(function (d) {
        var da = String(d[1] || ''), fonti = [];
        if (da.indexOf('s') >= 0) fonti.push(tr('sul sito del centro'));
        if (da.indexOf('o') >= 0) fonti.push(tr('su OpenStreetMap'));
        if (da.indexOf('m') >= 0) fonti.push(tr('deciso a mano'));
        var n = DIDATTICHE[d[0]] ? DIDATTICHE[d[0]][0] : d[0];
        return '<span class="etichetta forte" title="' + esc(fonti.join(', ')) + '">' + esc(n) + ' <small>' + esc(fonti.join(' · ')) + '</small></span>';
      }).join('') + '</div></div>');
    }
    if ((det.fed || []).length) righe.push('<div class="voce-centro"><b>' + esc(tr('Federazioni')) + '</b><div>' + det.fed.map(function (f) { return chip(f); }).join('') + '</div></div>');
    voci('Riconoscimenti', 'qual', det.qual);
    voci('Corsi proposti', 'corsi', det.corsi);
    voci('Immersioni proposte', 'imm', det.imm);
    voci('Servizi dal sito', 'serv', det.servSito);
    if ((det.lingue || []).length) righe.push('<div class="voce-centro"><b>' + esc(tr('Lingue parlate')) + '</b><div>' + det.lingue.map(function (c) { return chip(nomeLingua(c)); }).join('') + '</div></div>');
    var s = det.sito || {}, nota = '';
    if (s.pagine) nota = trf('Dichiarato dal centro sul suo sito, letto il {d} ({n} pagine). Corsi e didattiche cambiano: chiedi sempre conferma.', { d: s.letto, n: s.pagine });
    else if (s.esito) nota = tr('Il sito del centro non si è potuto leggere.');
    var link = (det.did || []).map(function (d) { return DIDATTICHE[d[0]]; }).filter(function (x) { return x && x[1]; })
      .map(function (x) { return '<a href="' + esc(x[1]) + '" target="_blank" rel="noopener">' + esc(x[0]) + '</a>'; });
    box.innerHTML = '<h3>' + esc(tr('Il centro in breve')) + '</h3>' +
      (righe.length ? righe.join('') : '<p class="nota">' + esc(tr('Su corsi e didattiche non sappiamo ancora niente: chiedi al centro.')) + '</p>') +
      (nota ? '<p class="nota">' + esc(nota) + '</p>' : '') +
      (link.length ? '<p class="nota">' + esc(tr('Cercalo sui siti delle didattiche')) + ': ' + link.join(' · ') + '</p>' : '') +
      '<details class="prima-di-prenotare"><summary><b>' + esc(tr('Prima di prenotare')) + '</b></summary><ul>' +
      ['Chiedi quanti subacquei ci sono per guida e se la guida entra in acqua.', 'Controlla che a bordo ci siano ossigeno e cassetta di primo soccorso.',
        'Prova l\'attrezzatura a noleggio e chiedi quando è stato controllato il compressore.',
        'Porta brevetto, logbook e assicurazione subacquea; dopo una lunga pausa chiedi un\'immersione di ripasso.',
        'Leggi le recensioni cercando problemi di sicurezza che si ripetono, non il singolo commento.'].map(function (x) { return '<li>' + esc(tr(x)) + '</li>'; }).join('') +
      '</ul><p class="nota">' + esc(tr('Consigli presi dalle guide di DAN, PADI e SSI per scegliere un centro.')) + '</p></details>';
  }

  var centroOrdine = null, qui = null, vicinoElenco = null;   // qui: la tua posizione, da «Vicino a me» (vicino.js); resta finché non sposti tu la mappa
  function applica() {
    filtro.testo = $('cerca').value;
    filtro.paese = $('filtro-paese').value;
    filtro.profMin = Number($('filtro-prof').value) || 0;
    filtro.fiduciaMin = Number($('filtro-fiducia').value) || 0;
    filtro.pesi = stato.impostazioni.pesi;
    filtro.soloWiki = $('filtro-wiki').checked;
    filtro.soloApnea = $('filtro-apnea').checked;
    filtro.preferiti = $('filtro-preferiti').checked ? new Set(stato.preferiti) : null;
    filtro.livelloMax = Number($('filtro-livello').value) || 0;
    filtro.centro = $('filtro-centro').value;
    filtro.anni = tempoFiltro();
    var qualiSegni = $('filtro-segni').value;
    filtro.segni = qualiSegni ? function (id) { var g = stato.segni[id]; return !!g && (qualiSegni === 'note' ? !!(g.nota || g.consiglio || g.utili.length || g.voto) : !!g[qualiSegni]); } : null;
    risultati = L.filtra(LUOGHI, filtro, nomePaese, nomeMare);
    ordina();
    mostrati = MAX_ELENCO;
    disegnaElenco();
    aggiornaPunti();
  }
  /* «Relitti nel tempo» (Metodo Atlanti, punto 40, 25/12/2026): barre per decennio di affondamento e due cursori; filtra elenco e mappa.
     Gli anni vengono da dati/anni.json (strumenti/anni_relitti.py). Chi non ha l'anno manca solo da questa linea: con «Tutti gli anni»
     o chiudendo il riquadro torna tutto. */
  var tempo = { di: null, gruppi: [], dal: 0, al: 0, attivo: false, carico: null };
  function tempoFiltro() {
    if (!tempo.attivo || !tempo.gruppi.length) return null;
    return { dal: tempo.gruppi[tempo.dal].da, al: tempo.gruppi[tempo.al].a, di: tempo.di };
  }
  function annoGruppo(g, fine) { return g.da < L.PRIMA_DEL && !fine ? String(g.da) : String(fine ? g.a : g.da); }
  function disegnaTempo() {
    var g = tempo.gruppi; if (!g.length) return;
    var max = Math.max.apply(null, g.map(function (x) { return x.n; })) || 1;
    $('tempo-barre').innerHTML = g.map(function (x, i) {
      var dentro = tempo.attivo && i >= tempo.dal && i <= tempo.al;
      var etichetta = x.da < L.PRIMA_DEL ? trf('prima del {anno}', { anno: L.PRIMA_DEL }) : String(x.da);
      return '<button type="button" data-g="' + i + '" class="' + (dentro ? 'dentro' : '') + '" style="height:' + Math.max(4, Math.round(x.n / max * 100)) + '%" ' +
        'aria-pressed="' + dentro + '" title="' + esc(trf('{anno}: {n} relitti', { anno: etichetta, n: numero(x.n) })) + '" aria-label="' + esc(trf('{anno}: {n} relitti', { anno: etichetta, n: numero(x.n) })) + '"></button>';
    }).join('');
    $('tempo-dal').max = $('tempo-al').max = g.length - 1;
    $('tempo-dal').value = tempo.dal; $('tempo-al').value = tempo.al;
    $('tempo-dal-v').textContent = annoGruppo(g[tempo.dal], false); $('tempo-al-v').textContent = annoGruppo(g[tempo.al], true);
    var tot = Object.keys(tempo.di).length, relitti = LUOGHI.filter(function (l) { return l.tipo === 'r'; }).length;
    $('tempo-stato').textContent = tempo.attivo
      ? trf('{n} relitti affondati fra il {dal} e il {al}.', { n: numero(risultati.length), dal: annoGruppo(g[tempo.dal], false), al: annoGruppo(g[tempo.al], true) })
      : trf('Solo i relitti con l\'anno di affondamento conosciuto ({n} su {tot}): gli altri restano nell\'atlante, fuori solo da questa linea.', { n: numero(tot), tot: numero(relitti) });
    $('tempo-tutti').hidden = !tempo.attivo;
  }
  function cambiaTempo(dal, al) {
    tempo.dal = Math.min(dal, al); tempo.al = Math.max(dal, al);
    tempo.attivo = !(tempo.dal === 0 && tempo.al === tempo.gruppi.length - 1);
    applica(); disegnaTempo();
    if (tempo.attivo) inquadraRisultati();
  }
  function apriTempo() {
    if (!tempo.carico) tempo.carico = fetch('dati/anni.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { tempo.di = d.relitti || {}; tempo.gruppi = L.decenni(tempo.di); tempo.dal = 0; tempo.al = tempo.gruppi.length - 1; })
      .catch(function (e) { tempo.carico = null; throw e; });
    $('tempo-stato').textContent = tr('Carico gli anni…');
    tempo.carico.then(disegnaTempo).catch(function () { $('tempo-stato').textContent = tr('Anni dei relitti non disponibili ora: riprova con la rete.'); });
  }
  function ordina() {
    var c = qui ? { lat: qui.lat, lng: qui.lon } : centroOrdine;
    if (c) {
      risultati.forEach(function (l) { l._d = qui ? Vicino.km(qui.lat, qui.lon, l.lat, l.lon) : L.km(c.lat, c.lng, l.lat, l.lon); });
      risultati.sort(function (a, b) { return a._d - b._d; });
    } else {
      var pr = { g: 0, s: 1, l: 2, r: 3, c: 4 };
      risultati.sort(function (a, b) { return (b.wiki - a.wiki) || (pr[a.tipo] - pr[b.tipo]) || (!a.nome - !b.nome) || a.nome.localeCompare(b.nome); });
    }
  }
  function disegnaElenco() {
    $('conto').textContent = trf('{n} luoghi', { n: numero(risultati.length) }) + (qui ? ' · ' + tr('Elenco ordinato dal più vicino a te.').replace(/\.$/, '') : centroOrdine ? ' · ' + tr('i più vicini al centro della mappa per primi') : '');
    $('elenco').innerHTML = risultati.slice(0, mostrati).map(function (l) {
      var dove = [bandiera(l.paese) + ' ' + nomePaese(l.paese), nomeMare(l.mare)].filter(function (x) { return x.trim(); }).join(' · ');
      var prof = l.prof ? ' · ' + misuraProf(l.prof) : '';
      if (l.fid) prof += ' · ' + tr('Fiducia') + ' ' + L.punteggio(l.fid, stato.impostazioni.pesi) + '/100';
      if (l.liv) prof += ' · ' + nomeLivello(l.liv);
      prof += segniBreve(l.id);
      return '<li><button type="button" data-id="' + esc(l.id) + '"><span class="icona" aria-hidden="true">' + iconaTipo(l.tipo) + '</span><span><b>' +
        (nomeLista(l) ? nomeP(nomeLista(l)) : esc(tr('Senza nome'))) + '</b>' + (qui && isFinite(l._d) ? '<span class="distanza">' + esc(Vicino.scriviKm(l._d, lingua)) + '</span>' : '') + '<small>' + esc(nomeTipo(l.tipo)) + prof + (l.wiki ? ' · W' : '') + '<br>' + esc(dove) + '</small></span></button></li>';
    }).join('') || '<li class="nota">' + esc(tr('Nessun luogo con questi filtri.')) + '</li>';
    $('elenco').querySelectorAll('button[data-id]').forEach(function (b) { b.onclick = function () { apri(b.dataset.id, true); }; });
    $('altri').hidden = risultati.length <= mostrati;
  }

  /* Città, isole e paesi fuori dall'atlante: la tendina comune (ricerca.js) li cerca su OpenStreetMap; qui il volo e la puntina dorata
     (Metodo Atlanti, punti 10-12). m = { nome, lat, lon, limiti, sigla, dove } */
  var puntina = null;
  function volaSu(m) {
    if (!mappa) return;
    var lento = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1800;
    if (m.limiti) mappa.fitBounds(m.limiti, { padding: 60, maxZoom: 12, duration: lento });
    else mappa.flyTo({ center: [m.lon, m.lat], zoom: 11, duration: lento });
    if (puntina) puntina.remove();
    var el = document.createElement('div'); el.className = 'puntina-dorata';
    el.innerHTML = '<span class="onda"></span><span class="punta"></span><b>' + nomeP(m.nome || '') + '</b>';
    puntina = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([m.lon, m.lat]).addTo(mappa);
    if (window.innerWidth <= 760) $('pannello').classList.add('chiuso');
  }
  function nomeLivello(n) { var x = L.LIVELLI.filter(function (v) { return v.id === n; })[0]; return x ? tr(x.nome) : ''; }
  function segniBreve(id) {
    var g = stato.segni[id] || {}, out = '';
    if (stato.preferiti.indexOf(id) >= 0) out += ' ★';
    if (g.visto) out += ' ✓';
    if (g.voglio) out += ' ⚑';
    return out;
  }
  function misuraProf(m) { return stato.impostazioni.unita === 'imperiale' ? L.piedi(m) + ' ft' : m + ' m'; }
  function misuraTemp(c) { return stato.impostazioni.unita === 'imperiale' ? L.fahrenheit(c) + ' °F' : numero(c, 1) + ' °C'; }

  /* ---------- mappa ---------- */
  var mappa = null, pronta = false, sfondo = 'sat', globo = null;   // globo: il mappamondo resta dritto (globo.js)
  /* i gruppi di lettere già composti (blocchi indiani e area privata dell'Unicode) vengono da lib/glifi/, in un solo stile Noto */
  var BLOCCHI_COMPOSTI = [63488, 63232, 62976, 62720, 62464, 62208, 61952, 61696, 61440, 61184, 60928, 60672, 60416, 60160, 59904,
    59648, 59392, 59136, 58880, 58624, 58368, 58112, 57856, 57600, 3072, 2816, 2560, 2304, 10240, 10752];
  function glifiComposti(url, tipo) {
    if (tipo !== 'Glyphs') return undefined;
    var m = /(\d+)-(\d+)\.pbf$/.exec(url);
    if (m && BLOCCHI_COMPOSTI.indexOf(+m[1]) >= 0) return { url: new URL('lib/glifi/' + m[1] + '-' + m[2] + '.pbf', location.href).href };
    return undefined;
  }
  function preparaMappa() {
    if (!window.maplibregl) { $('mappa-errore').hidden = false; $('mappa-errore').textContent = tr('La mappa non si carica. L\'elenco e le schede funzionano lo stesso.'); return; }
    /* unisce le lettere dei nomi: arabo ed ebraico da destra, scritture indiane, birmano e khmer con i gruppi già composti
       (lib/scritture.js, composto da strumenti/scritture.py). Si carica subito: le lettere indiane non lo farebbero partire da sole. */
    try { if (maplibregl.getRTLTextPluginStatus() === 'unavailable') maplibregl.setRTLTextPlugin(new URL('lib/scritture.js', location.href).href, false); } catch (e) {}
    try {
      mappa = new maplibregl.Map({
        container: 'mappa',
        transformRequest: glifiComposti,
        style: {
          version: 8,
          projection: { type: 'globe' },
          glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
          sources: {
            sat: { type: 'raster', tileSize: 256, maxzoom: 14, tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'],
              attribution: 'Satellite: <a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless 2016</a> EOX IT Services GmbH (Copernicus Sentinel data 2016, CC BY 4.0)' },
            fondali: { type: 'raster', tileSize: 256, maxzoom: 12,
              tiles: ['https://wms.gebco.net/mapserv?service=WMS&request=GetMap&version=1.3.0&layers=GEBCO_LATEST&styles=&crs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256&format=image/png'],
              attribution: 'Fondali: <a href="https://www.gebco.net" target="_blank" rel="noopener">GEBCO</a> Compilation Group' },
            luoghi: { type: 'geojson', data: vuoto(), cluster: true, clusterRadius: 42, clusterMaxZoom: 9 },
            scelto: { type: 'geojson', data: vuoto() },
            miei: { type: 'geojson', data: vuoto() },
            evidenza: { type: 'geojson', data: vuoto() },
            nomi: { type: 'vector', url: 'https://tiles.openfreemap.org/planet',
              attribution: 'Confini e nomi: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> (OpenFreeMap)' }
          },
          layers: [
            { id: 'sat', type: 'raster', source: 'sat' },
            { id: 'fondali', type: 'raster', source: 'fondali', layout: { visibility: 'none' } }
          ].concat(stratiCarta()).concat(stratiConfiniENomi()).concat([
            { id: 'evidenza', type: 'fill', source: 'evidenza', paint: { 'fill-color': '#ffd58a', 'fill-opacity': 0.25 } },
            { id: 'gruppi', type: 'circle', source: 'luoghi', filter: ['has', 'point_count'],
              paint: { 'circle-color': '#0a4d6e', 'circle-stroke-color': '#36c5f0', 'circle-stroke-width': 2,
                'circle-radius': ['step', ['get', 'point_count'], 14, 50, 18, 300, 24, 2000, 30] } },
            { id: 'gruppi-numero', type: 'symbol', source: 'luoghi', filter: ['has', 'point_count'],
              layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#e8f7ff' } },
            { id: 'punti', type: 'circle', source: 'luoghi', filter: ['!', ['has', 'point_count']],
              paint: { 'circle-color': coloreTipo(), 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 4, 10, 7, 14, 9],
                'circle-stroke-color': '#021522', 'circle-stroke-width': 1.5 } },
            { id: 'nomi', type: 'symbol', source: 'luoghi', minzoom: 9, filter: ['!', ['has', 'point_count']],
              layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-optional': true },
              paint: { 'text-color': '#ffffff', 'text-halo-color': '#021522', 'text-halo-width': 1.4 } },
            { id: 'miei', type: 'circle', source: 'miei', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 6, 10, 11], 'circle-color': 'transparent',
              'circle-stroke-width': 2.5, 'circle-stroke-color': ['match', ['get', 's'], 'visto', '#7bd88f', 'voglio', '#c792ea', '#ffd58a'] } },
            { id: 'scelto', type: 'circle', source: 'scelto', paint: { 'circle-radius': 13, 'circle-color': 'transparent', 'circle-stroke-color': '#ffd58a', 'circle-stroke-width': 3 } }
          ]),
          sky: { 'sky-color': '#03132a', 'horizon-color': '#5fb6ff', 'fog-color': '#a8d4ff', 'sky-horizon-blend': 0.6, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] }
        },
        center: [20, 18], zoom: window.innerWidth > 760 ? 1.6 : 0.6, minZoom: 0, maxZoom: 17,
        attributionControl: { compact: true },
        locale: scritteMappa()
      });
      if (typeof Globo !== 'undefined') globo = Globo.collega({ mappa: mappa, tr: tr });   // da lontano sempre dritto, su ogni dispositivo (globo.js)
      mappa.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
      spazioPannello();
      /* i punti si possono disegnare appena lo stile è pronto: non serve aspettare tutte le foto del satellite */
      var allaPartenza = function () {
        if (pronta || !mappa.getSource('luoghi')) return;  /* basta lo stile letto: le tessere del satellite arrivano dopo */
        /* i nomi dei luoghi sotto i gruppi di punti (i cerchi con il numero restano leggibili) e sopra le zone evidenziate */
        mappa.getStyle().layers.map(function (x) { return x.id; }).filter(function (id) { return STRATI_CON_TESTO.indexOf(id) >= 0; }).forEach(function (id) { var l = mappa.getLayer(id); if (l && l.type === 'symbol' && mappa.getLayer('gruppi')) mappa.moveLayer(id, 'gruppi'); });
        pronta = true; spazioPannello(); aggiornaPunti(); cambiaSfondo(sfondo); aggiornaNomiMappa();
        if (luogoAperto) {
          mappa.getSource('scelto').setData({ type: 'Feature', geometry: { type: 'Point', coordinates: [luogoAperto.lon, luogoAperto.lat] }, properties: {} });
          mappa.jumpTo({ center: [luogoAperto.lon, luogoAperto.lat], zoom: 10 });
        }
      };
      mappa.on('style.load', allaPartenza); mappa.on('styledata', allaPartenza); mappa.on('load', allaPartenza);
      /* quando una fonte finisce di caricarsi MapLibre rimette i crediti scritti alla partenza: si ritraducono */
      mappa.on('load', scritteBottoniMappa);   // nome per la voce di canvas e comandi (Testo.comandiMappa)
      mappa.on('load', creditiMappa); mappa.on('sourcedata', function (e) { if (e.sourceDataType === 'metadata') creditiMappa(); });
      window.addEventListener('resize', spazioPannello);
      if (window.ResizeObserver) { var occhio = new ResizeObserver(spazioPannello); occhio.observe($('pannello')); occhio.observe($('scheda')); occhio.observe($('comandi-mappa')); var crediti = document.querySelector('.maplibregl-ctrl-attrib'); if (crediti) occhio.observe(crediti); }
      $('pannello').addEventListener('transitionend', spazioPannello);   // aperto o chiuso: la misura cambia senza cambiare taglia
      mappa.on('error', function (e) { if (e && e.error) console.warn('mappa:', e.error.message || e.error); });
      mappa.on('click', 'punti', function (e) {
        if (giochi && giochi.inCaccia()) return;   // nella caccia sul globo il tocco non apre schede
        var f = e.features[0]; if (!f) return;
        /* più luoghi nello stesso punto (entro una decina di metri): un elenco, come nell'Atlante Archeologico (punto 8) */
        var p = e.point, vicini = mappa.queryRenderedFeatures([[p.x - 10, p.y - 10], [p.x + 10, p.y + 10]], { layers: ['punti'] });
        var c = f.geometry.coordinates, ids = {};
        vicini.forEach(function (g) { var d = g.geometry.coordinates; if (Math.abs(d[0] - c[0]) < 1e-4 && Math.abs(d[1] - c[1]) < 1e-4) ids[g.properties.id] = 1; });
        var lista = Object.keys(ids);
        if (lista.length > 1) mostraPila(lista); else apri(f.properties.id, false);
      });
      mappa.on('click', 'gruppi', function (e) {
        if (giochi && giochi.inCaccia()) return;
        var f = e.features[0];
        mappa.getSource('luoghi').getClusterExpansionZoom(f.properties.cluster_id).then(function (z) {
          if (z <= mappa.getZoom() + 0.01 || mappa.getZoom() >= 16) {  /* il gruppo non si apre più ingrandendo: elenco */
            mappa.getSource('luoghi').getClusterLeaves(f.properties.cluster_id, 50, 0).then(function (foglie) { mostraPila(foglie.map(function (x) { return x.properties.id; })); });
          } else mappa.easeTo({ center: f.geometry.coordinates, zoom: z + 0.5 });
        });
      });
      ['punti', 'gruppi'].forEach(function (s) {
        mappa.on('mouseenter', s, function () { mappa.getCanvas().style.cursor = 'pointer'; });
        mappa.on('mouseleave', s, function () { mappa.getCanvas().style.cursor = ''; });
      });
      var t;
      mappa.on('moveend', function (e) {
        if (e && e.originalEvent && qui) { qui = null; if (vicinoElenco) vicinoElenco.togli(); }   // hai spostato tu la mappa: si torna al centro della mappa
        clearTimeout(t);
        t = setTimeout(function () {
          centroOrdine = mappa.getZoom() >= 2.5 ? mappa.getCenter() : null;
          ordina(); disegnaElenco();
        }, 250);
      });
    } catch (e) {
      mappa = null;
      $('mappa-errore').hidden = false; $('mappa-errore').textContent = tr('Questo dispositivo non riesce a disegnare la mappa. L\'elenco e le schede funzionano lo stesso.');
    }
  }
  /* la parte di mappa coperta dal pannello non conta: il centro della vista resta nello spazio libero */
  function spazioPannello() {
    /* sul telefono le attribuzioni (dovute per licenza) e i comandi della mappa stanno sopra il pannello o la scheda, non dietro */
    var chiuso = $('scheda').hidden && $('pannello').classList.contains('chiuso'), telefono = window.innerWidth <= 760;
    var sopra = !$('scheda').hidden ? $('scheda') : chiuso ? $('apri-pannello') : $('pannello');   // a pannello chiuso: sopra il bottone «Cerca e filtri»
    document.documentElement.style.setProperty('--sotto', telefono ? Math.max(0, Math.round(window.innerHeight - sopra.getBoundingClientRect().top + (chiuso ? 8 : 0))) + 'px' : '0px');
    /* sul telefono, se zoom e bussola salgono fin sotto ricerca e «Mappa» (testo grande, scheda aperta), si nascondono: restano le due dita */
    var radice = document.documentElement, zoom = document.querySelector('.maplibregl-ctrl-bottom-right .maplibregl-ctrl-group');
    var copre = function () { return telefono && zoom && zoom.getBoundingClientRect().height > 0 && zoom.getBoundingClientRect().top < $('comandi-mappa').getBoundingClientRect().bottom + 4; };
    radice.classList.remove('mappa-stretta', 'senza-bussola');
    if (copre()) radice.classList.add('senza-bussola');   // prima si toglie solo la bussola
    if (copre()) radice.classList.add('mappa-stretta');
    if (!mappa) return;
    var largo = window.innerWidth > 760, destra = document.documentElement.dir === 'rtl';
    var p = largo ? $('pannello').getBoundingClientRect().width + 24 : 0;
    var q = largo && !$('scheda').hidden ? $('scheda').getBoundingClientRect().width + 24 : 0;
    var nuovo = { left: destra ? q : p, right: destra ? p : q, top: largo ? 0 : 50, bottom: largo ? 0 : (!$('scheda').hidden ? $('scheda').getBoundingClientRect().height : $('pannello').classList.contains('chiuso') ? 70 : $('pannello').getBoundingClientRect().height) };
    /* setPadding ferma il movimento in corso: al primo trascinamento MapLibre chiude i crediti, il ResizeObserver chiama di qui
       e il globo si fermava subito (COMPITO-GLOBO, 26/12/2026). Si chiama solo se le misure cambiano davvero */
    var ora = mappa.getPadding(), uguale = ['left', 'right', 'top', 'bottom'].every(function (k) { return Math.abs((ora[k] || 0) - nuovo[k]) < 0.5; });
    if (!uguale) mappa.setPadding(nuovo);
  }
  function vuoto() { return { type: 'FeatureCollection', features: [] }; }
  function coloreTipo() { var c = ['match', ['get', 't']]; L.TIPI.forEach(function (t) { c.push(t.id, t.colore); }); c.push('#ffffff'); return c; }
  function aggiornaMiei() {
    if (!mappa || !pronta || !mappa.getSource('miei')) return;
    var ids = {};
    stato.preferiti.forEach(function (id) { ids[id] = 'preferito'; });
    Object.keys(stato.segni).forEach(function (id) { var g = stato.segni[id]; if (g.voglio) ids[id] = 'voglio'; if (g.visto) ids[id] = 'visto'; });
    mappa.getSource('miei').setData({ type: 'FeatureCollection', features: Object.keys(ids).filter(function (id) { return PER_ID[id]; }).map(function (id) {
      var l = PER_ID[id]; return { type: 'Feature', geometry: { type: 'Point', coordinates: [l.lon, l.lat] }, properties: { s: ids[id] } };
    }) });
  }
  function aggiornaPunti() {
    aggiornaMiei();
    if (!mappa || !pronta) return;
    mappa.getSource('luoghi').setData({ type: 'FeatureCollection', features: risultati.map(function (l) {
      return { type: 'Feature', geometry: { type: 'Point', coordinates: [l.lon, l.lat] }, properties: { id: l.id, t: l.tipo, n: l.nome } };
    }) });
  }
  /* Confini e nomi su tutti gli sfondi (satellite, carta, fondali): il nome nella lingua dell'app e, se diverso,
     quello originale piccolo sotto. */
  var STRATI_NOMI = ['ov-confini-stati', 'ov-confini-regioni', 'ov-nomi-mari', 'ov-nomi-stati', 'ov-nomi-regioni', 'ov-nomi-citta', 'ov-nomi-paesi', 'ov-nomi-isole'];
  var STRATI_CON_TESTO = ['ov-nomi-mari', 'ov-nomi-stati', 'ov-nomi-regioni', 'ov-nomi-citta', 'ov-nomi-paesi', 'ov-nomi-isole'];
  function nomeDoppio() {
    /* pezzo comune nomi_mappa.js (Metodo, COMPITO-LINGUE.md): nome nella lingua scelta, originale piccolo sotto; zh, ar e ru con le
       regole nate qui; le regioni senza nome nella lingua non restano in inglese */
    return NomiMappa.doppio(lingua, { colore: sfondo === 'carta' ? '#4f6170' : '#cfe6f5' });
  }
  function stratiConfiniENomi() {
    var ALONE = 'rgba(2, 14, 26, .85)';
    function z(a) { return ['interpolate', ['linear'], ['zoom']].concat(a); }
    function classe(v) { return ['in', ['get', 'class'], ['literal', v]]; }
    function confine(livelli) { return ['all', ['in', ['get', 'admin_level'], ['literal', livelli]], ['!=', ['get', 'maritime'], 1]]; }
    function scritta(id, strato, min, filtro, layout, paint, max) {
      var l = { id: id, type: 'symbol', source: 'nomi', 'source-layer': strato, minzoom: min, filter: filtro,
        layout: Object.assign({ 'text-field': nomeDoppio(), 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-max-width': 9, 'text-padding': 3, 'text-line-height': 1.15 }, layout),
        paint: Object.assign({ 'text-color': '#ffffff', 'text-halo-color': ALONE, 'text-halo-width': 1.4 }, paint) };
      if (max) l.maxzoom = max;
      return l;
    }
    var PUNTO = ['==', ['geometry-type'], 'Point'];
    return [
      { id: 'ov-confini-regioni', type: 'line', source: 'nomi', 'source-layer': 'boundary', minzoom: 4, filter: confine([3, 4]),
        layout: { 'line-join': 'round' }, paint: { 'line-color': '#ffe9a8', 'line-opacity': 0.55, 'line-width': z([4, 0.4, 10, 1.4]), 'line-dasharray': [4, 2] } },
      { id: 'ov-confini-stati', type: 'line', source: 'nomi', 'source-layer': 'boundary', minzoom: 0, filter: confine([2]),
        layout: { 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-opacity': 0.85, 'line-width': z([1, 0.6, 6, 1.6, 10, 2.4]) } },
      scritta('ov-nomi-mari', 'water_name', 0, ['all', PUNTO, classe(['ocean', 'sea'])],
        { 'text-font': ['Noto Sans Italic'], 'text-size': z([0, 10.5, 4, 14, 8, 17]), 'text-letter-spacing': 0.12, 'text-max-width': 7 }, { 'text-color': '#bfe3ff' }),
      scritta('ov-nomi-isole', 'place', 7, classe(['island']), { 'text-font': ['Noto Sans Italic'], 'text-size': 11.5 }, {}),
      scritta('ov-nomi-regioni', 'place', 4.5, classe(['state', 'province']),
        { 'text-size': z([4.5, 10, 8, 12.5]), 'text-transform': 'uppercase', 'text-letter-spacing': 0.1, 'symbol-sort-key': ['get', 'rank'] }, { 'text-color': '#ffe9a8' }, 9),
      scritta('ov-nomi-paesi', 'place', 8.5, classe(['town', 'village']), { 'text-size': z([8.5, 10.5, 14, 13.5]), 'symbol-sort-key': ['get', 'rank'] }, {}),
      scritta('ov-nomi-citta', 'place', 3.5, classe(['city']), { 'text-font': ['Noto Sans Bold'], 'text-size': z([3.5, 10.5, 8, 14, 13, 18]), 'symbol-sort-key': ['get', 'rank'] }, {}),
      scritta('ov-nomi-stati', 'place', 1.2, ['all', classe(['country']), ['!', ['in', ['coalesce', ['get', 'iso_a2'], ''], ['literal', ['VA', 'SM', 'MC', 'LI', 'AD']]]]],
        { 'text-font': ['Noto Sans Bold'], 'text-size': z([1.2, 10, 5, 16]), 'symbol-sort-key': ['get', 'rank'] }, {}, 8)
    ];
  }
  /* La «Carta»: terre, acque, boschi, strade ed edifici disegnati dalle tessere vettoriali OpenFreeMap (OpenStreetMap),
     così i nomi sopra sono quelli dell'atlante, nella lingua scelta, come sul satellite. */
  var STRATI_CARTA = [];
  function stratiCarta() {
    function z(a) { return ['interpolate', ['linear'], ['zoom']].concat(a); }
    function classe(v) { return ['in', ['get', 'class'], ['literal', v]]; }
    var nascosto = { visibility: 'none' };
    var l = [
      { id: 'carta-fondo', type: 'background', layout: nascosto, paint: { 'background-color': '#f2efe6' } },
      { id: 'carta-ghiaccio', type: 'fill', source: 'nomi', 'source-layer': 'landcover', filter: classe(['ice']), layout: nascosto, paint: { 'fill-color': '#ffffff' } },
      { id: 'carta-boschi', type: 'fill', source: 'nomi', 'source-layer': 'landcover', filter: classe(['wood', 'forest']), layout: nascosto, paint: { 'fill-color': '#cfe3c0', 'fill-opacity': 0.8 } },
      { id: 'carta-prati', type: 'fill', source: 'nomi', 'source-layer': 'landcover', filter: classe(['grass', 'farmland', 'wetland']), layout: nascosto, paint: { 'fill-color': '#e3ecd2', 'fill-opacity': 0.7 } },
      { id: 'carta-sabbia', type: 'fill', source: 'nomi', 'source-layer': 'landcover', filter: classe(['sand']), layout: nascosto, paint: { 'fill-color': '#f5e8c3' } },
      { id: 'carta-parchi', type: 'fill', source: 'nomi', 'source-layer': 'park', layout: nascosto, paint: { 'fill-color': '#c8e2b3', 'fill-opacity': 0.5 } },
      { id: 'carta-citta', type: 'fill', source: 'nomi', 'source-layer': 'landuse', filter: classe(['residential', 'suburb', 'neighbourhood', 'commercial', 'industrial']), layout: nascosto, paint: { 'fill-color': '#e7e1d6', 'fill-opacity': z([5, 0.4, 12, 0.8]) } },
      { id: 'carta-acqua', type: 'fill', source: 'nomi', 'source-layer': 'water', layout: nascosto, paint: { 'fill-color': '#9fcbe8' } },
      { id: 'carta-fiumi', type: 'line', source: 'nomi', 'source-layer': 'waterway', minzoom: 6, layout: nascosto, paint: { 'line-color': '#9fcbe8', 'line-width': z([6, 0.5, 12, 2, 16, 5]) } },
      { id: 'carta-edifici', type: 'fill', source: 'nomi', 'source-layer': 'building', minzoom: 14, layout: nascosto, paint: { 'fill-color': '#ddd4c6', 'fill-outline-color': '#cbbfae' } },
      { id: 'carta-strade-minori', type: 'line', source: 'nomi', 'source-layer': 'transportation', minzoom: 11, filter: classe(['minor', 'service', 'track', 'path']),
        layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': z([11, 0.5, 16, 4]) } },
      { id: 'carta-strade', type: 'line', source: 'nomi', 'source-layer': 'transportation', minzoom: 5, filter: classe(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']),
        layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['match', ['get', 'class'], ['motorway', 'trunk'], '#f6c27a', '#ffffff'], 'line-width': z([5, 0.4, 10, 1.4, 16, 8]) } },
      { id: 'carta-traghetti', type: 'line', source: 'nomi', 'source-layer': 'transportation', minzoom: 6, filter: classe(['ferry']),
        layout: nascosto, paint: { 'line-color': '#5c8fb3', 'line-opacity': 0.45, 'line-width': 0.8, 'line-dasharray': [3, 3] } }
    ];
    STRATI_CARTA = l.map(function (x) { return x.id; });
    return l;
  }
  /* testi chiari con alone scuro su satellite e fondali, testi scuri con alone chiaro sulla carta */
  function coloriNomi(chiaro) {
    if (!mappa) return;
    STRATI_CON_TESTO.forEach(function (id) {
      if (!mappa.getLayer(id)) return;
      var base = { 'ov-nomi-mari': chiaro ? '#2f6f99' : '#bfe3ff', 'ov-nomi-regioni': chiaro ? '#7a5a1c' : '#ffe9a8' }[id] || (chiaro ? '#1b2a36' : '#ffffff');
      mappa.setPaintProperty(id, 'text-color', base);
      mappa.setPaintProperty(id, 'text-halo-color', chiaro ? 'rgba(255,255,255,.9)' : 'rgba(2, 14, 26, .85)');
    });
    if (mappa.getLayer('ov-confini-stati')) mappa.setPaintProperty('ov-confini-stati', 'line-color', chiaro ? '#7d6a8c' : '#ffffff');
    if (mappa.getLayer('ov-confini-regioni')) mappa.setPaintProperty('ov-confini-regioni', 'line-color', chiaro ? '#a99bb4' : '#ffe9a8');
    if (mappa.getLayer('nomi')) { mappa.setPaintProperty('nomi', 'text-color', chiaro ? '#0b2a3d' : '#ffffff'); mappa.setPaintProperty('nomi', 'text-halo-color', chiaro ? '#ffffff' : '#021522'); }
  }
  /* i crediti in fondo alla mappa nella lingua dell'app (MapLibre li riscrive solo se glielo si chiede) */
  var CREDITI_MAPPA = {
    sat: ['Satellite', '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless 2016</a> EOX IT Services GmbH (Copernicus Sentinel data 2016, CC BY 4.0)'],
    fondali: ['Fondali', '<a href="https://www.gebco.net" target="_blank" rel="noopener">GEBCO</a> Compilation Group'],
    nomi: ['Confini e nomi', '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> (OpenFreeMap)']
  };
  function creditiMappa() {
    try {
      Object.keys(CREDITI_MAPPA).forEach(function (k) { var f = mappa.getSource(k); if (f) f.attribution = tr(CREDITI_MAPPA[k][0]) + ': ' + CREDITI_MAPPA[k][1]; });
      (mappa._controls || []).forEach(function (c) { if (c._updateAttributions) { c._attribHTML = null; c._updateAttributions(); } });
    } catch (e) {}
  }
  function aggiornaNomiMappa() {
    if (!mappa || !pronta) return;
    creditiMappa();
    STRATI_CON_TESTO.forEach(function (id) { if (mappa.getLayer(id)) mappa.setLayoutProperty(id, 'text-field', nomeDoppio()); });
  }
  function cambiaSfondo(s) {
    sfondo = s;
    document.querySelectorAll('[data-sfondo]').forEach(function (b) { b.classList.toggle('attivo', b.dataset.sfondo === s); });
    if (!mappa || !pronta) return;
    ['sat', 'fondali'].forEach(function (id) { mappa.setLayoutProperty(id, 'visibility', id === s ? 'visible' : 'none'); });
    STRATI_CARTA.forEach(function (id) { if (mappa.getLayer(id)) mappa.setLayoutProperty(id, 'visibility', s === 'carta' ? 'visible' : 'none'); });
    STRATI_NOMI.forEach(function (id) { if (mappa.getLayer(id)) mappa.setLayoutProperty(id, 'visibility', 'visible'); });
    coloriNomi(s === 'carta');
    aggiornaNomiMappa();
  }

  /* ---------- scheda di un luogo ---------- */
  function mostraPila(ids) {
    var ls = ids.map(function (id) { return PER_ID[id]; }).filter(Boolean).sort(function (a, b) { return (a.nome || '').localeCompare(b.nome || '', lingua); });
    finestra(trf('{n} luoghi in questo punto', { n: ls.length }), '<ul class="elenco">' + ls.map(function (l) {
      return '<li><button type="button" data-pila="' + esc(l.id) + '"><span class="icona" aria-hidden="true">' + iconaTipo(l.tipo) + '</span><span><b>' + (l.nome ? nomeP(l.nome) : esc(tr('Senza nome'))) + '</b><small>' + esc(nomeTipo(l.tipo)) + (l.prof ? ' · ' + esc(misuraProf(l.prof)) : '') + '</small></span></button></li>';
    }).join('') + '</ul>');
    $('finestra-corpo').querySelectorAll('[data-pila]').forEach(function (b) { b.onclick = function () { chiudiFinestra(); apri(b.dataset.pila, false); }; });
  }
  function apri(id, vola) {
    var l = PER_ID[id]; if (!l) return;
    luogoAperto = l;
    try { history.replaceState(null, '', '#luogo=' + encodeURIComponent(id)); } catch (e) {}
    $('scheda').hidden = false; spazioPannello();  /* prima del volo: cambiare i margini durante il volo lo ferma */
    if (mappa && pronta) {
      mappa.getSource('scelto').setData({ type: 'Feature', geometry: { type: 'Point', coordinates: [l.lon, l.lat] }, properties: {} });
      if (vola) mappa.flyTo({ center: [l.lon, l.lat], zoom: Math.max(mappa.getZoom(), 10), duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1600, essential: true });
    }
    if (window.innerWidth <= 760) $('pannello').classList.add('chiuso');
    $('scheda-corpo').innerHTML = '<h2>' + (l.nome ? nomeP(l.nome) : esc(tr('Senza nome'))) + '</h2><p class="nota">' + esc(tr('Carico la scheda…')) + '</p>';
    scheda(id).then(function (det) { if (luogoAperto === l) disegnaScheda(l, det); })
      .catch(function () { if (luogoAperto === l) disegnaScheda(l, {}); });
    $('scheda').focus();
  }

  /* Punto 15 (25/12/2026): quante fonti ha la scheda (OpenStreetMap e Wikidata insieme, o per un centro anche il suo sito letto)
     e dove non concordano: si mostra, non si sceglie in silenzio (strumenti/costruisci.py, funzione confronta) */
  function quanteFonti(l, det, fonte) {
    var f = Array.isArray(det.fonti) ? det.fonti.length : fonte ? 1 : 0;
    return f + (l.tipo === 'c' && det.sito && det.sito.letto ? 1 : 0);
  }
  function disaccordo(det) {
    var d = det && det.disaccordo; if (!d || typeof d !== 'object') return '';
    var r = [];
    if (Array.isArray(d.prof) && d.prof.length === 2) r.push(trf('Profondità: {a} secondo OpenStreetMap, {b} secondo Wikidata', { a: misuraProf(+d.prof[0]), b: misuraProf(+d.prof[1]) }));
    if (Array.isArray(d.anno) && d.anno.length === 2) r.push(trf('Anno di affondamento: {a} secondo OpenStreetMap, {b} secondo Wikidata', { a: +d.anno[0], b: +d.anno[1] }));
    if (isFinite(d.posizione) && d.posizione > 0) r.push(trf('Posizione: i punti di OpenStreetMap e Wikidata distano {km} km', { km: (+d.posizione).toLocaleString(lingua) }));
    return r.length ? '<div class="disaccordo"><b>' + esc(tr('Le fonti non concordano')) + '</b><ul>' + r.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '';
  }
  function disegnaScheda(l, det) {
    var nome = nomeLuogo(l, det), pref = stato.preferiti.indexOf(l.id) >= 0, segno = stato.segni[l.id] || {};
    var righe = [];
    function riga(et, val) { if (val && String(val).replace(/<[^>]*>/g, '').trim()) righe.push('<div class="voce-centro"><dt>' + esc(tr(et)) + '</dt><dd>' + val + '</dd></div>'); }   // <dl>: dt e dd in un div (per chi usa la voce)
    riga('Paese', bandiera(l.paese) + ' ' + nomeP(nomePaese(l.paese)));
    riga('Mare o oceano', nomeP(nomeMare(l.mare)));
    riga('Profondità massima', l.prof ? esc(misuraProf(l.prof)) : '');
    riga('Tipo di fondo', esc(det.fondo || ''));
    riga('Livello di difficoltà', l.tipo === 'c' ? '' : l.liv ? '<b>' + esc(nomeLivello(l.liv)) + '</b> <small class="nota">' + esc(tr(L.LIVELLI[l.liv - 1].nota)) + ' · ' +
      esc(tr({ dichiarato: 'indicato su OpenStreetMap', profondita: 'stimato dalla profondità', tipo: 'per il tipo di luogo' }[det.livelloDa] || '')) + '</small>' : esc(tr('Non indicato: chiedi al centro')));
    riga('Brevetto indicato', esc(det.livello || ''));
    riga('Che cosa vedere', (det.vedere || []).map(function (v) { return '<span class="etichetta">' + esc(tr('vedere:' + v)) + '</span>'; }).join(''));
    riga('Ingresso', (det.ingresso || []).map(function (v) { return '<span class="etichetta">' + esc(tr('ingresso:' + v)) + '</span>'; }).join(''));
    riga('Attenzione a', (det.pericoli || []).map(function (v) { return '<span class="etichetta avviso-chip">' + esc(tr('pericolo:' + v)) + '</span>'; }).join(''));
    riga(L.velivolo(det.velivolo || det.nave) ? 'Data dell\'incidente' : 'Affondato', esc(L.dataNellaLingua(det.affondato || '', lingua)));
    var vn = L.valoriNave(det.nave);
    riga(L.velivolo(det.velivolo || det.nave) ? 'Tipo di mezzo' : 'Tipo di nave', esc(vn.nave.map(tr).join(', ')));
    riga('Stato del relitto', esc(vn.stato.map(tr).join(', ')));
    riga('Città', esc(det.citta || ''));
    riga('Orari', esc(det.orari || ''));
    riga('Servizi', (det.serv || []).map(function (s) { return '<span class="etichetta">' + esc(tr('servizio:' + s)) + '</span>'; }).join(''));
    var web = urlSicuro(det.web);
    riga('Sito web', web ? '<a href="' + esc(web) + '" target="_blank" rel="noopener noreferrer">' + esc(web.replace(/^https?:\/\//, '').replace(/\/$/, '')) + '</a>' : '');
    riga('Telefono', det.tel ? '<a href="tel:' + esc(det.tel.replace(/[^\d+]/g, '')) + '">' + esc(det.tel) + '</a>' : '');
    riga('Email', det.mail && /^[^\s@<>"]+@[^\s@<>"]+$/.test(det.mail) ? '<a href="mailto:' + esc(det.mail) + '">' + esc(det.mail) + '</a>' : '');
    if (!zona(det)) riga('Coordinate', numero(l.lat, 4) + ', ' + numero(l.lon, 4));   // luoghi fragili: niente coordinate scritte
    var fonte = String(det.fonte || ''), linkFonte = '';
    if (fonte.indexOf('osm:') === 0) linkFonte = '<a href="https://www.openstreetmap.org/' + esc(fonte.slice(4)) + '" target="_blank" rel="noopener">OpenStreetMap</a>';
    if (fonte.indexOf('wd:') === 0) linkFonte = '<a href="https://www.wikidata.org/wiki/' + esc(fonte.slice(3)) + '" target="_blank" rel="noopener">Wikidata</a>';
    /* senza foto: il disegno originale del tipo di luogo (lib/decori/tipo-*.svg, fatto da strumenti/disegni.py, punto 25 del Metodo) */
    var foto = det.img ? '<img class="foto" alt="" loading="lazy" src="https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(det.img) + '?width=640"><p class="credito" id="credito-foto">' + esc(tr('Foto: Wikimedia Commons')) + '</p>'
      : L.velivolo(det.velivolo || det.nave) ? '' : '<div class="disegno-tipo t-' + esc(/^[slgrc]$/.test(l.tipo) ? l.tipo : 's') + '" aria-hidden="true"></div>';
    var html = '<h2>' + nomeP(nome) + '</h2>' +
      /* «Affidabilità visibile» (affidabilita.js, pezzo comune): per un sito contano descrizione, foto, profondità, livello e paese;
         per un centro sito web, telefono, email, didattiche e foto */
      (typeof Affidabilita !== 'undefined' ? Affidabilita.blocco(l.tipo === 'c'
        ? { web: det.web, tel: det.tel, mail: det.mail, did: l.et && l.et.length ? 1 : 0, foto: det.img }
        : { desc: det.desc, foto: det.img, prof: l.prof || null, liv: l.liv || null, paese: l.paese },
        { campi: l.tipo === 'c' ? [['web', 2], 'tel', 'mail', 'did', 'foto'] : [['desc', 2], 'foto', 'prof', 'liv', 'paese'],
          fonti: quanteFonti(l, det, fonte), controllata: META.versione }, tr, lingua) : '') + disaccordo(det) +
      '<span class="etichetta">' + iconaTipo(l.tipo) + ' ' + esc(nomeTipo(l.tipo)) + '</span>' + (l.apnea ? '<span class="etichetta">' + esc(tr('Apnea')) + '</span>' : '') +
      foto + (det.desc ? '<p>' + L.proteggiNomi(det.desc, [nome, l.nome]) + '</p>' : '') +
      '<div class="azioni">' +
        '<button type="button" class="bottone piccolo" id="az-pref" aria-pressed="' + pref + '">' + (pref ? '★ ' + esc(tr('Nei preferiti')) : '☆ ' + esc(tr('Aggiungi ai preferiti'))) + '</button>' +
        '<button type="button" class="bottone piccolo' + (segno.visto ? '' : ' secondario') + '" id="az-visto" aria-pressed="' + !!segno.visto + '">✓ ' + esc(tr('Ci sono stato')) + '</button>' +
        '<button type="button" class="bottone piccolo' + (segno.voglio ? '' : ' secondario') + '" id="az-voglio" aria-pressed="' + !!segno.voglio + '">⚑ ' + esc(tr('Voglio andarci')) + '</button>' +
        (zona(det) ? '' : '<button type="button" class="bottone piccolo secondario" id="az-viaggio">' + esc(tr('Aggiungi a un viaggio')) + '</button>') +
        (l.tipo === 'c' ? '<button type="button" class="bottone piccolo secondario" id="az-confronta">' + esc(tr('Confronta')) + '</button>' +
          '<button type="button" class="bottone piccolo secondario" id="az-messaggio">' + esc(tr('Scrivi al centro')) + '</button>' : '') +
        '<button type="button" class="bottone piccolo secondario" id="az-condividi">' + esc(tr('Condividi')) + '</button>' +
        '<a class="bottone piccolo secondario" id="az-segnala" href="' + esc(mailSegnalazione(l, nome)) + '">' + esc(tr('Segnala un errore')) + '</a>' +
      '</div>' +
      /* «Correggi alla fonte» (collegamenti.js, pezzo comune): OpenStreetMap o Wikidata, dove nasce il dato */
      (typeof Collegamenti !== 'undefined' ? Collegamenti.correggi({ qid: fonte.indexOf('wd:') === 0 ? fonte.slice(3) : (/^Q\d+$/.test(det.wd || '') ? det.wd : ''), osm: fonte.indexOf('osm:') === 0 ? fonte.slice(4) : '' }, tr) : '') +
      '<dl class="dati">' + righe.join('') + '</dl>' +
      (l.tipo === 'c' ? '<div class="blocco" id="blocco-centro"></div>' : '') +
      (l.tipo !== 'c' ? '<div class="blocco" id="blocco-adatto"></div>' : '<div class="blocco" id="blocco-fiducia"></div>') +
      (l.tipo !== 'c' ? '<div class="blocco" id="blocco-soccorsi"></div>' : '') +
      '<div class="blocco" id="blocco-ricordo"></div>' +
      '<div class="blocco" id="blocco-comunita"></div>' +
      '<div class="blocco" id="blocco-wiki" hidden></div>' +
      '<div class="blocco" id="blocco-foto" hidden></div>' +
      '<div class="blocco" id="blocco-sott" hidden></div>' +
      '<div class="blocco" id="blocco-guide" hidden></div>' +
      '<div class="blocco"><h3>' + esc(tr('Condizioni adesso')) + '</h3><div id="condizioni"><button type="button" class="bottone piccolo secondario" id="az-condizioni">' + esc(tr('Mostra mare e meteo')) + '</button></div></div>' +
      (l.tipo !== 'c' ? '<div class="blocco"><h3>' + esc(tr('Che cosa vive qui')) + '</h3><div id="vita"></div></div>' : '') +
      altreApp(l, nome, det) +
      /* «Tutto su questo posto» (posto.js, pezzo comune): qui solo i pesci osservati e le webcam; guida e meteo l'atlante li ha già, più ricchi */
      (typeof Posto !== 'undefined' ? Posto.blocco(datiPosto(l, nome, det), { tr: tr, lingua: lingua, parti: partiPosto(l), taxa: 'Actinopterygii' }) : '') +
      '<div class="blocco"><h3>' + esc(tr('Nei dintorni')) + '</h3><div id="dintorni"></div></div>' +
      /* «Nei dintorni, dagli altri atlanti» (ponte.js, pezzo comune) */
      '<div id="ponte" class="ponte"></div>' +
      '<div class="blocco nota">' + esc(tr('Fonte')) + ': ' + (linkFonte || '—') + ' · ' + esc(trf('dati scaricati il {d}', { d: META.versione || '' })) +
        '<br>' + esc(tr(l.tipo === 'c' ? 'Informazioni raccolte da volontari: verifica sempre con un centro locale prima di immergerti.' : 'Informazioni raccolte da volontari.')) + '</div>';
    $('scheda-corpo').innerHTML = html;
    $('az-pref').onclick = function () { preferito(l.id); disegnaScheda(l, det); };
    if ($('az-viaggio')) $('az-viaggio').onclick = function () { scegliViaggio(l); };
    $('az-condividi').onclick = function () { condividi(l, nome); };
    if ($('az-confronta')) $('az-confronta').onclick = function () { confronta(l.id); };
    if ($('az-messaggio')) $('az-messaggio').onclick = function () { messaggio(l, det, nome); };
    $('az-condizioni').onclick = function () { condizioni(l); };
    $('az-visto').onclick = function () { segna(l, 'visto'); disegnaScheda(l, det); };
    $('az-voglio').onclick = function () { segna(l, 'voglio'); disegnaScheda(l, det); };
    disegnaRicordo(l, det);
    if (typeof Posto !== 'undefined') Posto.collega($('scheda-corpo'), datiPosto(l, nome, det), { tr: tr, lingua: lingua, parti: partiPosto(l), taxa: 'Actinopterygii' });
    if (typeof Ponte !== 'undefined') Ponte.collega({ contenitore: $('ponte'), tr: tr, lingua: lingua, atlante: 'immersioni', raggio: 30, lat: l.lat, lon: l.lon });
    comunita(l);
    if (det.img) creditoFoto(l, det.img);
    fotoDintorni(l);
    fotoSottacqua(l);
    guideViaggio(l);
    if (l.tipo === 'c') disegnaCentro(l, det);
    if (l.tipo !== 'c') vita(l);
    disegnaAdatto(l);
    disegnaSoccorsi(l);
    disegnaFiducia(l, det);
    disegnaDintorni(l);
    wikipedia(l, det);
  }

  /* Soccorsi più vicini (23/12/2026, richiesta di Stefano): camera iperbarica, ospedale con pronto soccorso e soccorso in mare,
     da dati/soccorsi.json (strumenti/soccorsi.py, OpenStreetMap). Distanze in linea d'aria; un luogo lontano dai soccorsi è «remoto». */
  var soccorsiDati = null;
  function caricaSoccorsi() {
    if (!soccorsiDati) soccorsiDati = fetch('dati/soccorsi.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(function (e) { soccorsiDati = null; throw e; });
    return soccorsiDati;
  }
  function disegnaSoccorsi(l) {
    var box = $('blocco-soccorsi'); if (!box) return;
    var testa = '<h3>🆘 ' + esc(tr('Soccorsi più vicini')) + '</h3>';
    var nonCe = function (msg) { box.innerHTML = testa + '<p class="nota">' + esc(tr(msg)) + '</p>'; };
    nonCe('Cerco i soccorsi più vicini…');
    caricaSoccorsi().then(function (d) {
      if ($('blocco-soccorsi') !== box) return;
      var v = d.vicini && d.vicini[l.id];
      if (!v) return nonCe('Nessun soccorso conosciuto per questo luogo: usa i numeri della linguetta Sicurezza.');
      /* riga: [camera, km, ospedale con pronto soccorso, km, mare, km, ospedale qualunque, km] (strumenti/soccorsi.py) */
      var voceSoccorso = function (elenco, k, dist, titolo) {
        var x = k >= 0 && d[elenco] ? d[elenco][k] : null; if (!x) return '';
        var tel = String(x[3] || '').split(/[;,]/)[0].trim();
        return '<li><b>' + esc(tr(titolo)) + '</b>: ' + (x[0] ? nomeP(x[0]) : esc(tr('senza nome'))) + ' — ' + esc(numero(dist)) + ' km' +
          (tel ? ' · <a href="tel:' + esc(tel.replace(/[^\d+]/g, '')) + '">' + esc(tel) + '</a>' : '') +
          (x[4] ? ' · <a href="' + esc(x[4]) + '" target="_blank" rel="noopener">' + esc(tr('Sito')) + '</a>' : '') +
          ' · <a href="https://www.openstreetmap.org/' + esc(x[5]) + '" target="_blank" rel="noopener">' + esc(tr('Mappa')) + '</a></li>';
      };
      var camMax = d.camera_max_km || 200, remKm = d.remoto_km || 50;
      var righe = (v[0] >= 0 && v[1] <= camMax ? voceSoccorso('camere', v[0], v[1], 'Camera iperbarica più vicina conosciuta') :
          '<li><b>' + esc(tr('Camera iperbarica')) + '</b>: ' + esc(trf('nessuna conosciuta entro {n} km: chiedi a DAN quale è la più vicina e attiva.', { n: numero(camMax) })) + '</li>') +
        (v[2] >= 0 ? voceSoccorso('ospedali', v[2], v[3], 'Ospedale con pronto soccorso') : '') +
        (v[6] >= 0 && (v[2] < 0 || v[7] < v[3] - 5) ? voceSoccorso('ospedali', v[6], v[7], 'Ospedale più vicino (chiedi se ha il pronto soccorso)') : '') +
        ((l.tipo === 's' || l.tipo === 'r') && v[4] >= 0 && v[5] <= 300 ? voceSoccorso('mare', v[4], v[5], 'Soccorso in mare') : '');
      var vicino = Math.min(v[3] >= 0 ? v[3] : 1e9, v[7] >= 0 ? v[7] : 1e9);
      var remoto = vicino > remKm;
      box.innerHTML = testa +
        (remoto ? '<div class="esito no"><b>' + esc(tr('Luogo remoto: i soccorsi sono lontani')) + '</b><p>' +
          esc(tr('Prima di partire accordati con il centro o la barca: ossigeno a bordo, piano di emergenza e di evacuazione, chi chiamare. Controlla che l\'assicurazione copra l\'evacuazione e la camera iperbarica.')) + '</p></div>' : '') +
        '<ul>' + righe + '</ul>' +
        '<details><summary>' + esc(tr('Numeri di emergenza DAN')) + '</summary><ul>' + DAN.map(function (n) { return '<li>' + esc(tr(n[0])) + ': <a href="tel:' + esc(n[1].replace(/[^\d+]/g, '')) + '">' + esc(n[1]) + '</a></li>'; }).join('') + '</ul></details>' +
        '<p class="nota">' + esc(trf('Distanze in linea d\'aria, da OpenStreetMap (letto il {d}). Non tutte le camere iperbariche sono sulla mappa o sempre aperte: chiedi al centro e a DAN quale è attiva prima di immergerti.', { d: d.letto || '' })) + '</p>';
    }).catch(function () { if ($('blocco-soccorsi') === box) nonCe('Elenco dei soccorsi non disponibile ora: usa i numeri della linguetta Sicurezza.'); });
  }
  function disegnaAdatto(l) {
    var box = $('blocco-adatto'); if (!box) return;
    var r = L.adatto(l, stato.profilo);
    if (r.esito === 'profilo') {
      box.innerHTML = '<h3>' + esc(tr('Adatto a me?')) + '</h3><p class="nota">' + esc(tr('Compila il tuo profilo di subacqueo nel diario per saperlo.')) + '</p><button type="button" class="bottone piccolo secondario" id="az-profilo">' + esc(tr('Compila il profilo')) + '</button>';
      $('az-profilo').onclick = profilo; return;
    }
    var titolo = { si: 'Sembra alla tua portata', forse: 'Possibile, con qualche attenzione', no: 'Meglio prepararsi prima' }[r.esito];
    box.innerHTML = '<h3>' + esc(tr('Adatto a me?')) + '</h3><div class="esito ' + r.esito + '"><b>' + esc(tr(titolo)) + '</b><ul>' +
      r.motivi.map(function (m) { return '<li>' + esc(traduciMotivo(m[0])) + '</li>'; }).join('') + '</ul></div><p class="nota">' + esc(tr('Una stima dai dati disponibili, non un permesso: decide la guida sul posto.')) + '</p>';
  }
  /* punteggio di fiducia di un centro, voce per voce, con il perché */
  function disegnaFiducia(l, det) {
    var box = $('blocco-fiducia'); if (!box || !l.fid) return;
    var w = stato.impostazioni.pesi, tot = 0, serv = det.serv || [];
    L.VOCI_FIDUCIA.forEach(function (v) { tot += w[v.id]; });
    function sn(testo, si) { return '<li>' + (si ? '✓ ' : '✗ ') + esc(testo) + '</li>'; }
    function ha(k) { return serv.indexOf(k) >= 0; }
    var perche = {
      identita: sn(tr('Sito web'), det.web) + sn(tr('Telefono'), det.tel) + sn(tr('Email'), det.mail) + sn(tr('Indirizzo'), det.via),
      freschezza: '<li>' + esc(det.modificato ? trf('Ultima modifica su OpenStreetMap: {d}', { d: det.modificato }) : tr('Data dell\'ultima modifica sconosciuta')) + '</li>' +
        '<li>' + esc(det.controllato ? trf('Controllato sul posto il {d}', { d: det.controllato }) : tr('Nessun controllo sul posto segnato')) + '</li>',
      servizi: sn(tr('Orari'), det.orari) + sn(tr('servizio:courses'), ha('courses')) + sn(tr('servizio:rental'), ha('rental')) +
        sn(tr('servizio:filling'), ha('filling') || ha('air_filling')) + sn(tr('servizio:nitrox_filling'), ha('nitrox_filling')) + sn(tr('servizio:oxygen_filling'), ha('oxygen_filling')) +
        sn(det.org ? trf('Affiliazione: {o}', { o: det.org }) : tr('Affiliazione'), det.org),
      riscontri: sn((det.social || []).length ? trf('Profili social: {s}', { s: det.social.join(', ') }) : tr('Profili social'), (det.social || []).length) +
        sn(tr('Voce su Wikipedia o Wikidata'), det.wiki || det.wp) + sn(tr('Controllo sul posto'), det.controllato) + sn(tr('Foto'), det.img),
      siti: '<li>' + esc(trf('{n} siti d\'immersione entro 15 km', { n: det.sitiVicini || 0 })) + '</li>'
    };
    box.innerHTML = '<h3>' + esc(tr('Affidabilità dei dati')) + '</h3><div class="punteggio"><b>' + L.punteggio(l.fid, w) + '</b>/100</div>' +
      L.VOCI_FIDUCIA.map(function (v, i) {
        return '<details class="voce-fiducia"><summary><span>' + esc(tr(v.nome)) + '</span><span class="barra-fondo"><span class="barra" style="width:' + l.fid[i] + '%"></span></span><b>' + l.fid[i] + '</b></summary>' +
          '<ul>' + perche[v.id] + '</ul><p class="nota">' + esc(trf('peso {p}%', { p: Math.round(w[v.id] / tot * 100) })) + '</p></details>';
      }).join('') +
      '<p class="nota">' + esc(tr('Il punteggio dice quanto sono complete, recenti e confermate le informazioni su questo centro, non quanto è bravo. Nessuno può pagare per salire.')) + '</p>' +
      '<button type="button" class="bottone piccolo secondario" id="az-pesi">' + esc(tr('Cambia i pesi')) + '</button>';
    $('az-pesi').onclick = cambiaPesi;
  }
  function cambiaPesi() {
    var w = stato.impostazioni.pesi;
    finestra(tr('Pesi del punteggio'), '<p class="nota">' + esc(tr('I pesi decidono quanto conta ogni voce. Valgono solo su questo dispositivo.')) + '</p><div class="campi">' +
      L.VOCI_FIDUCIA.map(function (v) { return '<label>' + esc(tr(v.nome)) + '<input type="number" min="0" max="100" data-peso="' + v.id + '" value="' + w[v.id] + '"></label>'; }).join('') +
      '<div class="azioni"><button type="button" class="bottone" id="pesi-salva">' + esc(tr('Salva')) + '</button><button type="button" class="bottone secondario" id="pesi-base">' + esc(tr('Ripristina i pesi di base')) + '</button></div></div>');
    function metti(p) { stato.impostazioni.pesi = L.normalizzaPesi(p); salva(tr('Pesi salvati')); chiudiFinestra(); applica(); if (luogoAperto) apri(luogoAperto.id, false); }
    $('pesi-salva').onclick = function () { var p = {}; $('finestra-corpo').querySelectorAll('[data-peso]').forEach(function (i) { p[i.dataset.peso] = i.value; }); metti(p); };
    $('pesi-base').onclick = function () { metti(L.pesiBase()); };
  }
  function traduciMotivo(s) {
    var m = s.match(/^Profondità massima segnata (\d+) m, (entro|oltre) il tuo limite di (\d+) m$/);
    if (m) return trf(m[2] === 'entro' ? 'Profondità massima segnata {p}, entro il tuo limite di {l}' : 'Profondità massima segnata {p}, oltre il tuo limite di {l}', { p: misuraProf(+m[1]), l: misuraProf(+m[3]) });
    return tr(s);
  }

  function disegnaDintorni(l) {
    var centri = L.vicini(LUOGHI, l.lat, l.lon, 5, 'c', l.id, 60);
    var siti = L.vicini(LUOGHI, l.lat, l.lon, 6, null, l.id, 30).filter(function (x) { return x.luogo.tipo !== 'c'; }).slice(0, 5);
    function lista(titolo, v) {
      if (!v.length) return '';
      return '<p><b>' + esc(tr(titolo)) + '</b></p><ul class="vicini">' + v.map(function (x) {
        return '<li><button type="button" data-id="' + esc(x.luogo.id) + '">' + iconaTipo(x.luogo.tipo) + ' ' + (x.luogo.nome ? nomeP(x.luogo.nome) : esc(tr('Senza nome'))) + '</button> · ' + numero(x.km, 1) + ' km</li>';
      }).join('') + '</ul>';
    }
    $('dintorni').innerHTML = (lista('Centri vicini', centri) + lista('Altri siti vicini', siti)) || '<p class="nota">' + esc(tr('Niente di segnato nei dintorni.')) + '</p>';
    $('dintorni').querySelectorAll('button[data-id]').forEach(function (b) { b.onclick = function () { apri(b.dataset.id, true); }; });
  }

  function wikipedia(l, det) {
    var titoli = det.wiki || {};
    if (det.wp) { var p = String(det.wp).split(':'); if (p.length > 1 && !titoli[p[0]]) titoli[p[0]] = p.slice(1).join(':'); }
    /* in catalano, senza voce catalana, prima quella castigliana */
    var lng = titoli[lingua] ? lingua : lingua === 'ca' && titoli.es ? 'es' : titoli.en ? 'en' : Object.keys(titoli)[0];
    if (!lng || !/^[a-z]{2,3}$/.test(lng)) return;
    fetch('https://' + lng + '.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(titoli[lng].replace(/ /g, '_')))
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (w) {
        if (luogoAperto !== l || !w.extract) return;
        var box = $('blocco-wiki'); box.hidden = false;
        var pagina = urlSicuro(w.content_urls && w.content_urls.desktop && w.content_urls.desktop.page);
        var img = !det.img && w.thumbnail && urlSicuro(w.thumbnail.source) ? '<img class="foto" alt="" loading="lazy" src="' + esc(w.thumbnail.source) + '">' : '';
        box.innerHTML = '<h3>Wikipedia' + (lng !== lingua ? ' (' + esc(lng) + ')' : '') + '</h3>' + img + '<p>' + L.proteggiNomi(w.extract, [l.nome, det && det.nl && det.nl[lingua]]) + '</p>' +
          (pagina ? '<a href="' + esc(pagina) + '" target="_blank" rel="noopener">' + esc(tr('Leggi la voce intera')) + '</a>' : '');
        if (img) { var dt = document.querySelector('#scheda-corpo .disegno-tipo'); if (dt) dt.remove(); }   /* arriva una foto vera: il disegno non serve più */
      }).catch(function () {});
  }

  /* segni del viaggiatore: restano su questo dispositivo */
  function segno(id) { return stato.segni[id] || (stato.segni[id] = { visto: false, voglio: false, data: '', voto: 0, nota: '', consiglio: '', notaPubblica: false, utili: [] }); }
  function segna(l, cosa) {
    var g = segno(l.id); g[cosa] = !g[cosa];
    if (cosa === 'visto' && g.visto) g.voglio = false;
    salva(tr(g[cosa] ? (cosa === 'visto' ? 'Segnato: ci sono stato' : 'Segnato: voglio andarci') : 'Segno tolto'));
    aggiornaMiei(); disegnaDiario(); disegnaElenco();
  }
  /* errori della comunità col motivo vero (L.motivoErrore): niente «serve la rete» quando il server rifiuta, niente codici tecnici */
  var MOTIVI_COMUNITA = {
    rete: 'Manca la connessione: riprova più tardi.',
    occupato: 'Il servizio è momentaneamente occupato o non disponibile: riprova più tardi.',
    rifiutato: "Il servizio non ha accettato la richiesta: riprovare subito non basta, puoi segnalare l'errore.",
    programma: "Qualcosa non ha funzionato: riprovare subito non basta, puoi segnalare l'errore."
  };
  function erroreComunita(cosa, e) {
    if (e && !e.rete && typeof e.stato !== 'number' && typeof console !== 'undefined') console.error(e);
    return tr(cosa) + ' ' + tr(MOTIVI_COMUNITA[L.motivoErrore(e)]);
  }
  function disegnaRicordo(l, det) {
    var box = $('blocco-ricordo'), g = stato.segni[l.id] || {};
    box.innerHTML = '<details' + (g.visto || g.nota || g.consiglio || g.voto ? ' open' : '') + '><summary><b>' + esc(tr(l.tipo === 'c' ? 'I miei appunti su questo centro' : 'Il mio ricordo e i consigli per chi viaggia')) + '</b></summary><div class="campi">' +
      '<label>' + esc(tr('Quando ci sono stato')) + '<input type="date" id="r-data" value="' + esc(g.data || '') + '"></label>' +
      '<label>' + esc(tr('Il mio voto')) + '<select id="r-voto">' + [0, 1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + (g.voto === n ? ' selected' : '') + '>' + (n ? '★★★★★'.slice(0, n) : esc(tr('Nessun voto'))) + '</option>'; }).join('') + '</select></label>' +
      '<fieldset class="utili"><legend>' + esc(tr('Utile per chi viaggia')) + '</legend>' + L.UTILI.map(function (u, i) {
        return '<label class="spunta"><input type="checkbox" data-utile="' + i + '"' + ((g.utili || []).indexOf(u) >= 0 ? ' checked' : '') + '> ' + esc(tr(u)) + '</label>';
      }).join('') + '</fieldset>' +
      '<label>' + esc(tr('Le mie note')) + ' <small class="nota">' + esc(tr('Restano solo su questo dispositivo')) + '</small><textarea id="r-nota" maxlength="1000" placeholder="' + esc(tr('Es. entrare dalla scaletta a destra, cernie a 20 m, meglio al mattino')) + '">' + esc(g.nota || '') + '</textarea></label>' +
      '<fieldset class="condividi"><legend>' + esc(tr('Condividi con gli altri viaggiatori')) + '</legend>' +
        (g.notaPubblica ? '<p class="vecchia-nota" id="r-vecchia">' + esc(tr('La nota che avevi condiviso prima è ancora pubblica in «Dalla comunità». Da oggi le note restano private: puoi toglierla adesso.')) +
          ' <button type="button" class="bottone piccolo secondario" id="r-togli-vecchia">' + esc(tr('Togli la vecchia nota')) + '</button></p>' : '') +
        '<label class="spunta"><input type="checkbox" id="r-condividi"' + (g.condiviso ? ' checked' : '') + '> ' + esc(tr('Pubblica il consiglio, il voto e i consigli utili in «Dalla comunità»')) + '</label>' +
        '<label>' + esc(tr('Consiglio da pubblicare')) + ' <small class="nota">' + esc(tr('Le tue note non vengono pubblicate: scrivi qui solo ciò che vuoi far leggere a tutti')) + '</small>' +
          '<textarea id="r-consiglio" maxlength="600"' + (g.condiviso ? '' : ' disabled') + '>' + esc(g.consiglio || '') + '</textarea></label>' +
        '<label>' + esc(tr('Soprannome (facoltativo, niente nome e cognome)')) + '<input type="text" id="r-nome" maxlength="30" value="' + esc(stato.impostazioni.soprannome || '') + '"></label>' +
        '<p class="nota">' + esc(tr('Chiunque potrà leggerlo. Non scrivere dati personali. Puoi toglierlo quando vuoi.')) + ' <button type="button" class="collegamento" id="r-regole">' + esc(tr('Regole della comunità')) + '</button></p></fieldset>' +
      '<button type="button" class="bottone piccolo" id="r-salva">' + esc(tr('Salva il ricordo')) + '</button>' +
      '<p class="nota">' + esc(tr('Se non condividi, restano solo su questo dispositivo.')) + '</p></div></details>';
    $('r-regole').onclick = regoleComunita;
    $('r-condividi').onchange = function () { $('r-consiglio').disabled = !this.checked; };
    if ($('r-togli-vecchia')) $('r-togli-vecchia').onclick = function () {
      var b = this; b.disabled = true;
      Comunita.ritira(l.id).then(function () {
        var x = segno(l.id); x.notaPubblica = false; x.condiviso = false;
        stato = L.normalizzaStato(stato); salva(tr('Vecchia nota tolta dalla comunità')); disegnaScheda(l, det);
      }).catch(function (e) { b.disabled = false; avvisa(erroreComunita('Non è stato possibile toglierlo.', e)); });
    };
    $('r-salva').onclick = function () {
      var x = segno(l.id);
      x.data = $('r-data').value; x.voto = Number($('r-voto').value) || 0; x.nota = $('r-nota').value.slice(0, 1000);
      x.consiglio = $('r-consiglio').value.slice(0, 600);
      x.utili = L.UTILI.filter(function (u, i) { var c = box.querySelector('[data-utile="' + i + '"]'); return c && c.checked; });
      if (x.data && !x.visto) { x.visto = true; x.voglio = false; }
      var vuole = $('r-condividi').checked, cera = !!x.condiviso;
      stato.impostazioni.soprannome = $('r-nome').value.trim().slice(0, 30);
      if (vuole && !stato.impostazioni.regoleAccettate) {
        if (!confirm(tr('Condividi secondo le regole della comunità: niente dati personali, niente offese o pubblicità, solo cose vere e utili per immergersi in sicurezza. Saranno pubblici solo il consiglio che scrivi, il voto, i consigli utili e il soprannome: le tue note restano su questo dispositivo. Va bene?'))) return;
        stato.impostazioni.regoleAccettate = true;
      }
      x.condiviso = vuole;
      stato = L.normalizzaStato(stato); salva(tr('Ricordo salvato')); aggiornaMiei(); disegnaDiario(); disegnaElenco();
      var fatto = function () { disegnaScheda(l, det); };
      if (vuole) {
        Comunita.pubblica(l.id, L.datiDaPubblicare(x, stato.impostazioni.soprannome, lingua))
          .then(function () { if (stato.segni[l.id] && stato.segni[l.id].notaPubblica) { stato.segni[l.id].notaPubblica = false; salva(); } avvisa(tr('Condiviso con gli altri viaggiatori')); fatto(); })
          .catch(function (e) {
            /* l'invio non è riuscito: lo stato «condiviso» torna quello di prima (se era già condiviso, online resta la versione vecchia) */
            if (stato.segni[l.id]) { stato.segni[l.id].condiviso = cera; salva(); }
            avvisa(erroreComunita('Non è stato possibile condividerlo.', e) + ' ' + tr('Il tuo ricordo resta salvato su questo dispositivo.'));
            fatto();
          });
      } else if (cera) {
        Comunita.ritira(l.id).then(function () { if (stato.segni[l.id] && stato.segni[l.id].notaPubblica) { stato.segni[l.id].notaPubblica = false; salva(); } avvisa(tr('Tolto dalla comunità')); fatto(); }).catch(function (e) {
          /* il ritiro non è riuscito: il consiglio è ancora online, quindi resta segnato come condiviso */
          if (stato.segni[l.id]) { stato.segni[l.id].condiviso = cera; salva(); }
          avvisa(erroreComunita('Non è stato possibile toglierlo.', e)); fatto();
        });
      } else fatto();
    };
  }

  /* consigli degli altri viaggiatori */
  function regoleComunita() {
    finestra(tr('Regole della comunità'), '<ul>' + ['Scrivi solo ciò che hai visto o vissuto tu', 'Niente nomi, telefoni, email o foto di persone', 'Niente offese, pubblicità o link a negozi',
      'Se un consiglio riguarda la sicurezza, sii preciso e prudente', 'Un consiglio per persona e per luogo: puoi modificarlo o toglierlo quando vuoi',
      'I consigli segnalati da tre persone spariscono; chi gestisce l\'atlante può toglierne altri'].map(function (r) { return '<li>' + esc(tr(r)) + '</li>'; }).join('') + '</ul>' +
      '<p class="nota">' + esc(tr('I consigli sono opinioni di viaggiatori, non verificate: decidono sempre il centro e la guida sul posto.')) + '</p>');
  }
  function comunita(l) {
    var box = $('blocco-comunita'); if (!box) return;
    box.innerHTML = '<h3>' + esc(tr('Dalla comunità')) + '</h3><p class="nota">' + esc(tr('Carico i consigli dei viaggiatori…')) + '</p>';
    if (!window.Comunita) return;
    Comunita.leggi(l.id).then(function (c) {
      if (luogoAperto !== l) return;
      var mio = Comunita.mioId();
      var testa = c.consigli.length ? '<p>' + esc(trf('{n} subacquei ci sono stati', { n: c.visti })) +
        (c.quantiVoti ? ' · ' + '★★★★★'.slice(0, Math.round(c.voto)) + ' ' + esc(numero(c.voto, 1)) + ' (' + c.quantiVoti + ')' : '') + '</p>' +
        (c.utili.length ? '<p>' + c.utili.map(function (u) { return '<span class="etichetta">' + esc(tr(u[0])) + ' · ' + u[1] + '</span>'; }).join('') + '</p>' : '')
        : '<p class="nota">' + esc(tr('Nessun consiglio ancora. Sii il primo: segna «Ci sono stato» e condividi il tuo ricordo.')) + '</p>';
      box.innerHTML = '<h3>' + esc(tr('Dalla comunità')) + '</h3>' + testa + '<ul class="consigli">' + c.consigli.filter(function (x) { return x.testo || x.voto; }).slice(0, 30).map(function (x) {
        var quando = x.quando ? new Intl.DateTimeFormat(lingua, { month: 'short', year: 'numeric' }).format(new Date(x.quando)) : '';
        return '<li><b>' + esc(x.nome || tr('Viaggiatore')) + '</b>' + (x.voto ? ' ' + '★★★★★'.slice(0, x.voto) : '') + ' <small class="nota">' + esc(quando) + (x.lingua && x.lingua !== lingua ? ' · ' + esc(x.lingua) : '') + '</small>' +
          (x.testo ? '<p>' + esc(x.testo) + '</p>' : '') +
          ((x.utili || []).length ? '<p>' + x.utili.map(function (u) { return '<span class="etichetta">' + esc(tr(u)) + '</span>'; }).join('') + '</p>' : '') +
          (x.autore === mio ? '<small class="nota">' + esc(tr('È il tuo consiglio')) + '</small>' : c.segnalatiDaMe[x.id] ? '<small class="nota">' + esc(tr('Segnalato')) + '</small>'
            : '<button type="button" class="collegamento" data-segnala="' + esc(x.id) + '">' + esc(tr('Segnala')) + '</button>') + '</li>';
      }).join('') + '</ul><p class="nota">' + esc(tr('Opinioni di viaggiatori, non verificate.')) + ' <button type="button" class="collegamento" id="c-regole">' + esc(tr('Regole della comunità')) + '</button></p>';
      $('c-regole').onclick = regoleComunita;
      box.querySelectorAll('[data-segnala]').forEach(function (b) { b.onclick = function () { segnalaConsiglio(l, b.dataset.segnala); }; });
    }).catch(function (e) { if (luogoAperto === l) box.innerHTML = '<h3>' + esc(tr('Dalla comunità')) + '</h3><p class="nota">' + esc(erroreComunita('Consigli non disponibili adesso.', e)) + '</p>'; });
  }
  /* «Segnala un errore»: mail già pronta all'indirizzo comune di tutti gli atlanti (Metodo Atlanti, punto 19, 23/12/2026),
     con atlante, scheda, link e lingua. L'indirizzo non sta intero in chiaro nel codice (meno spam). */
  function indirizzoSegnalazioni() { return ['earthandbeyond.problems', 'gmail.com'].join('@'); }
  function mailSegnalazione(l, nome) {
    var link = location.origin + location.pathname + '#luogo=' + encodeURIComponent(l.id);
    var nomeLingua = (LINGUE_APP.filter(function (x) { return x[0] === lingua; })[0] || [lingua, lingua])[1];
    var oggetto = trf('Errore nell\'Atlante delle Immersioni: {nome}', { nome: nome });
    var corpo = tr('Scheda') + ': ' + nome + ' (' + nomeTipo(l.tipo) + ', ' + l.id + ')\n' + link + '\n' + tr('Lingua dell\'app') + ': ' + nomeLingua + '\n\n' + tr('Che cosa è sbagliato?') + '\n\n';
    return 'mailto:' + indirizzoSegnalazioni() + '?subject=' + encodeURIComponent(oggetto) + '&body=' + encodeURIComponent(corpo);
  }
  function segnalaConsiglio(l, id) {
    var motivi = [['falso', 'Non è vero o è sbagliato'], ['pericoloso', 'Consiglio pericoloso'], ['offensivo', 'Offensivo'], ['pubblicita', 'Pubblicità'], ['altro', 'Altro']];
    finestra(tr('Segnala'), '<div class="campi">' + motivi.map(function (m) { return '<button type="button" class="bottone secondario" data-motivo="' + m[0] + '">' + esc(tr(m[1])) + '</button>'; }).join('') + '</div>');
    $('finestra-corpo').querySelectorAll('[data-motivo]').forEach(function (b) {
      b.onclick = function () {
        Comunita.segnala(id, l.id, b.dataset.motivo).then(function () { avvisa(tr('Grazie, segnalazione inviata')); chiudiFinestra(); comunita(l); })
          .catch(function (e) { avvisa(erroreComunita('Non è stato possibile inviare la segnalazione.', e)); });
      };
    });
  }

  /* foto scattate nei dintorni, da Wikimedia Commons (con autore e licenza) */
  function testoPiano(html) { try { return new DOMParser().parseFromString(String(html || ''), 'text/html').body.textContent.trim().slice(0, 80); } catch (e) { return ''; } }
  /* autore e licenza della foto principale della scheda, letti da Commons (senza rete resta «Foto: Wikimedia Commons») */
  function creditoFoto(l, img) {
    fetch('https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url%7Cextmetadata&iiextmetadatafilter=Artist%7CLicenseShortName&titles=' + encodeURIComponent('File:' + img))
      .then(function (r) { return r.json(); }).then(function (j) {
        if (luogoAperto !== l) return;
        var pg = Object.keys((j.query && j.query.pages) || {}).map(function (k) { return j.query.pages[k]; })[0];
        var i = pg && pg.imageinfo && pg.imageinfo[0]; if (!i) return;
        var m = i.extmetadata || {}, el = $('credito-foto'); if (!el) return;
        var chi = testoPiano(m.Artist && m.Artist.value), lic = testoPiano(m.LicenseShortName && m.LicenseShortName.value);
        if (!chi && !lic) return;
        var testo = esc(tr('Foto: Wikimedia Commons')) + ' · ' + esc([chi, lic].filter(Boolean).join(' · '));
        el.innerHTML = urlSicuro(i.descriptionurl) ? '<a href="' + esc(i.descriptionurl) + '" target="_blank" rel="noopener">' + testo + '</a>' : testo;
      }).catch(function () {});
  }
  function fotoDintorni(l) {
    var raggio = l.tipo === 'c' ? 500 : 1500;
    fetch('https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggsnamespace=6&ggslimit=40&ggsradius=' + raggio +
      '&ggscoord=' + l.lat.toFixed(5) + '%7C' + l.lon.toFixed(5) + '&prop=imageinfo&iiprop=url%7Cmime%7Cextmetadata&iiurlwidth=360')
      .then(function (r) { return r.json(); }).then(function (j) {
        if (luogoAperto !== l) return;
        var foto = Object.keys((j.query && j.query.pages) || {}).map(function (k) { return j.query.pages[k]; })
          .filter(function (p) { var i = p.imageinfo && p.imageinfo[0]; return i && /^image\/(jpeg|png|webp)$/.test(i.mime) && urlSicuro(i.thumburl) && urlSicuro(i.descriptionurl); }).slice(0, 12);
        if (!foto.length) return;
        var box = $('blocco-foto'); box.hidden = false;
        box.innerHTML = '<h3>' + esc(tr(l.tipo === 'c' ? 'Foto del centro e dei dintorni' : 'Foto del luogo e dei dintorni')) + '</h3><div class="galleria">' + foto.map(function (p) {
          var i = p.imageinfo[0], m = i.extmetadata || {};
          var chi = testoPiano(m.Artist && m.Artist.value), lic = testoPiano(m.LicenseShortName && m.LicenseShortName.value);
          return '<a href="' + esc(i.descriptionurl) + '" target="_blank" rel="noopener"><img alt="" loading="lazy" src="' + esc(i.thumburl) + '"><span>' + esc([chi, lic].filter(Boolean).join(' · ')) + '</span></a>';
        }).join('') + '</div><p class="nota">' + esc(trf('Foto con posizione entro {m} m, da Wikimedia Commons: possono mostrare anche cose vicine e non il luogo stesso.', { m: raggio })) + '</p>';
      }).catch(function () {});
  }

  /* foto subacquee entro 10 km (Commons: si tengono solo i file che dal nome o dalla descrizione sono sott'acqua) */
  var SOTT_ACQUA = /underwater|scuba|diver\b|divers\b|diving|snorkel|reef|coral|wreck|nudibranch|sott.?acqua|subacque|submarin|buceo|plong|sous.?marin|unterwasser|tauch|onderwater|dykk|duik|fish|pesce|pez\b|poisson|octopus|polpo|pulpo|moray|murena|morena|grouper|cernia|mero\b|turtle|tartaruga|tortuga|tortue|shark|squalo|tibur|requin|ray\b|manta|sponge|anemone|seahorse|cavalluccio|cenote|wrack|relitt|pecio|épave/i;
  var A_TERRA = /memorial|monument|plaza|plaça|piazza|street|church|chiesa|iglesia|museum|museo|restaurant|hotel|map\b|mappa|logo/i;
  function fotoSottacqua(l) {
    var cerca = 'nearcoord:20km,' + l.lat.toFixed(4) + ',' + l.lon.toFixed(4) + ' underwater OR scuba OR diving OR diver OR snorkeling OR reef OR nudibranch OR subacquea OR submarino OR posidonia OR wreck';
    fetch('https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=50&gsrsearch=' + encodeURIComponent(cerca) +
      '&prop=imageinfo&iiprop=url%7Cmime%7Cextmetadata&iiurlwidth=360&iiextmetadatafilter=Artist%7CLicenseShortName%7CImageDescription%7CCategories')
      .then(function (r) { return r.json(); }).then(function (j) {
        if (luogoAperto !== l) return;
        var foto = Object.keys((j.query && j.query.pages) || {}).map(function (k) { return j.query.pages[k]; }).filter(function (p) {
          var i = p.imageinfo && p.imageinfo[0], m = (i && i.extmetadata) || {};
          if (!i || !/^image\/(jpeg|png|webp)$/.test(i.mime) || !urlSicuro(i.thumburl) || !urlSicuro(i.descriptionurl)) return false;
          var dove = p.title + ' ' + testoPiano(m.ImageDescription && m.ImageDescription.value) + ' ' + ((m.Categories && m.Categories.value) || '');
          return SOTT_ACQUA.test(dove) && !A_TERRA.test(dove);
        }).slice(0, 18);
        if (!foto.length) return;
        var box = $('blocco-sott'); box.hidden = false;
        box.innerHTML = '<h3>' + esc(tr('Sott\'acqua nei dintorni')) + '</h3><div class="galleria">' + foto.map(function (p) {
          var i = p.imageinfo[0], m = i.extmetadata || {};
          var chi = testoPiano(m.Artist && m.Artist.value), lic = testoPiano(m.LicenseShortName && m.LicenseShortName.value);
          return '<a href="' + esc(i.descriptionurl) + '" target="_blank" rel="noopener"><img alt="" loading="lazy" src="' + esc(i.thumburl) + '"><span>' + esc([chi, lic].filter(Boolean).join(' · ')) + '</span></a>';
        }).join('') + '</div><p class="nota">' + esc(trf('Foto subacquee con posizione entro {km} km, da Wikimedia Commons, con autore e licenza.', { km: 20 })) + '</p>';
      }).catch(function () {});
  }

  /* guide di viaggio di Wikivoyage: la pagina della località più vicina, nella lingua scelta se c'è, e la guida alle immersioni del paese */
  var WIKIVOYAGE = { it: 'it', en: 'en', es: 'es', fr: 'fr', zh: 'zh', ru: 'ru', ar: 'en', ca: 'es' };
  function guideViaggio(l) {
    var lv = WIKIVOYAGE[lingua] || 'en', paeseEn = '';
    try { paeseEn = l.paese ? new Intl.DisplayNames(['en'], { type: 'region' }).of(l.paese) : ''; } catch (e) {}
    var vicino = fetch('https://' + lv + '.wikivoyage.org/w/api.php?action=query&format=json&origin=*&list=geosearch&gsradius=10000&gslimit=3&gscoord=' + l.lat.toFixed(4) + '%7C' + l.lon.toFixed(4))
      .then(function (r) { return r.json(); }).then(function (j) { return ((j.query && j.query.geosearch) || []).map(function (g) { return [lv, g.title]; }); }).catch(function () { return []; });
    var immersioni = paeseEn ? fetch('https://en.wikivoyage.org/w/api.php?action=query&format=json&origin=*&list=search&srlimit=3&srsearch=' + encodeURIComponent('intitle:Diving "' + paeseEn + '"'))
      .then(function (r) { return r.json(); }).then(function (j) { return ((j.query && j.query.search) || []).filter(function (x) { return /diving/i.test(x.title) && x.title.indexOf(paeseEn) >= 0; }).map(function (x) { return ['en', x.title]; }); }).catch(function () { return []; }) : Promise.resolve([]);
    Promise.all([vicino, immersioni]).then(function (x) {
      if (luogoAperto !== l) return;
      var tutte = x[0].concat(x[1]), visti = {};
      tutte = tutte.filter(function (g) { var k = g[0] + g[1]; if (visti[k]) return false; visti[k] = 1; return true; }).slice(0, 5);
      if (!tutte.length) return;
      var box = $('blocco-guide'); box.hidden = false;
      box.innerHTML = '<h3>' + esc(tr('Guide di viaggio')) + '</h3><ul class="vicini">' + tutte.map(function (g) {
        return '<li><a href="https://' + g[0] + '.wikivoyage.org/wiki/' + encodeURIComponent(g[1].replace(/ /g, '_')) + '" target="_blank" rel="noopener">' + esc(g[1]) + '</a>' + (g[0] !== lingua ? ' <small>(' + esc(g[0]) + ')</small>' : '') + '</li>';
      }).join('') + '</ul><p class="nota">' + esc(tr('Da Wikivoyage, la guida di viaggio libera (CC BY-SA).')) + '</p>';
    });
  }

  /* condizioni del mare e del tempo: Open-Meteo, senza chiave */
  function condizioni(l) {
    var box = $('condizioni'); box.innerHTML = '<p class="nota">' + esc(tr('Chiedo le previsioni…')) + '</p>';
    var q = 'latitude=' + l.lat.toFixed(3) + '&longitude=' + l.lon.toFixed(3) + '&timezone=auto';
    var mare = fetch('https://marine-api.open-meteo.com/v1/marine?' + q + '&current=wave_height,wave_period,wave_direction,sea_surface_temperature,ocean_current_velocity&daily=wave_height_max')
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    var tempo = fetch('https://api.open-meteo.com/v1/forecast?' + q + '&current=temperature_2m,wind_speed_10m,wind_gusts_10m,weather_code,cloud_cover&daily=temperature_2m_max,wind_speed_10m_max')
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    Promise.all([mare, tempo]).then(function (x) {
      if (luogoAperto !== l) return;
      var m = x[0] && x[0].current, t = x[1] && x[1].current, misure = [];
      function add(et, v) { if (v != null && v !== '') misure.push('<div class="misura"><small>' + esc(tr(et)) + '</small><b>' + esc(v) + '</b></div>'); }
      if (m) {
        if (m.sea_surface_temperature != null) { add('Acqua in superficie', misuraTemp(m.sea_surface_temperature)); add('Muta consigliata', tr(L.mutaConsigliata(m.sea_surface_temperature))); }
        if (m.wave_height != null) add('Onde', stato.impostazioni.unita === 'imperiale' ? numero(m.wave_height * 3.28084, 1) + ' ft' : numero(m.wave_height, 1) + ' m');
        if (m.wave_period != null) add('Periodo dell\'onda', numero(m.wave_period, 0) + ' s');
        if (m.ocean_current_velocity != null) add('Corrente in superficie', numero(m.ocean_current_velocity, 1) + ' km/h');
      }
      if (t) {
        add('Aria', misuraTemp(t.temperature_2m));
        add('Vento', numero(t.wind_speed_10m, 0) + ' km/h');
        if (t.wind_gusts_10m != null) add('Raffiche', numero(t.wind_gusts_10m, 0) + ' km/h');
        add('Nuvole', numero(t.cloud_cover, 0) + '%');
      }
      var giorni = '';
      if (x[0] && x[0].daily && x[0].daily.wave_height_max) {
        giorni = '<p><b>' + esc(tr('Onde massime nei prossimi giorni')) + '</b></p><div class="misure">' + x[0].daily.time.slice(0, 5).map(function (d, i) {
          var h = x[0].daily.wave_height_max[i];
          return '<div class="misura"><small>' + esc(new Intl.DateTimeFormat(lingua, { weekday: 'short', day: 'numeric' }).format(new Date(d + 'T12:00'))) + '</small><b>' + (h == null ? '—' : numero(h, 1) + ' m') + '</b></div>';
        }).join('') + '</div>';
      }
      box.innerHTML = misure.length ? '<div class="misure">' + misure.join('') + '</div>' + giorni +
        '<p class="nota">' + esc(tr('Previsioni di modello Open-Meteo per il punto sulla mappa: non sostituiscono il briefing del centro.')) + (l.tipo === 'l' || l.tipo === 'g' ? ' ' + esc(tr('In laghi e grotte i dati del mare non valgono.')) : '') + '</p>'
        : '<p class="nota">' + esc(tr('Previsioni non disponibili adesso (serve la rete).')) + '</p>';
    });
  }

  /* vita marina osservata nei dintorni: GBIF */
  var GRUPPI_VITA = [204, 121, 120, 52, 43, 50, 11418114, 733, 229, 362];  /* pesci ossei, squali e razze, chimere, molluschi, cnidari, echinodermi, tartarughe, cetacei, crostacei, ascidie */
  var LINGUE_GBIF = { it: 'ita', en: 'eng', es: 'spa', fr: 'fra', ar: 'ara', zh: 'zho', ru: 'rus', ca: 'cat' };
  function vita(l) {
    var box = $('vita'); box.innerHTML = '<p class="nota">' + esc(tr('Cerco le osservazioni…')) + '</p>';
    var d = 0.12, area = 'decimalLatitude=' + (l.lat - d).toFixed(3) + ',' + (l.lat + d).toFixed(3) + '&decimalLongitude=' + (l.lon - d).toFixed(3) + ',' + (l.lon + d).toFixed(3);
    var gruppi = GRUPPI_VITA.map(function (k) { return '&taxonKey=' + k; }).join('');
    var base = 'https://api.gbif.org/v1/occurrence/search?' + area + gruppi + '&hasCoordinate=true&occurrenceStatus=PRESENT&limit=0';
    Promise.all([
      fetch(base + '&facet=speciesKey&speciesKey.facetLimit=12').then(function (r) { return r.json(); }),
      fetch(base + '&facet=month&month.facetLimit=12').then(function (r) { return r.json(); })
    ]).then(function (x) {
      if (luogoAperto !== l) return;
      var specie = ((x[0].facets || [])[0] || { counts: [] }).counts, mesi = {}, max = 0;
      ((x[1].facets || [])[0] || { counts: [] }).counts.forEach(function (c) { mesi[c.name] = c.count; if (c.count > max) max = c.count; });
      if (!specie.length) { box.innerHTML = '<p class="nota">' + esc(tr('Nessuna osservazione registrata entro una decina di km.')) + '</p>'; return; }
      var top = L.mesiMigliori(mesi);
      box.innerHTML = '<p class="nota">' + esc(trf('{n} osservazioni registrate entro circa 13 km.', { n: numero(x[0].count) })) + '</p><div class="specie" id="specie"></div>' +
        '<p><b>' + esc(tr('Osservazioni mese per mese')) + '</b></p><div class="mesi">' + [1,2,3,4,5,6,7,8,9,10,11,12].map(function (m) {
          return '<span class="' + (top.indexOf(m) >= 0 ? 'top' : '') + '" style="height:' + (max ? Math.max(3, Math.round((mesi[m] || 0) / max * 100)) : 3) + '%" title="' + esc(nomeMese(m) + ': ' + (mesi[m] || 0)) + '"></span>';
        }).join('') + '</div><div class="mesi-nomi">' + [1,2,3,4,5,6,7,8,9,10,11,12].map(function (m) { return '<span>' + esc(nomeMese(m, 'narrow')) + '</span>'; }).join('') + '</div>' +
        '<p class="nota">' + esc(tr('Dati GBIF: dove ci sono più osservatori ci sono più osservazioni. È un indizio, non un elenco completo.')) + '</p>';
      specie.forEach(function (s) {
        var fig = document.createElement('figure'); fig.innerHTML = '<img alt="" loading="lazy"><figcaption>…</figcaption>';
        $('specie').appendChild(fig);
        var k = encodeURIComponent(s.name);
        fetch('https://api.gbif.org/v1/species/' + k).then(function (r) { return r.json(); }).then(function (sp) {
          return fetch('https://api.gbif.org/v1/species/' + k + '/vernacularNames?limit=200').then(function (r) { return r.json(); }).then(function (v) {
            var cod = LINGUE_GBIF[lingua], nome = '';
            (v.results || []).some(function (n) { if (n.language === cod) { nome = n.vernacularName; return true; } return false; });
            /* in catalano, se manca, prima il nome castigliano poi l'inglese */
            (lingua === 'ca' ? ['spa', 'eng'] : ['eng']).forEach(function (riserva) { if (!nome) (v.results || []).some(function (n) { if (n.language === riserva) { nome = n.vernacularName; return true; } return false; }); });
            fig.querySelector('figcaption').innerHTML = esc(nome || sp.canonicalName || '') + '<i translate="no" class="notranslate">' + esc(sp.canonicalName || '') + '</i>';
          });
        }).catch(function () {});
        fetch('https://api.gbif.org/v1/occurrence/search?speciesKey=' + k + '&mediaType=StillImage&limit=1').then(function (r) { return r.json(); }).then(function (o) {
          var m = o.results && o.results[0] && (o.results[0].media || [])[0];
          if (m && urlSicuro(m.identifier)) { var img = fig.querySelector('img'); img.src = m.identifier; img.title = [m.rightsHolder || m.creator, m.license].filter(Boolean).join(' · '); }
        }).catch(function () {});
      });
    }).catch(function () { if (luogoAperto === l) box.innerHTML = '<p class="nota">' + esc(tr('Osservazioni non disponibili adesso (serve la rete).')) + '</p>'; });
  }

  /* «Portami lì»: pezzo comune del Metodo Atlanti (portami.js, da non modificare qui; punto 18). Siti in mare e relitti sono
     punti in acqua, dove si arriva in barca: il bottone porta lì ma avvisa che il punto è approssimativo (i centri vicini sono
     più sotto, in «Nei dintorni»). Sotto, i link utili che non sono mappe (punti 38 e 43): iNaturalist, Windy, Wikidata. */
  /* «Tutto su questo posto»: parti scelte per un atlante del mare. Open-Meteo è gratuito solo per uso non commerciale:
     qui «meteo» non c'è (l'atlante ha già mare e meteo nella scheda, con la stessa avvertenza in LICENZE.md) */
  var PARTI_POSTO = ['natura', 'webcam'];
  /* punto 37 (25/12/2026): accessibilità in sedia a rotelle (tag wheelchair di OSM, scheda «sedia») e foto a livello strada
     (Mapillary, Panoramax) dove si arriva da terra: centri, laghi, grotte e cenote; non per i punti in mare aperto.
     Il sito ufficiale non si passa: il centro lo mostra già nel suo riquadro. */
  function partiPosto(l) { return ['sito'].concat(PARTI_POSTO, l.tipo === 'c' || l.tipo === 'l' || l.tipo === 'g' ? ['strada'] : []); }
  function datiPosto(l, nome, det) {
    return { lat: l.lat, lon: l.lon, nome: nome, qid: /^Q\d+$/.test(l.id) ? l.id : '', sedia: det && /^(si|aiuto|no)$/.test(det.sedia || '') ? det.sedia : '' };
  }
  /* Luoghi fragili (pezzo comune avvertenze.js e strumenti/luoghi_fragili.py; 26/12/2026): di alcuni relitti protetti dalla legge
     si pubblica solo la zona (det.zonaKm). Per loro niente «Portami lì», viaggio, coordinate scritte né link al punto (Windy, iNaturalist). */
  function zona(det) { return !!(det && Number(det.zonaKm) > 0); }
  function altreApp(l, nome, det) {
    /* «Prima di andare» (avvertenze.js): la frase sull'immersione, una volta sola, vicino a «Portami lì». Non ai centri: sono loro
       quelli a cui chiedere. Prende il posto di «verifica sempre con un centro locale» in fondo alla scheda (prima c'erano due frasi uguali) */
    var avv = typeof Avvertenze !== 'undefined' ? Avvertenze.zona(det, tr) + (l.tipo !== 'c' ? Avvertenze.blocco(['immersione'], tr) : '') : '';
    if (zona(det)) return '<div class="blocco" id="blocco-portami"><h3>' + esc(tr('Prima di andare')) + '</h3>' + avv.replace('<strong>' + esc(tr('Prima di andare')) + '</strong>', '') + '</div>';
    var link = [
      ['Windy', 'https://www.windy.com/' + l.lat.toFixed(3) + '/' + l.lon.toFixed(3) + '?waves,' + l.lat.toFixed(3) + ',' + l.lon.toFixed(3) + ',11']
    ];
    var wd = /^Q\d+$/.test(l.id) ? l.id : (det && /^Q\d+$/.test(det.wd || '') ? det.wd : '');
    var blocco = typeof Portami !== 'undefined' ? Portami.blocco({ lat: l.lat, lon: l.lon, nome: nome, approssimato: l.tipo === 's' || l.tipo === 'r' }, tr) : '';
    return '<div class="blocco" id="blocco-portami"><h3>' + esc(tr('Portami lì')) + '</h3>' + blocco + avv +
      /* link alle app migliori (collegamenti.js, pezzo comune): Wikipedia, Wikidata, iNaturalist; Windy per vento e onde */
      (typeof Collegamenti !== 'undefined' ? Collegamenti.app({ qid: wd, lat: l.lat, lon: l.lon, temi: ['inaturalist'] }, tr, lingua) : '') +
      '<p class="nota">' + esc(tr('Vita, vento e onde')) + ': ' + link.map(function (x) { return '<a href="' + esc(x[1]) + '" target="_blank" rel="noopener">' + esc(x[0]) + '</a>'; }).join(' · ') + '</p></div>';
  }
  function condividi(l, nome) {
    var url = location.origin + location.pathname + '#luogo=' + encodeURIComponent(l.id);
    if (navigator.share) { navigator.share({ title: nome, text: tr('Atlante delle Immersioni') + ' — ' + nome, url: url }).catch(function () {}); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { avvisa(tr('Collegamento copiato')); })
      .catch(function () { finestra(tr('Condividi'), '<input type="text" readonly value="' + esc(url) + '" style="width:100%">'); });
  }

  /* ---------- diario: preferiti, viaggi, confronto, profilo, copie ---------- */
  function preferito(id) {
    var i = stato.preferiti.indexOf(id);
    if (i >= 0) stato.preferiti.splice(i, 1); else stato.preferiti.push(id);
    salva(i >= 0 ? tr('Tolto dai preferiti') : tr('Aggiunto ai preferiti'));
    disegnaDiario();
  }
  function confronta(id) {
    var i = stato.confronto.indexOf(id);
    if (i >= 0) { stato.confronto.splice(i, 1); salva(tr('Tolto dal confronto')); }
    else if (stato.confronto.length >= 3) { avvisa(tr('Puoi confrontare al massimo tre centri')); return; }
    else { stato.confronto.push(id); salva(tr('Aggiunto al confronto')); }
    disegnaDiario();
    if (stato.confronto.length >= 2) vediConfronto();
  }
  function nuovoViaggio(nome) {
    var v = { id: 'v' + Date.now().toString(36), nome: nome || tr('Nuovo viaggio'), dal: '', al: '', luoghi: [], note: '',
      lista: LISTA_BASE.map(function (t) { return { t: tr(t), ok: false }; }) };
    stato.viaggi.push(v); return v;
  }
  var LISTA_BASE = ['Brevetto e logbook', 'Assicurazione subacquea', 'Certificato medico se richiesto', 'Maschera, pinne, muta', 'Computer subacqueo', 'Numeri di emergenza salvati', 'Niente volo nelle ore dopo l\'ultima immersione'];
  function scegliViaggio(l) {
    var opzioni = stato.viaggi.map(function (v) { return '<button type="button" class="bottone secondario" data-v="' + esc(v.id) + '">' + esc(v.nome) + '</button>'; }).join(' ');
    finestra(tr('Aggiungi a un viaggio'), '<div class="azioni">' + opzioni + '</div><div class="campi"><label>' + esc(tr('Oppure un viaggio nuovo')) + '<input type="text" id="nome-viaggio" maxlength="80" placeholder="' + esc(tr('Es. Mar Rosso, giugno')) + '"></label><button type="button" class="bottone" id="crea-viaggio">' + esc(tr('Crea e aggiungi')) + '</button></div>');
    function metti(v) { if (v.luoghi.indexOf(l.id) < 0) v.luoghi.push(l.id); salva(trf('Aggiunto a «{v}»', { v: v.nome })); chiudiFinestra(); disegnaDiario(); }
    $('finestra-corpo').querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { metti(stato.viaggi.filter(function (v) { return v.id === b.dataset.v; })[0]); }; });
    $('crea-viaggio').onclick = function () { metti(nuovoViaggio($('nome-viaggio').value.trim().slice(0, 80))); };
  }

  function disegnaDiario() {
    var p = stato.profilo;
    var h = '<div class="viaggio"><h3>' + esc(tr('Il mio profilo')) + '</h3>' + (p ? '<p>' + esc(tr(L.CERTIFICAZIONI.filter(function (c) { return c.id === p.cert; })[0].nome)) + ' · ' + esc(trf('{n} immersioni', { n: numero(p.immersioni) })) + (p.profMax ? ' · ' + esc(tr('massimo')) + ' ' + esc(misuraProf(p.profMax)) : '') + '</p>' : '<p class="nota">' + esc(tr('Brevetto ed esperienza servono a dire se un sito è adatto a te. Restano solo su questo dispositivo.')) + '</p>') +
      '<button type="button" class="bottone piccolo secondario" id="d-profilo">' + esc(p ? tr('Modifica') : tr('Compila il profilo')) + '</button></div>';
    h += '<div class="viaggio"><h3>★ ' + esc(tr('Preferiti')) + ' (' + stato.preferiti.length + ')</h3>' + (stato.preferiti.length ? '<ul class="vicini">' + stato.preferiti.map(function (id) {
      var l = PER_ID[id]; return l ? '<li><button type="button" data-id="' + esc(id) + '">' + iconaTipo(l.tipo) + ' ' + (l.nome ? nomeP(l.nome) : esc(tr('Senza nome'))) + '</button> ' + bandiera(l.paese) + '</li>' : '';
    }).join('') + '</ul>' : '<p class="nota">' + esc(tr('Tocca ☆ in una scheda per salvarla qui.')) + '</p>') + '</div>';
    function listaSegni(cosa, titolo, vuota) {
      var ids = Object.keys(stato.segni).filter(function (id) { return stato.segni[id][cosa] && PER_ID[id]; });
      var paesi = {}; ids.forEach(function (id) { if (PER_ID[id].paese) paesi[PER_ID[id].paese] = 1; });
      return '<div class="viaggio"><h3>' + esc(tr(titolo)) + ' (' + ids.length + ')' + (cosa === 'visto' && ids.length ? ' · ' + esc(trf('{n} paesi', { n: Object.keys(paesi).length })) : '') + '</h3>' +
        (ids.length ? '<ul class="vicini">' + ids.map(function (id) { var l = PER_ID[id], g = stato.segni[id];
          return '<li><button type="button" data-id="' + esc(id) + '">' + iconaTipo(l.tipo) + ' ' + (l.nome ? nomeP(l.nome) : esc(tr('Senza nome'))) + '</button> ' + bandiera(l.paese) + (g.voto ? ' ' + '★★★★★'.slice(0, g.voto) : '') + (g.data ? ' · ' + esc(g.data) : '') + '</li>'; }).join('') + '</ul>'
          : '<p class="nota">' + esc(tr(vuota)) + '</p>') + '</div>';
    }
    h += listaSegni('visto', 'Ci sono stato', 'Tocca «Ci sono stato» in una scheda: qui nasce il tuo diario di immersioni.');
    h += listaSegni('voglio', 'Voglio andarci', 'Tocca «Voglio andarci» per segnare i sogni da realizzare.');
    h += '<div class="viaggio"><h3>' + esc(tr('Confronto centri')) + ' (' + stato.confronto.length + '/3)</h3>' + (stato.confronto.length ? '<button type="button" class="bottone piccolo" id="d-confronto">' + esc(tr('Apri il confronto')) + '</button>' : '<p class="nota">' + esc(tr('Apri un centro e tocca «Confronta».')) + '</p>') + '</div>';
    h += '<h3>' + esc(tr('I miei viaggi')) + '</h3>' + stato.viaggi.map(function (v) {
      var fatti = v.lista.filter(function (c) { return c.ok; }).length;
      return '<div class="viaggio"><h3>' + esc(v.nome) + '</h3><p class="nota">' + esc([v.dal, v.al].filter(Boolean).join(' → ') || tr('date da decidere')) + ' · ' + esc(trf('{n} luoghi', { n: v.luoghi.length })) + ' · ' + esc(trf('lista {a}/{b}', { a: fatti, b: v.lista.length })) + '</p>' +
        '<button type="button" class="bottone piccolo secondario" data-apri-viaggio="' + esc(v.id) + '">' + esc(tr('Apri')) + '</button></div>';
    }).join('') + '<button type="button" class="bottone piccolo" id="d-nuovo">' + esc(tr('Nuovo viaggio')) + '</button>';
    h += '<div class="viaggio"><button type="button" class="bottone piccolo secondario" id="d-cancella">' + esc(tr('Cancella tutto')) + '</button></div>';   // la copia: «I miei ricordi» qui sotto (ricordi.js)
    $('diario').innerHTML = h;
    $('d-profilo').onclick = profilo;
    if ($('d-confronto')) $('d-confronto').onclick = vediConfronto;
    $('d-nuovo').onclick = function () { var v = nuovoViaggio(); salva(); disegnaDiario(); vediViaggio(v.id); };
    $('diario').querySelectorAll('[data-apri-viaggio]').forEach(function (b) { b.onclick = function () { vediViaggio(b.dataset.apriViaggio); }; });
    $('diario').querySelectorAll('button[data-id]').forEach(function (b) { b.onclick = function () { apri(b.dataset.id, true); }; });
    $('d-cancella').onclick = function () {
      if (!confirm(tr('Cancellare profilo, preferiti e viaggi da questo browser? Non si può annullare.'))) return;
      stato = L.normalizzaStato({ revisione: stato.revisione }); salva(tr('Dati cancellati')); ridisegnaTutto();
    };
  }

  function profilo() {
    var p = stato.profilo || { cert: 'ow', immersioni: 0, profMax: 0, nome: '' };
    finestra(tr('Il mio profilo'), '<div class="campi">' +
      '<label>' + esc(tr('Brevetto più alto')) + '<select id="p-cert">' + L.CERTIFICAZIONI.map(function (c) { return '<option value="' + c.id + '"' + (c.id === p.cert ? ' selected' : '') + '>' + esc(tr(c.nome)) + '</option>'; }).join('') + '</select></label>' +
      '<label>' + esc(tr('Immersioni registrate')) + '<input type="number" id="p-imm" min="0" max="100000" value="' + (p.immersioni || 0) + '"></label>' +
      '<label>' + esc(tr('Profondità massima a cui ti senti a tuo agio (m)')) + '<input type="number" id="p-prof" min="0" max="200" value="' + (p.profMax || '') + '"></label>' +
      '<p class="nota">' + esc(tr('Non scrivere qui dati sulla salute.')) + '</p>' +
      '<button type="button" class="bottone" id="p-salva">' + esc(tr('Salva')) + '</button></div>');
    $('p-salva').onclick = function () {
      stato.profilo = L.normalizzaStato({ profilo: { cert: $('p-cert').value, immersioni: $('p-imm').value, profMax: $('p-prof').value } }).profilo;
      salva(tr('Profilo salvato')); chiudiFinestra(); disegnaDiario(); if (luogoAperto) disegnaAdatto(luogoAperto);
    };
  }

  function puntiViaggio(v) {
    return v.luoghi.map(function (id) { var l = PER_ID[id]; return l && { lat: l.lat, lon: l.lon, nome: l.nome || tr('Senza nome'), desc: nomeTipo(l.tipo) + (l.prof ? ', ' + misuraProf(l.prof) : '') }; }).filter(Boolean);
  }
  /* tappe nella forma di viaggio.js (pezzo comune del Metodo, usato solo per le funzioni pure: il diario resta il nostro) */
  function tappeViaggio(v) {
    return v.luoghi.map(function (id) { var l = PER_ID[id]; return l && { id: id, nome: nomeLista(l) || tr('Senza nome'), lat: l.lat, lon: l.lon }; }).filter(Boolean);
  }
  function giorniViaggio(v) {
    if (!v.dal || !v.al) return 1;
    var g = Math.round((Date.parse(v.al) - Date.parse(v.dal)) / 864e5) + 1;
    return isFinite(g) && g > 0 ? Math.min(14, g) : 1;
  }
  function vediViaggio(id) {
    var v = stato.viaggi.filter(function (x) { return x.id === id; })[0]; if (!v) return;
    finestra(v.nome, '<div class="campi">' +
      '<label>' + esc(tr('Nome')) + '<input type="text" id="v-nome" maxlength="80" value="' + esc(v.nome) + '"></label>' +
      '<label>' + esc(tr('Dal')) + '<input type="date" id="v-dal" value="' + esc(v.dal) + '"></label>' +
      '<label>' + esc(tr('Al')) + '<input type="date" id="v-al" value="' + esc(v.al) + '"></label></div>' +
      '<h3>' + esc(tr('Luoghi')) + '</h3>' + (v.luoghi.length ? '<ul class="vicini">' + v.luoghi.map(function (lid) {
        var l = PER_ID[lid]; return l ? '<li><button type="button" data-id="' + esc(lid) + '">' + iconaTipo(l.tipo) + ' ' + (l.nome ? nomeP(l.nome) : esc(tr('Senza nome'))) + '</button> <button type="button" class="bottone piccolo secondario" data-togli="' + esc(lid) + '" aria-label="' + esc(tr('Togli')) + '">×</button></li>' : '';
      }).join('') + '</ul>' : '<p class="nota">' + esc(tr('Aggiungi luoghi dalle schede con «Aggiungi a un viaggio».')) + '</p>') +
      '<h3>' + esc(tr('Lista da preparare')) + '</h3><div class="lista-controllo">' + v.lista.map(function (c, i) {
        return '<label><input type="checkbox" data-voce="' + i + '"' + (c.ok ? ' checked' : '') + '> ' + esc(c.t) + '</label>';
      }).join('') + '</div><div class="azioni"><input type="text" id="v-voce" maxlength="120" placeholder="' + esc(tr('Aggiungi una voce')) + '"><button type="button" class="bottone piccolo secondario" id="v-aggiungi">+</button></div>' +
      '<label>' + esc(tr('Note')) + '<textarea id="v-note" maxlength="2000">' + esc(v.note) + '</textarea></label>' +
      '<div class="azioni"><button type="button" class="bottone" id="v-salva">' + esc(tr('Salva')) + '</button>' +
      '<button type="button" class="bottone secondario" id="v-stampa">' + esc(tr('Stampa o salva in PDF')) + '</button>' +
      (v.luoghi.length > 2 && typeof Viaggio !== 'undefined' ? '<button type="button" class="bottone secondario" id="v-breve">' + esc(tr('Percorso più breve')) + '</button>' : '') +
      (v.luoghi.length && typeof Viaggio !== 'undefined' ? '<button type="button" class="bottone secondario" id="v-ics">' + esc(tr('Aggiungi al calendario (.ics)')) + '</button>' : '') +
      (v.luoghi.length ? '<button type="button" class="bottone secondario" id="v-gpx">' + esc(tr('Scarica il percorso (GPX)')) + '</button>' +
        '<a class="bottone secondario" target="_blank" rel="noopener" href="' + esc(L.percorsoMappe(puntiViaggio(v))) + '">' + esc(tr('Apri il percorso nel navigatore')) + '</a>' : '') +
      '<button type="button" class="bottone secondario" id="v-elimina">' + esc(tr('Elimina il viaggio')) + '</button></div>');
    var corpo = $('finestra-corpo');
    function leggi() {
      v.nome = $('v-nome').value.trim().slice(0, 80) || v.nome; v.dal = $('v-dal').value; v.al = $('v-al').value; v.note = $('v-note').value.slice(0, 2000);
      corpo.querySelectorAll('[data-voce]').forEach(function (c) { v.lista[+c.dataset.voce].ok = c.checked; });
    }
    corpo.querySelectorAll('button[data-id]').forEach(function (b) { b.onclick = function () { chiudiFinestra(); apri(b.dataset.id, true); }; });
    corpo.querySelectorAll('[data-togli]').forEach(function (b) { b.onclick = function () { leggi(); v.luoghi = v.luoghi.filter(function (x) { return x !== b.dataset.togli; }); salva(); vediViaggio(id); }; });
    $('v-aggiungi').onclick = function () { var t = $('v-voce').value.trim().slice(0, 120); if (!t) return; leggi(); v.lista.push({ t: t, ok: false }); salva(); vediViaggio(id); };
    $('v-salva').onclick = function () { leggi(); salva(tr('Viaggio salvato')); chiudiFinestra(); disegnaDiario(); };
    $('v-stampa').onclick = function () { leggi(); salva(); stampaViaggio(v); };
    /* punto 39: percorso più breve (esatto fino a 11 tappe; la prima resta la prima) e calendario dal primo giorno del viaggio */
    if ($('v-breve')) $('v-breve').onclick = function () {
      leggi();
      var tappe = tappeViaggio(v), ordine = Viaggio.piuBreve(tappe), prima = Viaggio.lunghezza(tappe), dopo = Viaggio.lunghezza(ordine);
      if (dopo >= prima - 1e-9) { salva(); avvisa(tr('L\'ordine era già il più breve che ho trovato.')); return; }
      v.luoghi = ordine.map(function (t) { return t.id; }).concat(v.luoghi.filter(function (x) { return !PER_ID[x]; }));
      salva(tr('Percorso riordinato: da {a} a {b} in linea d\'aria.').replace('{a}', Viaggio.scriviKm(prima, lingua)).replace('{b}', Viaggio.scriviKm(dopo, lingua)));
      vediViaggio(id);
    };
    if ($('v-ics')) $('v-ics').onclick = function () {
      leggi(); salva();
      var testo = Viaggio.ics(tappeViaggio(v), { data: v.dal, giorni: giorniViaggio(v), titolo: v.nome, dominio: 'stefanokohtao.github.io', giorno: tr('Giorno {n} di {tot}') });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([testo], { type: 'text/calendar' }));
      a.download = (v.nome || 'viaggio').replace(/[^\w\-]+/g, '_').slice(0, 40) + '.ics'; document.body.appendChild(a); a.click(); a.remove();
    };
    if ($('v-gpx')) $('v-gpx').onclick = function () {
      leggi(); salva();
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([L.gpx(v.nome, puntiViaggio(v))], { type: 'application/gpx+xml' }));
      a.download = (v.nome || 'viaggio').replace(/[^\w\-]+/g, '_').slice(0, 40) + '.gpx'; document.body.appendChild(a); a.click(); a.remove();
    };
    $('v-elimina').onclick = function () { if (!confirm(tr('Eliminare questo viaggio?'))) return; stato.viaggi = stato.viaggi.filter(function (x) { return x.id !== id; }); salva(tr('Viaggio eliminato')); chiudiFinestra(); disegnaDiario(); };
  }

  function stampaViaggio(v) {
    var w = window.open('', '_blank'); if (!w) { avvisa(tr('Il browser ha bloccato la finestra di stampa')); return; }
    var righe = v.luoghi.map(function (id) { var l = PER_ID[id]; return l ? '<li>' + esc(l.nome || '') + ' — ' + esc(nomeTipo(l.tipo)) + ', ' + nomeP(nomePaese(l.paese)) + ' (' + l.lat.toFixed(4) + ', ' + l.lon.toFixed(4) + ')' + (l.prof ? ', ' + esc(misuraProf(l.prof)) : '') + '</li>' : ''; }).join('');
    w.document.write('<!DOCTYPE html><html lang="' + lingua + '" dir="' + (lingua === 'ar' ? 'rtl' : 'ltr') + '"><meta charset="utf-8"><title>' + esc(v.nome) + '</title><body style="font-family:system-ui;max-width:720px;margin:24px auto;color:#111">' +
      '<h1>' + esc(v.nome) + '</h1><p>' + esc([v.dal, v.al].filter(Boolean).join(' → ')) + '</p><h2>' + esc(tr('Luoghi')) + '</h2><ol>' + righe + '</ol><h2>' + esc(tr('Lista da preparare')) + '</h2><ul>' +
      v.lista.map(function (c) { return '<li>' + (c.ok ? '☑' : '☐') + ' ' + esc(c.t) + '</li>'; }).join('') + '</ul>' + (v.note ? '<h2>' + esc(tr('Note')) + '</h2><p style="white-space:pre-wrap">' + esc(v.note) + '</p>' : '') +
      '<h2>' + esc(tr('Emergenze subacquee')) + '</h2><ul>' + DAN.map(function (d) { return '<li>' + esc(tr(d[0])) + ': ' + esc(d[1]) + '</li>'; }).join('') + '</ul><p style="font-size:0.8em">Ocean Atlas</p></body></html>');
    w.document.close(); w.focus(); w.print();
  }

  function vediConfronto() {
    var centri = stato.confronto.map(function (id) { return PER_ID[id]; }).filter(Boolean);
    if (!centri.length) return;
    Promise.all(centri.map(function (c) { return scheda(c.id).catch(function () { return {}; }); })).then(function (dets) {
      function riga(et, f) { return '<tr><th>' + esc(tr(et)) + '</th>' + centri.map(function (c, i) { return '<td>' + f(c, dets[i]) + '</td>'; }).join('') + '</tr>'; }
      var html = '<table class="confronto"><tr><th></th>' + centri.map(function (c) { return '<th>' + (c.nome ? nomeP(c.nome) : esc(tr('Senza nome'))) + '</th>'; }).join('') + '</tr>' +
        riga('Paese', function (c) { return bandiera(c.paese) + ' ' + nomeP(nomePaese(c.paese)); }) +
        riga('Servizi', function (c, d) { return (d.serv || []).map(function (s) { return esc(tr('servizio:' + s)); }).join(', ') || '—'; }) +
        riga('Siti entro 15 km', function (c) { return numero(L.vicini(LUOGHI, c.lat, c.lon, 999, null, c.id, 15).filter(function (x) { return x.luogo.tipo !== 'c'; }).length); }) +
        riga('Relitti entro 30 km', function (c) { return numero(L.vicini(LUOGHI, c.lat, c.lon, 999, 'r', c.id, 30).length); }) +
        riga('Contatti', function (c, d) { return [d.web ? tr('sito web') : '', d.tel ? tr('telefono') : '', d.mail ? 'email' : ''].filter(Boolean).map(esc).join(', ') || '—'; }) +
        riga('Affidabilità dei dati', function (c) { return c.fid ? '<b>' + L.punteggio(c.fid, stato.impostazioni.pesi) + '/100</b><br><small>' + L.VOCI_FIDUCIA.map(function (v, i) { return esc(tr(v.nome)) + ': ' + c.fid[i]; }).join('<br>') + '</small>' : '—'; }) +
        riga('', function (c) { return '<button type="button" class="bottone piccolo secondario" data-togli-c="' + esc(c.id) + '">' + esc(tr('Togli')) + '</button>'; }) + '</table>' +
        '<p class="nota">' + esc(tr('Il punteggio dice quanto sappiamo del centro, non quanto è bravo. Leggi le recensioni e chiedi sempre brevetti, assicurazione e stato dell\'attrezzatura.')) + '</p>';
      finestra(tr('Confronto centri'), html);
      $('finestra-corpo').querySelectorAll('[data-togli-c]').forEach(function (b) { b.onclick = function () { chiudiFinestra(); confronta(b.dataset.togliC); }; });
    });
  }

  function messaggio(l, det, nome) {
    var p = stato.profilo;
    var opz = LINGUE_APP.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === 'en' ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('');
    finestra(tr('Scrivi al centro'), '<div class="campi">' +
      '<label>' + esc(tr('Lingua del messaggio')) + '<select id="m-lingua">' + opz + '</select></label>' +
      '<label>' + esc(tr('Dal')) + '<input type="date" id="m-dal"></label><label>' + esc(tr('Al')) + '<input type="date" id="m-al"></label>' +
      '<label>' + esc(tr('Quanti subacquei')) + '<input type="number" id="m-quanti" min="1" max="30" value="2"></label>' +
      '<label>' + esc(tr('Che cosa ti interessa')) + '<select id="m-cosa"><option value="uscite">' + esc(tr('Uscite in barca')) + '</option><option value="corso">' + esc(tr('Un corso')) + '</option><option value="noleggio">' + esc(tr('Noleggio attrezzatura')) + '</option><option value="nitrox">Nitrox</option></select></label>' +
      '<label>' + esc(tr('Messaggio')) + '<textarea id="m-testo" rows="8"></textarea></label>' +
      '<div class="azioni"><button type="button" class="bottone" id="m-copia">' + esc(tr('Copia il testo')) + '</button>' +
      (det.mail && /^[^\s@<>"]+@[^\s@<>"]+$/.test(det.mail) ? '<a class="bottone secondario" id="m-mail" href="#">' + esc(tr('Apri nella posta')) + '</a>' : '') + '</div>' +
      '<p class="nota">' + esc(tr('Il messaggio non parte da qui: lo invii tu, dalla tua posta o dalla tua app.')) + '</p></div>');
    function scrivi() {
      var lg = $('m-lingua').value, M = MESSAGGI[lg] || MESSAGGI.en;
      var cert = p ? (T[lg] && T[lg][L.CERTIFICAZIONI.filter(function (c) { return c.id === p.cert; })[0].nome]) || L.CERTIFICAZIONI.filter(function (c) { return c.id === p.cert; })[0].nome : '';
      var testo = M.saluto + '\n\n' + M.corpo.replace('{n}', $('m-quanti').value || '1').replace('{dal}', $('m-dal').value || '…').replace('{al}', $('m-al').value || '…') + ' ' + M[$('m-cosa').value] +
        (p ? '\n' + M.esperienza.replace('{cert}', cert).replace('{imm}', p.immersioni) : '') + '\n\n' + M.domande + '\n\n' + M.chiusura;
      $('m-testo').value = testo;
      var a = $('m-mail'); if (a) a.href = 'mailto:' + det.mail + '?subject=' + encodeURIComponent(M.oggetto) + '&body=' + encodeURIComponent(testo);
    }
    ['m-lingua', 'm-dal', 'm-al', 'm-quanti', 'm-cosa'].forEach(function (i) { $(i).onchange = scrivi; $(i).oninput = scrivi; });
    scrivi();
    $('m-copia').onclick = function () {
      (navigator.clipboard ? navigator.clipboard.writeText($('m-testo').value) : Promise.reject()).then(function () { avvisa(tr('Testo copiato')); })
        .catch(function () { $('m-testo').select(); avvisa(tr('Seleziona e copia il testo')); });
    };
  }

  /* ---------- quando andare ---------- */
  var ANIMALE = null;
  function preparaStagioni() {
    var mese = new Date().getMonth() + 1;
    $('mese').innerHTML = [1,2,3,4,5,6,7,8,9,10,11,12].map(function (m) { return '<option value="' + m + '"' + (m === mese ? ' selected' : '') + '>' + esc(nomeMese(m)) + '</option>'; }).join('');
    $('animali').innerHTML = ANIMALI.map(function (a, i) {
      return '<button type="button" class="gettone" data-a="' + i + '" aria-pressed="' + (ANIMALE === i) + '">' + a.icona + ' ' + esc(a.nomi[lingua] || a.nomi.en) + '</button>';
    }).join('');
    $('animali').querySelectorAll('[data-a]').forEach(function (b) { b.onclick = function () { ANIMALE = +b.dataset.a; preparaStagioni(); cercaStagione(); }; });
    $('mese').onchange = cercaStagione;
  }
  function cercaStagione() {
    if (ANIMALE == null) return;
    var a = ANIMALI[ANIMALE], m = $('mese').value, box = $('risultato-stagioni');
    box.innerHTML = '<p class="nota">' + esc(tr('Cerco le osservazioni…')) + '</p>';
    fetch('https://api.gbif.org/v1/species/match?name=' + encodeURIComponent(a.latino)).then(function (r) { return r.json(); }).then(function (s) {
      if (!s.usageKey) throw new Error('specie');
      var base = 'https://api.gbif.org/v1/occurrence/search?taxonKey=' + s.usageKey + '&hasCoordinate=true&occurrenceStatus=PRESENT&limit=0';
      return Promise.all([fetch(base + '&month=' + m + '&facet=country&country.facetLimit=12').then(function (r) { return r.json(); }),
        fetch(base + '&facet=month&month.facetLimit=12').then(function (r) { return r.json(); })]);
    }).then(function (x) {
      var paesi = ((x[0].facets || [])[0] || { counts: [] }).counts, mesi = {}, max = 0;
      ((x[1].facets || [])[0] || { counts: [] }).counts.forEach(function (c) { mesi[c.name] = c.count; if (c.count > max) max = c.count; });
      var top = paesi.length ? paesi[0].count : 1;
      box.innerHTML = '<h3>' + esc(a.nomi[lingua] || a.nomi.en) + ' <i class="nota">' + esc(a.latino) + '</i></h3>' +
        '<p><b>' + esc(trf('Dove in {m}', { m: nomeMese(+m) })) + '</b></p>' +
        (paesi.length ? '<ol class="classifica">' + paesi.map(function (p) {
          return '<li><button type="button" class="gettone" data-paese="' + esc(p.name) + '">' + bandiera(p.name) + ' ' + nomeP(nomePaese(p.name)) + '</button><span class="barra" style="width:' + Math.max(4, Math.round(p.count / top * 100)) + '%"></span><small>' + numero(p.count) + '</small></li>';
        }).join('') + '</ol>' : '<p class="nota">' + esc(tr('Nessuna osservazione in questo mese.')) + '</p>') +
        '<p><b>' + esc(tr('Osservazioni nel mondo, mese per mese')) + '</b></p><div class="mesi">' + [1,2,3,4,5,6,7,8,9,10,11,12].map(function (k) {
          return '<span class="' + (k === +m ? 'top' : '') + '" style="height:' + (max ? Math.max(3, Math.round((mesi[k] || 0) / max * 100)) : 3) + '%"></span>';
        }).join('') + '</div><div class="mesi-nomi">' + [1,2,3,4,5,6,7,8,9,10,11,12].map(function (k) { return '<span>' + esc(nomeMese(k, 'narrow')) + '</span>'; }).join('') + '</div>' +
        '<p class="nota">' + esc(tr('Tocca un paese per vedere i suoi siti sulla mappa.')) + '</p>';
      box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      box.querySelectorAll('[data-paese]').forEach(function (b) {
        b.onclick = function () { mostraTab('esplora'); $('filtro-paese').value = b.dataset.paese; applica(); inquadraRisultati(); };
      });
    }).catch(function () { box.innerHTML = '<p class="nota">' + esc(tr('Osservazioni non disponibili adesso (serve la rete).')) + '</p>'; });
  }
  function inquadraRisultati() {
    if (!mappa || !risultati.length) return;
    var b = new maplibregl.LngLatBounds();
    risultati.slice(0, 3000).forEach(function (l) { b.extend([l.lon, l.lat]); });
    mappa.fitBounds(b, { padding: 60, maxZoom: 9, duration: 1200 });
  }

  /* ---------- sicurezza ---------- */
  /* Numeri letti il 22/12/2026 su dan.org/about-dan/contact, daneurope.org/en/emergency e dansa.org. */
  var DAN = [
    ['DAN Europa (Europa, Mediterraneo, Mar Rosso, Medio Oriente)', '+39 06 4211 5685'],
    ['DAN America (USA, Canada, Caraibi e, da fuori Australia, Asia-Pacifico)', '+1 919 684 9111'],
    ['DAN America Latina (in spagnolo)', '+52 557 100 0540'],
    ['DAN Asia-Pacifico, chiamando dall\'Australia', '1800 088 200'],
    ['DAN Africa australe', '+27 828 10 60 10'],
    ['DAN Giappone', '+81 3 3812 4999']
  ];
  function disegnaSicurezza() {
    $('sicurezza').innerHTML = '<div class="viaggio"><h3>🆘 ' + esc(tr('Emergenza subacquea')) + '</h3><p>' + esc(tr('Prima chiama i soccorsi locali (112 in Europa) e dai ossigeno se sei addestrato. Poi la linea DAN per un consulto medico subacqueo.')) + '</p><ul>' +
      DAN.map(function (d) { return '<li>' + esc(tr(d[0])) + ': <a href="tel:' + esc(d[1].replace(/[^\d+]/g, '')) + '">' + esc(d[1]) + '</a></li>'; }).join('') +
      '</ul><p class="nota">' + esc(tr('Numeri letti sui siti ufficiali DAN il 22/12/2026. Controllali prima di partire: possono cambiare.')) + '</p>' +
      '<p>' + esc(tr('In ogni scheda di un sito trovi la camera iperbarica, l\'ospedale con pronto soccorso e il soccorso in mare più vicini, anche senza rete.')) + '</p></div>' +
      '<div class="viaggio"><h3>✈️ ' + esc(tr('Quando posso volare?')) + '</h3><div class="campi">' +
      '<label class="spunta"><input type="checkbox" id="s-piu"> ' + esc(tr('Più di un\'immersione al giorno, o più giorni di fila')) + '</label>' +
      '<label class="spunta"><input type="checkbox" id="s-deco"> ' + esc(tr('Immersioni con decompressione')) + '</label></div><p id="s-volo" class="esito"></p>' +
      '<p class="nota">' + esc(tr('Raccomandazioni minime DAN: 12 ore dopo una sola immersione senza decompressione, 18 ore dopo più immersioni o più giorni, molto di più con la decompressione.')) + '</p></div>' +
      '<div class="viaggio"><h3>🤿 ' + esc(tr('Prima di ogni immersione')) + '</h3><ul>' +
      ['Immergiti sempre in coppia e concorda i segnali', 'Controlla insieme l\'attrezzatura prima di entrare in acqua', 'Ascolta il briefing: correnti, profondità, punto di uscita', 'Pianifica la riserva d\'aria e rispetta la sosta di sicurezza', 'Grotte, cenote e relitti chiusi solo con brevetto specifico', 'Non toccare la vita marina e non prendere nulla'].map(function (s) { return '<li>' + esc(tr(s)) + '</li>'; }).join('') +
      '</ul></div><button type="button" class="bottone vicino-a-me" id="s-vicini">' + esc(tr('Centri vicino a me')) + '</button><p id="s-vicini-stato" class="nota" aria-live="polite"></p>';
    function volo() { var r = L.oreVolo($('s-piu').checked ? 2 : 1, 1, $('s-deco').checked); $('s-volo').textContent = (r.oltre ? tr('ben oltre') + ' ' : tr('almeno') + ' ') + r.ore + ' ' + tr('ore') + ' — ' + tr(r.nota); }
    $('s-piu').onchange = volo; $('s-deco').onchange = volo; volo();
    collegaVicino($('s-vicini'), $('s-vicini-stato'), function () { return LUOGHI.filter(function (l) { return l.tipo === 'c'; }); }, function (lista) {
      finestra(tr('Vicino a me'), '<ul class="vicini">' + lista.slice(0, 8).map(function (x) {
        return '<li><button type="button" data-id="' + esc(x.voce.id) + '">' + iconaTipo(x.voce.tipo) + ' ' + (x.voce.nome ? nomeP(x.voce.nome) : esc(tr('Senza nome'))) + '</button> · ' + esc(Vicino.scriviKm(x.km, lingua)) + '</li>';
      }).join('') + '</ul>');
      $('finestra-corpo').querySelectorAll('button[data-id]').forEach(function (b) { b.onclick = function () { chiudiFinestra(); apri(b.dataset.id, true); }; });
    });
  }

  function collegaVicino(bottone, stato, voci, mostra) {
    if (typeof Vicino === 'undefined' || !bottone) return null;
    return Vicino.collega({ bottone: bottone, stato: stato, tr: tr, lingua: function () { return lingua; },
      mappa: function () { return mappa; }, voci: voci, mostra: mostra });
  }


  /* ---------- giochi e carte: pezzo comune del Metodo Atlanti (giochi.js, da non modificare qui; punto 35) ----------
     Carte: siti in mare, relitti, laghi e grotte con un nome (i centri no).
     Rarità dai dati veri, più alta = più rara:  log10(1 + km dal centro immersioni più vicino) + profondità in m / 40
       + 0,5 se il luogo non ha una voce di Wikipedia. Lontano da tutti, profondo e poco noto = raro.
     Anni per «Il più antico» e «Storia dei relitti»: l'anno di affondamento letto nelle schede (campo affondato, da OSM e Wikidata).
     Testi dei giochi scritti con l'IA: da far rileggere a un insegnante (PROGETTO.md). */
  var giochi = null, CARTE = null, ANNI = {}, RARO = {}, giochiPronti = null, SPECIE = [], PER_SPECIE = {}, VERSI = {}, inCaccia = false;
  function carte() {
    if (!CARTE) CARTE = LUOGHI.filter(function (l) { return l.tipo !== 'c' && l.nome; });
    return CARTE;
  }
  /* carte dei giochi: i luoghi e gli animali marini (dati/specie.json, da strumenti/specie_gbif.py) */
  function vociGiochi() { return carte().concat(SPECIE); }
  function nomeSpecie(s) { return s.nomi[lingua] || s.sci; }   // senza nome nella lingua scelta: il nome scientifico, non quello inglese
  var FONTE_OSS = 'iNaturalist / GBIF';   // nome proprio della fonte: non si traduce
  var GRUPPO_SPECIE = { pesci: 'Pesce', squali: 'Squalo o razza', tartarughe: 'Tartaruga marina', mammiferi: 'Mammifero marino', polpi: 'Polpo, seppia o calamaro', nudibranchi: 'Nudibranco' };
  var INDIZIO_SPECIE = { pesci: 'Sono un pesce.', squali: 'Sono uno squalo o una razza.', tartarughe: 'Sono una tartaruga marina.', mammiferi: 'Sono un mammifero marino.', polpi: 'Sono un polpo, una seppia o un calamaro.', nudibranchi: 'Sono un nudibranco, una lumaca di mare.' };
  function calcolaRarita() {
    var centri = LUOGHI.filter(function (l) { return l.tipo === 'c'; }), r = Math.PI / 180;
    carte().forEach(function (l) {
      var best = Infinity, cl = Math.cos(l.lat * r);
      for (var i = 0; i < centri.length; i++) {
        var dy = centri[i].lat - l.lat, dx = (centri[i].lon - l.lon) * cl, d = dx * dx + dy * dy;
        if (d < best) best = d;
      }
      var km = isFinite(best) ? Math.sqrt(best) * 111.2 : 20000;
      RARO[l.id] = Math.log(1 + km) / Math.LN10 + (l.prof || 0) / 40 + (l.wiki ? 0 : 0.5);
    });
    /* animali: meno osservazioni (iNaturalist su GBIF) = più raro. Luoghi e animali diventano ciascuno un ordine da 0 a 1,
       così le quote di rarità (60/25/12/3%) valgono per tutti e due */
    var gruppi = { luoghi: carte().map(function (l) { return [l.id, RARO[l.id]]; }) };
    if (SPECIE.length) gruppi.animali = SPECIE.map(function (s) { return [s.id, 1 / Math.max(1, s.oss)]; });
    Object.keys(gruppi).forEach(function (g) {
      var v = gruppi[g].sort(function (a, b) { return a[1] - b[1]; });
      v.forEach(function (x, i) { RARO[x[0]] = (i + 0.5) / v.length; });
    });
  }
  /* le schede servono per gli anni dei relitti: si leggono tutte una volta (1,9 MB, poi restano in copia) */
  function preparaGiochi() {
    if (giochiPronti) return giochiPronti;
    var file = {};
    LUOGHI.forEach(function (l, i) { if (i % META.perScheda === 0) file[l.id] = 1; });
    var canti = fetch('dati/versi.json').then(function (r) { return r.ok ? r.json() : { versi: {} }; }).catch(function () { return { versi: {} }; })
      .then(function (d) { VERSI = d.versi || {}; });
    var specie = fetch('dati/specie.json').then(function (r) { return r.ok ? r.json() : { specie: [] }; }).catch(function () { return { specie: [] }; })
      .then(function (d) { SPECIE = d.specie || []; SPECIE.forEach(function (s) { PER_SPECIE[s.id] = s; }); });
    giochiPronti = Promise.all(Object.keys(file).map(function (id) {
      return scheda(id).catch(function () { return null; });
    }).concat([specie, canti])).then(function () {
      return Promise.all(Object.keys(schedeCaricate).map(function (f) { return schedeCaricate[f].catch(function () { return {}; }); }));
    }).then(function (blocchi) {
      blocchi.forEach(function (b) {
        Object.keys(b || {}).forEach(function (id) {
          var m = String(b[id].affondato || '').match(/\b(1[0-9]{3}|20[0-9]{2})/);
          if (m && Number(m[1]) <= new Date().getFullYear() && !L.velivolo(b[id].velivolo || b[id].nave)) ANNI[id] = Number(m[1]);   // un velivolo non «affonda»
        });
      });
      calcolaRarita();
    });
    return giochiPronti;
  }
  var INDIZIO_TIPO = { s: 'Sono un sito d\'immersione in mare.', r: 'Sono un relitto.', l: 'Sono in un lago, una cava o un fiume.', g: 'Sono una grotta o un cenote.' };
  function indizi(l) {
    if (l.sci) return l.paesi && l.paesi[0] ? [tr(INDIZIO_SPECIE[l.gruppo]), l.fam ? trf('Famiglia: {fam}.', { fam: l.fam }) : trf('Nome scientifico: {sci}.', { sci: l.sci }),
      trf('Osservato più spesso in: {paese}.', { paese: nomePaese(l.paesi[0]) })] : null;
    var dove = nomeMare(l.mare) ? trf('Mare: {mare}.', { mare: nomeMare(l.mare) }) : nomePaese(l.paese) ? trf('Paese: {paese}.', { paese: nomePaese(l.paese) }) : '';
    var dett = ANNI[l.id] ? trf('Affondato nel {anno}.', { anno: ANNI[l.id] }) : l.prof ? trf('Profondità: {m} m.', { m: l.prof }) : '';
    return dove && dett ? [tr(INDIZIO_TIPO[l.tipo]), dove, dett] : null;
  }
  /* «Storia dei relitti»: in che anno è affondato? Le risposte sbagliate sono anni vicini, più vicini per i grandi */
  function giocoRelitti(voci, fascia, rng) {
    var c = voci.filter(function (l) { return ANNI[l.id]; }); if (!c.length) return null;
    var v = c[Math.floor(rng() * c.length)], a = ANNI[v.id], n = fascia === 'piccoli' ? 3 : 4, passo = fascia === 'piccoli' ? 40 : fascia === 'ragazzi' ? 15 : 5;
    var anni = [a], oggi = new Date().getFullYear(), k = 0;
    while (anni.length < n && k++ < 60) {
      var x = a + (Math.floor(rng() * 2 * n) - n) * passo;
      if (x <= oggi && x > 1400 && anni.indexOf(x) < 0) anni.push(x);
    }
    if (anni.length < n) return null;
    return { tipo: 'relitti', testo: 'In che anno è affondato {nome}?', dati: { nome: v.nome }, soggetto: v.id,
      scelte: Giochi.mescola(anni, rng).map(function (x) { return { testo: String(x), giusta: x === a }; }) };
  }
  /* «Sicurezza sott'acqua»: le regole della linguetta Sicurezza (DAN); nessuna carta in palio, dopo la risposta la regola (spiega) */
  var QUIZ = [
    ['Dopo una sola immersione senza decompressione, quanto aspetti almeno prima di volare?', '12 ore', '1 ora', '3 ore', 'Raccomandazioni minime DAN: 12 ore dopo una sola immersione senza decompressione, 18 ore dopo più immersioni o più giorni, molto di più con la decompressione.'],
    ['Con chi ci si immerge?', 'Sempre in coppia, con segnali concordati', 'Da soli, se si è esperti', 'Con chiunque sia in acqua', 'Immergiti sempre in coppia e concorda i segnali'],
    ['Prima di tornare in superficie si fa:', 'La sosta di sicurezza', 'Una risalita veloce', 'Niente di speciale', 'Pianifica la riserva d\'aria e rispetta la sosta di sicurezza'],
    ['Si può toccare la vita marina?', 'No, e non si prende nulla', 'Sì, se è piccola', 'Sì, con i guanti', 'Non toccare la vita marina e non prendere nulla'],
    ['Per entrare in grotte, cenote e relitti chiusi serve:', 'Un brevetto specifico', 'Solo una torcia', 'Niente di speciale', 'Grotte, cenote e relitti chiusi solo con brevetto specifico'],
    ['Prima di entrare in acqua:', 'Si controlla l\'attrezzatura insieme e si ascolta il briefing', 'Si salta subito, il controllo si fa sotto', 'Si entra senza aspettare il compagno', 'Controlla insieme l\'attrezzatura prima di entrare in acqua']
  ];
  function giocoSicurezza(voci, fascia, rng) {
    var q = QUIZ[Math.floor(rng() * QUIZ.length)];
    return { tipo: 'sicurezza', testo: q[0], dati: {}, soggetto: null, spiega: tr(q[4]),
      scelte: Giochi.mescola([1, 2, 3], rng).map(function (i) { return { testo: tr(q[i]), giusta: i === 1 }; }) };
  }

  /* «Il più profondo» e «Il nome scientifico» (punto 35): la logica sta in logica.js (prove/prova_giochi_nuovi.py) */
  function giocoProfondo(voci, fascia, rng) {
    var d = L.giocoProfondo(voci, fascia, rng, Giochi.mescola); if (!d) return null;
    d.spiega = tr('Il più profondo arriva a {n} m').replace('{n}', d.prof);
    d.scelte = d.scelte.map(function (s) { return { testo: s.testo, bandiera: bandiera(s.paese), giusta: s.giusta }; });
    return d;
  }
  function giocoScientifico(voci, fascia, rng) {
    return L.giocoScientifico(voci.filter(function (v) { return v.sci; }), fascia, rng, Giochi.mescola, lingua);
  }
  /* giochi degli animali (dati veri da GBIF): che animale è, il più raro, dove l'hanno visto più spesso */
  function giocoAnimale(voci, fascia, rng) {
    var c = voci.filter(function (v) { return v.sci; }); if (!c.length) return null;
    var v = c[Math.floor(rng() * c.length)], tutti = Object.keys(GRUPPO_SPECIE).filter(function (g) { return g !== v.gruppo && SPECIE.some(function (s) { return s.gruppo === g; }); });
    var scelte = [v.gruppo].concat(Giochi.mescola(tutti, rng).slice(0, fascia === 'piccoli' ? 2 : 3));
    return { tipo: 'animale', testo: 'Che animale è {nome}?', dati: { nome: nomeSpecie(v) }, soggetto: v.id,
      scelte: Giochi.mescola(scelte, rng).map(function (g) { return { testo: tr(GRUPPO_SPECIE[g]), giusta: g === v.gruppo }; }) };
  }
  function giocoRaro(voci, fascia, rng) {
    var n = fascia === 'piccoli' ? 3 : 4;
    var c = Giochi.mescola(voci.filter(function (v) { return v.sci; }), rng), scelti = [];
    var salto = fascia === 'grandi' ? 1.5 : fascia === 'ragazzi' ? 3 : 8;   // quante volte più osservato, almeno
    for (var i = 0; i < c.length && scelti.length < n; i++)
      if (scelti.every(function (w) { return Math.max(w.oss, c[i].oss) / Math.max(1, Math.min(w.oss, c[i].oss)) >= salto; })) scelti.push(c[i]);
    if (scelti.length < n) return null;
    var raro = scelti.slice().sort(function (a, b) { return a.oss - b.oss; })[0];
    return { tipo: 'raro', testo: 'Quale di questi animali i subacquei hanno visto meno volte?', dati: {}, soggetto: raro.id,
      spiega: trf('{nome}: {n} osservazioni ({fonte}).', { nome: nomeSpecie(raro), n: numero(raro.oss), fonte: FONTE_OSS }),
      scelte: scelti.map(function (s) { return { testo: nomeSpecie(s), giusta: s === raro }; }) };
  }
  /* «Chi canta sott'acqua?»: un canto o un verso vero e chi lo fa. I versi vengono da dati/versi.json (strumenti/versi_commons.py,
     pezzo comune: per nome scientifico, uguali all'Atlante della Fauna). Si usano solo cetacei e i pesci registrati sott'acqua
     (scelti in strumenti/versi.json): foche e tartarughe di Wikidata sono registrate fuori dall'acqua. */
  var CANTANO_SOTT_ACQUA = { fam: ['Balaenidae', 'Balaenopteridae', 'Delphinidae', 'Eschrichtiidae', 'Hyperoodontidae', 'Monodontidae', 'Phocoenidae', 'Physeteridae'],
    sci: ['Amphiprion frenatus', 'Gadus morhua', 'Melanogrammus aeglefinus'] };
  function giocoCanti(voci, fascia, rng) {
    var buoni = [];
    SPECIE.forEach(function (s) {
      if (CANTANO_SOTT_ACQUA.fam.indexOf(s.fam) < 0 && CANTANO_SOTT_ACQUA.sci.indexOf(s.sci) < 0) return;
      (VERSI[s.sci] || []).forEach(function (x) { var suono = Giochi.dalVerso(x); if (suono) buoni.push({ specie: s.id, suono: suono }); });
    });
    if (!buoni.length) return null;
    var c = buoni[Math.floor(rng() * buoni.length)], v = PER_SPECIE[c.specie], n = fascia === 'piccoli' ? 3 : 4;
    var conCanto = {}; buoni.forEach(function (x) { conCanto[x.specie] = 1; });
    var conNome = function (s) { return s.id !== v.id && s.nomi[lingua]; };
    var cantanti = Giochi.mescola(SPECIE.filter(function (s) { return conNome(s) && conCanto[s.id]; }), rng);
    var stessi = Giochi.mescola(SPECIE.filter(function (s) { return conNome(s) && !conCanto[s.id] && s.gruppo === v.gruppo; }), rng);
    // una balena che canta tra le risposte di un pesce è troppo facile da escludere a orecchio: per i pesci una sola, poi altri pesci
    var altri = (v.gruppo === 'mammiferi' ? cantanti.concat(stessi) : cantanti.slice(0, 1).concat(stessi)).slice(0, n - 1);
    if (altri.length < n - 1) return null;
    return { tipo: 'canti', testo: 'Chi canta sott\'acqua?', dati: {}, soggetto: v.id,
      suono: c.suono,
      scelte: Giochi.mescola([v].concat(altri), rng).map(function (s) { return { testo: nomeSpecie(s), giusta: s === v }; }) };
  }
  function giocoDove(voci, fascia, rng) {
    var c = voci.filter(function (v) { return v.sci && v.paesi && v.paesi.length; }); if (!c.length) return null;
    var v = c[Math.floor(rng() * c.length)], tutti = {};
    SPECIE.forEach(function (s) { (s.paesi || []).forEach(function (p) { if (v.paesi.indexOf(p) < 0) tutti[p] = 1; }); });
    var altri = Giochi.mescola(Object.keys(tutti), rng).slice(0, fascia === 'piccoli' ? 2 : 3);
    if (altri.length < 2) return null;
    return { tipo: 'dove', testo: 'Dove hanno osservato più spesso {nome}?', dati: { nome: nomeSpecie(v) }, soggetto: v.id,
      scelte: Giochi.mescola([v.paesi[0]].concat(altri), rng).map(function (p) { return { testo: nomePaese(p), bandiera: bandiera(p), giusta: p === v.paesi[0] }; }) };
  }
  /* la scheda di un animale: foto con autore e licenza, nomi, dati e fonti */
  function apriSpecie(s) {
    var f = s.foto || {};
    finestra(nomeSpecie(s), (f.url ? '<figure class="foto-specie"><img src="' + esc(f.url) + '" alt="' + esc(nomeSpecie(s)) + '"><figcaption>© ' + esc(f.autore || '') + ' · ' + esc(f.licenza || '') +
        ' · <a href="' + esc(f.link || '') + '" target="_blank" rel="noopener">iNaturalist / GBIF</a></figcaption></figure>' : '') +
      '<p><i translate="no" class="notranslate">' + esc(s.sci) + '</i>' + (s.fam ? ' · ' + esc(s.fam) : '') + ' · ' + esc(tr(GRUPPO_SPECIE[s.gruppo])) + '</p>' +
      '<p>' + esc(trf('{nome}: {n} osservazioni ({fonte}).', { nome: nomeSpecie(s), n: numero(s.oss), fonte: FONTE_OSS })) + '</p>' +
      (s.paesi && s.paesi.length ? '<p>' + esc(tr('Osservato più spesso in')) + ': ' + s.paesi.map(function (p) { return bandiera(p) + ' ' + nomeP(nomePaese(p)); }).join(' · ') + '</p>' : '') +
      '<p class="nota"><a href="https://www.gbif.org/species/' + esc(String(s.gbif)) + '" target="_blank" rel="noopener">GBIF</a> · <a href="https://www.wikidata.org/wiki/' + esc(s.wd) + '" target="_blank" rel="noopener">Wikidata</a></p>');
  }
  function collegaGiochi() {
    if (typeof Giochi === 'undefined') return;
    giochi = Giochi.collega({
      tr: tr, lingua: function () { return lingua; }, prefisso: 'ocean-atlas-2', voci: vociGiochi, suoni: 'acqua' /* timbro dei suoni comuni (suoni.js) */, mappa: function () { return mappa; },
      apri: function (id) { if (PER_SPECIE[id]) apriSpecie(PER_SPECIE[id]); else apri(id, true); },
      come: { nome: function (l) { return l.sci ? nomeSpecie(l) : l.nome; },
        disegno: function (l) { return l.foto && l.foto.url ? '<img src="' + esc(l.foto.url) + '" alt="" loading="lazy" title="© ' + esc(l.foto.autore || '') + ' · ' + esc(l.foto.licenza || '') + '">' : ''; }, sigla: function (l) { return l.paese; }, anno: function (l) { return ANNI[l.id] == null ? null : ANNI[l.id]; }, indizi: indizi,
        gruppo: function (l) { return l.sci ? 'animale' : l.tipo; },
        luogo: function (l) { return l.sci ? '' : (l.nome || '') + (l.paese ? ' (' + nomePaese(l.paese) + ')' : ''); } },   // «Peccato! Era qui: …» dopo 3 sbagli nella caccia
      /* durante la caccia sul globo i nomi dei siti e il cerchio del sito scelto svelerebbero la risposta: si nascondono e poi tornano */
      evento: function (tipo) {
        if ((tipo !== 'caccia-inizio' && tipo !== 'caccia-fine') || !mappa) return;
        inCaccia = tipo === 'caccia-inizio';
        var metti = function () { ['nomi', 'scelto'].forEach(function (id) { if (mappa.getLayer(id)) mappa.setLayoutProperty(id, 'visibility', inCaccia ? 'none' : 'visible'); }); };
        metti();
        if (!mappa.getLayer('nomi')) mappa.once('styledata', metti);   // mappa ancora in arrivo: si rimette quando ha i suoi strati (non si aspetta il caricamento intero: vedi prova_avvio.py)
      },   // nel mistero le risposte sbagliate sono dello stesso tipo (relitto, sito, lago, grotta)
      rarita: function (l) { return RARO[l.id]; },
      perPiccoli: function (l) { return l.sci ? !!l.nomi[lingua] : !!l.wiki; },   // animali: solo quelli con il nome nella lingua scelta   // ai piccoli i luoghi con una voce di Wikipedia: i più noti, con foto e storia
      perRagazzi: function (l) { return !!(l.wiki || l.sci || ANNI[l.id] || l.prof); },   // ai ragazzi i luoghi con una storia o un dato in più (Wikipedia, anno di affondamento, profondità)
      extra: { canti: giocoCanti, animale: giocoAnimale, raro: giocoRaro, dove: giocoDove, relitti: giocoRelitti, sicurezza: giocoSicurezza, profondo: giocoProfondo, scientifico: giocoScientifico },
      testi: { 'Ascolta': 'Ascolta il canto' },   // l'unico gioco con un suono è «Chi canta sott'acqua?»
      titoli: { canti: 'Chi canta sott\'acqua?', animale: 'Che animale è?', raro: 'Il più raro', dove: 'Dove vive?', relitti: 'Storia dei relitti', sicurezza: 'Sicurezza sott\'acqua', profondo: 'Il più profondo', scientifico: 'Il nome scientifico' }
    });
    $('apri-giochi').onclick = function () {
      var b = $('apri-giochi'); b.setAttribute('aria-busy', 'true'); avvisa(tr('Preparo i giochi…'));
      preparaGiochi().then(function () { b.removeAttribute('aria-busy'); giochi.apri(); });
    };
    /* «Novità del mese»: pezzo comune del Metodo Atlanti (novita.js); il file lo scrive strumenti/novita_mese.py a ogni giro mensile */
    if (typeof Novita !== 'undefined') Novita.collega({
      bottone: $('apri-novita'), tr: tr, lingua: function () { return lingua; }, prefisso: 'ocean-atlas-2',
      voci: function () { return LUOGHI; }, come: { id: function (l) { return l.id; }, nome: function (l) { return l.nome || tr('Senza nome'); } },
      apri: function (id) { apri(id, true); }, giochi: function () { $('apri-giochi').click(); },
      carte: function (l) { return l.tipo !== 'c' && !!l.nome; },   // come carte() dei giochi: i centri immersione non sono carte
      testi: { 'Nuovi: {n}': 'Siti nuovi: {n}', 'Corretti: {n}': 'Siti corretti: {n}', 'Tolti: {n}': 'Siti tolti: {n}' }
    });
  }

  /* ---------- impostazioni e informazioni ---------- */
  /* «Salva per l'uso senza rete» (Metodo Atlanti, punto 24): scarica tutte le schede; il service worker le tiene in copia */
  function salvaSenzaRete() {
    var esito = $('i-senza-rete-esito'), b = $('i-senza-rete');
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) { esito.textContent = tr('Questo browser non permette l\'uso senza rete: prova a ricaricare la pagina o a installare l\'app.'); return; }
    var n = Math.ceil(LUOGHI.length / META.perScheda), fatti = 0, file = [];
    for (var i = 0; i < n; i++) file.push(urlScheda(L.fileScheda(i * META.perScheda, META.perScheda)));
    b.disabled = true;
    Promise.all(file.map(function (f) {
      return fetch(f).then(function (r) { if (!r.ok) throw new Error(r.status); fatti++; esito.textContent = trf('Salvate {n} parti su {t}…', { n: fatti, t: n }); });
    })).then(function () { esito.textContent = trf('Fatto: {n} luoghi pronti anche senza rete.', { n: numero(LUOGHI.length) }); try { localStorage.setItem('ocean-atlas-2:senza-rete', new Date().toISOString()); } catch (e) {} })
      .catch(function () { esito.textContent = tr('Non sono riuscito a salvare tutto: serve la rete. Riprova.'); })
      .then(function () { b.disabled = false; });
  }
  function impostazioni() {
    var s = stato.impostazioni;
    finestra(tr('Impostazioni'), '<div class="campi">' +
      '<label>' + esc(tr('Unità di misura')) + '<select id="i-unita"><option value="metrico">' + esc(tr('Metri e gradi Celsius')) + '</option><option value="imperiale"' + (s.unita === 'imperiale' ? ' selected' : '') + '>' + esc(tr('Piedi e gradi Fahrenheit')) + '</option></select></label>' +
      '<label>' + esc(tr('Aspetto')) + '<select id="i-tema"><option value="scuro">' + esc(tr('Scuro')) + '</option><option value="chiaro"' + (s.tema === 'chiaro' ? ' selected' : '') + '>' + esc(tr('Chiaro')) + '</option></select></label>' +
      '<button type="button" class="bottone" id="i-salva">' + esc(tr('Salva')) + '</button></div>' +
      '<h3>' + esc(tr('Senza rete')) + '</h3><p class="nota">' + esc(tr('Salva su questo dispositivo tutte le schede (circa 2 MB). La mappa funziona senza rete nelle zone che hai già guardato.')) + '</p>' +
      '<button type="button" class="bottone secondario" id="i-senza-rete">' + esc(tr('Salva per l\'uso senza rete')) + '</button><p class="nota" id="i-senza-rete-esito" aria-live="polite"></p>');
    $('i-senza-rete').onclick = salvaSenzaRete;
    $('i-salva').onclick = function () { s.unita = $('i-unita').value; s.tema = $('i-tema').value; salva(tr('Impostazioni salvate')); chiudiFinestra(); ridisegnaTutto(); };
  }
  function informazioni() {
    var f = META.fonti || {};
    finestra(tr('Fonti e privacy'), '<h3>' + esc(tr('Da dove vengono i dati')) + '</h3><ul>' +
      '<li>' + esc(tr('Siti, centri e relitti')) + ': © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> ' + esc(tr('e contributori, licenza ODbL')) + ' (' + esc(f.osm_sport || '') + ')</li>' +
      '<li>' + esc(tr('Relitti, cenote e nomi nelle lingue')) + ': <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> (CC0, ' + esc(f.wikidata || '') + ')</li>' +
      '<li>' + esc(tr('Paesi e mari')) + ': Natural Earth (' + esc(tr('pubblico dominio')) + ')</li>' +
      '<li>' + esc(tr('Vita marina e stagioni')) + ': <a href="https://www.gbif.org" target="_blank" rel="noopener">GBIF</a> ' + esc(tr('al momento, con le licenze dei singoli dati')) + ' (CC0, CC BY, CC BY-NC)</li>' +
      '<li>' + esc(tr('Mare e meteo')) + ': <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0)</li>' +
      '<li>' + esc(tr('Testi e foto')) + ': <a href="https://www.wikipedia.org" target="_blank" rel="noopener">Wikipedia</a> (CC BY-SA 4.0), <a href="https://commons.wikimedia.org/wiki/Commons:Licensing" target="_blank" rel="noopener">Wikimedia Commons</a> (' + esc(tr('autore e licenza scritti sotto ogni foto')) + ')</li>' +
      '<li>' + esc(tr('Soccorsi più vicini')) + ': <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> (ODbL)</li>' +
      '<li>' + esc(tr('Carte degli animali')) + ': <a href="https://www.gbif.org" target="_blank" rel="noopener">GBIF</a> / iNaturalist (' + esc(tr('foto solo CC0 o CC BY 4.0, con autore')) + '), <a href="https://www.marinespecies.org" target="_blank" rel="noopener">WoRMS</a> (CC BY 4.0)</li>' +
      '<li>' + esc(tr('Chi canta sott\'acqua?')) + ': <a href="https://commons.wikimedia.org/wiki/Commons:Licensing" target="_blank" rel="noopener">Wikimedia Commons</a> (' + esc(tr('autore e licenza scritti sotto il bottone')) + '), <a href="https://www.fisheries.noaa.gov" target="_blank" rel="noopener">NOAA Fisheries</a> (' + esc(tr('pubblico dominio')) + ')</li>' +
      '<li>' + esc(tr('Didattiche, corsi e immersioni dei centri')) + ': ' + esc(trf('il sito di ogni centro, letto da un programma il {d}: le regole sono controllate, ma non è la lettura di una persona.', { d: f.siti_centri || '' })) + '</li>' +
      '<li>' + esc(tr('Guide di viaggio')) + ': <a href="https://www.wikivoyage.org" target="_blank" rel="noopener">Wikivoyage</a> (CC BY-SA 4.0)</li>' +
      '<li>' + esc(tr('Mappe')) + ': <a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless 2016, EOX</a> (CC BY 4.0), <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenStreetMap / OpenFreeMap</a> (ODbL), <a href="https://www.gebco.net" target="_blank" rel="noopener">GEBCO</a> (' + esc(tr('pubblico dominio')) + '), <a href="https://maplibre.org" target="_blank" rel="noopener">MapLibre</a> (BSD-3-Clause)</li>' +
      '<li>' + esc(tr('Caratteri')) + ': Comfortaa, Noto (SIL OFL 1.1)</li></ul>' +
      '<p class="nota">' + esc(trf('{n} luoghi, dati scaricati il {d}.', { n: numero(LUOGHI.length), d: META.versione || '' })) + ' ' + esc(tr('Mancano molti siti: OpenStreetMap si migliora con l\'aiuto di tutti.')) + '</p>' +
      '<h3>' + esc(tr('Consigli condivisi')) + '</h3><p>' + esc(tr('Se scegli di condividere un ricordo, il consiglio che scrivi apposta, il voto, i consigli utili e il soprannome vanno su un database di Google Firebase in Europa e sono pubblici. Le tue note non vengono mai pubblicate: restano su questo dispositivo. Per riconoscerti serve solo un codice anonimo creato su questo dispositivo: niente email né nome. Puoi togliere il tuo consiglio in ogni momento togliendo la spunta «Condividi».')) + '</p>' +
      '<h3>' + esc(tr('Privacy')) + '</h3><p>' + esc(tr('L\'Atlante delle Immersioni non ha account e non raccoglie dati. Profilo, preferiti e viaggi restano in questo browser. Quando apri una scheda, il browser chiede foto, previsioni e osservazioni direttamente a Wikipedia, Open-Meteo e GBIF, che vedono il tuo indirizzo internet come per ogni sito.')) + '</p>' +
      '<p>' + esc(tr('Le schede chiedono anche guide e foto subacquee a Wikivoyage e Wikimedia Commons, che vedono il tuo indirizzo internet come ogni sito.')) + '</p>' +
      '<p class="nota">' + esc(tr('Le traduzioni sono state fatte con l\'intelligenza artificiale e aspettano una rilettura.')) + '</p>');
  }

  /* ---------- finestra modale ---------- */
  var primaDellaFinestra = null;
  function finestra(titolo, html) {
    if ($('finestra').hidden) primaDellaFinestra = document.activeElement;
    $('finestra-titolo').textContent = titolo; $('finestra-corpo').innerHTML = html; $('finestra').hidden = false;
    var primo = $('finestra-corpo').querySelector('button,input,select,textarea,a'); (primo || document.querySelector('.finestra-foglio')).focus();
  }
  function chiudiFinestra() {
    $('finestra').hidden = true;
    if (primaDellaFinestra && document.body.contains(primaDellaFinestra)) primaDellaFinestra.focus(); else $('principale').focus();
  }
  $('chiudi-finestra').onclick = chiudiFinestra;
  $('finestra').addEventListener('click', function (e) { if (e.target === $('finestra')) chiudiFinestra(); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!$('finestra').hidden) chiudiFinestra(); else if (!$('scheda').hidden) chiudiScheda();
  });
  function chiudiScheda() {
    $('scheda').hidden = true; luogoAperto = null; spazioPannello();
    if (mappa && pronta && typeof Omonimi !== 'undefined') Omonimi.togli(mappa);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (mappa && pronta) mappa.getSource('scelto').setData(vuoto());
  }
  $('chiudi-scheda').onclick = chiudiScheda;

  /* ---------- linguette ---------- */
  function mostraTab(nome) {
    ['esplora', 'stagioni', 'viaggio', 'sicurezza'].forEach(function (t) {
      $('tab-' + t).setAttribute('aria-selected', t === nome); $('vista-' + t).hidden = t !== nome;
    });
    $('pannello').classList.remove('chiuso');
  }
  ['esplora', 'stagioni', 'viaggio', 'sicurezza'].forEach(function (t) { $('tab-' + t).onclick = function () { mostraTab(t); }; });

  function ridisegnaTutto() {
    aggiornaMiei();
    document.documentElement.classList.toggle('chiaro', stato.impostazioni.tema === 'chiaro');
    applica(); disegnaDiario(); disegnaSicurezza(); preparaStagioni();
    if (tempo.gruppi.length) disegnaTempo();   // testi della linea del tempo nella lingua nuova
    if (luogoAperto) apri(luogoAperto.id, false);
  }

  /* ---------- «I miei ricordi»: pezzo comune del Metodo Atlanti (ricordi.js, da non modificare qui; punto 44) ----------
     Prende il posto di «Scarica una copia» del diario (26/12/2026): un bottone solo, che salva anche album e mistero e, ripristinando,
     UNISCE invece di sostituire. Le copie vecchie (formato ocean-atlas-2) si leggono ancora: L.copiaVecchia le trasforma prima che
     il pezzo le veda (ascolto nella fase di cattura, sul suo contenitore). Le chiavi e quelle che si possono perdere: strumenti/ricordi.json */
  var ricordi = null, percorsi = null;
  function collegaRicordi() {
    if (typeof Ricordi === 'undefined' || !$('ricordi')) return;
    ricordi = Ricordi.collega({ contenitore: $('ricordi'), prefisso: 'ocean-atlas-2', tr: tr, lingua: function () { return lingua; },
      chiavi: ['oceanatlas-v2', 'ocean-atlas-2-album', 'ocean-atlas-2-mistero'],
      valida: { 'oceanatlas-v2': function (v) { return !!v && typeof v === 'object' && !Array.isArray(v); }, 'ocean-atlas-2-album': function (v) { return !!v && typeof v === 'object' && !Array.isArray(v); } },
      /* il diario: unione del pezzo comune, poi revisione +1, così una finestra aperta (anche questa, prima di ricaricarsi) non lo riscrive con i dati di prima */
      unisci: { 'oceanatlas-v2': function (ora, copia) { var u = Ricordi.unisci(ora, copia); u.revisione = (Number(ora && ora.revisione) || 0) + 1; return u; } } });
    if (!ricordi) return;
    $('ricordi').addEventListener('change', function (e) {
      var f = e.target && e.target.files && e.target.files[0];
      if (!f || e.target.type !== 'file') return;
      e.stopPropagation();   // il pezzo riceve il file qui sotto, già trasformato se è una copia vecchia
      if (f.size > 5e6) { ricordi.ripristina(f); return; }
      f.text().then(function (t) {
        var nuovo = L.copiaVecchia(t);
        ricordi.ripristina(nuovo ? { size: nuovo.length, text: function () { return Promise.resolve(nuovo); } } : f);
      }, function () { ricordi.ripristina(f); });
    }, true);
  }

  /* ---------- avvio ---------- */
  traduciPagina(); preparaLingue();
  document.documentElement.classList.toggle('chiaro', stato.impostazioni.tema === 'chiaro');
  var ritardo;
  $('cerca').addEventListener('input', function () { clearTimeout(ritardo); ritardo = setTimeout(applica, 180); });
  /* ricerca con bandierina, pezzo comune a tutti gli atlanti (ricerca.js, da non modificare qui): tendina mentre scrivi,
     nomi, paese, mare e tipo; città e paesi del mondo con la puntina dorata */
  if (typeof Ricerca !== 'undefined') Ricerca.collega({
    casella: $('cerca'), tr: tr, lingua: function () { return lingua; }, voci: function () { return LUOGHI; },
    nomi: function (l) { return (l.nome ? [l.nome] : []).concat(l.an || []); },
    altro: function (l) { return [nomePaese(l.paese), l.paese, nomeMare(l.mare), nomeTipo(l.tipo)]; },
    fama: function (l) { return (l.wiki ? 10 : 0) + (l.prof ? 2 : 0) + (l.fid ? L.punteggio(l.fid, stato.impostazioni.pesi) / 50 : 0); },
    nome: function (l) { return nomeLista(l) || tr('Senza nome'); },
    sigla: function (l) { return l.paese; },
    sotto: function (l) { return [nomeTipo(l.tipo), nomePaese(l.paese), nomeMare(l.mare)].filter(function (x) { return x && x.trim(); }).join(' · '); },
    scegli: function (l) {
      apri(l.id, true);
      /* «Anelli sugli omonimi» (omonimi.js, pezzo comune): gli altri luoghi con lo stesso nome hanno un anello */
      if (mappa && pronta && typeof Omonimi !== 'undefined') Omonimi.mostra(mappa, Omonimi.trova(LUOGHI, l, function (v) { return [v.nome]; }));
    },
    vola: volaSu, nelMondo: true
  });
  $('tempo').addEventListener('toggle', function () {
    if ($('tempo').open) apriTempo();
    else if (tempo.attivo) { tempo.attivo = false; tempo.dal = 0; tempo.al = Math.max(0, tempo.gruppi.length - 1); applica(); }
  });
  $('tempo-dal').addEventListener('input', function () { cambiaTempo(Number($('tempo-dal').value), Math.max(Number($('tempo-dal').value), tempo.al)); });
  $('tempo-al').addEventListener('input', function () { cambiaTempo(Math.min(Number($('tempo-al').value), tempo.dal), Number($('tempo-al').value)); });
  $('tempo-barre').onclick = function (e) { var b = e.target.closest('button[data-g]'); if (b) cambiaTempo(Number(b.dataset.g), Number(b.dataset.g)); };
  $('tempo-tutti').onclick = function () { cambiaTempo(0, tempo.gruppi.length - 1); };
  ['filtro-paese', 'filtro-prof', 'filtro-livello', 'filtro-segni', 'filtro-fiducia', 'filtro-centro', 'filtro-wiki', 'filtro-apnea', 'filtro-preferiti'].forEach(function (i) { $(i).addEventListener('change', function () { applica(); if (i === 'filtro-paese' && $(i).value) inquadraRisultati(); }); });
  $('altri').onclick = function () { mostrati += MAX_ELENCO; disegnaElenco(); };
  /* «Vicino a me»: pezzo comune del Metodo Atlanti (vicino.js, da non modificare qui; punto 13): l'elenco, con i filtri scelti,
     va dal più vicino a te con la distanza; la posizione non lascia il telefono */
  vicinoElenco = collegaVicino($('vicino-a-me'), $('vicino-stato'), function () { return LUOGHI; }, function (lista, c) {
    qui = c; $('cerca').value = ''; applica();
  });
  $('bottone-impostazioni').onclick = impostazioni;
  collegaGiochi();
  collegaRicordi();
  /* «Aa» (testo.js, pezzo comune; punto 47): normale → grande → molto grande; il pannello cambia misura e la mappa si ricentra */
  var testo = typeof Testo !== 'undefined' ? Testo.collega({ bottone: $('aa'), tr: tr, cambiato: spazioPannello }) : null;
  $('bottone-info').onclick = informazioni;
  document.querySelectorAll('[data-sfondo]').forEach(function (b) { b.onclick = function () { cambiaSfondo(b.dataset.sfondo); }; });

  /* Musica di sottofondo (musica.js, tema del mare scritto nota per nota; Metodo Atlanti, punto 26): spenta finché non la accendi.
     La scelta resta per la prossima visita, ma il browser lascia partire il suono solo dopo un tuo tocco. */
  var CHIAVE_MUSICA = 'ocean-atlas-2:musica';
  function impostaMusica(si) {
    if (typeof Musica === 'undefined' || !Musica.disponibile()) { $('musica').hidden = true; return; }
    if (si) si = Musica.accendi(); else Musica.spegni();
    $('musica').setAttribute('aria-pressed', String(!!si));
    $('musica').classList.toggle('prepara', !!si && !Musica.pronta());
    try { localStorage.setItem(CHIAVE_MUSICA, si ? '1' : '0'); } catch (e) {}
  }
  if (typeof Musica === 'undefined' || !Musica.disponibile()) $('musica').hidden = true;
  else {
    $('musica').addEventListener('click', function () { impostaMusica(!Musica.accesa()); });
    if (Musica.quandoCambia) Musica.quandoCambia(function () { $('musica').classList.remove('prepara'); $('musica').setAttribute('aria-pressed', String(Musica.accesa())); });
    var volevaMusica = false;
    try { volevaMusica = localStorage.getItem(CHIAVE_MUSICA) === '1'; } catch (e) {}
    if (volevaMusica) {
      var alPrimoTocco = function (e) {
        if (e.type === 'keydown' && (e.key === 'Escape' || e.key === 'Tab')) return;
        document.removeEventListener('pointerup', alPrimoTocco, true);
        document.removeEventListener('keydown', alPrimoTocco, true);
        if (e.target !== $('musica') && !Musica.accesa()) impostaMusica(true);
      };
      document.addEventListener('pointerup', alPrimoTocco, true);
      document.addEventListener('keydown', alPrimoTocco, true);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && Musica.accesa()) { Musica.spegni(); $('musica').setAttribute('data-ripresa', '1'); }
      else if (!document.hidden && $('musica').getAttribute('data-ripresa') === '1') {
        $('musica').removeAttribute('data-ripresa');
        if ($('musica').getAttribute('aria-pressed') === 'true') Musica.accendi();
      }
    });
  }
  $('globo').onclick = function () {
    var acceso = this.getAttribute('aria-pressed') !== 'true'; this.setAttribute('aria-pressed', acceso);
    if (mappa && pronta) mappa.setProjection({ type: acceso ? 'globe' : 'mercator' });
  };
  $('apri-pannello').onclick = function () { $('pannello').classList.remove('chiuso'); spazioPannello(); };

  /* Telefono (Metodo Atlanti, punto 21): i comandi della mappa stanno in un solo menu «Mappa ▾», così non coprono il globo */
  function apriComandi(si) {
    $('comandi-mappa').classList.toggle('aperti', si);
    $('apri-comandi').setAttribute('aria-expanded', String(si));
  }
  $('apri-comandi').onclick = function () { apriComandi(!$('comandi-mappa').classList.contains('aperti')); };
  $('mappa').addEventListener('pointerdown', function () { apriComandi(false); });
  /* sul telefono la casella di ricerca (con tendina e messaggi, che ricerca.js mette dentro di lei) sta sempre in vista sopra
     la mappa; sul computer torna in cima a «Esplora». Si spostano gli stessi elementi: gli ascoltatori restano attaccati */
  var TELEFONO = window.matchMedia ? matchMedia('(max-width: 760px)') : { matches: false };
  function sistemaRicerca() {
    var c = document.querySelector('label.cerca'); if (!c) return;
    if (TELEFONO.matches) { if (c.parentNode !== $('barra-telefono')) $('barra-telefono').appendChild(c); }
    else if (c.parentNode !== $('vista-esplora')) $('vista-esplora').insertBefore(c, $('vista-esplora').firstChild);
  }
  sistemaRicerca();
  if (TELEFONO.addEventListener) TELEFONO.addEventListener('change', sistemaRicerca);
  else if (TELEFONO.addListener) TELEFONO.addListener(sistemaRicerca);
  $('chiudi-pannello').onclick = function () { $('pannello').classList.add('chiuso'); spazioPannello(); };
  function rete() { $('rete').hidden = navigator.onLine !== false; }
  window.addEventListener('online', rete); window.addEventListener('offline', rete); rete();

  preparaMappa();
  fetch('dati/luoghi.json', { cache: 'no-cache' }).then(function (r) {   /* sempre chiesto al sito (risposta breve se non è cambiato) */ if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
    META = d; MARI = d.mari || [];
    LUOGHI = d.luoghi.map(L.daIndice);
    LUOGHI.forEach(function (l, i) { PER_ID[l.id] = l; POS[l.id] = i; });
    preparaFiltri(); ridisegnaTutto();
    /* nomi dei luoghi nelle altre lingue (punto 10, strumenti/nomi_lingue.py): la ricerca e l'elenco li trovano; senza il file
       si cerca come prima, solo nel nome principale */
    fetch('dati/nomi.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (n) {
      var nomi = (n && n.nomi) || {};
      Object.keys(nomi).forEach(function (id) { var l = PER_ID[id], v = nomi[id]; if (l && v && typeof v === 'object') { l.nl = v; l.an = Object.keys(v).map(function (k) { return String(v[k]); }); } });
      disegnaElenco(); if ($('cerca').value) applica();
    }).catch(function () {});
    $('caricamento').hidden = true;
    var m = location.hash.match(/^#luogo=(.+)$/);
    if (m) { var id = decodeURIComponent(m[1]); if (PER_ID[id]) setTimeout(function () { apri(id, true); }, 400); }
    if (giochi && /sfida=/.test(location.hash)) preparaGiochi().then(function () { giochi.sfidaPronta(); });   // link «Sfida un amico»
    /* «Percorsi guidati» (percorsi.js, pezzo comune; punto 50): dati/percorsi.json, controllato da strumenti/percorsi.py (fonte per tappa, mai i luoghi fragili) */
    if (typeof Percorsi !== 'undefined') {
      percorsi = Percorsi.collega({ bottone: $('apri-percorsi'), tr: tr, lingua: function () { return lingua; }, nome: function (id) { var l = PER_ID[id]; return l ? nomeLista(l) || tr('Senza nome') : ''; },
        esiste: function (id) { return !!PER_ID[id]; }, apri: function (id) { apri(id, true); },
        vola: function (id) { var l = PER_ID[id]; if (l && mappa) mappa.flyTo({ center: [l.lon, l.lat], zoom: 12, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1600, essential: true }); },
        percorsi: fetch('dati/percorsi.json').then(function (r) { return r.json(); }).then(function (d) { return d.percorsi; }) });
      if (percorsi) percorsi.controllaLink();
    }
  }).catch(function () {
    $('caricamento').innerHTML = '<span>' + esc(tr('Non riesco a caricare i dati dell\'atlante. Controlla la rete e ricarica la pagina.')) + '</span>';
  });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('service worker:', e.message); }); });
  }
  window.OceanAtlas = { stato: function () { return stato; }, apri: apri, luoghi: function () { return LUOGHI; }, mappa: function () { return mappa; } };
})();
