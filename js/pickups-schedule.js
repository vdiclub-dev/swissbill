/**
 * Colixo recurring pickups: postal parse + schedule matching helpers.
 * Pure — safe to unit-test in Node without a browser or Supabase.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoPickupsSchedule = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var POSTAL_FALLBACK = [
    [1000, 1499, "ROM", "ROM_VD_GE"],
    [1500, 2999, "ROM", "ROM_NE_JU_FR"],
    [3000, 4999, "ALE", "ALE_BE_BS_BL_SO"],
    [5000, 5999, "ALE", "ALE_ZH_AG"],
    [6000, 6499, "ALE", "ALE_OST"],
    [6500, 6999, "TIC", "TIC_MAIN"],
    [7000, 7999, "GRI", "GRI_MAIN"],
    [8000, 8999, "ALE", "ALE_ZH_AG"],
    [9000, 9999, "ALE", "ALE_OST"]
  ].map(function (r) {
    return {
      postcode_from: r[0],
      postcode_to: r[1],
      region_code: r[2],
      zone_code: r[3]
    };
  });

  function dayIndex(date) {
    var d = date instanceof Date ? date.getDay() : new Date(date).getDay();
    return d === 0 ? 7 : d;
  }

  function cleanTime(v) {
    return String(v || "").slice(0, 5);
  }

  function postcodeFrom(value) {
    var m = String(value || "").match(/\b([1-9]\d{3})\b/);
    return m ? m[1] : "";
  }

  function cityFromAddress(value) {
    var pc = postcodeFrom(value);
    if (!pc) return "";
    var parts = String(value || "").split(pc);
    return (parts[1] || "").replace(/^[,\s]+/, "").trim().split(",")[0] || "";
  }

  function findPostalZone(postcode, zones) {
    var pc = parseInt(postcodeFrom(postcode), 10);
    if (!pc) return null;
    var list =
      Array.isArray(zones) && zones.length ? zones : POSTAL_FALLBACK;
    return (
      list.find(function (z) {
        return (
          pc >= parseInt(z.postcode_from, 10) &&
          pc <= parseInt(z.postcode_to, 10)
        );
      }) || null
    );
  }

  function scheduleDays(schedule) {
    schedule = schedule || {};
    return Array.isArray(schedule.days_of_week)
      ? schedule.days_of_week.map(Number).filter(Boolean)
      : [];
  }

  function scheduleMatchesDate(schedule, date) {
    schedule = schedule || {};
    if (schedule.is_active === false) return false;
    if (schedule.frequency_type === "daily") return true;
    var days = scheduleDays(schedule);
    return days.indexOf(dayIndex(date)) >= 0;
  }

  function pickupPayloadFromSchedule(schedule, dateIso, zones) {
    schedule = schedule || {};
    var pc = postcodeFrom(schedule.pickup_address);
    var zone = findPostalZone(pc, zones) || {};
    return {
      schedule_id: schedule.id,
      client_id: schedule.client_id || null,
      pickup_date: dateIso,
      pickup_address: schedule.pickup_address,
      pickup_postcode: pc || null,
      pickup_city: cityFromAddress(schedule.pickup_address) || null,
      pickup_lat: schedule.pickup_lat || null,
      pickup_lng: schedule.pickup_lng || null,
      origin_region_code: zone.region_code || "ROM",
      origin_zone_code: zone.zone_code || "PICKUP_MANUAL",
      contact_name: schedule.contact_name || null,
      contact_phone: schedule.contact_phone || null,
      time_window_start: schedule.time_window_start,
      time_window_end: schedule.time_window_end,
      estimated_parcels: schedule.estimated_parcels || 1,
      estimated_weight_kg: schedule.estimated_weight_kg || 0,
      package_type: schedule.package_type || "colis",
      priority: schedule.priority || "normal",
      driver_notes: schedule.driver_notes || null,
      source: "recurring",
      badge: "RAMASSE RECURRENTE",
      status: "pending",
      dispatch_status: "pending"
    };
  }

  return {
    POSTAL_FALLBACK: POSTAL_FALLBACK,
    dayIndex: dayIndex,
    cleanTime: cleanTime,
    postcodeFrom: postcodeFrom,
    cityFromAddress: cityFromAddress,
    findPostalZone: findPostalZone,
    scheduleDays: scheduleDays,
    scheduleMatchesDate: scheduleMatchesDate,
    pickupPayloadFromSchedule: pickupPayloadFromSchedule
  };
});
