/**
 * Client deposit (dépôts) revenue aggregation helpers.
 * Pure — inject `now` for deterministic period filters. No DOM / Supabase.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoDepotsClientsStats = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function n(v) {
    var x = Number(v);
    return isFinite(x) ? x : 0;
  }

  function first(o, keys) {
    for (var i = 0; i < keys.length; i++) {
      var v = o && o[keys[i]];
      if (v !== undefined && v !== null && v !== "") return v;
    }
    return null;
  }

  function pad(v) {
    return String(v).padStart(2, "0");
  }

  function dayKey(v) {
    if (!v) return "";
    var d = new Date(String(v).length === 10 ? v + "T12:00:00" : v);
    return isFinite(d.getTime())
      ? d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())
      : "";
  }

  function addDays(date, amount) {
    var d = new Date(date);
    d.setDate(d.getDate() + amount);
    return d;
  }

  function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function startOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  function startOfYear(date) {
    return new Date(date.getFullYear(), 0, 1);
  }

  function normalizeText(v) {
    return String(v || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function orderDate(o) {
    return first(o, [
      "pickup_date",
      "date_depot",
      "depot_date",
      "created_at",
      "delivery_date",
      "delivered_at"
    ]);
  }

  function clientId(o) {
    return first(o, [
      "client_id",
      "entreprise_id",
      "customer_id",
      "order_client_id"
    ]);
  }

  function clientLabelFromOrder(o) {
    return (
      first(o, [
        "client_name",
        "nom_client",
        "company_name",
        "entreprise_nom",
        "customer_name",
        "pickup_nom"
      ]) || "Client non renseigne"
    );
  }

  function clientKey(o) {
    return clientId(o) || "name:" + clientLabelFromOrder(o);
  }

  function price(o) {
    return n(
      first(o, [
        "price",
        "price_chf",
        "prix_chf",
        "total_price_chf",
        "total_estimated_price_chf",
        "amount_chf",
        "montant",
        "total_amount"
      ])
    );
  }

  function parcels(o) {
    var value = parseInt(
      first(o, [
        "parcel_count",
        "quantity",
        "colis",
        "nombre_colis",
        "packages",
        "qty"
      ]) || 1,
      10
    );
    return isFinite(value) && value > 0 ? value : 1;
  }

  function normalizeOrder(row) {
    var r = Object.assign({}, row || {});
    r._date = orderDate(r);
    r._day = dayKey(r._date);
    r._client_key = clientKey(r);
    r._price = price(r);
    r._parcels = parcels(r);
    return r;
  }

  function normalizeClient(row) {
    var r = Object.assign({}, row || {});
    r.company_name =
      first(r, ["company_name", "nom", "name", "raison_sociale", "email"]) ||
      "Client";
    return r;
  }

  function clientLookup(clients) {
    return (clients || []).reduce(function (acc, c) {
      if (c && c.id) acc[String(c.id)] = c;
      return acc;
    }, {});
  }

  function clientName(key, lookup) {
    if (!key) return "Client non renseigne";
    if (String(key).indexOf("name:") === 0) {
      return String(key).slice(5) || "Client non renseigne";
    }
    var row = (lookup || {})[String(key)];
    return row ? row.company_name : "Client " + String(key).slice(0, 8);
  }

  /**
   * @param {object} o normalized order with `_day`
   * @param {string} period '7' | '30' | 'month' | 'year' | 'all'
   * @param {Date|number} [now]
   */
  function inRange(o, period, now) {
    if (period === "all") return true;
    if (!o || !o._day) return false;
    var current = now != null ? new Date(now) : new Date();
    var start =
      period === "7"
        ? addDays(startOfDay(current), -6)
        : period === "30"
          ? addDays(startOfDay(current), -29)
          : period === "month"
            ? startOfMonth(current)
            : period === "year"
              ? startOfYear(current)
              : addDays(startOfDay(current), -29);
    var d = new Date(o._day + "T12:00:00");
    return d >= start && d < addDays(startOfDay(current), 1);
  }

  function groupBy(list, fn) {
    return (list || []).reduce(function (acc, row) {
      var key = fn(row) || "INCONNU";
      if (!acc[key]) acc[key] = [];
      acc[key].push(row);
      return acc;
    }, {});
  }

  function filterOrders(orders, opts) {
    opts = opts || {};
    var lookup = opts.lookup || clientLookup(opts.clients);
    var needle = normalizeText(opts.search);
    var period = opts.period == null ? "30" : opts.period;
    var now = opts.now;
    return (orders || []).filter(function (o) {
      if (!inRange(o, period, now)) return false;
      if (!needle) return true;
      return normalizeText(clientName(o._client_key, lookup)).indexOf(needle) >= 0;
    });
  }

  function dailyRows(orders, clients) {
    var lookup = clientLookup(clients);
    var grouped = groupBy(orders, function (o) {
      return o._day || "Sans date";
    });
    return Object.keys(grouped)
      .map(function (day) {
        var rows = grouped[day];
        var byClient = groupBy(rows, function (o) {
          return o._client_key;
        });
        var topKey = Object.keys(byClient).sort(function (a, b) {
          var ap = byClient[a].reduce(function (s, o) {
            return s + o._parcels;
          }, 0);
          var bp = byClient[b].reduce(function (s, o) {
            return s + o._parcels;
          }, 0);
          return bp - ap;
        })[0];
        return {
          day: day,
          orders: rows.length,
          parcels: rows.reduce(function (s, o) {
            return s + o._parcels;
          }, 0),
          revenue: rows.reduce(function (s, o) {
            return s + o._price;
          }, 0),
          clients: Object.keys(byClient).length,
          topClient: clientName(topKey, lookup)
        };
      })
      .sort(function (a, b) {
        return String(b.day).localeCompare(String(a.day));
      });
  }

  function clientRows(orders, clients) {
    var lookup = clientLookup(clients);
    var grouped = groupBy(orders, function (o) {
      return o._client_key;
    });
    return Object.keys(grouped)
      .map(function (key) {
        var rows = grouped[key];
        var revenue = rows.reduce(function (s, o) {
          return s + o._price;
        }, 0);
        var parcelsCount = rows.reduce(function (s, o) {
          return s + o._parcels;
        }, 0);
        var latest =
          rows
            .map(function (o) {
              return o._day;
            })
            .filter(Boolean)
            .sort()
            .pop() || "";
        return {
          key: key,
          name: clientName(key, lookup),
          orders: rows.length,
          parcels: parcelsCount,
          revenue: revenue,
          avg: rows.length ? revenue / rows.length : 0,
          latest: latest
        };
      })
      .sort(function (a, b) {
        return b.revenue - a.revenue || b.parcels - a.parcels;
      });
  }

  return {
    n: n,
    first: first,
    dayKey: dayKey,
    normalizeText: normalizeText,
    orderDate: orderDate,
    clientId: clientId,
    clientLabelFromOrder: clientLabelFromOrder,
    clientKey: clientKey,
    price: price,
    parcels: parcels,
    normalizeOrder: normalizeOrder,
    normalizeClient: normalizeClient,
    clientLookup: clientLookup,
    clientName: clientName,
    inRange: inRange,
    filterOrders: filterOrders,
    dailyRows: dailyRows,
    clientRows: clientRows
  };
});
