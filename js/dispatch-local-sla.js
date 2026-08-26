/**
 * Local (Romandie) dispatch SLA / priority helpers for transports-dispatch.
 * Pure functions — inject `now` for deterministic day-diff / overdue checks.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoDispatchLocalSla = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var ROUTE_KM_TARGET = 500;
  var ROUTE_KM_TOLERANCE = 650;

  function getAdminStatus(order) {
    order = order || {};
    return order.admin_status || (order.status === "refused" ? "refused" : "accepted");
  }

  function isClosedOrder(order) {
    order = order || {};
    return (
      ["delivered", "refused", "cancelled"].indexOf(order.status) >= 0 ||
      getAdminStatus(order) === "refused"
    );
  }

  /**
   * express / prio / same_day → 24h SLA; everything else → 48h.
   */
  function getDispatchServiceLevel(order) {
    order = order || {};
    var key = order.service_type || order.speed || "standard";
    return ["express", "prio", "same_day"].indexOf(key) >= 0 ? "24h" : "48h";
  }

  function startOfDay(date) {
    var d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function createdDay(order, now) {
    var d =
      order && order.created_at ? new Date(order.created_at) : new Date(now != null ? now : Date.now());
    return startOfDay(d);
  }

  /**
   * Whole calendar days between start-of-today and the order's created day.
   * Pass `now` to keep tests deterministic.
   */
  function dayDiffFromToday(order, now) {
    var today = startOfDay(now != null ? now : Date.now());
    return Math.round((today - createdDay(order, now)) / 86400000);
  }

  /**
   * Expected delivery date from validated_at + N business days (24h→1, 48h→2).
   * Returns null when the order has no validated_at.
   */
  function calcDeliveryDate(order) {
    order = order || {};
    var base = order.validated_at ? new Date(order.validated_at) : null;
    if (!base || Number.isNaN(base.getTime())) return null;
    var days = getDispatchServiceLevel(order) === "24h" ? 1 : 2;
    var d = new Date(base);
    var added = 0;
    while (added < days) {
      d.setDate(d.getDate() + 1);
      var dw = d.getDay();
      if (dw !== 0 && dw !== 6) added++;
    }
    return d;
  }

  /**
   * Dispatch queue bucket: done | 24h | 48h | 48h_reporte.
   * `48h_reporte` = standard order still pending/unassigned after ≥1 calendar day.
   */
  function getDispatchPriority(order, now) {
    order = order || {};
    if (isClosedOrder(order)) return "done";
    var level = getDispatchServiceLevel(order);
    if (
      level === "48h" &&
      dayDiffFromToday(order, now) >= 1 &&
      (!order.tournee_id || order.status === "pending")
    ) {
      return "48h_reporte";
    }
    return level;
  }

  /** Sort rank: overdue 48h first, then 24h, then 48h, then done. */
  function dispatchPriorityRank(order, now) {
    var p = getDispatchPriority(order, now);
    return p === "48h_reporte" ? 0 : p === "24h" ? 1 : p === "48h" ? 2 : 3;
  }

  /**
   * Tour km health vs 500 km target / 650 km tolerance + density floor 0.15.
   */
  function routeHealth(km, count, opts) {
    opts = opts || {};
    var target = opts.targetKm != null ? Number(opts.targetKm) : ROUTE_KM_TARGET;
    var tolerance =
      opts.toleranceKm != null ? Number(opts.toleranceKm) : ROUTE_KM_TOLERANCE;
    var distance = Number(km) || 0;
    var orders = Number(count) || 0;
    var density = distance > 0 ? orders / distance : 0;

    if (distance <= target) {
      return {
        cls: "route-normal",
        label: "Normal",
        hint: "Zone dans la cible " + target + " km"
      };
    }
    if (distance <= tolerance && density >= 0.15) {
      return {
        cls: "route-tolerance",
        label: "Tolérance",
        hint: "Au-dessus de " + target + " km, mais densité acceptable"
      };
    }
    if (distance <= tolerance) {
      return {
        cls: "route-watch",
        label: "À surveiller",
        hint: "Tolérance km avec faible densité"
      };
    }
    return {
      cls: "route-split",
      label: "À découper",
      hint: "Au-delà de " + tolerance + " km"
    };
  }

  return {
    ROUTE_KM_TARGET: ROUTE_KM_TARGET,
    ROUTE_KM_TOLERANCE: ROUTE_KM_TOLERANCE,
    getAdminStatus: getAdminStatus,
    isClosedOrder: isClosedOrder,
    getDispatchServiceLevel: getDispatchServiceLevel,
    dayDiffFromToday: dayDiffFromToday,
    calcDeliveryDate: calcDeliveryDate,
    getDispatchPriority: getDispatchPriority,
    dispatchPriorityRank: dispatchPriorityRank,
    routeHealth: routeHealth
  };
});
