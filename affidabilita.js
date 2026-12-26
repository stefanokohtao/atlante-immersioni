/* «Affidabilità visibile»: pezzo comune a tutti gli atlanti (Metodo Atlanti, quarta fase, 24/12/2026; dotazione punto 42).
   Sotto il titolo della scheda una riga breve: quanto è completa la scheda, da quante fonti viene, quando è stata controllata.
   L'atlante dice quali campi contano e quanto (campi: [['testo', 2], ['foto', 1], …]); un campo conta se c'è davvero
   (non vuoto, non solo spazi, non un dizionario vuoto). Le fonti sono un numero o un elenco; la data è AAAA-MM-GG.
   Tre livelli di colore (alta ≥ 80 %, media ≥ 50 %, bassa) con parole, non solo colore (daltonici).
   Come si usa: Affidabilita.blocco(voce, { campi, fonti: n | [..], controllata: 'AAAA-MM-GG', manoDiPersona: bool }, tr, lingua)
   Le funzioni pure si provano con prove/prova_affidabilita.mjs. */
var Affidabilita = (function () {
  'use strict';
  function sicuro(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function presente(v) {
    if (v == null || v === false) return false;
    if (typeof v === 'string') return v.trim() !== '';
    if (typeof v === 'number') return isFinite(v);
    if (Array.isArray(v)) return v.some(presente);
    if (typeof v === 'object') return Object.keys(v).some(function (k) { return presente(v[k]); });
    return true;
  }
  /* percentuale intera 0-100; i pesi non validi valgono 1; nessun campo → null */
  function completezza(voce, campi) {
    if (!voce || !Array.isArray(campi) || !campi.length) return null;
    var tot = 0, ci = 0;
    campi.forEach(function (c) {
      var nome = Array.isArray(c) ? c[0] : c, peso = Array.isArray(c) && isFinite(c[1]) && c[1] > 0 ? Number(c[1]) : 1;
      tot += peso; if (presente(voce[nome])) ci += peso;
    });
    return tot ? Math.round(ci / tot * 100) : null;
  }
  function livello(p) { return p == null ? null : p >= 80 ? 'alta' : p >= 50 ? 'media' : 'bassa'; }
  function quanteFonti(f) {
    if (Array.isArray(f)) return f.filter(presente).length;
    var n = Number(f); return isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  /* «12 dic 2026» nella lingua scelta; data non valida o nel futuro → '' */
  function data(s, lingua, oggi) {
    var m = String(s == null ? '' : s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (isNaN(d) || d.getUTCMonth() !== +m[2] - 1 || d > (oggi || new Date())) return '';
    try { return d.toLocaleDateString(lingua || 'it', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return m[3] + '/' + m[2] + '/' + m[1]; }
  }
  function blocco(voce, o, tr, lingua) {
    tr = tr || function (s) { return s; }; o = o || {};
    var p = completezza(voce, o.campi), n = quanteFonti(o.fonti), d = data(o.controllata, lingua), pezzi = [];
    if (p != null) pezzi.push(tr('Scheda completa al {p}%').replace('{p}', p));
    if (n) pezzi.push((n === 1 ? tr('1 fonte') : tr('{n} fonti')).replace('{n}', n));
    if (d) pezzi.push(tr('controllata il {d}').replace('{d}', d));
    if (o.manoDiPersona) pezzi.push(tr('riletta a mano'));
    if (!pezzi.length) return '';
    var liv = livello(p);
    return '<p class="affidabilita' + (liv ? ' affidabilita-' + liv : '') + '" title="' + sicuro(tr('Quanto è completa la scheda, da quante fonti viene e quando è stata controllata')) + '">' +
      (liv ? '<span class="affidabilita-segno" aria-hidden="true"></span><span class="nascosto">' + sicuro(tr('Affidabilità ' + liv)) + (/^fr/.test(lingua || '') ? '\u00a0' : '') + ': </span>' : '') +
      sicuro(pezzi.join(' · ')) + '</p>';
  }
  var TESTI = ['Scheda completa al {p}%', '1 fonte', '{n} fonti', 'controllata il {d}', 'riletta a mano',
    'Quanto è completa la scheda, da quante fonti viene e quando è stata controllata', 'Affidabilità alta', 'Affidabilità media', 'Affidabilità bassa'];
  var Affidabilita = { presente: presente, completezza: completezza, livello: livello, quanteFonti: quanteFonti, data: data, blocco: blocco, TESTI: TESTI };
  if (typeof module !== 'undefined' && module.exports) module.exports = Affidabilita;
  return Affidabilita;
})();
