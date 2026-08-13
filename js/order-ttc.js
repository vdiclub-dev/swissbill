/**
 * Order HT → TTC helper (Swiss % TVA).
 * Pure — used by js/orders.js draft creation.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoOrderTtc = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function calcTtc(ht, tvaRate) {
    var htNum = Number(ht || 0);
    var rateNum = Number(tvaRate || 0);
    return +(htNum * (1 + rateNum / 100)).toFixed(2);
  }

  return {
    calcTtc: calcTtc
  };
});
