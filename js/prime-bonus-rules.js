/**
 * Annual prime bonus % + RH alert thresholds.
 * Mirrors supabase/sql/043_prime_annuelle_points.sql (prime_bonus_percent)
 * and 045_prime_rh_alert_recalc_after_void.sql (admin_prime_generate_alerts candidates).
 * Pure — no DOM / Supabase.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoPrimeBonusRules = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var MONTHLY_POINTS_CAP = 100;
  var ANNUAL_POINTS_CAP = 1200;

  /** @type {{min:number,max:number|null,percent:number}[]} */
  var BONUS_BANDS = [
    { min: 0, max: 599, percent: 0 },
    { min: 600, max: 749, percent: 25 },
    { min: 750, max: 899, percent: 50 },
    { min: 900, max: 1049, percent: 75 },
    { min: 1050, max: null, percent: 100 }
  ];

  var RH_ALERT_THRESHOLDS = {
    seriousCountRed: 3,
    seriousCountOrange: 2,
    seriousPointsOrange: 10,
    totalPointsFollowUp: 20
  };

  function nInt(v) {
    var x = parseInt(v, 10);
    return isFinite(x) ? x : 0;
  }

  /**
   * Mirror of public.prime_bonus_percent(p_points).
   * Points above 1200 still return 100% (SQL else branch).
   */
  function primeBonusPercent(points) {
    var p = nInt(points);
    if (p < 600) return 0;
    if (p <= 749) return 25;
    if (p <= 899) return 50;
    if (p <= 1049) return 75;
    return 100;
  }

  function monthlyBalance(pointsDeducted) {
    return Math.max(0, MONTHLY_POINTS_CAP - Math.max(0, nInt(pointsDeducted)));
  }

  function annualPointsFromMonthlyBalances(balances) {
    var sum = (balances || []).reduce(function (s, b) {
      return s + nInt(b);
    }, 0);
    return Math.min(ANNUAL_POINTS_CAP, Math.max(0, sum));
  }

  function badgeForPercent(p) {
    p = nInt(p);
    if (p >= 100) return "b-green";
    if (p >= 75) return "b-blue";
    if (p >= 50) return "b-orange";
    return "b-red";
  }

  function truthyFlag(v) {
    var s = String(v == null ? "" : v).toLowerCase().trim();
    return s === "true" || s === "1" || s === "yes" || s === "oui";
  }

  /**
   * Aggregate active (non-voided) deductions for one employee/month.
   * @param {Array<{severity?:string,points_deducted?:*,metadata?:object,voided_at?:*}>} deductions
   */
  function aggregateDeductionStats(deductions) {
    var seriousCount = 0;
    var seriousPoints = 0;
    var totalPoints = 0;
    var hasManualRed = false;

    (deductions || []).forEach(function (d) {
      if (!d || d.voided_at) return;
      var pts = Math.max(0, nInt(d.points_deducted));
      totalPoints += pts;
      if (String(d.severity || "") === "serious") {
        seriousCount += 1;
        seriousPoints += pts;
      }
      var meta = d.metadata || {};
      if (truthyFlag(meta.immediate_red_alert) || truthyFlag(meta.rh_immediate_red_alert)) {
        hasManualRed = true;
      }
    });

    return {
      serious_deductions_count: seriousCount,
      serious_points_total: seriousPoints,
      total_points_deducted: totalPoints,
      has_manual_red: hasManualRed
    };
  }

  /**
   * Expected RH alert candidates for one employee month (SQL 045 union rules).
   * Does not persist — returns the set that should exist after generate.
   */
  function evaluateRhAlertsFromStats(stats) {
    stats = stats || {};
    var seriousCount = nInt(stats.serious_deductions_count);
    var seriousPoints = nInt(stats.serious_points_total);
    var totalPoints = nInt(stats.total_points_deducted);
    var alerts = [];

    if (stats.has_manual_red) {
      alerts.push({
        alert_type: "manual_red",
        severity_level: "red"
      });
    }
    if (seriousCount >= RH_ALERT_THRESHOLDS.seriousCountRed) {
      alerts.push({
        alert_type: "serious_count_3",
        severity_level: "red"
      });
    } else if (seriousCount === RH_ALERT_THRESHOLDS.seriousCountOrange) {
      alerts.push({
        alert_type: "serious_count_2",
        severity_level: "orange"
      });
    }
    if (seriousPoints >= RH_ALERT_THRESHOLDS.seriousPointsOrange) {
      alerts.push({
        alert_type: "serious_points_10",
        severity_level: "orange"
      });
    }
    if (totalPoints >= RH_ALERT_THRESHOLDS.totalPointsFollowUp) {
      alerts.push({
        alert_type: "total_points_20",
        severity_level: "follow_up"
      });
    }
    return alerts;
  }

  function evaluateRhAlertsFromDeductions(deductions) {
    return evaluateRhAlertsFromStats(aggregateDeductionStats(deductions));
  }

  /** UI gate: warning letter draft for red / serious_count_3 / manual_red. */
  function canPrepareWarningLetter(alert) {
    if (!alert) return false;
    return (
      alert.severity_level === "red" ||
      alert.alert_type === "serious_count_3" ||
      alert.alert_type === "manual_red"
    );
  }

  return {
    MONTHLY_POINTS_CAP: MONTHLY_POINTS_CAP,
    ANNUAL_POINTS_CAP: ANNUAL_POINTS_CAP,
    BONUS_BANDS: BONUS_BANDS,
    RH_ALERT_THRESHOLDS: RH_ALERT_THRESHOLDS,
    primeBonusPercent: primeBonusPercent,
    monthlyBalance: monthlyBalance,
    annualPointsFromMonthlyBalances: annualPointsFromMonthlyBalances,
    badgeForPercent: badgeForPercent,
    aggregateDeductionStats: aggregateDeductionStats,
    evaluateRhAlertsFromStats: evaluateRhAlertsFromStats,
    evaluateRhAlertsFromDeductions: evaluateRhAlertsFromDeductions,
    canPrepareWarningLetter: canPrepareWarningLetter
  };
});
