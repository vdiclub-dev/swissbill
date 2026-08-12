/**
 * RH planning shift helpers (night minutes, duration, type, rest).
 * Pure — used by admin/planning-rh.html and Node unit tests.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoRhPlanningHours = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULT_CONSTRAINTS = {
    MAX_SHIFT_HOURS: 12,
    BREAK_EVERY_MINUTES: 270,
    BREAK_MINUTES: 45,
    MIN_REST_HOURS: 9,
    MAX_DAYS_WEEK: 5,
    MAX_HOURS_WEEK: 48,
    NIGHT_START: 23 * 60,
    NIGHT_END: 5 * 60,
    NIGHT_BONUS: 0.1
  };

  function mergeConstraints(overrides) {
    var out = {};
    var key;
    for (key in DEFAULT_CONSTRAINTS) {
      if (Object.prototype.hasOwnProperty.call(DEFAULT_CONSTRAINTS, key)) {
        out[key] = DEFAULT_CONSTRAINTS[key];
      }
    }
    if (overrides) {
      for (key in overrides) {
        if (Object.prototype.hasOwnProperty.call(overrides, key)) {
          out[key] = overrides[key];
        }
      }
    }
    return out;
  }

  function timeToMin(t) {
    var parts = String(t || "0:0").split(":");
    var h = Number(parts[0]);
    var m = Number(parts[1] || 0);
    if (!isFinite(h) || !isFinite(m)) return 0;
    return h * 60 + m;
  }

  function normalizeShiftWindow(startMin, endMin) {
    var start = Number(startMin) || 0;
    var end = Number(endMin) || 0;
    if (end <= start) end += 24 * 60;
    return { start: start, end: end };
  }

  function shiftDurationHours(shift, constraints) {
    shift = shift || {};
    constraints = mergeConstraints(constraints);
    var win = normalizeShiftWindow(timeToMin(shift.heure_debut), timeToMin(shift.heure_fin));
    var rawMin = win.end - win.start;
    var pauseMin = shift.pause_type === "none" ? 0 : Number(shift.pause_minutes || 0) || 0;
    return (rawMin - pauseMin) / 60;
  }

  function getShiftType(shift) {
    shift = shift || {};
    var start = timeToMin(shift.heure_debut);
    var end = timeToMin(shift.heure_fin);
    if (start >= 20 * 60 || (end <= 8 * 60 && end < start)) return "night";
    if (start >= 12 * 60) return "afternoon";
    if (shift.pause_type === "split") return "split";
    return "day";
  }

  /** Count minutes falling in [NIGHT_START, 24h) U [0, NIGHT_END). */
  function calcNightMinutesRaw(startMin, endMin, constraints) {
    constraints = mergeConstraints(constraints);
    var win = normalizeShiftWindow(startMin, endMin);
    var nightMin = 0;
    var m;
    for (m = win.start; m < win.end; m++) {
      var t = m % (24 * 60);
      if (t >= constraints.NIGHT_START || t < constraints.NIGHT_END) nightMin++;
    }
    return nightMin;
  }

  function calcNightMinutes(shift, constraints) {
    shift = shift || {};
    return calcNightMinutesRaw(timeToMin(shift.heure_debut), timeToMin(shift.heure_fin), constraints);
  }

  function nightBonusHours(nightMinutes, constraints) {
    constraints = mergeConstraints(constraints);
    return (Number(nightMinutes) || 0) / 60 * (constraints.NIGHT_BONUS || 0);
  }

  /**
   * Rest between two chronological shifts (same semantics as planning-rh:
   * local Date parsing of YYYY-MM-DDTHH:MM).
   */
  function restHoursBetween(prev, curr) {
    prev = prev || {};
    curr = curr || {};
    var prevEnd = new Date(String(prev.date || "") + "T" + String(prev.heure_fin || "00:00"));
    var currStart = new Date(String(curr.date || "") + "T" + String(curr.heure_debut || "00:00"));
    return (currStart - prevEnd) / 3600000;
  }

  function isInsufficientRest(prev, curr, constraints) {
    constraints = mergeConstraints(constraints);
    var diffH = restHoursBetween(prev, curr);
    return diffH < constraints.MIN_REST_HOURS && diffH > -1;
  }

  return {
    DEFAULT_CONSTRAINTS: DEFAULT_CONSTRAINTS,
    mergeConstraints: mergeConstraints,
    timeToMin: timeToMin,
    normalizeShiftWindow: normalizeShiftWindow,
    shiftDurationHours: shiftDurationHours,
    getShiftType: getShiftType,
    calcNightMinutesRaw: calcNightMinutesRaw,
    calcNightMinutes: calcNightMinutes,
    nightBonusHours: nightBonusHours,
    restHoursBetween: restHoursBetween,
    isInsufficientRest: isInsufficientRest
  };
});
