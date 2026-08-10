/**
 * Variable weight tariff calculator shared by admin tarifs + client portal.
 * Formula: (base + increment_per_kg × kg) × quantity
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoVariableTariffCalc = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function toFiniteNumber(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function calculateVariableTariff(input) {
    input = input || {};
    var base = toFiniteNumber(input.base, 0);
    var incrementPerKg = toFiniteNumber(
      input.incrementPerKg != null ? input.incrementPerKg : input.incr,
      0
    );
    var weightKg = toFiniteNumber(
      input.weightKg != null ? input.weightKg : input.kg,
      0
    );
    var quantity = Math.max(
      1,
      parseInt(
        input.quantity != null ? input.quantity : input.qty,
        10
      ) || 1
    );
    var enabled = incrementPerKg > 0;
    if (!enabled || weightKg <= 0) {
      return {
        enabled: enabled,
        ready: false,
        base: base,
        incrementPerKg: incrementPerKg,
        weightKg: weightKg,
        quantity: quantity,
        unitPrice: 0,
        total: 0
      };
    }
    var unitPrice = base + incrementPerKg * weightKg;
    return {
      enabled: true,
      ready: true,
      base: base,
      incrementPerKg: incrementPerKg,
      weightKg: weightKg,
      quantity: quantity,
      unitPrice: unitPrice,
      total: unitPrice * quantity
    };
  }

  function formatMoney(value, digits) {
    var n = toFiniteNumber(value, 0);
    var d = digits == null ? 2 : digits;
    return n.toFixed(d);
  }

  /**
   * Human-readable formula line for admin/portal calculators.
   */
  function formatVariableTariffFormula(result, opts) {
    result = result || {};
    opts = opts || {};
    var money = typeof opts.formatMoney === "function" ? opts.formatMoney : formatMoney;
    if (!result.enabled) return "";
    if (!result.ready) {
      return (
        (result.base > 0 ? money(result.base) + " + " : "") +
        money(result.incrementPerKg) +
        " × kg"
      );
    }
    if (result.quantity > 1) {
      return money(result.unitPrice) + " × " + result.quantity + " colis";
    }
    return (
      (result.base > 0 ? money(result.base) + " + " : "") +
      money(result.incrementPerKg) +
      " × " +
      toFiniteNumber(result.weightKg, 0).toFixed(1) +
      " kg"
    );
  }

  return {
    calculateVariableTariff: calculateVariableTariff,
    formatVariableTariffFormula: formatVariableTariffFormula,
    formatMoney: formatMoney
  };
});
