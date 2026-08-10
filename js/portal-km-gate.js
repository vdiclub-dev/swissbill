/**
 * Client-portal km-pricing enablement gate.
 * Keeps host/baggage partner tariffs off every portal unless explicitly enabled.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoPortalKmGate = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function normalizeLabel(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function isHostBaggageKmConfig(config) {
    if (!config || typeof config !== "object") return false;
    var deliveryLabel =
      config.profiles &&
      config.profiles.delivery &&
      config.profiles.delivery.label
        ? config.profiles.delivery.label
        : "";
    var profileLabel = normalizeLabel(
      String(config.label || "") + " " + String(deliveryLabel || "")
    );
    return (
      config.preset === "host_partner_baggage_2026" ||
      profileLabel.indexOf("hote") !== -1 ||
      profileLabel.indexOf("bagage") !== -1
    );
  }

  /**
   * Regular km configs stay enabled.
   * Host/baggage presets require an explicit portal flag (regression 263d80e).
   */
  function isPortalKmPricingEnabled(config) {
    if (!config || !config.profiles || typeof config.profiles !== "object") {
      return false;
    }
    if (!isHostBaggageKmConfig(config)) return true;
    return (
      config.portal_enabled === true ||
      config.show_in_portal === true ||
      config.enabled_for_client_portal === true
    );
  }

  return {
    normalizeLabel: normalizeLabel,
    isHostBaggageKmConfig: isHostBaggageKmConfig,
    isPortalKmPricingEnabled: isPortalKmPricingEnabled
  };
});
