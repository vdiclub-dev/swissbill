/**
 * Access-code sanitizer used by the login form.
 * Pure — keeps code-login handoff deterministic.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoAccessCode = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /** Uppercase, strip invalid chars, hard-cap at 8 (matches CLT-7290 / legacy). */
  function normalizeAccessCode(value) {
    return String(value || "")
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "")
      .slice(0, 8);
  }

  function looksLikeAccessCode(value) {
    var code = normalizeAccessCode(value);
    return /^[A-Z0-9]{2,8}$/.test(code) || /^[A-Z]{2,4}-\d{3,4}$/.test(code);
  }

  return {
    normalizeAccessCode: normalizeAccessCode,
    looksLikeAccessCode: looksLikeAccessCode
  };
});
