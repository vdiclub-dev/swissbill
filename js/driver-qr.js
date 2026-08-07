/**
 * Pure driver QR payload parsing helpers.
 * Safe to unit-test in Node without a browser or camera.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoDriverQr = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /**
   * Normalize scanned QR content into { id, orderNumber, raw }.
   * Supports JSON objects, absolute URLs with query params, and plain text.
   */
  function parseDriverQrPayload(raw) {
    var text = String(raw || "").trim();
    if (!text) return null;

    try {
      var parsed = JSON.parse(text);
      if (parsed && typeof parsed === "object") {
        return {
          id: parsed.id || parsed.order_id || parsed.transport_id || null,
          orderNumber: parsed.order_number || parsed.numero || parsed.num || null,
          raw: text
        };
      }
    } catch (e) {}

    // Only treat absolute http(s) links as URLs. Prefixes like "Commande:" must
    // not be parsed as custom schemes by the URL constructor.
    if (/^https?:\/\//i.test(text)) {
      try {
        var url = new URL(text);
        return {
          id: url.searchParams.get("id") || url.searchParams.get("order_id") || url.searchParams.get("transport_id") || null,
          orderNumber:
            url.searchParams.get("order") ||
            url.searchParams.get("order_number") ||
            url.searchParams.get("num") ||
            null,
          raw: text
        };
      } catch (e2) {}
    }

    var direct = text.match(/^(?:order|commande|colis|id)\s*[:#-]?\s*(.+)$/i);
    var token = direct ? direct[1].trim() : text;

    return {
      id: /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(token) ? token : null,
      orderNumber: token,
      raw: text
    };
  }

  return {
    parseDriverQrPayload: parseDriverQrPayload
  };
});
