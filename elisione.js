/* «Elisione»: pezzo comune a tutti gli atlanti (Metodo Atlanti, 25/12/2026; nato nell'Archeologico).
   Le frasi con un nome variabile («Llocs al voltant de {luogo}») in catalano e francese vogliono «d'» davanti a vocale:
   «al voltant d'Amposta», «autour d'Ostie». Qui si sistema la frase PRIMA di riempirla.
   Come si usa, dentro la funzione che traduce: testo = Elisione.prima(testo, valori, lingua), poi si sostituiscono i {segnaposto}.
   Catalano (IEC, Ortografia 4.1.2 e 4.1.3): niente «d'» davanti a i/u che fanno da consonante (de Iowa, de Huelva), davanti a s + consonante
   (de Stuttgart), davanti alla h aspirata dei nomi stranieri non adattati (de Hiroshima, de Heidelberg). La h è muta nelle parole catalane
   (minuscole), nei nomi adattati e in quelli spagnoli, baschi, francesi (MUTE). Numeri: solo 1, 11, 11.000. Francese: vocali e nomi in MUTE_FR; altre h e numeri no.
   I valori possono avere etichette HTML o virgolette davanti. Si prova con prove/prova_elisione.mjs. */
var Elisione = (function () {
  'use strict';
  var MUTE = /^(H[èéíòóú]|Hal[iy]car|Hatxep|Hathor|Herodes|Hammurabi|Homo\b|Homer|Hisp[aà]|Hongri|Hondur|Hondarribi|Hornachuel|Hornos|Hortes|Horta|Horts|Hospital|Hostal|Haro\b|Haría|Herrer|Hermitage|Henri\b|Haut|Havana|Hyères|Hendaia|Hendaye|Hossegor|Honfleur|Houat|Hierro|Hip[òàa]|Horaci|Hilari|Helena|Heli[oò]|Helois|Heracl|Herà|Heròd|Heròs|Herostr|Heró(?![a-zà-ÿ])|Hesí|Henoc|Honor|Higini|Hostili|Hecat|Hormisd|Herenn|Hannó|Hannon?(?![a-zà-ÿ])|Horus|Hector|Hippolyt|Hatshepsut|Heralt|Hermes|Hermenegild|Hermini|Hildegarda|Hug(?![a-zà-ÿ])|Humbert|Hortensi)/;
  /* francese: h muta nei nomi greci, latini e francesi (d'Homère); gli altri no (de Hegel, de Hambourg) */
  var MUTE_FR = /^(H[éèê]|Hom[èe]r|Hipp|Horace\b|Hannibal|Hannon?(?![a-zà-ÿ])|Hamilcar|Hasdrubal|Hadrien|Hercule\b|Herennius|Hermès|Hygin|Hypat|Hostilien|Hormisdas|Hunéric|Horemheb|Horus|Hatchepsout|Hammou?rabi|Hammurabi|Hilaire|Hildegarde|Honor|Hubert|Hugues|Hyacinthe|Henri\b|Hector|Hortense|Hyères|Honfleur|Hautvillers|Hossegor|Hendaye|hist|hom|heur|hiver|hôtel|huître)/;
  function pulito(v) { return String(v == null ? '' : v).replace(/^(?:\s|<[^>]*>|[«“"‘(])+/, ''); }
  function serve(valore, lingua) {
    var v = pulito(valore);
    if (lingua === 'fr') return /^[aeiouàâéèêëîïôöûüœæ]/i.test(v) && !/^(?:onz|oui|yacht)/i.test(v) || MUTE_FR.test(v);
    if (lingua !== 'ca') return false;
    if (/^\d/.test(v)) return /^1(?![\d.,\u00a0\u202f])/.test(v) || /^1[.,]?$/.test(v) || /^11(?:[.\u00a0\u202f]\d{3})*(?!\d)(?![.\u00a0\u202f]\d)/.test(v);
    if (/^h?[iuïü][aeiouàèéíòóú]/i.test(v)) return false;
    if (/^[aeiouàèéíïòóúüáâãäåæœøöîôûêë]/i.test(v)) return true;
    return /^h[aeiouàèéíòóú]/.test(v) || MUTE.test(v);
  }
  function prima(testo, valori, lingua) {
    if (!valori || (lingua !== 'ca' && lingua !== 'fr')) return testo;
    return String(testo).replace(/(^|[^\wÀ-ÿ'’])([Dd])e (["«“]?)\{(\w+)\}/g, function (m, p, d, v, k) {
      return valori[k] != null && serve(valori[k], lingua) ? p + d + "'" + v + '{' + k + '}' : m;
    });
  }
  return { serve: serve, prima: prima };
})();
if (typeof module !== 'undefined') module.exports = Elisione;
