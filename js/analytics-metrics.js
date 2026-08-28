/**
 * Analytics cost fallback, margin, and demand forecast helpers.
 * Pure — extracted from js/analytics.js for Node unit tests.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoAnalyticsMetrics = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var COST_PER_KM = 0.85;
  var COST_BASE = 6.5;
  var LOW_MARGIN_ALERT_PCT = 18;
  var FORECAST_ORDERS_PER_DRIVER = 420;
  var FORECAST_ORDERS_PER_VEHICLE = 560;

  function n(v) {
    var x = Number(v);
    return isFinite(x) ? x : 0;
  }

  function first(o, keys) {
    o = o || {};
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (o[k] != null && o[k] !== "") return o[k];
    }
    return null;
  }

  function orderPrice(o) {
    return n(
      first(o, [
        "price",
        "price_chf",
        "total_price",
        "total_price_chf",
        "total_estimated_price_chf",
        "prix_chf"
      ])
    );
  }

  function orderDistance(o) {
    return n(first(o, ["distance_km", "km", "km_total"]));
  }

  /**
   * Prefer explicit estimated_cost*; else distance×0.85 + 6.5.
   * Note: explicit 0 is treated as missing (|| fallback) — production behavior.
   */
  function orderCost(o) {
    return (
      n(first(o, ["estimated_cost", "estimated_cost_chf", "cost_chf"])) ||
      orderDistance(o) * COST_PER_KM + COST_BASE
    );
  }

  function createdAt(o) {
    return o && (o.created_at || o.pickup_date || o.delivery_date || o.delivered_at);
  }

  function monthKey(v) {
    var d = new Date(v);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }

  function addDays(v, days) {
    var x = new Date(v);
    x.setDate(x.getDate() + days);
    return x;
  }

  function startOfMonth(v) {
    return new Date(v.getFullYear(), v.getMonth(), 1);
  }

  function inRange(v, start, end) {
    if (!v) return false;
    var d = new Date(v);
    return d >= start && d < end;
  }

  function avg(list) {
    return list.length
      ? list.reduce(function (s, v) {
          return s + n(v);
        }, 0) / list.length
      : 0;
  }

  function groupByMonth(orders) {
    return (orders || []).reduce(function (acc, row) {
      var c = createdAt(row);
      var key = c ? monthKey(c) : "";
      if (!acc[key]) acc[key] = [];
      acc[key].push(row);
      return acc;
    }, {});
  }

  function marginSummary(orders) {
    orders = orders || [];
    var revenue = orders.reduce(function (s, o) {
      return s + orderPrice(o);
    }, 0);
    var cost = orders.reduce(function (s, o) {
      return s + orderCost(o);
    }, 0);
    var margin = revenue - cost;
    var marginRate = revenue ? (margin / revenue) * 100 : 0;
    var totalKm = orders.reduce(function (s, o) {
      return s + orderDistance(o);
    }, 0);
    return {
      revenue: revenue,
      cost: cost,
      margin: margin,
      marginRate: marginRate,
      totalKm: totalKm,
      lowMarginAlert: totalKm > 0 && marginRate < LOW_MARGIN_ALERT_PCT
    };
  }

  /**
   * Next-month demand forecast (same blend as analytics.js buildForecast).
   * @param {Array} orders
   * @param {Date} [now]
   */
  function buildForecast(orders, now) {
    now = now ? new Date(now) : new Date();
    orders = orders || [];
    var months = [];
    for (var i = 3; i >= 1; i--) {
      months.push(monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
    }
    var grouped = groupByMonth(orders);
    var monthCounts = months.map(function (m) {
      return (grouped[m] || []).length;
    });
    var monthRevenue = months.map(function (m) {
      return (grouped[m] || []).reduce(function (s, o) {
        return s + orderPrice(o);
      }, 0);
    });
    var currentMonthOrders = orders.filter(function (o) {
      return inRange(createdAt(o), startOfMonth(now), addDays(now, 1));
    });
    var daysElapsed = Math.max(1, now.getDate());
    var daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    var runRateOrders = (currentMonthOrders.length / daysElapsed) * daysInMonth;
    var avgOrders = avg(monthCounts.filter(Boolean));
    var avgRevenue = avg(monthRevenue.filter(Boolean));
    var expectedOrders = Math.round(
      avgOrders ? avgOrders * 0.65 + runRateOrders * 0.35 : runRateOrders
    );
    var avgTicket = orders.length
      ? orders.reduce(function (s, o) {
          return s + orderPrice(o);
        }, 0) / orders.length
      : 0;
    var expectedRevenue = avgRevenue
      ? avgRevenue * 0.65 + expectedOrders * avgTicket * 0.35
      : expectedOrders * avgTicket;
    return {
      orders: expectedOrders,
      revenue: expectedRevenue,
      drivers: Math.max(1, Math.ceil(expectedOrders / FORECAST_ORDERS_PER_DRIVER)),
      vehicles: Math.max(1, Math.ceil(expectedOrders / FORECAST_ORDERS_PER_VEHICLE))
    };
  }

  return {
    COST_PER_KM: COST_PER_KM,
    COST_BASE: COST_BASE,
    LOW_MARGIN_ALERT_PCT: LOW_MARGIN_ALERT_PCT,
    FORECAST_ORDERS_PER_DRIVER: FORECAST_ORDERS_PER_DRIVER,
    FORECAST_ORDERS_PER_VEHICLE: FORECAST_ORDERS_PER_VEHICLE,
    orderPrice: orderPrice,
    orderDistance: orderDistance,
    orderCost: orderCost,
    marginSummary: marginSummary,
    buildForecast: buildForecast
  };
});
