/**
 * Colixo admin devis quote helpers.
 * Pure — safe to unit-test in Node without a browser.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoDevisPricing = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULT_PRICING = {
    standard: {
      weight_0_2: 8.5,
      weight_2_10: 11.5,
      weight_10_30: 20.5,
      weight_30_plus: 29.0,
      distance_rate: 1.5,
      floor_rate: 1.0,
      stop_rate: 3.0,
      forfait_0_30: 18.0,
      priority_rate: 1.0,
      express_rate: 5.0,
      urgent_rate: 10.0,
      super_urgent_rate: 15.0,
      call_before_rate: 2.0,
      cod_rate: 4.0,
      night_rate: 25.0,
      fragile_rate: 6.0,
      weekend_rate: 8.0,
      wine_handling_rate: 5.0,
      combined_discount_percent: 8
    },
    vinologue: {
      weight_0_2: 9.5,
      weight_2_10: 13.0,
      weight_10_30: 23.5,
      weight_30_plus: 32.0,
      distance_rate: 1.8,
      floor_rate: 1.5,
      stop_rate: 3.5,
      forfait_0_30: 22.0,
      priority_rate: 1.5,
      express_rate: 6.0,
      urgent_rate: 12.0,
      super_urgent_rate: 18.0,
      call_before_rate: 2.0,
      cod_rate: 4.0,
      night_rate: 28.0,
      fragile_rate: 7.0,
      weekend_rate: 10.0,
      wine_handling_rate: 8.0,
      combined_discount_percent: 6
    }
  };

  var DEFAULT_AI = {
    markup_cap_percent: 15,
    discount_cap_percent: 10,
    distance_threshold_km: 30
  };

  function num(value) {
    var n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function round2(value) {
    return Number(num(value).toFixed(2));
  }

  function getPricingTable(settings, family) {
    var pricing = (settings && settings.pricing) || DEFAULT_PRICING;
    return pricing[family] || pricing.standard || DEFAULT_PRICING.standard;
  }

  function calculateBasePrice(order, settings) {
    order = order || {};
    var options = order.options || {};
    var table = getPricingTable(settings, order.tariff_family);
    var parts = [];
    var total = 0;

    function add(label, value) {
      var safe = round2(value);
      total += safe;
      parts.push({ label: label, amount: safe });
    }

    var weightKg = num(order.weight_kg);
    if (options.use_forfait_0_30 && weightKg <= 30) {
      add("Forfait 0–30 kg", table.forfait_0_30);
      if (options.include_pickup_0_30) {
        add("Enlèvement forfait 0–30 kg", table.forfait_0_30);
      }
    } else {
      var weightBase = 0;
      if (weightKg <= 2) weightBase = table.weight_0_2;
      else if (weightKg <= 10) weightBase = table.weight_2_10;
      else if (weightKg <= 30) weightBase = table.weight_10_30;
      else {
        weightBase =
          table.weight_30_plus +
          (weightKg - 30) * Math.max(num(table.distance_rate) * 0.25, 0.4);
      }
      add("Base poids (" + weightKg + " kg)", weightBase);
    }

    var distanceKm = num(order.distance_km);
    if (distanceKm > 0) {
      add("Distance (" + distanceKm + " km)", distanceKm * num(table.distance_rate));
    }

    var floors = num(order.floors);
    if (floors > 0) add("Étages (" + floors + ")", floors * num(table.floor_rate));

    var extraStops = num(order.extra_stops);
    if (extraStops > 0) {
      add("Stops additionnels (" + extraStops + ")", extraStops * num(table.stop_rate));
    }

    if (order.service_level === "priority") add("Supplément prioritaire", table.priority_rate);
    if (order.service_level === "express") add("Supplément express", table.express_rate);
    if (order.service_level === "urgent") add("Supplément urgent", table.urgent_rate);
    if (order.service_level === "super_urgent") {
      add("Supplément super urgent", table.super_urgent_rate);
    }

    if (options.call_before) add("Appel avant livraison", table.call_before_rate);
    if (options.cod) add("Encaissement", table.cod_rate);
    if (options.night) add("Livraison de nuit", table.night_rate);
    if (options.fragile) add("Handling fragile", table.fragile_rate);
    if (options.weekend) add("Livraison week-end", table.weekend_rate);
    if (order.package_type === "wine") add("Manipulation vin / cave", table.wine_handling_rate);

    if (options.combined) {
      var discount = round2(total * (num(table.combined_discount_percent) / 100));
      total -= discount;
      parts.push({
        label: "Remise tournée combinée (" + table.combined_discount_percent + "%)",
        amount: -discount
      });
    }

    total = Math.max(round2(total), 0);
    var dailyRevenue = round2(total * Math.max(num(order.packages_per_day), 0));
    var monthlyRevenue = round2(
      dailyRevenue * Math.max(num(order.working_days_per_month), 0)
    );

    return {
      total: total,
      dailyRevenue: dailyRevenue,
      monthlyRevenue: monthlyRevenue,
      breakdown: parts
    };
  }

  function buildAiFallback(order, basePricing, context) {
    order = order || {};
    basePricing = basePricing || {};
    context = context || {};
    var options = order.options || {};
    var aiCfg = Object.assign({}, DEFAULT_AI, context.ai || {});
    var client = context.client || null;
    var reasons = [];
    var deltaPercent = 0;

    if (order.service_level === "urgent" || order.service_level === "super_urgent") {
      deltaPercent += 6;
      reasons.push(
        "Urgence élevée, tension opérationnelle probable et disponibilité chauffeur plus rare."
      );
    }
    if (num(order.distance_km) >= num(aiCfg.distance_threshold_km)) {
      deltaPercent += 4;
      reasons.push(
        "Distance au-dessus du seuil sensible, exposition coût/temps plus forte."
      );
    }
    if (options.night || options.weekend) {
      deltaPercent += 4;
      reasons.push(
        "Créneau atypique, valeur perçue supérieure et contrainte planning renforcée."
      );
    }
    if (options.combined) {
      deltaPercent -= 3;
      reasons.push(
        "Tournée combinée détectée, possibilité de partager une partie des coûts et d’accepter une légère remise."
      );
    }
    if (client && client.ai_sensitivity === "conversion_first") {
      deltaPercent -= 2;
      reasons.push(
        "Client orienté conversion: l’IA limite la hausse pour préserver le taux d’acceptation."
      );
    }
    if (client && client.ai_sensitivity === "margin_first") {
      deltaPercent += 2;
      reasons.push(
        "Client orienté marge: l’IA défend un positionnement prix plus ferme."
      );
    }

    var markupCap = Math.min(
      num((client && client.markup_cap_percent) || aiCfg.markup_cap_percent),
      100
    );
    var discountCap = Math.min(
      num((client && client.discount_cap_percent) || aiCfg.discount_cap_percent),
      100
    );
    deltaPercent = Math.max(deltaPercent, -discountCap);
    deltaPercent = Math.min(deltaPercent, markupCap);

    var recommendedPrice = round2(num(basePricing.total) * (1 + deltaPercent / 100));
    var confidence = Math.max(0.45, Math.min(0.88, 0.62 + Math.abs(deltaPercent) / 50));

    if (!reasons.length) {
      reasons.push(
        "Aucun signal tarifaire fort détecté: maintien proche du calcul métier recommandé."
      );
    }

    return {
      recommended_price: recommendedPrice,
      confidence: confidence,
      adjustment_percent: round2(deltaPercent),
      summary:
        deltaPercent > 0
          ? "L’IA recommande une légère hausse pour protéger la marge sur cette mission."
          : deltaPercent < 0
            ? "L’IA recommande une légère remise contrôlée pour soutenir la conversion."
            : "L’IA recommande de rester aligné avec le calcul métier.",
      reasons: reasons,
      source: "heuristic_fallback"
    };
  }

  return {
    DEFAULT_PRICING: DEFAULT_PRICING,
    DEFAULT_AI: DEFAULT_AI,
    num: num,
    round2: round2,
    getPricingTable: getPricingTable,
    calculateBasePrice: calculateBasePrice,
    buildAiFallback: buildAiFallback
  };
});
