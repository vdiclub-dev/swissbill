/**
 * Pure dispatch tour profit helpers.
 * Safe to unit-test in Node without a browser or ColixoDispatch.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoDispatchProfit = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var KM_COST = 0.25; // CHF/km (electric vehicle)
  var FIXED_COST = 20; // CHF fixed per tour
  var TIME_CHF_PER_H = 25; // CHF/hr (driver time)
  var AVG_SPEED = 35; // km/h average urban delivery speed
  var FALLBACK_PRICE = {
    same_day: 35,
    express: 25,
    prio: 18,
    vinologue: 16,
    standard: 12,
    eco: 9
  };
  var DEPOT = { lat: 46.8006, lng: 6.7611 }; // Yvonand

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

  /** Round-trip km: depot → stops → depot. External-carrier missions excluded. */
  function realRouteKm(missions) {
    var list = Array.isArray(missions) ? missions : [];
    var internal = list.filter(function (m) {
      return !m.external_carrier_name;
    });
    var geo = internal.filter(function (m) {
      return m.delivery_lat && m.delivery_lng;
    });
    if (!geo.length) {
      return internal.reduce(function (s, m) {
        return s + (parseFloat(m.distance_km) || 8);
      }, 0);
    }
    var km = 0;
    km += haversine(
      DEPOT.lat,
      DEPOT.lng,
      parseFloat(geo[0].delivery_lat),
      parseFloat(geo[0].delivery_lng)
    );
    for (var i = 0; i < geo.length - 1; i++) {
      km += haversine(
        parseFloat(geo[i].delivery_lat),
        parseFloat(geo[i].delivery_lng),
        parseFloat(geo[i + 1].delivery_lat),
        parseFloat(geo[i + 1].delivery_lng)
      );
    }
    km += haversine(
      parseFloat(geo[geo.length - 1].delivery_lat),
      parseFloat(geo[geo.length - 1].delivery_lng),
      DEPOT.lat,
      DEPOT.lng
    );
    return km;
  }

  function missionRevenue(m) {
    var p = parseFloat(m.price_chf);
    if (!isNaN(p) && p > 0) return p;
    var type = m.service_type || m.speed || "standard";
    var qty = parseInt(m.quantity, 10) || 1;
    return (FALLBACK_PRICE[type] || 12) * qty;
  }

  function calculateMissionCost(mission) {
    if (mission.external_carrier_name) {
      return parseFloat(mission.external_carrier_price) || 0;
    }
    var km = parseFloat(mission.distance_km) || 8;
    var kmCost = km * KM_COST;
    var timeCost = (km / AVG_SPEED) * TIME_CHF_PER_H;
    return Math.round((kmCost + timeCost) * 100) / 100;
  }

  function calculateTourProfit(missions) {
    if (!missions || !missions.length) return null;

    var revenue = missions.reduce(function (s, m) {
      return s + missionRevenue(m);
    }, 0);

    var extCost = missions.reduce(function (s, m) {
      return s + (m.external_carrier_name ? parseFloat(m.external_carrier_price) || 0 : 0);
    }, 0);

    var km = realRouteKm(missions);
    var kmCost = km * KM_COST;
    var timeCost = (km / AVG_SPEED) * TIME_CHF_PER_H;

    var hasInternal = missions.some(function (m) {
      return !m.external_carrier_name;
    });
    var cost = (hasInternal ? FIXED_COST : 0) + kmCost + timeCost + extCost;

    var profit = revenue - cost;
    var marginPercent = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;

    return {
      revenue: Math.round(revenue * 100) / 100,
      cost: Math.round(cost * 100) / 100,
      profit: Math.round(profit * 100) / 100,
      marginPercent: marginPercent,
      km: Math.round(km),
      missionCount: missions.length
    };
  }

  function suggestPrice(mission, tourContext) {
    var km = parseFloat(mission.distance_km) || 8;
    var type = mission.service_type || mission.speed || "standard";
    var qty = parseInt(mission.quantity, 10) || 1;

    var density =
      tourContext && tourContext.km > 0
        ? tourContext.missionCount / tourContext.km
        : 0.05;

    var missions = tourContext ? Math.max(tourContext.missionCount, 1) : 5;
    var missionFixed = FIXED_COST / missions;
    var missionCost = km * KM_COST + (km / AVG_SPEED) * TIME_CHF_PER_H + missionFixed;

    var targetMargin = 1.35;
    var densityFactor = density > 0.15 ? 0.88 : density > 0.08 ? 1.0 : 1.28;
    var typeMultiplier =
      {
        same_day: 1.9,
        express: 1.6,
        prio: 1.35,
        vinologue: 1.2,
        standard: 1.0,
        eco: 0.78
      }[type] || 1.0;

    var suggested = missionCost * targetMargin * densityFactor * typeMultiplier * qty;
    return Math.max(Math.ceil(suggested * 2) / 2, FALLBACK_PRICE[type] || 12);
  }

  function profitClass(marginPercent) {
    if (marginPercent >= 30) return "profit-good";
    if (marginPercent >= 0) return "profit-ok";
    return "profit-bad";
  }

  return {
    KM_COST: KM_COST,
    FIXED_COST: FIXED_COST,
    TIME_CHF_PER_H: TIME_CHF_PER_H,
    AVG_SPEED: AVG_SPEED,
    FALLBACK_PRICE: FALLBACK_PRICE,
    DEPOT: DEPOT,
    haversine: haversine,
    realRouteKm: realRouteKm,
    missionRevenue: missionRevenue,
    calculateMissionCost: calculateMissionCost,
    calculateTourProfit: calculateTourProfit,
    suggestPrice: suggestPrice,
    profitClass: profitClass
  };
});
