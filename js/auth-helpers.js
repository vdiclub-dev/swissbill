/**
 * Pure auth helpers shared by login handoff / role routing.
 * Safe to unit-test in Node without a browser or Supabase.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoAuthHelpers = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var LOGIN_HANDOFF_PREFIX = "COLIXO_LOGIN:";
  var LOGIN_HANDOFF_MAX_AGE_MS = 10 * 60 * 1000;

  var ROLE_HOME_PATHS = {
    super_admin: "/admin/dashboard.html",
    admin: "/admin/dashboard.html",
    chauffeur: "/admin/driver-app.html",
    magasinier: "/magasinier/dashboard.html",
    client: "/admin/client/portal.html",
    gestionnaire: "/admin/client/portal.html",
    comptable: "/admin/client/portal.html",
    sous_utilisateur: "/admin/client/portal.html"
  };

  function normalizeRoles(roles) {
    return Array.isArray(roles) ? roles.filter(Boolean) : [];
  }

  function roleHomePath(role) {
    return ROLE_HOME_PATHS[role] || "/admin/client/portal.html";
  }

  function mergeAuthRoles(legacyRoles, routeRoles) {
    var legacy = normalizeRoles(legacyRoles);
    var route = normalizeRoles(routeRoles);
    return legacy.concat(route.filter(function (r) {
      return legacy.indexOf(r) === -1;
    }));
  }

  function normalizeAccessCode(code) {
    if (code == null || code === "") return null;
    var normalized = String(code).trim().toUpperCase();
    return normalized || null;
  }

  function serializeLoginHandoff(profile, code, ts) {
    if (!profile) return "";
    return LOGIN_HANDOFF_PREFIX + JSON.stringify({
      profile: profile,
      code: code,
      ts: ts == null ? Date.now() : ts
    });
  }

  /**
   * Parse window.name-style login handoff payload.
   * Returns { ok, clear, payload } so callers can clear stale/corrupt names.
   */
  function parseLoginHandoff(raw, maxAgeMs, nowMs) {
    try {
      var text = raw == null ? "" : String(raw);
      if (text.indexOf(LOGIN_HANDOFF_PREFIX) !== 0) {
        return { ok: false, clear: false, payload: null };
      }
      var payload = JSON.parse(text.slice(LOGIN_HANDOFF_PREFIX.length));
      if (!payload || !payload.profile || !payload.profile.id) {
        return { ok: false, clear: false, payload: null };
      }
      var age = (nowMs == null ? Date.now() : nowMs) - Number(payload.ts || 0);
      if (maxAgeMs && (!Number.isFinite(age) || age > maxAgeMs)) {
        return { ok: false, clear: true, payload: null };
      }
      return { ok: true, clear: false, payload: payload };
    } catch (e) {
      return { ok: false, clear: true, payload: null };
    }
  }

  function isHandoffProfileAllowed(profile, allowedRoles) {
    if (!profile || profile.actif === false) return false;
    var allowed = normalizeRoles(allowedRoles);
    if (allowed.length && allowed.indexOf(profile.role) === -1) return false;
    return true;
  }

  function buildHandoffAuthContext(profile, code) {
    if (!profile || !profile.id) return null;
    return {
      session: null,
      authUser: null,
      profile: profile,
      userId: profile.id,
      role: profile.role,
      isLegacy: true,
      mismatch: false,
      profileLookup: "handoff",
      code: code || profile.code || null
    };
  }

  /** Errors where legacy storage must be kept (timeout/network), not wiped. */
  function isRetriableLegacyError(err) {
    return /trop longue|timeout|network|fetch/i.test(
      String(err && err.message ? err.message : err)
    );
  }

  /** Soft Edge/session failures that should fall through to null, not throw. */
  function isSoftSessionFailure(err) {
    return /trop longue|timeout|ancienne session|edge/i.test(
      String(err && err.message ? err.message : err)
    );
  }

  return {
    LOGIN_HANDOFF_PREFIX: LOGIN_HANDOFF_PREFIX,
    LOGIN_HANDOFF_MAX_AGE_MS: LOGIN_HANDOFF_MAX_AGE_MS,
    ROLE_HOME_PATHS: ROLE_HOME_PATHS,
    normalizeRoles: normalizeRoles,
    roleHomePath: roleHomePath,
    mergeAuthRoles: mergeAuthRoles,
    normalizeAccessCode: normalizeAccessCode,
    serializeLoginHandoff: serializeLoginHandoff,
    parseLoginHandoff: parseLoginHandoff,
    isHandoffProfileAllowed: isHandoffProfileAllowed,
    buildHandoffAuthContext: buildHandoffAuthContext,
    isRetriableLegacyError: isRetriableLegacyError,
    isSoftSessionFailure: isSoftSessionFailure
  };
});
