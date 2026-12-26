/* Ocean Atlas — consigli condivisi fra viaggiatori (Firebase: accesso anonimo + Firestore, via REST, senza librerie).
   Regole del server: condivisione/firestore.rules. Nessuna email: solo un identificativo anonimo e un soprannome facoltativo. */
(function (radice) {
  'use strict';
  var CHIAVE = 'AIzaSyAEJth9xc0bbvqY1nOuZTBIaAVIN3pHnAM';  /* chiave pubblica dell'app web: identifica il progetto, non dà permessi */
  var PROGETTO = 'ocean-atlas-immersioni';
  var DB = 'https://firestore.googleapis.com/v1/projects/' + PROGETTO + '/databases/(default)/documents';
  var NOME_DOC = 'projects/' + PROGETTO + '/databases/(default)/documents/';
  var MEMORIA = 'oceanatlas-utente';
  var SOGLIA_SEGNALAZIONI = 3;

  function leggiUtente() { try { return JSON.parse(localStorage.getItem(MEMORIA) || 'null'); } catch (e) { return null; } }
  function salvaUtente(u) { try { localStorage.setItem(MEMORIA, JSON.stringify(u)); } catch (e) {} }

  function json(r) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.stato = r.status; throw e; } return r.json(); }
  /* fetch che segna gli errori di rete (rete: true), così un errore del programma non passa mai per «manca la connessione» */
  function rete(url, o) {
    return fetch(url, o).catch(function (e) { var x = new Error('rete: ' + (e && e.message)); x.rete = true; throw x; });
  }
  function nuovoUtente() {
    return rete('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + CHIAVE, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true })
    }).then(json).then(function (j) {
      var u = { id: j.localId, token: j.idToken, rinnovo: j.refreshToken, scade: Date.now() + Number(j.expiresIn) * 1000 };
      salvaUtente(u); return u;
    });
  }
  /* un accesso nuovo si crea solo con questi codici: l'accesso anonimo non esiste più e i suoi consigli non sono più
     modificabili da nessuno. Per rete, servizio occupato o un altro 400 l'utente resta quello di prima (mai un utente nuovo).
     USER_DISABLED NON c'è: vuol dire che chi gestisce l'atlante ha bloccato quell'utente, e un accesso nuovo annullerebbe il
     blocco; risulta «rifiutato» e l'utente salvato resta */
  var ACCESSO_FINITO = ['USER_NOT_FOUND', 'INVALID_REFRESH_TOKEN', 'TOKEN_EXPIRED'];

  /* un accesso anonimo, creato solo la prima volta che si condivide; il token si rinnova da solo */
  function token() {
    var u = leggiUtente();
    if (u && u.scade > Date.now() + 60000) return Promise.resolve(u);
    if (u && u.rinnovo) {
      return rete('https://securetoken.googleapis.com/v1/token?key=' + CHIAVE, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(u.rinnovo)
      }).then(function (r) {
        if (r.status !== 400) return json(r);
        return r.json().catch(function () { return {}; }).then(function (j) {
          var codice = String((j && j.error && j.error.message) || '').split(' ')[0];
          if (ACCESSO_FINITO.indexOf(codice) >= 0) return nuovoUtente().then(function (n) { return { nuovo: n }; });
          var e = new Error('HTTP 400 ' + codice); e.stato = 400; throw e;
        });
      }).then(function (j) {
        if (j.nuovo) return j.nuovo;
        u = { id: j.user_id, token: j.id_token, rinnovo: j.refresh_token, scade: Date.now() + Number(j.expires_in) * 1000 };
        salvaUtente(u); return u;
      });
    }
    return nuovoUtente();
  }

  function valore(v) {
    if (!v) return null;
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('booleanValue' in v) return v.booleanValue;
    if ('timestampValue' in v) return v.timestampValue;
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(valore);
    return null;
  }
  function campi(d) {
    var out = {};
    Object.keys(d).forEach(function (k) {
      var v = d[k];
      out[k] = typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) }
        : Array.isArray(v) ? { arrayValue: { values: v.map(function (x) { return { stringValue: String(x) }; }) } } : { stringValue: String(v) };
    });
    return out;
  }
  function cerca(collezione, luogo) {
    return rete(DB + ':runQuery', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId: collezione }], where: { fieldFilter: { field: { fieldPath: 'luogo' }, op: 'EQUAL', value: { stringValue: luogo } } }, limit: 200 } })
    }).then(json).then(function (righe) {
      return righe.filter(function (r) { return r.document; }).map(function (r) {
        var o = { id: r.document.name.split('/').pop() };
        Object.keys(r.document.fields || {}).forEach(function (k) { o[k] = valore(r.document.fields[k]); });
        return o;
      });
    });
  }

  /* i consigli di un luogo, senza quelli segnalati da almeno 3 persone, con il riassunto */
  function leggi(luogo) {
    return Promise.all([cerca('consigli', luogo), cerca('segnalazioni', luogo)]).then(function (x) {
      var segnalati = {}, u = leggiUtente(), mie = {};
      x[1].forEach(function (s) { segnalati[s.consiglio] = (segnalati[s.consiglio] || 0) + 1; if (u && s.autore === u.id) mie[s.consiglio] = true; });
      var consigli = x[0].filter(function (c) { return (segnalati[c.id] || 0) < SOGLIA_SEGNALAZIONI; })
        .sort(function (a, b) { return String(b.quando).localeCompare(String(a.quando)); });
      var visti = consigli.filter(function (c) { return c.visto; }).length;
      var voti = consigli.filter(function (c) { return c.voto > 0; });
      var utili = {};
      consigli.forEach(function (c) { (c.utili || []).forEach(function (t) { utili[t] = (utili[t] || 0) + 1; }); });
      return {
        consigli: consigli, visti: visti,
        voto: voti.length ? voti.reduce(function (s, c) { return s + c.voto; }, 0) / voti.length : 0, quantiVoti: voti.length,
        utili: Object.keys(utili).map(function (t) { return [t, utili[t]]; }).sort(function (a, b) { return b[1] - a[1]; }),
        mio: u ? consigli.filter(function (c) { return c.autore === u.id; })[0] || null : null,
        segnalatiDaMe: mie
      };
    });
  }

  function scrivi(collezione, id, dati, u) {
    return rete(DB + ':commit', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + u.token },
      body: JSON.stringify({ writes: [{ update: { name: NOME_DOC + collezione + '/' + id, fields: campi(dati) },
        updateTransforms: [{ fieldPath: 'quando', setToServerValue: 'REQUEST_TIME' }] }] })
    }).then(json);
  }

  /* pubblica (o aggiorna) il proprio consiglio su un luogo: uno per persona e per luogo */
  function pubblica(luogo, d) {
    return token().then(function (u) {
      return scrivi('consigli', luogo + '_' + u.id, {
        luogo: luogo, autore: u.id, nome: String(d.nome || '').slice(0, 30), testo: String(d.testo || '').slice(0, 600),
        utili: (d.utili || []).slice(0, 8), voto: Math.max(0, Math.min(5, d.voto | 0)), visto: !!d.visto, lingua: d.lingua
      }, u);
    });
  }
  function ritira(luogo) {
    var u0 = leggiUtente(); if (!u0) return Promise.resolve();
    return token().then(function (u) {
      return rete(DB + '/consigli/' + encodeURIComponent(luogo + '_' + u.id), { method: 'DELETE', headers: { Authorization: 'Bearer ' + u.token } }).then(json);
    });
  }
  function segnala(consiglio, luogo, motivo) {
    return token().then(function (u) {
      return scrivi('segnalazioni', consiglio + '_' + u.id, { consiglio: consiglio, luogo: luogo, autore: u.id, motivo: motivo }, u);
    });
  }
  function mioId() { var u = leggiUtente(); return u ? u.id : ''; }

  radice.Comunita = { leggi: leggi, pubblica: pubblica, ritira: ritira, segnala: segnala, mioId: mioId, SOGLIA: SOGLIA_SEGNALAZIONI };
})(this);
