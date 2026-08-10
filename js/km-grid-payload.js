/**
 * Admin host/baggage km-grid helpers.
 * Pure parsing + payload shaping for partner portal distance tariffs.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoKmGridPayload = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULT_KM_GRID = [
    { from: 0, up_to: 10, price: 29 },
    { from: 10, up_to: 30, price: 49 },
    { from: 30, up_to: 70, price: 79 },
    { from: 70, up_to: 120, price: 119 }
  ];

  var PORTAL_SUPPLEMENT_PRESET = [
    "Bagage supplémentaire même trajet: +10 à +15 CHF",
    "Bagage lourd 23 à 30 kg: +15 CHF",
    "Créneau horaire précis: +15 CHF",
    "Livraison express selon disponibilité: +40 à +60 CHF"
  ];

  function parseLocaleNumber(value) {
    if (value == null || value === "") return NaN;
    return parseFloat(String(value).replace(",", "."));
  }

  function normalizeKmGridRows(rows) {
    var list = Array.isArray(rows) ? rows : [];
    var normalized = [];
    list.forEach(function (row, index) {
      if (!row) return;
      var from = parseLocaleNumber(
        row.from != null && row.from !== "" ? row.from : ""
      );
      var upTo = parseLocaleNumber(
        row.up_to != null && row.up_to !== ""
          ? row.up_to
          : row.to != null
            ? row.to
            : ""
      );
      var price = parseLocaleNumber(
        row.price != null && row.price !== ""
          ? row.price
          : row.amount != null
            ? row.amount
            : row.fixed_price_chf != null
              ? row.fixed_price_chf
              : row.rate != null
                ? row.rate
                : ""
      );
      if (!Number.isFinite(upTo) || !Number.isFinite(price) || price <= 0) return;
      normalized.push({
        from: Number.isFinite(from)
          ? from
          : normalized.length
            ? normalized[normalized.length - 1].up_to
            : index
              ? Number(list[index - 1] && list[index - 1].up_to) || 0
              : 0,
        up_to: upTo,
        price: price
      });
    });
    return normalized.sort(function (a, b) {
      return Number(a.up_to) - Number(b.up_to);
    });
  }

  function kmGridRowsFromConfig(kmPricing, fallbackRows) {
    var defaults =
      Array.isArray(fallbackRows) && fallbackRows.length
        ? fallbackRows
        : DEFAULT_KM_GRID;
    var profile =
      (kmPricing &&
        kmPricing.profiles &&
        (kmPricing.profiles.delivery ||
          kmPricing.profiles.pickup ||
          Object.values(kmPricing.profiles || {})[0])) ||
      null;
    var tiers =
      Array.isArray(profile && profile.tiers) && profile.tiers.length
        ? profile.tiers
        : defaults;
    return tiers.map(function (row, index) {
      return {
        from:
          row.from != null && row.from !== ""
            ? Number(row.from)
            : index
              ? Number(tiers[index - 1] && tiers[index - 1].up_to) || 0
              : 0,
        up_to:
          row.up_to != null && row.up_to !== "" ? Number(row.up_to) : "",
        price: Number(
          row.price != null
            ? row.price
            : row.amount != null
              ? row.amount
              : row.fixed_price_chf != null
                ? row.fixed_price_chf
                : row.rate != null
                  ? row.rate
                  : 0
        )
      };
    });
  }

  /**
   * Persist shape used by admin "Offre partenaire hôte" km grid.
   */
  function buildKmPricingPayload(rows, options) {
    options = options || {};
    var tiers = normalizeKmGridRows(rows);
    var supplements = Array.isArray(options.supplements)
      ? options.supplements
      : PORTAL_SUPPLEMENT_PRESET;
    var label = options.label || "Offre partenaire hôte";
    var preset = options.preset || "host_partner_baggage_2026";
    return {
      mode: "fixed_tier",
      km_only: true,
      service_match_required: false,
      default_profile: "delivery",
      delivery_profile: "delivery",
      pickup_profile: "delivery",
      preset: preset,
      supplements: supplements,
      profiles: {
        delivery: {
          label: label,
          mode: "fixed_tier",
          km_only: true,
          tiers: tiers
        }
      }
    };
  }

  return {
    DEFAULT_KM_GRID: DEFAULT_KM_GRID,
    PORTAL_SUPPLEMENT_PRESET: PORTAL_SUPPLEMENT_PRESET,
    parseLocaleNumber: parseLocaleNumber,
    normalizeKmGridRows: normalizeKmGridRows,
    kmGridRowsFromConfig: kmGridRowsFromConfig,
    buildKmPricingPayload: buildKmPricingPayload
  };
});
