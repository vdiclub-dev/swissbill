/**
 * Admin new-transport estimate engine (base + km + kg + surcharges).
 * Pure — DOM stays in new-transport.html; math is covered here.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoNewTransportPricing = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULTS = {
    BASE: 18,
    PER_KM: 1.8,
    PER_KG: 0.5,
    URGENT_PCT: 0.8,
    NIGHT_PCT: 0.3,
    EXPRESS_FLAT: 15,
    SAME_DAY_FLAT: 25,
    FLOOR: 25
  };

  function roundUpTo005(price) {
    return Math.ceil(Number(price) * 20) / 20;
  }

  /**
   * @param {object} input
   * @param {number} input.distanceKm
   * @param {number} [input.weightKg]
   * @param {string} [input.priority] 'urgent' | other
   * @param {boolean} [input.nightDelivery]
   * @param {string} [input.serviceType] 'express' | 'same_day' | other
   */
  function computeNewTransportPrice(input) {
    input = input || {};
    var distanceKm = Number(input.distanceKm);
    if (!Number.isFinite(distanceKm)) {
      return null;
    }
    var weightKg = Number(input.weightKg) || 0;
    var price = DEFAULTS.BASE;
    var kmCost = distanceKm * DEFAULTS.PER_KM;
    var kgCost = weightKg * DEFAULTS.PER_KG;
    price += kmCost + kgCost;

    var urgentSurcharge = 0;
    var nightSurcharge = 0;
    var serviceSurcharge = 0;

    if (input.priority === "urgent") {
      urgentSurcharge = price * DEFAULTS.URGENT_PCT;
      price += urgentSurcharge;
    }
    if (input.nightDelivery) {
      nightSurcharge = price * DEFAULTS.NIGHT_PCT;
      price += nightSurcharge;
    }
    if (input.serviceType === "express") {
      serviceSurcharge = DEFAULTS.EXPRESS_FLAT;
      price += serviceSurcharge;
    } else if (input.serviceType === "same_day") {
      serviceSurcharge = DEFAULTS.SAME_DAY_FLAT;
      price += serviceSurcharge;
    }

    price = Math.max(price, DEFAULTS.FLOOR);
    price = roundUpTo005(price);

    return {
      price: price,
      base: DEFAULTS.BASE,
      kmCost: kmCost,
      kgCost: kgCost,
      urgentSurcharge: urgentSurcharge,
      nightSurcharge: nightSurcharge,
      serviceSurcharge: serviceSurcharge
    };
  }

  return {
    DEFAULTS: DEFAULTS,
    roundUpTo005: roundUpTo005,
    computeNewTransportPrice: computeNewTransportPrice
  };
});
