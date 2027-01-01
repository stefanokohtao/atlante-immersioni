/* voce.js — «Ascolta la scheda»: pezzo comune a tutti gli atlanti (Metodo Atlanti; nato nella Fauna il 27/12/2026 e, senza saperlo, anche nell'Archeologico: dal 28/12/2026 è uno solo, con il meglio dei due).
   La voce del dispositivo legge i testi della scheda (Web Speech): niente si scarica e niente esce dal dispositivo.
   Per questo si usano solo le voci che stanno davvero nel dispositivo (localService): Chrome ne elenca anche di Google,
   che manderebbero il testo a un server.
   Come si usa:
     var voce = Voce.collega({ radice: elemento della scheda, selettore: 'che cosa leggere, in ordine',
                               tr: tr, locale: function () { return 'it-IT'; },
                               salta: function (el) { return false; },    // facoltativo
                               corto: true });                             // facoltativo: «Ascolta» invece di «Ascolta la scheda» (tappe dei percorsi)
     // oppure, al posto del selettore, testi: function () { return ['…', '…']; }
     html += voce.bottone();        // dentro la scheda: non compare se il dispositivo non sa parlare
     voce.ferma();                  // quando la scheda cambia o si chiude, o cambia la lingua
   Se manca una voce nella lingua scelta lo dice, invece di leggere con la voce di un'altra lingua. */
var Voce = (function () {
  'use strict';
  var TESTI = ['Ascolta', 'Ferma', 'Ascolta la scheda', 'Ferma la lettura', 'Su questo dispositivo manca una voce in questa lingua.',
    'Il testo in questa lingua non è ancora pronto: riprova fra poco.', 'La voce si è fermata.'];

  /* una frase finisce a . ! ? … ; : seguiti da uno spazio o dalla fine: «1.808», «d.C.» e «3:15» restano interi */
  function frasi(t) {
    var fuori = [], da = 0;
    for (var k = 0; k < t.length; k++) {
      if ('.!?…;:'.indexOf(t.charAt(k)) < 0) continue;
      var j = k + 1; while (j < t.length && '.!?…"\'»”’)]'.indexOf(t.charAt(j)) >= 0) j++;
      if (j >= t.length || t.charAt(j) === ' ') { fuori.push(t.slice(da, j)); da = j; }
      k = j - 1;
    }
    if (da < t.length) fuori.push(t.slice(da));
    return fuori;
  }
  /* Taglia i testi in pezzi corti, alla fine di una frase: una lettura lunga in un pezzo solo in certi browser si ferma a metà. */
  function pezzi(testi, massimo) {
    massimo = massimo || 220;
    var fuori = [];
    (testi || []).forEach(function (t) {
      t = String(t || '').replace(/\s+/g, ' ').trim();
      if (!t) return;
      if (!/[.!?…:;]["'»”’)\]]*$/.test(t)) t += '.';
      var ora = '';
      function via() { if (ora.trim()) fuori.push(ora.trim()); ora = ''; }
      frasi(t).forEach(function (f) {
        while (f.trim().length > massimo) {                /* una frase lunghissima si taglia a una virgola, o a uno spazio */
          f = f.trim(); via();
          var taglio = f.lastIndexOf(', ', massimo - 1) + 1;
          if (taglio < massimo / 3) taglio = f.lastIndexOf(' ', massimo);
          if (taglio < massimo / 3) taglio = massimo;
          fuori.push(f.slice(0, taglio).trim()); f = f.slice(taglio);
        }
        if (ora && (ora + f).trim().length > massimo) via();
        ora += f;
      });
      via();
    });
    return fuori;
  }
  /* C'è una voce per questa lingua? null = non si sa ancora (l'elenco delle voci arriva in ritardo). */
  function haVoce(voci, locale) {
    if (!voci || !voci.length) return null;
    var l = String(locale || '').slice(0, 2).toLowerCase();
    return voci.some(function (v) { return String(v.lang || '').replace('_', '-').slice(0, 2).toLowerCase() === l; });
  }
  /* solo le voci del dispositivo; se l'elenco non è ancora arrivato resta vuoto */
  function diCasa(voci) { return [].slice.call(voci || []).filter(function (v) { return v.localService !== false; }); }
  function puo() { return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined'; }
  function sicuro(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  var inCorso = null;   /* la lettura accesa adesso: se ne parte un'altra (scheda e percorso), quella di prima si ferma davvero */
  function collega(o) {
    var parla = false, giro = 0;
    function scritta(accesa) { return o.tr(o.corto ? (accesa ? 'Ferma' : 'Ascolta') : accesa ? 'Ferma la lettura' : 'Ascolta la scheda'); }
    function tasto() { return o.radice ? o.radice.querySelector('.voce-ascolta') : null; }
    function nota(testo) { var n = o.radice && o.radice.querySelector('.voce-nota'); if (n) { n.textContent = testo || ''; n.hidden = !testo; } }
    function disegna() {
      var b = tasto(); if (!b) return;
      b.setAttribute('aria-pressed', String(parla));
      b.textContent = (parla ? '⏹ ' : '🔊 ') + scritta(parla);
    }
    function ferma() {
      giro++; parla = false;
      if (puo()) try { window.speechSynthesis.cancel(); } catch (e) {}
      disegna();
    }
    function leggi() {
      var locale = o.locale ? o.locale() : 'it-IT', voci = [];
      try { voci = window.speechSynthesis.getVoices() || []; } catch (e) {}
      var tutte = voci.length; voci = diCasa(voci);
      if ((tutte && !voci.length) || haVoce(voci, locale) === false) { nota(o.tr('Su questo dispositivo manca una voce in questa lingua.')); return; }
      nota('');
      var elementi = o.testi ? [] : [].slice.call(o.radice.querySelectorAll(o.selettore));
      /* o.salta(elemento) = vero se quel testo non è ancora nella lingua scelta (traduzione in arrivo): meglio aspettare che leggerlo con la voce sbagliata */
      if (o.salta && elementi.some(o.salta)) { nota(o.tr('Il testo in questa lingua non è ancora pronto: riprova fra poco.')); return; }
      var lista = pezzi(o.testi ? o.testi() : elementi.map(function (e) { return e.textContent; })); if (!lista.length) return;
      var scelta = voci.filter(function (v) { return String(v.lang || '').replace('_', '-').toLowerCase() === String(locale).toLowerCase(); })[0] ||
        voci.filter(function (v) { return haVoce([v], locale); })[0];
      if (inCorso) inCorso();
      ferma(); inCorso = ferma;
      var mio = giro, i = 0; parla = true; disegna();
      function guasto() { if (mio === giro) { ferma(); nota(o.tr('La voce si è fermata.')); } }
      /* una frase per volta: se si ferma, quelle dopo non sono già in coda */
      function avanti() {
        if (mio !== giro) return;
        if (i >= lista.length) { parla = false; disegna(); return; }
        var u = new window.SpeechSynthesisUtterance(lista[i++]);
        u.lang = locale; u.rate = 0.95; if (scelta) u.voice = scelta;
        u.onend = avanti;
        u.onerror = function (e) { if (!/interrupted|canceled/.test(e && e.error || '')) guasto(); else if (mio === giro) { parla = false; giro++; disegna(); } };
        try { window.speechSynthesis.speak(u); } catch (e) { guasto(); }
      }
      try { if (window.speechSynthesis.paused) window.speechSynthesis.resume(); } catch (e) {}
      avanti();
    }
    if (o.radice) o.radice.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.voce-ascolta') : null;
      if (!b) return;
      if (parla) ferma(); else leggi();
    });
    if (typeof window !== 'undefined') window.addEventListener('pagehide', ferma);
    if (puo()) try { window.speechSynthesis.getVoices(); } catch (e) {}   /* Chrome prepara l'elenco delle voci alla prima domanda: al tocco è già pronto */
    return {
      bottone: function () {
        if (!puo()) return '';
        return '<p class="voce-riga"><button type="button" class="voce-ascolta bottone-piccolo" aria-pressed="false">🔊 ' + sicuro(scritta(false)) +
          '</button> <span class="voce-nota nota" role="status" hidden></span></p>';
      },
      ferma: ferma, disegna: disegna, parla: function () { return parla; }
    };
  }
  return { collega: collega, pezzi: pezzi, haVoce: haVoce, diCasa: diCasa, puo: puo, TESTI: TESTI };
})();
if (typeof module !== 'undefined') module.exports = Voce;
