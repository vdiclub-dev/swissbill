/**
 * RH pointage hour breakdown (nuit / dimanche / férié / supp).
 * Pure helpers extracted from admin/rh.html for Node tests.
 *
 * Night window matches production UI copy: 23h–6h (local hours).
 * Callers / tests should run with TZ=Europe/Zurich for Swiss wall-clock.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoRhPointageHours = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function isFeriesCH(date) {
    var d = new Date(date);
    var mo = d.getMonth() + 1;
    var da = d.getDate();
    var fixed = [
      [1, 1],
      [1, 8],
      [8, 1],
      [9, 1],
      [12, 25],
      [12, 26]
    ];
    if (
      fixed.some(function (pair) {
        return mo === pair[0] && da === pair[1];
      })
    ) {
      return true;
    }

    var y = d.getFullYear();
    var a = y % 19;
    var b = Math.floor(y / 100);
    var c = y % 100;
    var dd2 = Math.floor(b / 4);
    var e = b % 4;
    var f = Math.floor((b + 8) / 25);
    var g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - dd2 - g + 15) % 30;
    var i = Math.floor(c / 4);
    var k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7;
    var m2 = Math.floor((a + 11 * h + 22 * l) / 451);
    var easterMonth = Math.floor((h + l - 7 * m2 + 114) / 31);
    var easterDay = ((h + l - 7 * m2 + 114) % 31) + 1;
    var easter = new Date(y, easterMonth - 1, easterDay);
    var vSaint = new Date(easter);
    vSaint.setDate(easter.getDate() - 2);
    var lunPaques = new Date(easter);
    lunPaques.setDate(easter.getDate() + 1);
    var ascension = new Date(easter);
    ascension.setDate(easter.getDate() + 39);
    var pentecote = new Date(easter);
    pentecote.setDate(easter.getDate() + 50);
    return [vSaint, lunPaques, ascension, pentecote].some(function (f2) {
      return f2.toDateString() === d.toDateString();
    });
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function calculerHeuresDetailees(debutISO, finISO, pauseMinutes) {
    if (!debutISO || !finISO) {
      return {
        heures_total: 0,
        heures_nuit: 0,
        heures_dimanche: 0,
        heures_feries: 0,
        heures_supp: 0
      };
    }
    var debut = new Date(debutISO);
    var fin = new Date(finISO);
    var totalMin = 0;
    var nuitMin = 0;
    var dimMin = 0;
    var ferMin = 0;
    var cur = new Date(debut);
    while (cur < fin) {
      var h = cur.getHours();
      var isNuit = h >= 23 || h < 6;
      var isSun = cur.getDay() === 0;
      var isFer = isFeriesCH(cur);
      if (isFer) ferMin++;
      else if (isSun) dimMin++;
      if (isNuit) nuitMin++;
      totalMin++;
      cur.setMinutes(cur.getMinutes() + 1);
    }
    var pause = Math.max(0, pauseMinutes || 0);
    var travailleMin = Math.max(0, totalMin - pause);
    var heures_total = travailleMin / 60;
    var heures_supp = Math.max(0, heures_total - 8);
    return {
      heures_total: round2(heures_total),
      heures_nuit: round2(nuitMin / 60),
      heures_dimanche: round2(dimMin / 60),
      heures_feries: round2(ferMin / 60),
      heures_supp: round2(heures_supp)
    };
  }

  return {
    isFeriesCH: isFeriesCH,
    calculerHeuresDetailees: calculerHeuresDetailees
  };
});
