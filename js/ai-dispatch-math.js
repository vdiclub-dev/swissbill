/**
 * Pure AI-dispatch geometry / tour-score helpers.
 * Safe to unit-test in Node without a browser / Supabase.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoAiDispatchMath = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULT_DEPOT = { lat: 46.8006, lng: 6.7611 }; // Yvonand
  var DEFAULT_MAX_ORDERS = 20;
  var DEFAULT_MAX_KM = 200;

  function toFiniteNumber(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function haversine(lat1, lng1, lat2, lng2) {
    var R = 6371;
    var dLat = ((lat2 - lat1) * Math.PI) / 180;
    var dLng = ((lng2 - lng1) * Math.PI) / 180;
    var a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /**
   * Round-trip depot → stops → depot km, rounded to nearest km.
   */
  function routeKm(orders, depot) {
    depot = depot || DEFAULT_DEPOT;
    orders = Array.isArray(orders) ? orders : [];
    var km = 0;
    var i;
    for (i = 0; i < orders.length - 1; i++) {
      km += haversine(
        parseFloat(orders[i].delivery_lat),
        parseFloat(orders[i].delivery_lng),
        parseFloat(orders[i + 1].delivery_lat),
        parseFloat(orders[i + 1].delivery_lng)
      );
    }
    if (orders.length > 0) {
      km += haversine(
        depot.lat,
        depot.lng,
        parseFloat(orders[0].delivery_lat),
        parseFloat(orders[0].delivery_lng)
      );
      km += haversine(
        parseFloat(orders[orders.length - 1].delivery_lat),
        parseFloat(orders[orders.length - 1].delivery_lng),
        depot.lat,
        depot.lng
      );
    }
    return Math.round(km);
  }

  /**
   * Tour score 0–100 from fill (orders), km efficiency, and density.
   */
  function computeScore(orders, km, opts) {
    opts = opts || {};
    var maxOrders = toFiniteNumber(opts.maxOrders, DEFAULT_MAX_ORDERS);
    var maxKm = toFiniteNumber(opts.maxKm, DEFAULT_MAX_KM);
    var list = Array.isArray(orders) ? orders : [];
    if (!list.length) return 0;

    var fill = Math.min(list.length / maxOrders, 1) * 35;
    var distance = toFiniteNumber(km, 0);
    var kmEff =
      distance > 0 ? Math.max(0, 1 - distance / maxKm) * 35 : 35;
    var density =
      distance > 0
        ? Math.min(list.length / (distance / 12), 1) * 30
        : 0;
    return Math.round(fill + kmEff + density);
  }

  function scoreBadge(score) {
    var s = toFiniteNumber(score, 0);
    if (s >= 75) return { cls: "score-a", label: s + "%" };
    if (s >= 50) return { cls: "score-b", label: s + "%" };
    return { cls: "score-c", label: s + "%" };
  }

  return {
    DEFAULT_DEPOT: DEFAULT_DEPOT,
    DEFAULT_MAX_ORDERS: DEFAULT_MAX_ORDERS,
    DEFAULT_MAX_KM: DEFAULT_MAX_KM,
    haversine: haversine,
    routeKm: routeKm,
    computeScore: computeScore,
    scoreBadge: scoreBadge
  };
});
