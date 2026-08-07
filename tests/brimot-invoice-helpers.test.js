"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const brimot = require("../js/brimot-invoice-helpers.js");

describe("normalizeInterventionDate", () => {
  it("accepts YYYY-MM-DD only", () => {
    assert.equal(brimot.normalizeInterventionDate("2026-04-01"), "2026-04-01");
    assert.equal(brimot.normalizeInterventionDate(" 2026-04-01 "), "2026-04-01");
  });

  it("rejects invalid / partial dates", () => {
    assert.equal(brimot.normalizeInterventionDate("01.04.2026"), "");
    assert.equal(brimot.normalizeInterventionDate("2026-4-1"), "");
    assert.equal(brimot.normalizeInterventionDate(null), "");
    assert.equal(brimot.normalizeInterventionDate("not-a-date"), "");
  });
});

describe("splitDesignationAndIntervention / mergeDesignationAndIntervention", () => {
  it("round-trips designation and intervention date tag", () => {
    const merged = brimot.mergeDesignationAndIntervention("Pose radiateur", "2026-04-01");
    assert.equal(merged, "Pose radiateur [DI:2026-04-01]");

    const split = brimot.splitDesignationAndIntervention(merged);
    assert.equal(split.designation, "Pose radiateur");
    assert.equal(split.date_intervention, "2026-04-01");
  });

  it("leaves designation untouched when no tag is present", () => {
    const split = brimot.splitDesignationAndIntervention("Travaux divers");
    assert.equal(split.designation, "Travaux divers");
    assert.equal(split.date_intervention, "");
  });

  it("ignores invalid intervention dates when merging", () => {
    assert.equal(
      brimot.mergeDesignationAndIntervention("Pose", "01/04/2026"),
      "Pose"
    );
  });

  it("does not treat mid-string [DI:] markers as tags", () => {
    const split = brimot.splitDesignationAndIntervention("Note [DI:2026-04-01] suite");
    assert.equal(split.date_intervention, "");
    assert.equal(split.designation, "Note [DI:2026-04-01] suite");
  });
});

describe("buildPaiementPlanData", () => {
  it("splits remaining balance across installments with rounding on the last", () => {
    const plan = brimot.buildPaiementPlanData(100, 30, 3);
    assert.equal(plan.acompteMontant, 30);
    assert.equal(Number((plan.total - plan.acompteMontant).toFixed(2)), 70);
    assert.equal(plan.nbPaiements, 3);
    assert.equal(plan.unitaire, 23.33);
    assert.equal(plan.dernier, 23.34);
    assert.equal(
      Number((plan.acompteMontant + plan.unitaire * 2 + plan.dernier).toFixed(2)),
      100
    );
  });

  it("clamps acompte percent and enforces at least one installment", () => {
    const high = brimot.buildPaiementPlanData(200, 150, 0);
    assert.equal(high.acomptePct, 100);
    assert.equal(high.acompteMontant, 200);
    assert.equal(high.nbPaiements, 1);
    assert.equal(high.unitaire, 0);
    assert.equal(high.dernier, 0);

    const neg = brimot.buildPaiementPlanData(50, -10, 2);
    assert.equal(neg.acomptePct, 0);
    assert.equal(neg.acompteMontant, 0);
    assert.equal(neg.unitaire, 25);
    assert.equal(neg.dernier, 25);
  });
});
