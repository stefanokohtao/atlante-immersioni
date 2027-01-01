/* Suoni dei giochi: pezzo comune del Metodo Atlanti (23/12/2026, richiesta di Stefano: «sempre uguali negli atlanti,
   con varianti in base al tipo di atlante, più moderni e piacevoli»).
   Le stesse frasi musicali in tutti gli atlanti (giusta, sbagliata, carta vinta, fine partita…); cambia solo il timbro:
     campane   carillon morbido         (Personaggi)
     legno     marimba calda            (Fauna)
     acqua     gocce e bolle            (Immersioni)
     cristallo bicchieri che risuonano  (Vino)
     lira      corda pizzicata antica   (Archeologico)
     pietra    litofono, pietre che suonano  (Terra Viva)
     kalimba   lamelle pizzicate col pollice (Giochi del Mondo)
   Tutto è sintetizzato al momento (nessun file da scaricare, funziona anche senza rete), su una scala pentatonica:
   le note stanno sempre bene insieme. Volume basso, un filo di riverbero, niente «buzzer» per gli errori.
   Il motore dei giochi (giochi.js) lo usa da solo se il file c'è: l'atlante sceglie solo il timbro con «suoni: 'legno'».
   Non modificare questo file nell'atlante: le migliorie vanno nel modello del Metodo e poi in tutti gli atlanti.

   var s = Suoni.crea({ tema: 'legno', prefisso: 'fauna' });
   s.suona('giusta'); s.suona('caccia', { caldo: true }); s.acceso(); s.imposta(false);   // spento: ricordato sul dispositivo */
var Suoni = (function () {
  'use strict';
  var TEMI = {
    campane: { base: 72, voce: 'campana' },
    legno: { base: 67, voce: 'marimba' },
    acqua: { base: 69, voce: 'goccia' },
    cristallo: { base: 76, voce: 'vetro' },
    lira: { base: 62, voce: 'corda' },
    pietra: { base: 64, voce: 'litofono' },
    kalimba: { base: 69, voce: 'lamella' }
  };
  /* le frasi: [grado della pentatonica maggiore, quando (s), quanto dura (s), forza 0..1]; grado 5 = l'ottava sopra */
  var FRASI = {
    giusta: [[2, 0, 0.45, 0.75], [4, 0.09, 0.8, 0.9]],
    sbagliata: [[1, 0, 0.32, 0.4], [-1, 0.15, 0.6, 0.36]],
    riprova: [[0, 0, 0.4, 0.48]],
    tocco: [[3, 0, 0.2, 0.45]],
    carta: [[0, 0, 0.5, 0.55], [2, 0.08, 0.5, 0.6], [4, 0.16, 0.6, 0.68], [7, 0.24, 1.2, 0.85]],
    fine: [[0, 0, 0.6, 0.55], [4, 0.12, 0.6, 0.65], [5, 0.24, 0.7, 0.7], [7, 0.36, 1.5, 0.85], [2, 0.36, 1.5, 0.45]],
    fuochino: [[4, 0, 0.22, 0.4], [5, 0.07, 0.3, 0.45]],
    acqua: [[-3, 0, 0.35, 0.35]]
  };
  var DOPO = { carta: 0.45 };   // la carta arriva subito dopo «giusta»: si aspetta che finisca
  var PENTA = [0, 2, 4, 7, 9];

  /* grado della pentatonica → semitoni dalla base (anche gradi negativi) */
  function nota(grado) { var o = Math.floor(grado / 5); return PENTA[grado - o * 5] + 12 * o; }
  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
  /* quale frase per un evento del motore (null = nessun suono) */
  function quale(tipo, dati) {
    if (tipo === 'caccia') return dati && dati.caldo ? 'fuochino' : 'acqua';
    return FRASI[tipo] ? tipo : null;
  }
  /* le note da suonare, già in Hz e in secondi: [frequenza, inizio, durata, forza] */
  function frase(tipo, dati, tema) {
    var q = quale(tipo, dati); if (!q) return [];
    var t = TEMI[tema] || TEMI.campane, dopo = DOPO[q] || 0;
    return FRASI[q].map(function (n) { return [hz(t.base + nota(n[0])), n[1] + dopo, n[2], n[3]]; });
  }

  /* ---------- le voci (Web Audio) ---------- */
  function inviluppo(ac, g, t, forza, attacco, durata) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(forza, t + attacco);
    g.gain.exponentialRampToValueAtTime(0.0001, t + durata);
  }
  function seno(ac, uscita, f, t, durata, forza, tipo) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = tipo || 'sine'; o.frequency.setValueAtTime(f, t);
    inviluppo(ac, g, t, forza, 0.006, durata);
    o.connect(g); g.connect(uscita); o.start(t); o.stop(t + durata + 0.05);
    return o;
  }
  var VOCI = {
    /* carillon: seno modulato (FM) a 3,5 volte, la modulazione si spegne presto: attacco brillante, coda pura */
    campana: function (ac, u, f, t, d, v) {
      var c = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
      c.frequency.setValueAtTime(f, t); m.frequency.setValueAtTime(f * 3.5, t);
      mg.gain.setValueAtTime(f * 1.2, t); mg.gain.exponentialRampToValueAtTime(1, t + d * 0.6);
      m.connect(mg); mg.connect(c.frequency); inviluppo(ac, g, t, v, 0.004, d * 1.6);
      c.connect(g); g.connect(u); c.start(t); m.start(t); c.stop(t + d * 1.6 + 0.05); m.stop(t + d * 1.6 + 0.05);
      seno(ac, u, f * 2, t, d * 0.7, v * 0.12);
    },
    /* marimba: seno caldo con il quarto armonico che si spegne subito (il «colpo» del legno) */
    marimba: function (ac, u, f, t, d, v) {
      seno(ac, u, f, t, d, v);
      seno(ac, u, f * 4, t, 0.07, v * 0.28);
      seno(ac, u, f * 10, t, 0.025, v * 0.08);
    },
    /* goccia: il tono sale in un lampo (come una goccia nell'acqua) e resta tondo e ovattato */
    goccia: function (ac, u, f, t, d, v) {
      var o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter();
      o.type = 'sine'; o.frequency.setValueAtTime(f * 0.62, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 3, t);
      inviluppo(ac, g, t, v, 0.012, d);
      o.connect(fl); fl.connect(g); g.connect(u); o.start(t); o.stop(t + d + 0.05);
      seno(ac, u, f * 2.01, t + 0.02, d * 0.35, v * 0.1);
    },
    /* vetro: parziali non armoniche del bicchiere (1 · 2,76 · 5,40), coda lunga e lucente */
    vetro: function (ac, u, f, t, d, v) {
      seno(ac, u, f, t, d * 1.8, v * 0.7);
      seno(ac, u, f * 2.756, t, d * 1.1, v * 0.22);
      seno(ac, u, f * 5.404, t, d * 0.6, v * 0.08);
    },
    /* corda: onda ricca filtrata, il filtro si chiude come una corda pizzicata che si spegne */
    corda: function (ac, u, f, t, d, v) {
      var o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t);
      fl.type = 'lowpass'; fl.Q.value = 0.7; fl.frequency.setValueAtTime(f * 7, t); fl.frequency.exponentialRampToValueAtTime(f * 1.3, t + d * 0.8);
      inviluppo(ac, g, t, v * 0.75, 0.003, d * 1.3);
      o.connect(fl); fl.connect(g); g.connect(u); o.start(t); o.stop(t + d * 1.3 + 0.05);
      seno(ac, u, f, t, d * 1.3, v * 0.45, 'triangle');
    },
    /* litofono: barra di pietra, colpo sordo un'ottava sotto e parziale alta che si spegne presto; coda corta e asciutta */
    litofono: function (ac, u, f, t, d, v) {
      seno(ac, u, f, t, d * 0.8, v * 0.95);
      seno(ac, u, f * 2.756, t, d * 0.22, v * 0.3);
      seno(ac, u, f * 0.5, t, 0.06, v * 0.3);
    },
    /* kalimba: lamella pizzicata, nota rotonda e lunga con un «tic» metallico leggero all'inizio */
    lamella: function (ac, u, f, t, d, v) {
      seno(ac, u, f, t, d * 1.25, v * 0.9);
      seno(ac, u, f * 2, t, d * 0.5, v * 0.16);
      seno(ac, u, f * 5.8, t, 0.06, v * 0.12);
    }
  };

  /* uscita comune: volume basso, compressore gentile, un filo di riverbero fatto in casa */
  function catena(ac) {
    var u = ac.createGain(), comp = ac.createDynamicsCompressor(), eco = ac.createConvolver(), umido = ac.createGain();
    u.gain.value = 0.32; comp.threshold.value = -18; comp.ratio.value = 3;
    var n = Math.floor(ac.sampleRate * 1.4), b = ac.createBuffer(2, n, ac.sampleRate);
    for (var c = 0; c < 2; c++) { var x = b.getChannelData(c), s = 12345 + c * 777; for (var i = 0; i < n; i++) { s = (s * 16807) % 2147483647; x[i] = (s / 2147483647 * 2 - 1) * Math.pow(1 - i / n, 3); } }
    eco.buffer = b; umido.gain.value = 0.16;
    u.connect(comp); u.connect(eco); eco.connect(umido); umido.connect(comp); comp.connect(ac.destination);
    return u;
  }
  /* suona una frase su un contesto audio (anche OfflineAudioContext, per le prove) */
  function suonaSu(ac, uscita, tipo, dati, tema, da) {
    var t = TEMI[tema] || TEMI.campane, voce = VOCI[t.voce], t0 = (da || ac.currentTime) + 0.01;
    frase(tipo, dati, tema).forEach(function (n) { voce(ac, uscita, n[0], t0 + n[1], n[2], n[3]); });
  }

  function crea(o) {
    o = o || {};
    var tema = TEMI[o.tema] ? o.tema : 'campane', chiave = (o.prefisso || 'atlante') + '-suoni', ac = null, uscita = null, si = true;
    try { var v = localStorage.getItem(chiave); si = v !== '0' && v !== 'false'; } catch (e) {}   /* 'false': come salvavano gli atlanti i loro suoni fatti a mano */
    function contesto() {
      if (ac) return ac;
      var C = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext); if (!C) return null;
      ac = new C(); uscita = catena(ac); return ac;
    }
    return {
      tema: tema,
      acceso: function () { return si; },
      imposta: function (x) { si = !!x; try { localStorage.setItem(chiave, si ? '1' : '0'); } catch (e) {} },
      suona: function (tipo, dati) {
        if (!si || !quale(tipo, dati)) return false;
        try {
          var c = contesto(); if (!c) return false;
          if (c.state === 'suspended' && c.resume) c.resume();
          suonaSu(c, uscita, tipo, dati, tema); return true;
        } catch (e) { return false; }
      }
    };
  }
  return { crea: crea, TEMI: TEMI, FRASI: FRASI, nota: nota, hz: hz, quale: quale, frase: frase, suonaSu: suonaSu, catena: catena };
})();
if (typeof module !== 'undefined') module.exports = Suoni;
