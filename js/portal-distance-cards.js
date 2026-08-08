/**
 * Client portal distance tariff card helpers.
 * Pure functions — safe to unit-test in Node without a browser.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoPortalDistanceCards = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /**
   * Distance tariff cards stay hidden unless an explicit show flag is set
   * on the km-tier config or active profile (host baggage / partner portals).
   */
  function shouldShowDistanceTariffCards(profileData) {
    var config = (profileData && profileData.config) || {};
    var profile = (profileData && profileData.profile) || {};
    return (
      config.show_tariff_cards === true ||
      config.show_cards === true ||
      config.display_tariff_cards === true ||
      profile.show_tariff_cards === true ||
      profile.show_cards === true
    );
  }

  function normalizeDistanceCards(profile) {
    var labels = [
      "Même ville ou zone proche",
      "Trajet régional",
      "Suisse romande",
      "Longue distance romande"
    ];
    var tiers = Array.isArray(profile && profile.tiers) ? profile.tiers : [];
    return tiers
      .map(function (tier, index) {
        var previous = index ? Number(tiers[index - 1] && tiers[index - 1].up_to) || 0 : 0;
        var price = Number(
          tier.price != null
            ? tier.price
            : tier.amount != null
              ? tier.amount
              : tier.fixed_price_chf != null
                ? tier.fixed_price_chf
                : tier.rate != null
                  ? tier.rate
                  : 0
        );
        return {
          label: tier.label || labels[index] || "Tarif distance",
          from:
            tier.from != null && tier.from !== ""
              ? Number(tier.from)
              : previous,
          up_to:
            tier.up_to != null && tier.up_to !== ""
              ? Number(tier.up_to)
              : Infinity,
          price: price
        };
      })
      .filter(function (card) {
        return card.price > 0 && (Number.isFinite(card.up_to) || card.up_to === Infinity);
      })
      .sort(function (a, b) {
        return a.up_to - b.up_to;
      });
  }

  return {
    shouldShowDistanceTariffCards: shouldShowDistanceTariffCards,
    normalizeDistanceCards: normalizeDistanceCards
  };
});
