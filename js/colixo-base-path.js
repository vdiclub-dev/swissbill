/**
 * Base-path resolution and href prefixing for GitHub Pages / subfolder deploys.
 * Pure — pass hostname + pathname; no reliance on ambient `location` in tests.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoBasePath = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var APP_SEGMENTS = {
    admin: 1,
    login: 1,
    chauffeur: 1,
    client: 1,
    magasinier: 1,
    "commandes-client": 1
  };

  /**
   * Resolve the public base path prefix for absolute app URLs.
   * - `*.github.io` → first path segment (repo name)
   * - known app roots (`/admin`, `/login`, …) → ''
   * - arbitrary folder deploy → '/' + first segment
   */
  function resolveBasePath(hostname, pathname) {
    var h = hostname || "";
    var path = pathname || "/";
    if (/\.github\.io$/i.test(h)) {
      var pts = path.split("/").filter(Boolean);
      if (pts.length >= 1) return "/" + pts[0];
    }
    var segs = path.split("/").filter(Boolean);
    if (segs.length < 1) return "";
    var raw0 = segs[0];
    var s0 = raw0.replace(/\.html?$/i, "").toLowerCase();
    if (segs.length === 1) {
      if (/\.html?$/i.test(raw0)) return "";
      if (APP_SEGMENTS[s0]) return "";
      return "/" + raw0;
    }
    if (APP_SEGMENTS[s0]) return "";
    return "/" + segs[0];
  }

  /**
   * Prefix an absolute path with a base path ('' on root deploys).
   */
  function buildHref(base, path) {
    var p = path == null ? "/" : String(path);
    if (p === "") p = "/";
    if (p.charAt(0) !== "/") p = "/" + p;
    return (base || "") + p;
  }

  return {
    APP_SEGMENTS: APP_SEGMENTS,
    resolveBasePath: resolveBasePath,
    buildHref: buildHref
  };
});
