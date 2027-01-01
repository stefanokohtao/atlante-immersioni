/* Ricerca con bandierina: pezzo comune a tutti gli atlanti (Metodo Atlanti, seconda fase, 23/12/2026).
   Riunisce il meglio dei 5 atlanti:
   - tendina mentre scrivi, con bandierina e nome del paese nella lingua scelta (Archeologico);
   - bandierina disegnata dal codice ISO del paese, senza file da caricare; dove lo schermo non ha le bandiere a colori
     (Windows) compare la sigla in un riquadrino (Fauna);
   - lettere cercate evidenziate (Fauna); lettere speciali, apostrofi e trattini non contano (Personaggi);
   - città e paesi del mondo cercati da soli mentre scrivi, con le regole d'uso di OpenStreetMap: una richiesta
     ogni 1,2 secondi al massimo e risposte ricordate (Immersioni);
   - più parole in qualunque ordine, anche paese o tipo («cnosso grecia»), come il filtro dell'elenco;
   - frecce, Home, Fine, Invio, Esc; il fuoco resta nella casella, così sul telefono la tastiera non si chiude.
   Come si usa: vedi Ricerca.collega più sotto e app.js del modello. Le funzioni pure si provano con prove/prova_ricerca.mjs. */
var Ricerca = (function () {
  'use strict';

  /* ---------- testo ---------- */
  var LETTERE = { 'æ': 'ae', 'œ': 'oe', 'ø': 'o', 'ß': 'ss', 'ł': 'l', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'ħ': 'h', 'ı': 'i', 'ŀ': 'l', 'ĸ': 'k', 'ŧ': 't' };
  /* «L'Ħaġar Qim» → «l hagar qim»: niente accenti, maiuscole, lettere speciali, apostrofi, trattini e punteggiatura */
  function semplifica(s) {
    return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[æœøßłđðþħıŀĸŧ]/g, function (c) { return LETTERE[c]; })
      .replace(/·l/g, 'l')
      .replace(/[\s'’‘`´"“”«»\-‐–—_.,;:!?¿¡()\[\]{}\/\\|+*&#%]+/g, ' ').trim();
  }
  function sicuro(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  /* Nomi già semplificati, ricordati per voce: con migliaia di voci semplificare a ogni lettera è lento (Personaggi, 15.539 voci).
     Se i nomi di una voce cambiano (per esempio arrivano quelli delle altre lingue), si rifà il conto da solo. */
  var MEMORIA = typeof WeakMap !== 'undefined' ? [new WeakMap(), new WeakMap()] : null;
  function semplici(lista, v, quale) {
    lista = lista || [];
    var m = MEMORIA && v && typeof v === 'object' ? MEMORIA[quale].get(v) : null;
    if (m && m.grezzo.length === lista.length) {
      for (var i = 0; i < lista.length && m.grezzo[i] === lista[i]; i++);
      if (i === lista.length) return m;
    }
    var semp = [];
    lista.forEach(function (x) { x = semplifica(x); if (x && semp.indexOf(x) === -1) semp.push(x); });
    m = { grezzo: lista.slice(), semp: semp, unito: semp.join(' ') };
    if (MEMORIA && v && typeof v === 'object') MEMORIA[quale].set(v, m);
    return m;
  }

  /* ---------- suggerimenti ----------
     voci: l'elenco dell'atlante. come: { nomi: v => [nomi in tutte le lingue], altro: v => [paese, tipo, …], fama: v => numero }.
     Voto: 0 nome uguale, 1 nome che comincia così, 2 una parola del nome comincia così, 3 il nome lo contiene,
     4 tutte le parole si trovano fra nomi e «altro» (in qualunque ordine). A parità, prima i più famosi.
     Restituisce { voci: le prime «quanti», esatti: quante hanno proprio quel nome, tutte: quante in tutto }. */
  function suggerisci(voci, testo, come, quanti) {
    come = come || {};
    var q = semplifica(testo), parole = q.split(' ').filter(Boolean);
    if (q.length < 2) return { voci: [], esatti: 0, tutte: 0 };
    var trovate = [], esatti = 0;
    for (var i = 0; i < voci.length; i++) {
      var v = voci[i], sn = semplici(come.nomi ? come.nomi(v) : [v.nome], v, 0), nomi = sn.semp, voto = 9;
      for (var j = 0; j < nomi.length; j++) {
        var n = nomi[j], k = n.indexOf(q), x;
        if (k === -1) continue;
        x = n === q || n.replace(/ *\(.*\)$/, '') === q ? 0 : k === 0 ? 1 : n.charAt(k - 1) === ' ' ? 2 : 3;
        if (x < voto) voto = x;
      }
      if (voto === 9 && parole.length > 1) {
        var tutto = sn.unito + ' ' + semplici(come.altro ? come.altro(v) : [], v, 1).unito;
        if (parole.every(function (p) { return tutto.indexOf(p) !== -1; })) voto = 4;
      }
      if (voto === 9) continue;
      if (voto === 0) esatti++;
      trovate.push({ v: v, voto: voto, fama: come.fama ? +come.fama(v) || 0 : 0 });
    }
    trovate.sort(function (a, b) { return a.voto - b.voto || b.fama - a.fama; });
    return { voci: trovate.slice(0, quanti || 7).map(function (x) { return x.v; }), esatti: esatti, tutte: trovate.length };
  }

  /* Mette in <mark> le lettere cercate (il testo resta sicuro per la pagina). */
  function evidenzia(testo, cercato) {
    testo = String(testo == null ? '' : testo);
    var q = semplifica(cercato);
    if (q.length < 2) return sicuro(testo);
    /* la posizione si cerca nel testo semplificato lettera per lettera, così vale anche per «Ħaġar» */
    var piano = '', dove = [];
    for (var i = 0; i < testo.length; i++) {
      var s = semplifica(testo.charAt(i)) || ' ';
      for (var k = 0; k < s.length; k++) { piano += s.charAt(k); dove.push(i); }
    }
    var p = piano.indexOf(q);
    if (p === -1) return sicuro(testo);
    var a = dove[p], b = dove[p + q.length - 1] + 1;
    return sicuro(testo.slice(0, a)) + '<mark>' + sicuro(testo.slice(a, b)) + '</mark>' + sicuro(testo.slice(b));
  }

  /* ---------- bandierine ---------- */
  function sigla(codice) { var c = String(codice || '').trim().toLowerCase(); return /^[a-z]{2}$/.test(c) ? c : ''; }
  /* «it» → 🇮🇹 (due lettere speciali che lo schermo disegna come bandiera) */
  function emoji(codice) {
    var c = sigla(codice); if (!c) return '';
    return String.fromCodePoint(0x1F1E6 + c.charCodeAt(0) - 97, 0x1F1E6 + c.charCodeAt(1) - 97);
  }
  var aColori = null;
  /* Lo schermo disegna le bandiere a colori? (Windows no: lì mostro la sigla.) Si controlla una volta sola. */
  function bandiereAColori() {
    if (aColori !== null) return aColori;
    aColori = true;
    try {
      var c = document.createElement('canvas'); c.width = c.height = 16;
      var x = c.getContext('2d'); x.textBaseline = 'top'; x.font = '14px sans-serif'; x.fillText(emoji('it'), 0, 0);
      var d = x.getImageData(0, 0, 16, 16).data, colorati = 0;
      for (var i = 0; i < d.length; i += 4) if (d[i + 3] && (Math.abs(d[i] - d[i + 1]) > 40 || Math.abs(d[i + 1] - d[i + 2]) > 40)) colorati++;
      aColori = colorati > 4;
    } catch (e) {}
    return aColori;
  }
  function bandierina(codice, paese) {
    var c = sigla(codice), t = paese ? ' title="' + sicuro(paese) + '"' : '';
    if (!c) return '<span class="bandiera vuota" aria-hidden="true"></span>';
    if (typeof document !== 'undefined' && !bandiereAColori()) return '<span class="bandiera sigla" aria-hidden="true"' + t + '>' + c.toUpperCase() + '</span>';
    return '<span class="bandiera" aria-hidden="true"' + t + '>' + emoji(c) + '</span>';
  }
  /* Nome del paese nella lingua scelta, dal codice ISO («it», «en» → «Italy»). */
  var nomiPaesi = {};
  function nomePaese(codice, lingua) {
    var c = sigla(codice); if (!c) return '';
    try {
      if (!nomiPaesi[lingua]) nomiPaesi[lingua] = new Intl.DisplayNames([lingua], { type: 'region' });
      return nomiPaesi[lingua].of(c.toUpperCase()) || c.toUpperCase();
    } catch (e) { return c.toUpperCase(); }
  }

  /* ---------- città e paesi del mondo (OpenStreetMap, Nominatim) ----------
     Regole d'uso: https://operations.osmfoundation.org/policies/nominatim/ (rilette il 31/12/2026)
       - VIETATO cercare da soli mentre la persona scrive («auto-complete search»: chi lo fa viene bloccato): si chiede solo con Invio o toccando la riga;
       - al massimo una richiesta al secondo per sito (qui 1,2 a persona), niente richieste uguali ripetute; OpenStreetMap citato; niente dati personali. */
  var ricordate = {}, ultima = 0, PAUSA = 1200, ATTESA = 12000;
  function cercaNelMondo(testo, lingua, prendi) {
    var q = String(testo || '').trim(), chiave = lingua + '|' + semplifica(q);
    if (semplifica(q).length < 3) return Promise.resolve([]);
    if (ricordate[chiave]) return Promise.resolve(ricordate[chiave]);
    prendi = prendi || (typeof fetch !== 'undefined' ? fetch.bind(null) : null);
    var aspetta = Math.max(0, ultima + PAUSA - Date.now());
    ultima = Date.now() + aspetta;
    return new Promise(function (ok) { setTimeout(ok, aspetta); }).then(function () {
      var ferma = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var orologio = setTimeout(function () { if (ferma) ferma.abort(); }, ATTESA);
      return prendi('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&addressdetails=1&accept-language=' +
        encodeURIComponent(lingua) + '&q=' + encodeURIComponent(q), ferma ? { signal: ferma.signal } : {})
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .finally(function () { clearTimeout(orologio); });
    }).then(function (lista) {
      var visti = {}, fuori = [];
      (Array.isArray(lista) ? lista : []).forEach(function (r) {
        var ind = r.address || {}, nome = r.name || String(r.display_name || '').split(',')[0].trim();
        if (!isFinite(+r.lat) || !isFinite(+r.lon) || !nome || visti[r.display_name]) return;
        visti[r.display_name] = 1;
        var b = r.boundingbox || [], limiti = b.length === 4 ? [[+b[2], +b[0]], [+b[3], +b[1]]] : null;
        if (limiti && limiti[1][0] - limiti[0][0] > 180) limiti = null;   // paesi a cavallo del cambio di data
        var dove = [ind.state || ind.region || ind.county || '', ind.country || ''].filter(function (x, i, v) { return x && x !== nome && v.indexOf(x) === i; }).join(' · ');
        if (visti[nome + '|' + dove]) return;   // stesso nome nella stessa zona (la città e la sua provincia): uno basta
        visti[nome + '|' + dove] = 1;
        fuori.push({ nome: nome, lat: +r.lat, lon: +r.lon, limiti: limiti, sigla: sigla(ind.country_code),
          dove: dove });
      });
      ricordate[chiave] = fuori;
      return fuori;
    });
  }

  /* ---------- la casella con la tendina ----------
     o = {
       casella: <input>,                        la casella di ricerca
       tr: testo => traduzione,                 i testi sono in lingue.js
       lingua: () => 'it',
       voci: () => [...],                       l'elenco dell'atlante
       nomi: v => [...], altro: v => [...], fama: v => numero,   come per suggerisci
       nome: v => 'nome da mostrare',  altroNome: v => 'traduzione o nome originale' (facoltativo),
       sigla: v => 'it',                        codice ISO del paese della voce ('' se nessuno)
       sotto: v => 'riga piccola' (facoltativo; se manca: nome del paese),
       scegli: (v, testo) => …,                 apre la scheda e vola sul posto
       vola: luogo => …,                        luogo del mondo {nome, lat, lon, limiti}: la mappa ci va
       nelMondo: true,                          cerca anche città e paesi del mondo (OpenStreetMap)
       quanti: 7
     } */
  function collega(o) {
    var casella = o.casella, quanti = o.quanti || 7, tr = o.tr || function (s) { return s; };
    var id = (casella.id || 'cerca') + '-tendina', tendina = document.createElement('ul'), stato = document.createElement('p');
    tendina.id = id; tendina.className = 'tendina'; tendina.setAttribute('role', 'listbox'); tendina.hidden = true;
    stato.className = 'nascosto'; stato.setAttribute('role', 'status'); stato.setAttribute('aria-live', 'polite');
    casella.setAttribute('role', 'combobox'); casella.setAttribute('aria-controls', id); casella.setAttribute('aria-expanded', 'false');
    casella.setAttribute('aria-autocomplete', 'list'); casella.setAttribute('autocomplete', 'off'); casella.setAttribute('enterkeyhint', 'search');
    casella.insertAdjacentElement('afterend', tendina); tendina.insertAdjacentElement('afterend', stato);
    var opzioni = [], attiva = -1, attesa = null, giro = 0, mondo = [], mondoDi = '';

    function chiudi() { tendina.hidden = true; casella.setAttribute('aria-expanded', 'false'); casella.removeAttribute('aria-activedescendant'); attiva = -1; }
    function evidenziaOpzione(i) {
      attiva = i;
      opzioni.forEach(function (x, k) { x.el.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
      if (i >= 0 && opzioni[i]) { casella.setAttribute('aria-activedescendant', opzioni[i].el.id); opzioni[i].el.scrollIntoView({ block: 'nearest' }); }
      else casella.removeAttribute('aria-activedescendant');
    }
    function riga(html, quando, classe) {
      var li = document.createElement('li');
      li.id = id + '-' + opzioni.length; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
      if (classe) li.className = classe;
      li.innerHTML = html;
      /* mousedown e non click: così la casella non perde il fuoco prima della scelta */
      li.addEventListener('mousedown', function (e) { e.preventDefault(); quando(); });
      tendina.appendChild(li); opzioni.push({ el: li, fai: quando });
    }
    function capo(testo) { var li = document.createElement('li'); li.className = 'capo'; li.setAttribute('role', 'presentation'); li.textContent = testo; tendina.appendChild(li); }

    function disegna() {
      var q = casella.value, lingua = o.lingua ? o.lingua() : 'it';
      tendina.innerHTML = ''; opzioni = []; attiva = -1;
      if (semplifica(q).length < 2) { chiudi(); stato.textContent = ''; return null; }
      var r = suggerisci(o.voci(), q, o, quanti);
      r.voci.forEach(function (v) {
        var s = o.sigla ? sigla(o.sigla(v)) : '', paese = nomePaese(s, lingua), altro = o.altroNome ? o.altroNome(v) : '';
        var sotto = o.sotto ? o.sotto(v) : paese;
        riga(bandierina(s, paese) + '<span class="chi"><strong>' + evidenzia(o.nome(v), q) + '</strong>' +
          (altro ? ' <em>(' + evidenzia(altro, q) + ')</em>' : '') + (sotto ? '<small>' + sicuro(sotto) + '</small>' : '') + '</span>',
          function () { chiudi(); casella.value = o.nome(v); o.scegli(v, q); });
      });
      if (o.nelMondo && mondoDi === semplifica(q) && mondo.length) {
        capo(tr('Nel mondo'));
        mondo.forEach(function (m) {
          riga(bandierina(m.sigla, m.dove) + '<span class="chi"><strong>' + evidenzia(m.nome, q) + '</strong>' + (m.dove ? '<small>' + sicuro(m.dove) + '</small>' : '') + '</span>',
            function () { chiudi(); casella.value = m.nome; o.vola(m); }, 'mondo');
        });
      } else if (o.nelMondo && semplifica(q).length >= 3) {
        riga('<span class="bandiera vuota" aria-hidden="true">⌕</span><span class="chi">' + sicuro(tr('Cerca «{nome}» fra città e paesi del mondo').replace('{nome}', q.trim())) + '</span>',
          cercaMondo, 'altrove');
      }
      tendina.hidden = !opzioni.length;
      casella.setAttribute('aria-expanded', opzioni.length ? 'true' : 'false');
      stato.textContent = r.tutte ? r.tutte + ' ' + tr('risultati') : tr('Nessun risultato');
      return r;
    }
    /* solo su richiesta della persona (Invio, o la riga «Cerca «…» fra città e paesi del mondo»): mai da un timer né mentre scrive */
    function cercaMondo() {
      var q = casella.value, io = ++giro;
      if (semplifica(q).length < 3 || !o.nelMondo) return;
      stato.textContent = tr('Cerco il luogo…');
      cercaNelMondo(q, o.lingua ? o.lingua() : 'it').then(function (lista) {
        if (io !== giro) return;               // nel frattempo hai scritto altro
        mondo = lista; mondoDi = semplifica(q);
        if (lista.length === 1 && !suggerisci(o.voci(), q, o, 1).tutte) { chiudi(); casella.value = lista[0].nome; o.vola(lista[0]); return; }
        disegna();
        if (!lista.length) stato.textContent = tr('Non trovo questo luogo. Prova a scriverlo in un altro modo.');
        if (lista.length) { var p = opzioni.findIndex(function (x) { return x.el.classList.contains('mondo'); }); evidenziaOpzione(p); }
      }).catch(function () { if (io === giro) stato.textContent = tr('Il servizio che cerca i luoghi non risponde. Riprova fra poco.'); });
    }

    casella.addEventListener('input', function () {
      giro++;
      clearTimeout(attesa);
      attesa = setTimeout(disegna, 150);
    });
    casella.addEventListener('focus', function () { if (semplifica(casella.value).length >= 2) disegna(); });
    casella.addEventListener('blur', function () { setTimeout(chiudi, 120); });
    casella.addEventListener('keydown', function (e) {
      var n = opzioni.length;
      /* Esc ferma anche le ricerche in attesa e quelle in volo: altrimenti la tendina si riaprirebbe da sola (Fauna) */
      if (e.key === 'Escape') { clearTimeout(attesa); giro++; if (!tendina.hidden) { e.preventDefault(); e.stopPropagation(); chiudi(); } return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (tendina.hidden) disegna();
        if (!opzioni.length) return;
        e.preventDefault();
        n = opzioni.length;
        evidenziaOpzione(e.key === 'ArrowDown' ? (attiva + 1) % n : attiva <= 0 ? n - 1 : attiva - 1);
        return;
      }
      if ((e.key === 'Home' || e.key === 'End') && !tendina.hidden && attiva >= 0) { e.preventDefault(); evidenziaOpzione(e.key === 'Home' ? 0 : n - 1); return; }
      if (e.key === 'Tab') { chiudi(); return; }
      if (e.key !== 'Enter') return;
      e.preventDefault();
      clearTimeout(attesa);
      if (attiva >= 0 && opzioni[attiva]) { opzioni[attiva].fai(); return; }
      var q = casella.value;
      if (semplifica(q).length < 2) return;
      var r = suggerisci(o.voci(), q, o, quanti);
      if (r.voci.length === 1 || r.esatti === 1) { chiudi(); casella.value = o.nome(r.voci[0]); o.scegli(r.voci[0], q); return; }
      if (!r.voci.length) { cercaMondo(); return; }
      disegna(); evidenziaOpzione(0);                 // più voci: scegli quella giusta, il fuoco resta qui
    });
    return { chiudi: chiudi, disegna: disegna };
  }

  return { semplifica: semplifica, sicuro: sicuro, suggerisci: suggerisci, evidenzia: evidenzia, sigla: sigla, emoji: emoji,
    bandierina: bandierina, nomePaese: nomePaese, cercaNelMondo: cercaNelMondo, collega: collega,
    _azzera: function () { ricordate = {}; ultima = 0; } };
})();
if (typeof module !== 'undefined') module.exports = Ricerca;
