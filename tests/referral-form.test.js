"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const form = require("../js/referral-form.js");

function fd(fields) {
  return fields;
}

describe("normalize helpers", () => {
  it("trims text, lowercases email, strips phone noise", () => {
    assert.equal(form.normalizeText("  Acme SA  "), "Acme SA");
    assert.equal(form.normalizeEmail("  Jean.Dupond@Example.CH "), "jean.dupond@example.ch");
    assert.equal(form.normalizePhone("+41 79 123 45 67"), "+41791234567");
    assert.equal(form.normalizePhone("079/123.45.67"), "0791234567");
  });
});

describe("validateReferralForm", () => {
  const valid = {
    recommended_company_name: "Acme SA",
    recommended_email: "contact@acme.ch",
    recommended_phone: "",
    recommended_city: "Lausanne",
    consent_confirmed: "on",
    estimated_daily_parcels: "12"
  };

  it("accepts a complete email-based referral", () => {
    const r = form.validateReferralForm(fd(valid));
    assert.equal(r.valid, true);
    assert.equal(r.errors.length, 0);
    assert.equal(r.payload.recommended_email, "contact@acme.ch");
    assert.equal(r.payload.estimated_daily_parcels, 12);
    assert.equal(r.payload.consent_confirmed, true);
  });

  it("allows phone without email", () => {
    const r = form.validateReferralForm(
      fd({
        ...valid,
        recommended_email: "",
        recommended_phone: "+41 21 000 00 00"
      })
    );
    assert.equal(r.valid, true);
    assert.equal(r.payload.recommended_phone, "+41210000000");
  });

  it("requires company, city, consent, and email-or-phone", () => {
    const r = form.validateReferralForm(
      fd({
        recommended_company_name: " ",
        recommended_email: "",
        recommended_phone: "",
        recommended_city: "",
        consent_confirmed: ""
      })
    );
    assert.equal(r.valid, false);
    assert.ok(r.errors.some((e) => /entreprise/i.test(e)));
    assert.ok(r.errors.some((e) => /email ou un telephone/i.test(e)));
    assert.ok(r.errors.some((e) => /ville/i.test(e)));
    assert.ok(r.errors.some((e) => /consentement/i.test(e)));
  });

  it("rejects malformed email and non-integer parcel volume", () => {
    const badEmail = form.validateReferralForm(
      fd({ ...valid, recommended_email: "not-an-email" })
    );
    assert.equal(badEmail.valid, false);
    assert.ok(badEmail.errors.some((e) => /email/i.test(e)));

    const badParcels = form.validateReferralForm(
      fd({ ...valid, estimated_daily_parcels: "3.5" })
    );
    assert.equal(badParcels.valid, false);
    assert.ok(badParcels.errors.some((e) => /volume/i.test(e)));

    const emptyParcels = form.validateReferralForm(
      fd({ ...valid, estimated_daily_parcels: "" })
    );
    assert.equal(emptyParcels.valid, true);
    assert.equal(emptyParcels.payload.estimated_daily_parcels, null);
  });
});
