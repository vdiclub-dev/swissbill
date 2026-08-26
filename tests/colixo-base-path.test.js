"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const bp = require("../js/colixo-base-path.js");

describe("resolveBasePath", () => {
  it("uses the repo segment on github.io", () => {
    assert.equal(
      bp.resolveBasePath("vdiclub-dev.github.io", "/swissbill/admin/dashboard.html"),
      "/swissbill"
    );
    assert.equal(bp.resolveBasePath("user.github.io", "/my-repo/"), "/my-repo");
  });

  it("returns empty prefix for known app roots and root HTML", () => {
    assert.equal(bp.resolveBasePath("www.colixo.ch", "/admin/dashboard.html"), "");
    assert.equal(bp.resolveBasePath("www.colixo.ch", "/login/index.html"), "");
    assert.equal(bp.resolveBasePath("www.colixo.ch", "/client/referrals.html"), "");
    assert.equal(bp.resolveBasePath("www.colixo.ch", "/index.html"), "");
    assert.equal(bp.resolveBasePath("www.colixo.ch", "/"), "");
    assert.equal(bp.resolveBasePath("localhost", "/commandes-client.html"), "");
  });

  it("keeps the first segment for arbitrary folder deploys", () => {
    assert.equal(bp.resolveBasePath("preview.example", "/preview-build/admin/"), "/preview-build");
    assert.equal(bp.resolveBasePath("preview.example", "/preview-build"), "/preview-build");
  });
});

describe("buildHref", () => {
  it("prefixes absolute paths and normalizes empties", () => {
    assert.equal(bp.buildHref("", "/login/index.html"), "/login/index.html");
    assert.equal(bp.buildHref("/swissbill", "/login/index.html"), "/swissbill/login/index.html");
    assert.equal(bp.buildHref("/swissbill", "login/index.html"), "/swissbill/login/index.html");
    assert.equal(bp.buildHref("/swissbill", ""), "/swissbill/");
    assert.equal(bp.buildHref("/swissbill", null), "/swissbill/");
  });
});
