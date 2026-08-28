/**
 * Brimot vehicle operating-cost simulation (pure compute).
 * Extracted from simulation-vehicule.js for Node unit tests.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.BrimotVehicleSimCompute = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULTS = {
    daysPerMonth: 22,
    monthsPerYear: 12,
    referenceYear: 2026,
    grossSalary: 5000,
    extraSocialRate: 0,
    avsRate: 5.5,
    unemploymentRate: 1.15,
    lppRate: 10,
    vacationRate: 10.5,
    kmPerDay: 180,
    leasingMonthly: 850,
    vehicleInsuranceYearly: 2400,
    companyInsuranceYearly: 1200,
    taxYearly: 900,
    vignetteYearly: 40,
    maintenanceCost: 1800,
    maintenanceKm: 30000,
    tiresCost: 1200,
    tiresKm: 30000,
    dieselPrice: 1.95,
    consumptionPer100: 10,
    parcelsPerDay: 85,
    pricePerParcel: 4.5,
    targetMarginRate: 15,
    otherDailyCosts: 0
  };

  function toNumber(value, fallback) {
    var n = Number(value);
    return isFinite(n) ? n : fallback;
  }

  /**
   * Clamp form values the same way readForm() does in the UI.
   */
  function normalizeState(raw) {
    raw = raw || {};
    var state = {};
    Object.keys(DEFAULTS).forEach(function (key) {
      state[key] = toNumber(raw[key], DEFAULTS[key]);
    });
    state.daysPerMonth = Math.max(1, state.daysPerMonth);
    state.monthsPerYear = Math.min(12, Math.max(1, state.monthsPerYear));
    state.maintenanceKm = Math.max(1, state.maintenanceKm);
    state.tiresKm = Math.max(1, state.tiresKm);
    state.targetMarginRate = Math.min(95, Math.max(0, state.targetMarginRate));
    return state;
  }

  function compute(rawState) {
    var state = normalizeState(rawState);
    var totalSocialRate =
      state.extraSocialRate +
      state.avsRate +
      state.unemploymentRate +
      state.lppRate +
      state.vacationRate;
    var chargedSalaryMonthly = state.grossSalary * (1 + totalSocialRate / 100);
    var daysPerYear = state.daysPerMonth * state.monthsPerYear;
    var annualFixedCosts =
      state.leasingMonthly * state.monthsPerYear +
      state.vehicleInsuranceYearly +
      state.companyInsuranceYearly +
      state.taxYearly +
      state.vignetteYearly;

    var salaryDailyCost = chargedSalaryMonthly / state.daysPerMonth;
    var fixedVehicleDailyCost = annualFixedCosts / daysPerYear;
    var fixedDailyCost = fixedVehicleDailyCost + salaryDailyCost;
    var dieselPerKm = state.dieselPrice * (state.consumptionPer100 / 100);
    var maintenancePerKm = state.maintenanceCost / state.maintenanceKm;
    var tiresPerKm = state.tiresCost / state.tiresKm;
    var variablePerKm = dieselPerKm + maintenancePerKm + tiresPerKm;
    var costPerDay =
      fixedDailyCost + variablePerKm * state.kmPerDay + state.otherDailyCosts;
    var costPerKm = state.kmPerDay > 0 ? costPerDay / state.kmPerDay : 0;
    var costPerParcel =
      state.parcelsPerDay > 0 ? costPerDay / state.parcelsPerDay : 0;
    var revenuePerDay = state.parcelsPerDay * state.pricePerParcel;
    var profitPerDay = revenuePerDay - costPerDay;
    var revenuePerYear = revenuePerDay * daysPerYear;
    var profitPerYear = profitPerDay * daysPerYear;
    var breakEvenPricePerParcel =
      state.parcelsPerDay > 0 ? costPerDay / state.parcelsPerDay : 0;
    var targetRevenuePerDay = costPerDay / (1 - state.targetMarginRate / 100);
    var targetPricePerParcel =
      state.parcelsPerDay > 0 ? targetRevenuePerDay / state.parcelsPerDay : 0;

    return {
      state: state,
      totalSocialRate: totalSocialRate,
      chargedSalaryMonthly: chargedSalaryMonthly,
      daysPerYear: daysPerYear,
      annualFixedCosts: annualFixedCosts,
      salaryDailyCost: salaryDailyCost,
      fixedVehicleDailyCost: fixedVehicleDailyCost,
      fixedDailyCost: fixedDailyCost,
      dieselPerKm: dieselPerKm,
      maintenancePerKm: maintenancePerKm,
      tiresPerKm: tiresPerKm,
      variablePerKm: variablePerKm,
      costPerDay: costPerDay,
      costPerKm: costPerKm,
      costPerParcel: costPerParcel,
      revenuePerDay: revenuePerDay,
      revenuePerYear: revenuePerYear,
      profitPerDay: profitPerDay,
      profitPerYear: profitPerYear,
      breakEvenPricePerParcel: breakEvenPricePerParcel,
      targetRevenuePerDay: targetRevenuePerDay,
      targetPricePerParcel: targetPricePerParcel
    };
  }

  return {
    DEFAULTS: DEFAULTS,
    normalizeState: normalizeState,
    compute: compute
  };
});
