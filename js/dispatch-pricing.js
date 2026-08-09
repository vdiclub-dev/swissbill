/**
 * Pure dispatch dynamic pricing helpers.
 * Safe to unit-test in Node without ColixoDispatch / localStorage.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoDispatchPricing = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var BASE_PRICE = 6; // CHF
  var MIN_PRICE = 7; // CHF floor
  var KM_THRESHOLD = 5; // km before per-km charge kicks in
  var KM_RATE = 0.5; // CHF / km beyond threshold

  /**
   * System load from active mission count vs driver capacity.
   * 8 missions/driver = normal load baseline.
   */
  function getSystemLoadFromCounts(activeCount, driverCount) {
    var active = Number(activeCount) || 0;
    var drivers = Number(driverCount) || 1;
    if (drivers < 1) drivers = 1;
    var ratio = active / (drivers * 8);
    if (ratio < 0.4) return "low";
    if (ratio > 0.8) return "high";
    return "normal";
  }

  function getTourDensityFromCount(missionCount, hasTourneeId) {
    if (!hasTourneeId) return "empty";
    var n = Number(missionCount) || 0;
    if (n >= 10) return "dense";
    if (n <= 2) return "empty";
    return "normal";
  }

  /** History adjustment from a plain hist map (no localStorage). */
  function historyAdjustment(hist, serviceType) {
    var entry = hist && hist[serviceType];
    if (!entry || entry.samples < 3) return 0;
    return Math.round(entry.adjustment * 10) / 10;
  }

  /**
   * Apply one accept/refuse outcome to a hist map (immutable-ish mutate of copy).
   * Returns the updated hist object.
   */
  function applyOutcome(hist, serviceType, accepted) {
    var next = hist && typeof hist === "object" ? Object.assign({}, hist) : {};
    var prev = next[serviceType] || { adjustment: 0, samples: 0 };
    var e = {
      adjustment: Number(prev.adjustment) || 0,
      samples: Number(prev.samples) || 0
    };
    e.samples++;
    if (!accepted) {
      e.adjustment = (e.adjustment * (e.samples - 1) + 2) / e.samples;
    } else {
      e.adjustment = (e.adjustment * (e.samples - 1) - 0.3) / e.samples;
    }
    next[serviceType] = e;
    return next;
  }

  /**
   * params: { km, serviceType, isUrgent, density, load, histAdj }
   * density/load/histAdj are injected so tests stay deterministic.
   */
  function calculateDynamicPrice(params) {
    params = params || {};
    var km = parseFloat(params.km) || 0;
    var serviceType = params.serviceType || "standard";
    var isUrgent = !!params.isUrgent;
    var density = params.density || "normal";
    var load = params.load || "normal";
    var histAdj = Number(params.histAdj) || 0;

    var steps = [];
    var price = BASE_PRICE;
    steps.push({ label: "Base", value: BASE_PRICE });

    if (km > KM_THRESHOLD) {
      var distAdj = Math.round((km - KM_THRESHOLD) * KM_RATE * 100) / 100;
      price += distAdj;
      steps.push({ label: "Distance (" + Math.round(km) + " km)", value: +distAdj });
    }

    var densityAdj = 0;
    if (density === "dense") {
      densityAdj = -1;
      steps.push({ label: "Tournée dense", value: -1 });
    } else if (density === "empty") {
      densityAdj = 2;
      steps.push({ label: "Tournée vide", value: +2 });
    }
    price += densityAdj;

    var urgencyAdj = 0;
    if (isUrgent || serviceType === "prio") {
      urgencyAdj = 5;
      steps.push({ label: "Urgent", value: +5 });
    } else if (serviceType === "express" || serviceType === "same_day") {
      urgencyAdj = 10;
      steps.push({
        label: serviceType === "same_day" ? "Same Day" : "Express",
        value: +10
      });
    } else if (serviceType === "vinologue") {
      urgencyAdj = 4;
      steps.push({ label: "Vinologue", value: +4 });
    } else if (serviceType === "eco") {
      urgencyAdj = -1;
      steps.push({ label: "Eco", value: -1 });
    }
    price += urgencyAdj;

    var loadAdj = 0;
    if (load === "high") {
      loadAdj = 2;
      steps.push({ label: "Forte activité", value: +2 });
    } else if (load === "low") {
      loadAdj = -1;
      steps.push({ label: "Faible activité", value: -1 });
    }
    price += loadAdj;

    if (histAdj !== 0) {
      price += histAdj;
      steps.push({ label: "Correction historique", value: histAdj });
    }

    price = Math.max(price, MIN_PRICE);
    price = Math.round(price * 2) / 2; // round to 0.50

    return {
      price: price,
      steps: steps,
      load: load,
      density: density,
      breakdown: steps
        .map(function (s) {
          return s.label + " " + (s.value >= 0 ? "+" : "") + s.value + " CHF";
        })
        .join(" · ")
    };
  }

  return {
    BASE_PRICE: BASE_PRICE,
    MIN_PRICE: MIN_PRICE,
    KM_THRESHOLD: KM_THRESHOLD,
    KM_RATE: KM_RATE,
    getSystemLoadFromCounts: getSystemLoadFromCounts,
    getTourDensityFromCount: getTourDensityFromCount,
    historyAdjustment: historyAdjustment,
    applyOutcome: applyOutcome,
    calculateDynamicPrice: calculateDynamicPrice
  };
});
