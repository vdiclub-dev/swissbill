/**
 * National dispatch routing decision helpers.
 * Pure — inject catalog (zones, postalZones, linehauls, partners) and clocks.
 * Complements ColixoDispatchNationalPriority (SLA / score) without overlapping it.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoDispatchNationalDecision = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function normalizeServiceLevel(order) {
    order = order || {};
    // Longer aliases first so "priority" does not become "24hority".
    return String(order.service_level || order.service_type || order.speed || "48h")
      .toLowerCase()
      .replace("standard", "48h")
      .replace("priority", "24h")
      .replace("prio", "24h");
  }

  function normalizeSwissPostcode(value) {
    var m = String(value || "").match(/\b([1-9]\d{3})\b/);
    return m ? m[1] : null;
  }

  function extractPostcode(address) {
    return normalizeSwissPostcode(address) || "";
  }

  function findPostalZone(postcode, postalZones) {
    var pc = parseInt(normalizeSwissPostcode(postcode), 10);
    if (!pc) return null;
    return (postalZones || []).find(function (z) {
      var from = parseInt(z.postcode_from, 10);
      var to = parseInt(z.postcode_to, 10);
      return pc >= from && pc <= to;
    }) || null;
  }

  function findZoneByCode(zones, code) {
    return (zones || []).find(function (z) {
      return z.code === code;
    }) || null;
  }

  function assignOriginAndDestinationZones(order, postalZones) {
    order = order || {};
    var pickupPc = normalizeSwissPostcode(
      order.pickup_postcode ||
        order.pickup_postal ||
        order.pickup_npa ||
        order.pickup_zip ||
        extractPostcode(order.pickup_address)
    );
    var deliveryPc = normalizeSwissPostcode(
      order.delivery_postcode ||
        order.delivery_postal ||
        order.delivery_npa ||
        order.delivery_zip ||
        extractPostcode(order.delivery_address)
    );
    var origin = findPostalZone(pickupPc, postalZones);
    var dest = findPostalZone(deliveryPc, postalZones);
    return Object.assign({}, order, {
      pickup_postcode: pickupPc || order.pickup_postcode || "",
      delivery_postcode: deliveryPc || order.delivery_postcode || "",
      service_level: normalizeServiceLevel(order),
      origin_region_code:
        order.origin_region_code || (origin && origin.region_code) || "ROM",
      destination_region_code:
        order.destination_region_code || (dest && dest.region_code) || "ROM",
      origin_zone_code:
        order.origin_zone_code || (origin && origin.zone_code) || "",
      destination_zone_code:
        order.destination_zone_code || (dest && dest.zone_code) || ""
    });
  }

  function findAvailableLinehaul(linehauls, originRegion, destinationRegion, serviceLevel) {
    return (linehauls || []).find(function (l) {
      var levels = l.service_levels || [];
      return (
        l.active !== false &&
        l.origin_region_code === originRegion &&
        l.destination_region_code === destinationRegion &&
        (!levels.length ||
          levels.indexOf(serviceLevel) >= 0 ||
          levels.indexOf("48h") >= 0)
      );
    }) || null;
  }

  function findAvailablePartner(partners, destinationZone, serviceLevel) {
    return (partners || []).find(function (p) {
      var zones = p.zone_codes || [];
      var levels = p.service_levels || [];
      return (
        p.active !== false &&
        zones.indexOf(destinationZone) >= 0 &&
        (!levels.length ||
          levels.indexOf(serviceLevel) >= 0 ||
          (serviceLevel === "48h" && levels.indexOf("standard") >= 0))
      );
    }) || null;
  }

  /**
   * Decide local / linehaul / partner / manual for one order.
   * @param {object} order
   * @param {object} catalog { zones, postalZones, linehauls, partners }
   * @param {object} [hooks] optional { calculateLatestDeliveryDate, calculatePriorityScore, now }
   */
  function suggestDispatchDecision(order, catalog, hooks) {
    catalog = catalog || {};
    hooks = hooks || {};
    var o = assignOriginAndDestinationZones(order, catalog.postalZones);
    if (!o.latest_delivery_date && typeof hooks.calculateLatestDeliveryDate === "function") {
      var latest = hooks.calculateLatestDeliveryDate(o, hooks.now);
      o.latest_delivery_date =
        latest && typeof latest.toISOString === "function"
          ? latest.toISOString()
          : latest;
    }
    if (typeof hooks.calculatePriorityScore === "function") {
      o.priority_score = hooks.calculatePriorityScore(o, hooks.now);
    }
    var zone = findZoneByCode(catalog.zones, o.destination_zone_code) || {};
    var lvl = normalizeServiceLevel(o);

    if (lvl === "express") {
      if (zone.service_express !== true) {
        return {
          type: "manual_express",
          label: "Express non couvert",
          reason: "Express non activé sur cette zone",
          order: o,
          requires_admin: true
        };
      }
      if (zone.direct_colixo === true && zone.default_partner_required !== true) {
        return {
          type: "local_route",
          label: "Colixo direct express",
          reason: "Zone express livrée par Colixo, validation dispatch obligatoire",
          order: o,
          requires_admin: true
        };
      }
      var expressPartner = findAvailablePartner(
        catalog.partners,
        o.destination_zone_code,
        "express"
      );
      if (expressPartner) {
        return {
          type: "partner",
          label: "Transporteur express",
          reason:
            "Express couvert par " +
            expressPartner.name +
            ", validation dispatch obligatoire",
          order: o,
          partner: expressPartner,
          requires_admin: true
        };
      }
      return {
        type: "manual_express",
        label: "Express à valider",
        reason: "Zone express active mais aucun transporteur configuré",
        order: o,
        requires_admin: true
      };
    }

    if (lvl === "24h" && zone.service_24h === false) {
      return {
        type: "manual",
        label: "24h non couvert",
        reason: "24h non activé sur cette zone",
        order: o,
        requires_admin: true
      };
    }

    if (
      o.origin_region_code === o.destination_region_code &&
      zone.direct_colixo !== false
    ) {
      return {
        type: "local_route",
        label: "Tournée locale",
        reason: "Origine et destination dans la même région",
        order: o
      };
    }

    var linehaul = findAvailableLinehaul(
      catalog.linehauls,
      o.origin_region_code,
      o.destination_region_code,
      lvl
    );
    if (linehaul) {
      return {
        type: "linehaul",
        label: "Ligne nationale",
        reason: "Ligne disponible " + linehaul.name,
        order: o,
        linehaul: linehaul
      };
    }

    var partner = findAvailablePartner(
      catalog.partners,
      o.destination_zone_code,
      lvl
    );
    if (partner) {
      return {
        type: "partner",
        label: "Partenaire régional",
        reason: "Zone couverte par " + partner.name,
        order: o,
        partner: partner
      };
    }

    return {
      type: "manual",
      label: "Décision manuelle",
      reason: "Aucune ligne ou partenaire configuré",
      order: o,
      requires_admin: true
    };
  }

  return {
    normalizeServiceLevel: normalizeServiceLevel,
    normalizeSwissPostcode: normalizeSwissPostcode,
    extractPostcode: extractPostcode,
    findPostalZone: findPostalZone,
    findZoneByCode: findZoneByCode,
    assignOriginAndDestinationZones: assignOriginAndDestinationZones,
    findAvailableLinehaul: findAvailableLinehaul,
    findAvailablePartner: findAvailablePartner,
    suggestDispatchDecision: suggestDispatchDecision
  };
});
