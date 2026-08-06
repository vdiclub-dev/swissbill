/**
 * Pure Poste comparison helpers used by the public pricing simulator.
 * Safe to unit-test in Node without a browser or map/network.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoPosteComparison = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var POSTE_COMPARISON_TARIFFS = [
    {
      id: "economique",
      label: "Economique",
      tiers: [
        { label: "Jusqu’à 2 kg", maxWeight: 2, price: 9.0 },
        { label: "Jusqu’à 10 kg", maxWeight: 10, price: 12.0 },
        { label: "Jusqu’à 30 kg", maxWeight: 30, price: 21.0 },
        { label: "Encombrant", maxWeight: Infinity, price: 31.0 }
      ]
    },
    {
      id: "priority",
      label: "PostPac Priority",
      tiers: [
        { label: "Jusqu’à 2 kg", maxWeight: 2, price: 10.5 },
        { label: "Jusqu’à 10 kg", maxWeight: 10, price: 13.5 },
        { label: "Jusqu’à 30 kg", maxWeight: 30, price: 22.5 },
        { label: "Encombrant", maxWeight: Infinity, price: 32.5 }
      ]
    },
    {
      id: "express",
      label: "Express",
      tiers: [
        { label: "Jusqu’à 2 kg", maxWeight: 2, price: 17.0 },
        { label: "Jusqu’à 10 kg", maxWeight: 10, price: 23.0 },
        { label: "Jusqu’à 30 kg", maxWeight: 30, price: 29.0 },
        { label: "Encombrant", maxWeight: Infinity, price: 38.0 }
      ]
    }
  ];

  function roundToFiveCents(amount) {
    return Math.round(Number(amount) * 20) / 20;
  }

  function getComparablePosteTariffId(tariff) {
    var value = (tariff && (tariff.id || "") + " " + (tariff.label || "")).toLowerCase();
    if (value.indexOf("express") !== -1) return "express";
    if (value.indexOf("prio") !== -1 || value.indexOf("24") !== -1) return "priority";
    return "economique";
  }

  function getPosteTierForWeight(weightKg, posteTariff) {
    var tiers = posteTariff && posteTariff.tiers ? posteTariff.tiers : [];
    if (!tiers.length) return { label: "", maxWeight: Infinity, price: 0 };
    var weight = Number(weightKg);
    if (!Number.isFinite(weight)) weight = 0;
    return tiers.find(function (tier) {
      return weight <= tier.maxWeight;
    }) || tiers[tiers.length - 1];
  }

  function calculatePosteComparison(billableWeight, colixoPrice, tariff, tariffs) {
    var table = tariffs || POSTE_COMPARISON_TARIFFS;
    var selectedPosteTariffId = getComparablePosteTariffId(tariff);
    var references = table.map(function (posteTariff) {
      var tier = getPosteTierForWeight(billableWeight, posteTariff);
      return {
        id: posteTariff.id,
        label: posteTariff.label,
        tierLabel: tier.label,
        price: tier.price
      };
    });
    var selected = references.find(function (reference) {
      return reference.id === selectedPosteTariffId;
    }) || references[0];

    return {
      selected: selected,
      references: references,
      difference: roundToFiveCents(Number(colixoPrice) - (selected ? selected.price : 0))
    };
  }

  return {
    POSTE_COMPARISON_TARIFFS: POSTE_COMPARISON_TARIFFS,
    roundToFiveCents: roundToFiveCents,
    getComparablePosteTariffId: getComparablePosteTariffId,
    getPosteTierForWeight: getPosteTierForWeight,
    calculatePosteComparison: calculatePosteComparison
  };
});
