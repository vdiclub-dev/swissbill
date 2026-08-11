/**
 * Client portal helpers for km-service classification and night surcharge.
 * Pure functions — safe to unit-test in Node without a browser.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoPortalServicePricing = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var OPT_PREFIX = ["OPT", "SUP", "OPTION"];

  function tariffExactRef(value) {
    return String(value || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "-");
  }

  function normalizeLabel(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function isOptionProduct(product) {
    var p = product || {};
    var r = String(p.ref || p.tariff_code || "")
      .trim()
      .toUpperCase();
    var name = String(p.nom || p.name || "").toLowerCase();
    if (
      OPT_PREFIX.some(function (pfx) {
        return r.indexOf(pfx) === 0;
      })
    ) {
      return true;
    }
    return /(montage|assurance|cave|étage|etage|fragile|appel|retrait|nuit|bagage|lourd|créneau|creneau|horaire|supplément|supplement)/i.test(
      name
    );
  }

  /**
   * True when the service is distance-priced (hide flat CHF, show "Après distance").
   */
  function isKmPricedService(refValue, labelValue) {
    var ref = tariffExactRef(refValue);
    var label = normalizeLabel(labelValue);
    return (
      /\b(PEC|LEV)\b|LIV|LIVRAISON|DELIVERY|PRISE|PRIS-EN-CHARGE|ENLEVEMENT|ENLÈVEMENT|PICKUP/.test(
        ref
      ) ||
      label.indexOf("livraison") !== -1 ||
      label.indexOf("pris en charge") !== -1 ||
      label.indexOf("prise en charge") !== -1
    );
  }

  /**
   * Resolve pickup vs delivery km-tier profile key from selected service texts.
   * serviceTexts: [{ ref, label }]
   */
  function resolveKmProfileKey(config, serviceTexts) {
    config = config || {};
    var texts = Array.isArray(serviceTexts) ? serviceTexts : [];
    var pickupKey = config.pickup_profile || config.default_profile || "pickup";
    var deliveryKey = config.delivery_profile || "delivery";

    var normalized = texts.map(function (s) {
      return {
        ref: tariffExactRef(s && s.ref),
        label: normalizeLabel(s && s.label)
      };
    });

    if (
      normalized.some(function (s) {
        return (
          /\bLEV\b|PRISE|PRIS-EN-CHARGE|ENLEVEMENT|ENLÈVEMENT|PICKUP/.test(s.ref) ||
          s.label.indexOf("pris en charge") !== -1 ||
          s.label.indexOf("prise en charge") !== -1
        );
      })
    ) {
      return pickupKey;
    }
    if (
      normalized.some(function (s) {
        return (
          /\bPEC\b|LIV|LIVRAISON|DELIVERY/.test(s.ref) ||
          s.label.indexOf("livraison") !== -1
        );
      })
    ) {
      return deliveryKey;
    }
    return null;
  }

  /**
   * Night surcharge amount. Skips when an OPT_*NUIT* product already covers nuit
   * (avoids double-billing toggle + option).
   */
  function resolveNightSupplement(input) {
    input = input || {};
    var nightDelivery = !!input.nightDelivery;
    var products = Array.isArray(input.products) ? input.products : [];
    var fallback = Number(input.defaultNuitChf);
    if (!Number.isFinite(fallback) || fallback <= 0) fallback = 25;
    var suppl = Number(input.supplNuitChf);
    var amount = suppl || fallback;

    var hasNuitOpt = products.some(function (p) {
      return (
        isOptionProduct(p) &&
        String((p && p.ref) || "")
          .toUpperCase()
          .indexOf("NUIT") !== -1
      );
    });

    if (!nightDelivery || hasNuitOpt) return 0;
    return amount;
  }

  return {
    OPT_PREFIX: OPT_PREFIX,
    tariffExactRef: tariffExactRef,
    normalizeLabel: normalizeLabel,
    isOptionProduct: isOptionProduct,
    isKmPricedService: isKmPricedService,
    resolveKmProfileKey: resolveKmProfileKey,
    resolveNightSupplement: resolveNightSupplement
  };
});
