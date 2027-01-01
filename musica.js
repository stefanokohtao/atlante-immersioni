/* Musica di sottofondo dell'Atlante delle Immersioni: un tema lento, calmo come l'acqua ma con la voglia di andare
   a vedere cosa c'è più in fondo, scritto nota per nota qui sotto. È in mi dorico (mi minore con il do diesis),
   un modo che suona aperto e sospeso, e va piano: 58 battiti al minuto.
   Strumenti (tutti sintetizzati, nessuna registrazione):
   - una voce lunga e morbida che canta il tema, tra un flauto e il canto di una balena: sulle note lunghe
     scivola appena dalla nota di prima a quella nuova;
   - gocce d'acqua, o campanelle di vetro, che accompagnano con arpeggi leggeri;
   - un tappeto di archi morbidi e un basso profondo;
   - il respiro del mare: un fruscio che sale e scende ogni otto secondi circa, come onde lontane;
   - qualche bolla: suoni brevissimi che scivolano verso l'alto, rari e sparsi (sempre gli stessi a ogni ascolto).
   Niente tamburi.
   Il brano dura poco più di tre minuti e poi ricomincia; è in tre parti diverse: il tema; una parte più raccolta,
   più in basso, dove per due battute restano solo le gocce; il ritorno del tema, più in alto e più pieno, che poi
   si placa.
   Per non pesare sul telefono, il brano viene preparato in memoria una parte alla volta (la prima quando accendi
   la musica, le altre mentre questa suona) e poi solo riprodotto: mentre suona non costa quasi niente.
   Parte solo se la accendi tu. */
var Musica = (function () {
  'use strict';
  var BPM = 58, TEMPO = 60 / BPM, PER_PARTE = 16, PARTI = 3, BATTUTE = PER_PARTE * PARTI;
  var LUNGA = PER_PARTE * 4 * TEMPO, DURATA = BATTUTE * 4 * TEMPO, CODA = 6, VOLUME = 0.55;

  /* Un accordo per battuta (numeri MIDI: 60 = do centrale). Mi dorico: mi minore con il La maggiore che apre. */
  var MI = { nome: 'Mi m', basso: 40, note: [52, 59, 62, 66] }, LA = { nome: 'La', basso: 33, note: [52, 57, 61, 64] },
    SOL = { nome: 'Sol', basso: 43, note: [50, 55, 59, 66] }, RE = { nome: 'Re', basso: 38, note: [50, 57, 62, 66] },
    SI = { nome: 'Si m', basso: 35, note: [50, 54, 59, 62] }, FAD = { nome: 'Fa♯ m', basso: 42, note: [49, 54, 57, 61] },
    LAS = { nome: 'La sus2', basso: 33, note: [52, 57, 59, 64] };
  var ACCORDI = [
    MI, MI, LA, LA, MI, SOL, RE, LA,     MI, MI, LA, LA, SOL, RE, LAS, MI,          // prima parte: il tema
    SI, SOL, RE, LA, SI, SOL, RE, LA,    FAD, SOL, LA, MI, SOL, RE, LAS, LA,        // seconda parte: più raccolta
    MI, LA, MI, LA, SOL, RE, LA, LA,     MI, LA, SOL, RE, SI, LA, MI, MI            // terza parte: il ritorno
  ];
  /* Il tema della voce: per ogni battuta, coppie [nota, quanti tempi]; 0 = pausa. Ogni battuta dura quattro tempi. */
  var MELODIA = [
    [[0, 4]],
    [[0, 2], [71, 1], [74, 1]],
    [[76, 3], [73, 1]],
    [[69, 4]],
    [[0, 1], [71, 1], [74, 1], [76, 1]],
    [[79, 2], [78, 1], [74, 1]],
    [[78, 3], [76, 1]],
    [[73, 4]],
    [[71, 2], [76, 1], [78, 1]],
    [[79, 3], [78, 1]],
    [[81, 2], [76, 2]],
    [[73, 3], [0, 1]],
    [[74, 1], [76, 1], [79, 2]],
    [[78, 2], [74, 2]],
    [[71, 1.5], [69, 0.5], [71, 2]],
    [[76, 4]],
    // seconda parte: la voce scende più in basso, e per due battute tace e lascia sole le gocce
    [[0, 2], [71, 1], [74, 1]],
    [[74, 3], [71, 1]],
    [[69, 2], [74, 2]],
    [[73, 3], [0, 1]],
    [[0, 1], [71, 1], [73, 1], [74, 1]],
    [[71, 2], [67, 2]],
    [[69, 1.5], [74, 0.5], [69, 2]],
    [[73, 4]],
    [[0, 4]],
    [[0, 4]],
    [[76, 1], [73, 1], [69, 1], [73, 1]],
    [[71, 3], [67, 1]],
    [[74, 2], [79, 2]],
    [[78, 3], [74, 1]],
    [[76, 2], [81, 2]],
    [[73, 3], [0, 1]],
    // terza parte: il tema torna più in alto, poi si placa
    [[81, 2], [83, 1], [79, 1]],
    [[81, 3], [76, 1]],
    [[79, 2], [83, 2]],
    [[85, 3], [81, 1]],
    [[86, 2], [83, 1], [79, 1]],
    [[81, 2], [78, 2]],
    [[76, 1], [78, 1], [81, 2]],
    [[85, 4]],
    [[0, 1], [76, 1], [79, 1], [83, 1]],
    [[85, 2], [83, 1], [81, 1]],
    [[83, 3], [79, 1]],
    [[78, 2], [81, 2]],
    [[78, 1.5], [76, 0.5], [74, 2]],
    [[0, 1], [73, 1], [76, 1], [78, 1]],
    [[78, 2], [74, 2]],
    [[76, 4]]
  ];
  /* Gocce: quale nota dell'accordo a ogni mezzo tempo (-1 = silenzio; 4 = la prima nota un'ottava sopra).
     Il disegno cambia a ogni parte: nella prima cade piano, nella seconda è rado, nella terza sale e scende più fitto. */
  var GOCCE = [
    [0, -1, 2, 4, -1, 3, -1, 1],
    [0, -1, -1, 3, -1, -1, 2, -1],
    [0, 2, 3, 4, 3, 2, 4, 1]
  ];
  /* Onde: quante battute dura un respiro del mare (due battute = circa otto secondi e mezzo). */
  var ONDA = 2;
  /* Bolle: quante possibilità su cento che in una battuta salga un grappolo di bolle, parte per parte. */
  var BOLLE = [22, 14, 30];

  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
  /* numeri a caso ma sempre gli stessi (seme fisso): il brano suona uguale a ogni ascolto */
  function dado(seme) {
    var s = seme >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ----- scrittura del brano dentro un contesto «fuori linea» (calcolato in anticipo, non in diretta) ----- */
  function scrivi(c, parte) {
    var caso = dado(20261223 + parte * 7919);
    var asciutto = c.createGain(), sala = c.createConvolver(), quantaSala = c.createGain();
    asciutto.connect(c.destination);
    /* la sala: una coda di rumore che si spegne in quattro secondi, più lunga e più scura, come sott'acqua */
    var lungo = Math.floor(c.sampleRate * 4), coda = c.createBuffer(2, lungo, c.sampleRate);
    for (var canale = 0; canale < 2; canale++) {
      var d = coda.getChannelData(canale), scuro = 0;
      for (var i = 0; i < lungo; i++) {
        scuro = scuro * 0.6 + (caso() * 2 - 1) * 0.4;
        d[i] = scuro * Math.pow(1 - i / lungo, 2.6);
      }
    }
    sala.buffer = coda; quantaSala.gain.value = 0.48;
    sala.connect(quantaSala); quantaSala.connect(c.destination);
    function manda(nodo, diretto, inSala, dove) {
      var a = c.createGain(); a.gain.value = diretto;
      var p = c.createStereoPanner ? c.createStereoPanner() : null;
      if (p) { p.pan.value = dove || 0; nodo.connect(p); p.connect(a); } else nodo.connect(a);
      a.connect(asciutto);
      var b = c.createGain(); b.gain.value = inSala; nodo.connect(b); b.connect(sala);
    }

    /* rumore bianco breve (per il soffio della voce) e rumore «marrone», più lungo e profondo, per le onde */
    var n = Math.floor(c.sampleRate * 0.5), rumore = c.createBuffer(1, n, c.sampleRate), r = rumore.getChannelData(0);
    for (var j = 0; j < n; j++) r[j] = caso() * 2 - 1;
    var nm = Math.floor(c.sampleRate * 6), mare = c.createBuffer(1, nm, c.sampleRate), rm = mare.getChannelData(0), ultimo = 0;
    for (j = 0; j < nm; j++) { ultimo = (ultimo + 0.02 * (caso() * 2 - 1)) / 1.02; rm[j] = ultimo * 3.5; }
    /* le due estremità del rumore del mare si sfumano una nell'altra, così il giro non si sente */
    var giunta = Math.floor(c.sampleRate * 0.25);
    for (j = 0; j < giunta; j++) { var w = j / giunta; rm[j] = rm[j] * w + rm[nm - giunta + j] * (1 - w); }

    /* archi morbidi: due onde dolci per nota, appena scordate, che entrano e sfumano lentamente */
    function archi(accordo, quando, durata, forza) {
      var g = c.createGain(), f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 950; f.Q.value = 0.4;
      g.gain.setValueAtTime(0.0001, quando);
      g.gain.linearRampToValueAtTime(0.045 * forza, quando + 1.8);
      g.gain.setValueAtTime(0.045 * forza, quando + durata - 0.4);
      g.gain.linearRampToValueAtTime(0.0001, quando + durata + 1.8);
      accordo.note.forEach(function (nota) {
        [-6, 6].forEach(function (scordo) {
          var o = c.createOscillator();
          o.type = 'triangle'; o.frequency.value = hz(nota); o.detune.value = scordo;
          o.connect(f); o.start(quando); o.stop(quando + durata + 1.9);
        });
      });
      f.connect(g); manda(g, 0.75, 0.95, 0);
    }
    /* basso profondo: un'onda pura con un filo di ottava sopra, che entra piano */
    function basso(midi, quando, durata) {
      var o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain();
      o.type = 'sine'; o.frequency.value = hz(midi);
      o2.type = 'sine'; o2.frequency.value = hz(midi + 12); g2.gain.value = 0.25;
      g.gain.setValueAtTime(0.0001, quando);
      g.gain.linearRampToValueAtTime(0.15, quando + 0.35);
      g.gain.setValueAtTime(0.15, quando + durata * 0.75);
      g.gain.linearRampToValueAtTime(0.0001, quando + durata);
      o.connect(g); o2.connect(g2); g2.connect(g); manda(g, 1, 0.15, 0);
      o.start(quando); o2.start(quando); o.stop(quando + durata + 0.05); o2.stop(quando + durata + 0.05);
    }
    /* goccia, o campanella di vetro: un tocco chiaro con due armoniche «storte» che si spengono prima della nota */
    function goccia(freq, quando, forza, dove) {
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, quando);
      g.gain.linearRampToValueAtTime(0.038 * forza, quando + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, quando + 1.9);
      [[1, 1, 1.9], [2.76, 0.22, 0.5], [5.4, 0.07, 0.18]].forEach(function (a) {
        var o = c.createOscillator(), ga = c.createGain();
        o.type = 'sine'; o.frequency.value = freq * a[0];
        ga.gain.setValueAtTime(a[1], quando); ga.gain.exponentialRampToValueAtTime(0.0001, quando + a[2]);
        o.connect(ga); ga.connect(g);
        o.start(quando); o.stop(quando + 2);
      });
      manda(g, 0.8, 0.75, dove);
    }
    /* la voce del tema: nota tenuta, attacco lento, tremolio che arriva dopo; sulle note lunghe parte dalla nota
       di prima e ci scivola sopra (il «canto di balena»); un filo di soffio la rende viva */
    function voce(midi, quando, durata, prima) {
      var f0 = hz(midi), o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain();
      var f = c.createBiquadFilter(), vib = c.createOscillator(), quantoVib = c.createGain();
      o.type = 'sine'; o2.type = 'triangle'; g2.gain.value = 0.12;
      var scivola = prima && durata >= 1.5 * TEMPO && Math.abs(prima - midi) <= 7;
      [[o, 1], [o2, 2]].forEach(function (x) {
        if (scivola) {
          x[0].frequency.setValueAtTime(hz(prima) * x[1], quando);
          x[0].frequency.exponentialRampToValueAtTime(f0 * x[1], quando + 0.28);
        } else x[0].frequency.setValueAtTime(f0 * x[1], quando);
      });
      f.type = 'lowpass'; f.frequency.value = f0 * 3; f.Q.value = 0.5;
      vib.frequency.value = 4.2;
      quantoVib.gain.setValueAtTime(0, quando);
      quantoVib.gain.linearRampToValueAtTime(0, quando + Math.min(0.4, durata * 0.4));
      quantoVib.gain.linearRampToValueAtTime(f0 * 0.005, quando + Math.min(1.1, durata * 0.8));
      vib.connect(quantoVib); quantoVib.connect(o.frequency); quantoVib.connect(o2.frequency);
      var fine = quando + durata;
      g.gain.setValueAtTime(0.0001, quando);
      g.gain.linearRampToValueAtTime(0.085, quando + Math.min(0.22, durata * 0.3));
      g.gain.linearRampToValueAtTime(0.075, quando + Math.min(0.7, durata * 0.6));
      g.gain.setValueAtTime(0.075, fine - 0.1);
      g.gain.linearRampToValueAtTime(0.0001, fine + 0.35);
      o.connect(g); o2.connect(g2); g2.connect(g);
      var soffio = c.createBufferSource(), fs = c.createBiquadFilter(), gs = c.createGain();
      soffio.buffer = rumore; soffio.loop = true; fs.type = 'bandpass'; fs.frequency.value = f0 * 2; fs.Q.value = 1.4;
      gs.gain.setValueAtTime(0.0001, quando); gs.gain.linearRampToValueAtTime(0.007, quando + 0.12);
      gs.gain.linearRampToValueAtTime(0.0025, quando + 0.45); gs.gain.linearRampToValueAtTime(0.0001, fine + 0.15);
      soffio.connect(fs); fs.connect(gs); gs.connect(g);
      g.connect(f); manda(f, 0.85, 0.85, 0.1);
      [o, o2, vib, soffio].forEach(function (x) { x.start(quando); x.stop(fine + 0.45); });
    }
    /* il respiro del mare per tutta la parte: il fruscio sale e scende una volta ogni due battute, e si fa più
       chiaro quando sale; la parte comincia e finisce con l'onda in basso, così le parti si attaccano senza stacco */
    function onde(fine, forza) {
      var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), periodo = ONDA * 4 * TEMPO;
      s.buffer = mare; s.loop = true;
      f.type = 'lowpass'; f.Q.value = 0.3;
      g.gain.setValueAtTime(0.0001, 0); f.frequency.setValueAtTime(320, 0);
      for (var t = 0; t + periodo <= fine + 0.001; t += periodo) {
        var picco = t + periodo * 0.42, alto = forza * (0.8 + 0.2 * caso());
        g.gain.linearRampToValueAtTime(0.11 * alto, picco);
        g.gain.linearRampToValueAtTime(0.0001, t + periodo);
        f.frequency.linearRampToValueAtTime(820, picco);
        f.frequency.linearRampToValueAtTime(320, t + periodo);
      }
      s.connect(f); f.connect(g);
      manda(g, 0.9, 0.3, 0);
      s.start(0); s.stop(fine + 0.1);
    }
    /* una bolla: un suono brevissimo che scivola verso l'alto */
    function bolla(quando, dove) {
      var o = c.createOscillator(), g = c.createGain(), da = 500 + caso() * 700, lunga = 0.05 + caso() * 0.07;
      o.type = 'sine';
      o.frequency.setValueAtTime(da, quando);
      o.frequency.exponentialRampToValueAtTime(da * (2 + caso()), quando + lunga);
      g.gain.setValueAtTime(0.0001, quando);
      g.gain.linearRampToValueAtTime(0.022, quando + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, quando + lunga);
      o.connect(g); manda(g, 0.7, 0.6, dove);
      o.start(quando); o.stop(quando + lunga + 0.02);
    }

    onde(LUNGA, parte === 1 ? 0.8 : 1);
    var prima = 0;
    for (var b = 0; b < PER_PARTE; b++) {
      var t0 = b * 4 * TEMPO, vera = parte * PER_PARTE + b, accordo = ACCORDI[vera], disegno = GOCCE[parte];
      var ultime = parte === PARTI - 1 && b >= PER_PARTE - 2;      // le ultime due battute del brano: tutto si placa
      archi(accordo, t0, 4 * TEMPO, parte === 2 && !ultime ? 1.15 : 1);
      basso(accordo.basso, t0, 4 * TEMPO * 0.97);
      for (var m = 0; m < 8; m++) {
        var k = disegno[m];
        if (k < 0 || (b % 8 === 7 && m > 4) || (ultime && m % 2)) continue;   // a fine frase le gocce lasciano spazio
        var nota = k === 4 ? accordo.note[0] + 12 : accordo.note[k];
        goccia(hz(nota + 24), t0 + m * TEMPO / 2 + (m % 2 ? 0.015 : 0), m === 0 ? 1 : 0.65, m % 2 ? 0.35 : -0.35);
      }
      if (!ultime && caso() * 100 < BOLLE[parte]) {
        var quante = 1 + Math.floor(caso() * 3), da = t0 + caso() * 3 * TEMPO, lato = caso() * 1.2 - 0.6;
        for (var q = 0; q < quante; q++) bolla(da + q * (0.07 + caso() * 0.12), lato);
      }
      var t = t0;
      MELODIA[vera].forEach(function (x) {
        if (x[0]) { voce(x[0], t, x[1] * TEMPO * 0.95, prima); prima = x[0]; } else if (x[1] >= 2) prima = 0;
        t += x[1] * TEMPO;
      });
    }
  }

  /* Prepara in memoria una parte del brano, con la sua coda di riverbero: le parti poi si suonano una dopo l'altra,
     ognuna parte mentre la coda della precedente sta ancora sfumando, così non si sente nessuno stacco. */
  function prepara(parte, frequenza) {
    var Fuori = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var c = new Fuori(2, Math.floor((LUNGA + CODA) * frequenza), frequenza);
    scrivi(c, parte);
    return new Promise(function (fatto, errore) {
      c.oncomplete = function (e) { fatto(e.renderedBuffer); };
      var p;
      try { p = c.startRendering(); } catch (err) { errore(err); return; }
      if (p && p.then) p.then(fatto, errore);
    }).then(function (pezzo) {
      /* porto il punto più forte a un livello sicuro: così non può mai distorcere, nemmeno quando due parti si accavallano */
      var picco = 0, canale, i, v;
      for (canale = 0; canale < 2; canale++) {
        v = pezzo.getChannelData(canale);
        for (i = 0; i < v.length; i++) if (Math.abs(v[i]) > picco) picco = Math.abs(v[i]);
      }
      var scala = picco > 0 ? 0.6 / picco : 1;
      for (canale = 0; canale < 2; canale++) {
        v = pezzo.getChannelData(canale);
        for (i = 0; i < v.length; i++) v[i] *= scala;
      }
      return pezzo;
    });
  }

  /* ----- accensione e spegnimento ----- */
  var ctx = null, uscita = null, misura = null, pezzi = [], inPreparazione = false, sorgenti = [], accesa = false, statoCambiato = null;
  var timer = null, prossima = 0, prossimoInizio = 0, FREQUENZA = 24000;
  function avvisa() { if (statoCambiato) statoCambiato(); }
  function preparaTutto() {
    if (inPreparazione) return;
    inPreparazione = true;
    (function avanti(parte) {
      if (parte >= PARTI) { inPreparazione = false; return; }
      if (pezzi[parte]) { avanti(parte + 1); return; }
      prepara(parte, FREQUENZA).catch(function () { FREQUENZA = 44100; return prepara(parte, FREQUENZA); }).then(function (pezzo) {
        pezzi[parte] = pezzo;
        if (parte === 0) suona();
        avanti(parte + 1);
      }).catch(function () { inPreparazione = false; if (!pezzi[0]) { accesa = false; avvisa(); } });
    })(0);
  }
  /* Mette in fila la parte che viene dopo, qualche secondo prima che tocchi a lei. Se non è ancora pronta, ripete la prima. */
  function programma() {
    if (!accesa || !pezzi[0]) return;
    while (prossimoInizio - ctx.currentTime < 4) {
      var pezzo = pezzi[prossima] || pezzi[0], s = ctx.createBufferSource();
      s.buffer = pezzo; s.connect(uscita);
      s.start(Math.max(prossimoInizio, ctx.currentTime + 0.05));
      sorgenti.push(s);
      if (sorgenti.length > 3) sorgenti.shift();
      prossimoInizio = Math.max(prossimoInizio, ctx.currentTime + 0.05) + LUNGA;
      prossima = (prossima + 1) % PARTI;
    }
  }
  function suona() {
    if (!accesa || !pezzi[0]) return;
    fermaSorgenti();
    prossima = 0; prossimoInizio = ctx.currentTime + 0.1;
    uscita.gain.cancelScheduledValues(ctx.currentTime);
    uscita.gain.setValueAtTime(0.0001, ctx.currentTime);
    uscita.gain.exponentialRampToValueAtTime(VOLUME, ctx.currentTime + 3);
    programma();
    clearInterval(timer);
    timer = setInterval(programma, 700);
    avvisa();
  }
  function fermaSorgenti() {
    sorgenti.forEach(function (s) { try { s.stop(); } catch (e) {} });
    sorgenti = [];
  }
  function accendi() {
    if (accesa) return true;
    var Tipo = window.AudioContext || window.webkitAudioContext;
    if (!Tipo || !(window.OfflineAudioContext || window.webkitOfflineAudioContext)) return false;
    if (!ctx) {
      ctx = new Tipo();
      uscita = ctx.createGain(); uscita.gain.value = 0.0001;
      misura = ctx.createAnalyser(); misura.fftSize = 2048;
      uscita.connect(ctx.destination); uscita.connect(misura);
    }
    /* «suspended», ma su iPhone anche «interrupted» (dopo una telefonata o Siri): si riprende */
    if (ctx.state !== 'running' && ctx.state !== 'closed' && ctx.resume) ctx.resume();
    accesa = true;
    if (pezzi[0]) suona();
    preparaTutto();
    return true;
  }
  var attesaSpegni = null;
  function spegni() {
    if (!accesa) return;
    accesa = false;
    clearInterval(timer);
    if (!ctx) return;
    if (!sorgenti.length) {                 /* spenta mentre si preparava: nessun suono da sfumare */
      if (ctx.state === 'running') ctx.suspend();
      return;
    }
    uscita.gain.cancelScheduledValues(ctx.currentTime);
    uscita.gain.setValueAtTime(Math.max(uscita.gain.value, 0.0001), ctx.currentTime);
    uscita.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.2);
    clearTimeout(attesaSpegni);             /* spegni-accendi-spegni veloce: vale solo l'ultima sfumatura */
    attesaSpegni = setTimeout(function () {
      if (accesa) return;
      fermaSorgenti();
      if (ctx.state === 'running') ctx.suspend();
    }, 1400);
  }
  /* Quanto è forte il suono in questo istante (0 = silenzio, 1 = massimo): serve a controllare che suoni e non distorca. */
  function livello() {
    if (!misura) return 0;
    var d = new Float32Array(misura.fftSize), picco = 0;
    misura.getFloatTimeDomainData(d);
    for (var i = 0; i < d.length; i++) if (Math.abs(d[i]) > picco) picco = Math.abs(d[i]);
    return picco;
  }

  return { accendi: accendi, spegni: spegni, accesa: function () { return accesa; },
    pronta: function () { return !!pezzi[0]; }, partiPronte: function () { return pezzi.filter(Boolean).length; }, quandoCambia: function (f) { statoCambiato = f; },
    disponibile: function () {
      return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext) &&
        !!(window.OfflineAudioContext || window.webkitOfflineAudioContext);
    },
    livello: livello, ACCORDI: ACCORDI, MELODIA: MELODIA, GOCCE: GOCCE, ONDA: ONDA, BOLLE: BOLLE, BATTUTE: BATTUTE, PARTI: PARTI,
    DURATA: DURATA, BPM: BPM, VOLUME: VOLUME };
})();
if (typeof module !== 'undefined') module.exports = Musica;
