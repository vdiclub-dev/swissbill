/**
 * Shared km / variable tariff helpers used by the client portal.
 * Pure functions — safe to unit-test in Node without a browser.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoKmPricing = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function firstFiniteNumber() {
    for (var i = 0; i < arguments.length; i++) {
      var value = arguments[i];
      if (value == null || value === "") continue;
      var n = Number(value);
      if (Number.isFinite(n)) return n;
    }
    return 0;
  }

  function normalizeLabelHints(labelHints) {
    return String(labelHints || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  /**
   * Resolve the km pricing mode used by the portal estimator.
   * Default is single_rate (whole-distance × bracket rate), not progressive.
   */
  function normalizeKmPricingMode(mode, config, profile, labelHints) {
    config = config || {};
    profile = profile || {};
    var raw = String(mode || "").trim().toLowerCase();
    var labels = normalizeLabelHints(
      labelHints ||
        [config.label, profile.label].filter(Boolean).join(" ")
    );
    var rateApplication = String(
      profile.rate_application ||
        config.rate_application ||
        profile.rate_mode ||
        config.rate_mode ||
        ""
    )
      .trim()
      .toLowerCase();

    if (raw === "fixed_tier" || raw === "fixed" || raw === "flat_tier") return "fixed_tier";
    if (
      raw === "single_rate" ||
      raw === "bracket" ||
      raw === "tier_rate" ||
      raw === "distance_rate" ||
      raw === "rate_by_distance" ||
      raw === "whole_distance"
    ) {
      return "single_rate";
    }
    if (
      rateApplication === "single_rate" ||
      rateApplication === "whole_distance" ||
      rateApplication === "rate_by_distance"
    ) {
      return "single_rate";
    }
    if (labels.indexOf("panzella") !== -1) return "single_rate";
    if (raw === "progressive" || raw === "tranche" || raw === "cumulative") return "progressive";
    return "single_rate";
  }

  function calculateTieredKmCost(distance, tiers, mode) {
    if (mode == null) mode = "single_rate";
    if (distance == null || !Number.isFinite(Number(distance)) || !Array.isArray(tiers)) {
      return { cost: 0, segments: [] };
    }
    var pricingMode = normalizeKmPricingMode(mode);
    var isFixedTier = pricingMode === "fixed_tier";
    var normalizedTiers = tiers
      .map(function (tier) {
        return {
          from: tier.from != null && tier.from !== "" ? Number(tier.from) : null,
          up_to: tier.up_to != null && tier.up_to !== "" ? Number(tier.up_to) : Infinity,
          rate: isFixedTier
            ? firstFiniteNumber(tier.rate, tier.price_per_km, tier.km_rate, tier.prix_km)
            : firstFiniteNumber(
                tier.rate,
                tier.price_per_km,
                tier.price_per_km_chf,
                tier.km_rate,
                tier.prix_km,
                tier.price
              ),
          price: isFixedTier
            ? firstFiniteNumber(tier.fixed_price_chf, tier.amount, tier.price)
            : firstFiniteNumber(tier.fixed_price_chf, tier.amount)
        };
      })
      .filter(function (tier) {
        return Number.isFinite(tier.up_to) || tier.up_to === Infinity;
      })
      .sort(function (a, b) {
        return a.up_to - b.up_to;
      });

    if (isFixedTier) {
      var distFixed = Number(distance);
      var selectedFixed = normalizedTiers.find(function (tier) {
        return distFixed <= tier.up_to;
      });
      if (!selectedFixed) {
        var last = normalizedTiers[normalizedTiers.length - 1];
        return {
          cost: 0,
          segments: [],
          outOfRange: true,
          maxDistance: last && last.up_to === Infinity ? null : last && last.up_to
        };
      }
      var fixedAmount = Math.round(Number(selectedFixed.price || 0) * 100) / 100;
      return {
        cost: fixedAmount,
        segments: [
          {
            from: selectedFixed.from,
            up_to: selectedFixed.up_to === Infinity ? null : selectedFixed.up_to,
            km: Math.round(distFixed * 10) / 10,
            rate: 0,
            price: fixedAmount,
            amount: fixedAmount
          }
        ]
      };
    }

    if (pricingMode === "single_rate") {
      var dist = Number(distance);
      var selected =
        normalizedTiers.find(function (tier) {
          return dist <= tier.up_to;
        }) || normalizedTiers[normalizedTiers.length - 1];
      var rate = Number((selected && selected.rate) || 0);
      var amount = rate > 0 ? Math.round(dist * rate * 100) / 100 : 0;
      return {
        cost: amount,
        segments: selected
          ? [
              {
                from: selected.from,
                up_to: selected.up_to === Infinity ? null : selected.up_to,
                km: Math.round(dist * 10) / 10,
                rate: rate,
                amount: amount
              }
            ]
          : []
      };
    }

    var remaining = Number(distance);
    var previousLimit = 0;
    var cost = 0;
    var segments = [];
    normalizedTiers.forEach(function (tier) {
      if (remaining <= 0) return;
      var hasLimit = tier.up_to !== Infinity;
      var limit = hasLimit ? tier.up_to : Infinity;
      var width = Math.max(0, Math.min(remaining, limit - previousLimit));
      var progressiveRate = tier.rate;
      if (width > 0 && progressiveRate > 0) {
        var segmentAmount = Math.round(width * progressiveRate * 100) / 100;
        cost += segmentAmount;
        segments.push({
          from: previousLimit,
          up_to: hasLimit ? limit : null,
          km: Math.round(width * 10) / 10,
          rate: progressiveRate,
          amount: segmentAmount
        });
      }
      remaining -= width;
      previousLimit = hasLimit ? limit : previousLimit;
    });
    return { cost: Math.round(cost * 100) / 100, segments: segments };
  }

  function calculateRuleKmCost(settings, distance) {
    var includedKm = Number((settings && settings.includedKm) || 0);
    var extraKmRate = Number((settings && settings.extraKmRate) || 0);
    var pricePerKm = Number((settings && settings.pricePerKm) || 0);
    if (distance == null || !Number.isFinite(Number(distance))) {
      return {
        includedKm: includedKm,
        extraKmRate: extraKmRate,
        pricePerKm: pricePerKm,
        extraKm: 0,
        kmCost: 0,
        priceMode: pricePerKm > 0 ? "per_km" : "extra_km"
      };
    }
    var billableKm =
      includedKm > 0
        ? Math.max(0, Math.round((Number(distance) - includedKm) * 10) / 10)
        : Number(distance);
    if (pricePerKm > 0) {
      return {
        includedKm: includedKm,
        extraKmRate: extraKmRate,
        pricePerKm: pricePerKm,
        extraKm: Math.round(billableKm * 10) / 10,
        kmCost: Math.round(billableKm * pricePerKm * 100) / 100,
        priceMode: "per_km"
      };
    }
    var extraKm = includedKm > 0 ? billableKm : 0;
    return {
      includedKm: includedKm,
      extraKmRate: extraKmRate,
      pricePerKm: pricePerKm,
      extraKm: extraKm,
      kmCost: extraKm > 0 && extraKmRate > 0 ? Math.round(extraKm * extraKmRate * 100) / 100 : 0,
      priceMode: "extra_km"
    };
  }

  /**
   * Portal / admin variable tariff calculator:
   * unit = base + (increment_par_kg × kg); total = unit × quantity.
   */
  function calculateVariableLinePrice(base, incrementPerKg, weightKg, quantity) {
    var unitBase = firstFiniteNumber(base);
    var incr = firstFiniteNumber(incrementPerKg);
    var kg = firstFiniteNumber(weightKg);
    var qty = Math.max(1, parseInt(quantity, 10) || 1);
    if (incr <= 0 || kg <= 0) {
      return { unitPrice: null, total: null, quantity: qty };
    }
    var unitPrice = Math.round((unitBase + incr * kg) * 100) / 100;
    var total = Math.round(unitPrice * qty * 100) / 100;
    return { unitPrice: unitPrice, total: total, quantity: qty };
  }

  /** Pick the highest poids_min band that still covers the given weight. */
  function bestProdForPoids(prods, poids) {
    var list = Array.isArray(prods) ? prods.slice() : [];
    if (!list.length) return null;
    var weight = firstFiniteNumber(poids);
    var eligible = list.filter(function (p) {
      return weight >= Number(p.poids_min || 0);
    });
    var src = eligible.length ? eligible : list;
    return src.sort(function (a, b) {
      return Number(b.poids_min || 0) - Number(a.poids_min || 0);
    })[0];
  }

  return {
    firstFiniteNumber: firstFiniteNumber,
    normalizeKmPricingMode: normalizeKmPricingMode,
    calculateTieredKmCost: calculateTieredKmCost,
    calculateRuleKmCost: calculateRuleKmCost,
    calculateVariableLinePrice: calculateVariableLinePrice,
    bestProdForPoids: bestProdForPoids
  };
});
