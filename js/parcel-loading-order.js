/**
 * Pure parcel loading-order helpers used by admin/parcel-logistics.js.
 * Safe to unit-test in Node without DOM / Supabase.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoParcelLoadingOrder = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULT_BASE = { name: "Colixo Yvonand", lat: 46.8006, lng: 6.7416 };
  var SERVICE_LABELS = {
    standard: "Standard",
    express: "Express",
    eco: "Eco",
    prio: "Prioritaire",
    priority: "Prioritaire",
    same_day: "Same day",
    vinologue: "Vinologue"
  };

  function serviceLevel(o) {
    var raw = o.service_level || o.service_type || o.speed || "standard";
    return SERVICE_LABELS[String(raw).toLowerCase()] || raw || "Standard";
  }

  function quantity(o) {
    var q = parseInt(o.parcel_count || o.quantity || o.nb_colis || 1, 10);
    return isFinite(q) && q > 0 ? q : 1;
  }

  function num(v) {
    var n = parseFloat(v);
    return isFinite(n) ? n : null;
  }

  function haversineKm(a, b) {
    if (!a || !b || a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
    var R = 6371;
    var dLat = (b.lat - a.lat) * Math.PI / 180;
    var dLng = (b.lng - a.lng) * Math.PI / 180;
    var s1 = Math.sin(dLat / 2);
    var s2 = Math.sin(dLng / 2);
    var aa = s1 * s1 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * s2 * s2;
    return 2 * R * Math.atan2(Math.sqrt(aa), Math.sqrt(1 - aa));
  }

  function baseFor(route, stops) {
    var lat = num(route && (route.base_lat || route.depart_lat || route.start_lat));
    var lng = num(route && (route.base_lng || route.depart_lng || route.start_lng));
    if (lat != null && lng != null) {
      return { name: route.nom || route.name || DEFAULT_BASE.name, lat: lat, lng: lng };
    }
    var first = (stops || []).find(function (s) {
      return num(s.pickup_lat) != null && num(s.pickup_lng) != null;
    });
    if (first) return { name: "Départ tournée", lat: num(first.pickup_lat), lng: num(first.pickup_lng) };
    return DEFAULT_BASE;
  }

  function stopPoint(o) {
    var lat = num(o.delivery_lat);
    var lng = num(o.delivery_lng);
    return lat != null && lng != null ? { lat: lat, lng: lng } : null;
  }

  function zoneCode(o, route) {
    o = o || {};
    route = route || {};
    return (
      o.zone_code ||
      o.destination_zone_code ||
      o.logistics_zone ||
      o.zone_logistique ||
      route.zone_code ||
      route.zone ||
      route.destination_zone_code ||
      "Nationale"
    );
  }

  function normalizeStops(routeStops, route) {
    var base = baseFor(route || {}, routeStops || []);
    return (routeStops || []).map(function (o, i) {
      var d = haversineKm(base, stopPoint(o));
      return Object.assign({}, o, {
        _original_index: i,
        _distance_from_base: d == null ? -1 : d,
        _manual_order: num(o.stop_number || o.delivery_order || o.sequence_order || o.sort_order)
      });
    });
  }

  /**
   * Order stops for delivery and assign reverse LIFO loading_order.
   * Modes: manual | urban/time_windows | regional (default farthest-first delivery).
   */
  function calculateLoadingOrder(routeStops, options) {
    options = options || {};
    var route = options.route || {};
    var mode = options.mode || route.optimization_mode || route.type_optimisation || "regional";
    var stops = normalizeStops(routeStops, route);
    var ordered;

    if (mode === "manual") {
      ordered = stops.slice().sort(function (a, b) {
        var ao = a._manual_order == null ? 9999 : a._manual_order;
        var bo = b._manual_order == null ? 9999 : b._manual_order;
        return ao - bo || a._original_index - b._original_index;
      });
    } else if (mode === "urban" || mode === "time_windows") {
      ordered = stops.slice().sort(function (a, b) {
        var at = a.delivery_time_from || a.time_window_start || a.scheduled_at || "";
        var bt = b.delivery_time_from || b.time_window_start || b.scheduled_at || "";
        return String(at).localeCompare(String(bt)) || a._original_index - b._original_index;
      });
    } else {
      ordered = stops.slice().sort(function (a, b) {
        return b._distance_from_base - a._distance_from_base || a._original_index - b._original_index;
      });
    }

    var totalStops = ordered.length;
    return ordered.map(function (o, idx) {
      var zone = zoneCode(o, route);
      return Object.assign({}, o, {
        stop_number: idx + 1,
        loading_order: totalStops - idx,
        logistics_zone: zone,
        zone_code: o.zone_code || o.destination_zone_code || zone,
        service_level: serviceLevel(o),
        distance_from_base_km: o._distance_from_base >= 0 ? Math.round(o._distance_from_base * 10) / 10 : null
      });
    });
  }

  function stopKey(o) {
    return (
      [
        String(o.delivery_address || "").trim().toLowerCase(),
        String(o.destinataire_nom || o.client_name || "").trim().toLowerCase()
      ].join("|") || String(o.id || "")
    );
  }

  function groupParcelsByStop(routeStops) {
    var groups = {};
    (routeStops || []).forEach(function (o) {
      var key = stopKey(o);
      if (!groups[key]) {
        groups[key] = {
          key: key,
          address: o.delivery_address || "",
          recipient: o.destinataire_nom || o.client_name || "",
          orders: [],
          parcels: [],
          totalParcels: 0
        };
      }
      groups[key].orders.push(o);
      var q = quantity(o);
      groups[key].totalParcels += q;
      for (var i = 1; i <= q; i++) {
        groups[key].parcels.push({
          order: o,
          index: i,
          total: q,
          stop_number: o.stop_number,
          loading_order: o.loading_order,
          parcel_id: (o.order_number || String(o.id || "").slice(0, 8).toUpperCase()) + "-" + String(i).padStart(2, "0")
        });
      }
    });
    return Object.keys(groups).map(function (k) {
      return groups[k];
    });
  }

  return {
    DEFAULT_BASE: DEFAULT_BASE,
    quantity: quantity,
    haversineKm: haversineKm,
    baseFor: baseFor,
    calculateLoadingOrder: calculateLoadingOrder,
    groupParcelsByStop: groupParcelsByStop
  };
});
