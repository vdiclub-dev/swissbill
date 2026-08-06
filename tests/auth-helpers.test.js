"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const auth = require("../js/auth-helpers.js");

const CLIENT_PROFILE = {
  id: "user-1",
  role: "client",
  actif: true,
  code: "AB12"
};

describe("roleHomePath", () => {
  it("routes staff and client portal roles correctly", () => {
    assert.equal(auth.roleHomePath("admin"), "/admin/dashboard.html");
    assert.equal(auth.roleHomePath("super_admin"), "/admin/dashboard.html");
    assert.equal(auth.roleHomePath("chauffeur"), "/admin/driver-app.html");
    assert.equal(auth.roleHomePath("magasinier"), "/magasinier/dashboard.html");
    assert.equal(auth.roleHomePath("client"), "/admin/client/portal.html");
    assert.equal(auth.roleHomePath("gestionnaire"), "/admin/client/portal.html");
    assert.equal(auth.roleHomePath("comptable"), "/admin/client/portal.html");
    assert.equal(auth.roleHomePath("sous_utilisateur"), "/admin/client/portal.html");
  });

  it("defaults unknown roles to the client portal", () => {
    assert.equal(auth.roleHomePath("unknown"), "/admin/client/portal.html");
    assert.equal(auth.roleHomePath(undefined), "/admin/client/portal.html");
  });
});

describe("mergeAuthRoles", () => {
  it("keeps legacy roles first and dedupes route roles", () => {
    assert.deepEqual(
      auth.mergeAuthRoles(["client", "gestionnaire"], ["client", "admin"]),
      ["client", "gestionnaire", "admin"]
    );
  });

  it("tolerates non-array inputs", () => {
    assert.deepEqual(auth.mergeAuthRoles(null, "client"), []);
    assert.deepEqual(auth.normalizeRoles(["client", "", null, "admin"]), ["client", "admin"]);
  });
});

describe("login handoff", () => {
  it("serializes and parses a fresh handoff payload", () => {
    const now = 1_700_000_000_000;
    const raw = auth.serializeLoginHandoff(CLIENT_PROFILE, "ab12", now);
    assert.equal(raw.indexOf(auth.LOGIN_HANDOFF_PREFIX), 0);

    const parsed = auth.parseLoginHandoff(raw, auth.LOGIN_HANDOFF_MAX_AGE_MS, now + 1000);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.clear, false);
    assert.equal(parsed.payload.profile.id, "user-1");
    assert.equal(parsed.payload.code, "ab12");
  });

  it("expires stale handoffs and asks the caller to clear window.name", () => {
    const now = 1_700_000_000_000;
    const raw = auth.serializeLoginHandoff(CLIENT_PROFILE, "AB12", now);
    const parsed = auth.parseLoginHandoff(
      raw,
      auth.LOGIN_HANDOFF_MAX_AGE_MS,
      now + auth.LOGIN_HANDOFF_MAX_AGE_MS + 1
    );
    assert.equal(parsed.ok, false);
    assert.equal(parsed.clear, true);
    assert.equal(parsed.payload, null);
  });

  it("rejects missing profile id and corrupt JSON", () => {
    const missingId = auth.serializeLoginHandoff({ role: "client" }, "X", 1);
    assert.equal(auth.parseLoginHandoff(missingId, 1000, 1).ok, false);

    const corrupt = auth.parseLoginHandoff("COLIXO_LOGIN:{bad", 1000, 1);
    assert.equal(corrupt.ok, false);
    assert.equal(corrupt.clear, true);

    assert.equal(auth.parseLoginHandoff("other", 1000, 1).ok, false);
  });

  it("enforces allowed roles and inactive profiles (Edge code-login path)", () => {
    assert.equal(auth.isHandoffProfileAllowed(CLIENT_PROFILE, ["client"]), true);
    assert.equal(auth.isHandoffProfileAllowed(CLIENT_PROFILE, ["admin"]), false);
    assert.equal(
      auth.isHandoffProfileAllowed({ ...CLIENT_PROFILE, actif: false }, ["client"]),
      false
    );

    const ctx = auth.buildHandoffAuthContext(CLIENT_PROFILE, "ZZ99");
    assert.equal(ctx.profileLookup, "handoff");
    assert.equal(ctx.isLegacy, true);
    assert.equal(ctx.userId, "user-1");
    assert.equal(ctx.code, "ZZ99");
  });
});

describe("access code + error classification", () => {
  it("normalizes access codes the same way as portal cookie/storage", () => {
    assert.equal(auth.normalizeAccessCode("  ab12  "), "AB12");
    assert.equal(auth.normalizeAccessCode(""), null);
    assert.equal(auth.normalizeAccessCode(null), null);
  });

  it("keeps legacy storage on retriable errors (regression: Edge timeouts)", () => {
    assert.equal(auth.isRetriableLegacyError(new Error("Connexion trop longue.")), true);
    assert.equal(auth.isRetriableLegacyError(new Error("network failed")), true);
    assert.equal(auth.isRetriableLegacyError(new Error("invalid code")), false);
  });

  it("treats Edge/session timeouts as soft failures", () => {
    assert.equal(
      auth.isSoftSessionFailure(
        new Error("Connexion trop longue. Edge bloque probablement une ancienne session")
      ),
      true
    );
    assert.equal(auth.isSoftSessionFailure(new Error("permission denied")), false);
  });
});
