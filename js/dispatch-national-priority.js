/**
 * National dispatch SLA / priority helpers.
 * Pure functions — inject `now` for deterministic tests.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoDispatchNationalPriority = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function parseDate(value) {
    return value ? new Date(value) : new Date();
  }

  function normalizeServiceLevel(order) {
    order = order || {};
    // Replace longer aliases first so "priority" does not become "24hority".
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

  function nextBusinessDay(date) {
    var d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() + 1);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return d;
  }

  function addBusinessHours(date, hours) {
    var d = new Date(date);
    d.setHours(18, 0, 0, 0);
    if (hours <= 24) return d;
    var extraDays = Math.ceil((hours - 24) / 24);
    while (extraDays > 0) {
      d.setDate(d.getDate() + 1);
      if (d.getDay() !== 0 && d.getDay() !== 6) extraDays--;
    }
    return d;
  }

  function calculateLatestDeliveryDate(order, now) {
    var pickup = parseDate(
      (order && (order.pickup_date || order.created_at)) || now || Date.now()
    );
    var start = nextBusinessDay(pickup);
    var lvl = normalizeServiceLevel(order);
    if (lvl === "express") return addBusinessHours(start, 12);
    if (lvl === "24h") return addBusinessHours(start, 24);
    return addBusinessHours(start, 48);
  }

  /**
   * Higher score = more urgent for national routing.
   * Pass `now` (Date|number) to keep tests deterministic.
   */
  function calculatePriorityScore(order, now) {
    order = order || {};
    var score = 10;
    var lvl = normalizeServiceLevel(order);
    if (lvl === "24h") score += 35;
    if (lvl === "express") score += 70;
    var latest = order.latest_delivery_date
      ? new Date(order.latest_delivery_date)
      : calculateLatestDeliveryDate(order, now);
    var nowMs = now != null ? new Date(now).getTime() : Date.now();
    var hoursLeft = (latest.getTime() - nowMs) / 36e5;
    if (hoursLeft < 0) score += 100;
    else if (hoursLeft < 8) score += 55;
    else if (hoursLeft < 18) score += 25;
    if (order.destination_region_code !== order.origin_region_code) score += 10;
    return Math.round(score);
  }

  return {
    parseDate: parseDate,
    normalizeServiceLevel: normalizeServiceLevel,
    normalizeSwissPostcode: normalizeSwissPostcode,
    nextBusinessDay: nextBusinessDay,
    addBusinessHours: addBusinessHours,
    calculateLatestDeliveryDate: calculateLatestDeliveryDate,
    calculatePriorityScore: calculatePriorityScore
  };
});
