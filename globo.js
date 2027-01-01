/* Il mappamondo resta dritto: pezzo comune a tutti gli atlanti (Metodo Atlanti, 26/12/2026; segnalato da Stefano sulla Fauna).
   Il guasto: due dita premute sul pad del Mac (o tasto destro, Ctrl, Maiuscole+frecce, due dita sul telefono) inclinavano e giravano
   il globo visto da lontano; restava storto, coi punti schiacciati sul bordo, e la bussola era nascosta dietro la scheda.
   La regola vale per ogni movimento e ogni dispositivo, perché sta nella mappa e non nei singoli gesti:
     da lontano (zoom fino a 5) nord in alto e niente inclinazione; avvicinandosi si può girare e inclinare sempre di più; allontanandosi si raddrizza da solo.
   Quando la mappa è girata o inclinata compare «Raddrizza la mappa», messo da solo dove la mappa è libera (mai dietro la scheda).
   Su Safari per Mac il pizzico sul pad ingrandisce la mappa e non tutta la pagina.
   Come si usa, subito dopo new maplibregl.Map:  globo = Globo.collega({ mappa: mappa, tr: tr })  → { disegna }   disegna(): dopo un cambio di lingua */
var Globo = (function () {
  'use strict';
  var DRITTO = 5, GIRO = 7, PIENO = 9;   // zoom: fin qui dritto; da qui si gira del tutto; da qui ci si inclina del tutto
  function parte(z, da, a) { return Math.max(0, Math.min(1, (z - da) / (a - da))); }
  function inclinazioneMassima(z, max) { return max * parte(z, DRITTO, PIENO); }
  function giroMassimo(z) { return 180 * parte(z, DRITTO, GIRO); }
  function latitudineMassima(z) { return 72 + 13.05 * parte(z, 3, DRITTO); }   // da lontano il polo si vede, ma non ci si gira intorno
  function giro180(b) { b = ((b + 180) % 360 + 360) % 360 - 180; return b === -180 ? 180 : b; }
  /* sul globo il numero dello zoom cala andando verso i poli a parità di distanza: si conta sempre come se si fosse all'equatore */
  function lontananza(t, globo) { return globo && t.center ? t.zoom - Math.log(Math.cos(t.center.lat * Math.PI / 180)) / Math.LN2 : t.zoom; }
  function regola(t, max, globo) {
    var r = {}, z = lontananza(t, globo), p = inclinazioneMassima(z, max), g = giroMassimo(z), b = giro180(t.bearing), l = latitudineMassima(z), c = t.center;
    if (t.pitch > p) r.pitch = p;
    if (Math.abs(b) > g) r.bearing = b < 0 ? -g : g;
    if (globo && c && Math.abs(c.lat) > l) { r.center = new c.constructor(c.lng, c.lat < 0 ? -l : l); r.zoom = z + Math.log(Math.cos(l * Math.PI / 180)) / Math.LN2; }
    return r;
  }
  function storta(pitch, bearing) { return pitch > 3 || Math.abs(giro180(bearing)) > 3; }
  /* il posto del bottone: la riga più bassa con abbastanza mappa libera, al centro dello spazio libero. libero(x, y) dice se lì si vede la mappa */
  function posto(libero, L, A, l, a) {
    for (var y = A - a - 16; y > 8; y -= 12) {
      var da = null, meglio = null;
      for (var x = 8; x <= L; x += 8) {
        var ok = x < L - 8 && libero(x, y) && libero(x, y + a / 2) && libero(x, y + a);
        if (ok && da === null) da = x;
        if (!ok && da !== null) { if (!meglio || x - da > meglio[1] - meglio[0]) meglio = [da, x]; da = null; }
      }
      if (meglio && meglio[1] - meglio[0] >= l + 16) return { x: Math.round((meglio[0] + meglio[1] - l) / 2), y: y };
    }
    return null;
  }
  function collega(o) {
    var m = o.mappa, tr = o.tr || function (s) { return s; }, doc = document, box = m.getContainer(), tela = m.getCanvas(), timer = null;
    m.transformCameraUpdate = function (t) { var q = m.getProjection && m.getProjection(); return regola(t, m.getMaxPitch(), !!q && q.type === 'globe'); };
    var b = doc.createElement('button'); b.type = 'button'; b.className = 'globo-raddrizza'; b.hidden = true;
    function disegna() { b.textContent = '🧭 ' + tr('Raddrizza la mappa'); }
    disegna(); box.appendChild(b);
    b.addEventListener('click', function () { m.easeTo({ pitch: 0, bearing: 0, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500 }); });
    function metti() {
      timer = null;
      if (!storta(m.getPitch(), m.getBearing())) { b.hidden = true; return; }
      var r = box.getBoundingClientRect(); b.hidden = false; b.style.visibility = 'hidden';
      var p = posto(function (x, y) { return doc.elementFromPoint(r.left + x, r.top + y) === tela; }, r.width, r.height, b.offsetWidth, b.offsetHeight);
      if (!p) { b.hidden = true; return; }
      b.style.left = p.x + 'px'; b.style.top = p.y + 'px'; b.style.visibility = '';
    }
    function fraPoco() { if (!timer) timer = setTimeout(metti, 150); }
    m.on('moveend', fraPoco); m.on('resize', fraPoco); m.on('pitchend', fraPoco); m.on('rotateend', fraPoco);
    /* una scheda che si apre o si chiude cambia lo spazio libero: si guarda di nuovo, ma solo mentre il bottone serve */
    setInterval(function () { if (!b.hidden && !m.isMoving() && !doc.hidden) metti(); }, 1000);
    /* Safari per Mac: il pizzico sul pad arriva come «gesture» e ingrandirebbe la pagina. Su iPhone e iPad ci pensa già la mappa */
    if ('ongesturestart' in window && !navigator.maxTouchPoints) {
      var z0 = 0;
      box.addEventListener('gesturestart', function (e) { e.preventDefault(); z0 = m.getZoom(); });
      box.addEventListener('gesturechange', function (e) {
        e.preventDefault(); var q = box.getBoundingClientRect();
        m.easeTo({ zoom: z0 + Math.log(e.scale) / Math.LN2, around: m.unproject([e.clientX - q.left, e.clientY - q.top]), duration: 0 });
      });
      box.addEventListener('gestureend', function (e) { e.preventDefault(); });
    }
    return { disegna: disegna };
  }
  var TESTI = ['Raddrizza la mappa'];
  return { collega: collega, regola: regola, posto: posto, storta: storta, inclinazioneMassima: inclinazioneMassima, giroMassimo: giroMassimo, latitudineMassima: latitudineMassima, TESTI: TESTI };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Globo;
