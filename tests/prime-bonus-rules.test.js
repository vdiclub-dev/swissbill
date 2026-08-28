"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const rules = require("../js/prime-bonus-rules.js");

describe("primeBonusPercent", () => {
  it("matches SQL bands including boundaries and high overflow", () => {
    assert.equal(rules.primeBonusPercent(null), 0);
    assert.equal(rules.primeBonusPercent(599), 0);
    assert.equal(rules.primeBonusPercent(600), 25);
    assert.equal(rules.primeBonusPercent(749), 25);
    assert.equal(rules.primeBonusPercent(750), 50);
    assert.equal(rules.primeBonusPercent(899), 50);
    assert.equal(rules.primeBonusPercent(900), 75);
    assert.equal(rules.primeBonusPercent(1049), 75);
    assert.equal(rules.primeBonusPercent(1050), 100);
    assert.equal(rules.primeBonusPercent(1200), 100);
    assert.equal(rules.primeBonusPercent(1500), 100);
  });
});

describe("monthlyBalance / annualPoints", () => {
  it("caps monthly at 100 and annual at 1200", () => {
    assert.equal(rules.MONTHLY_POINTS_CAP, 100);
    assert.equal(rules.monthlyBalance(0), 100);
    assert.equal(rules.monthlyBalance(35), 65);
    assert.equal(rules.monthlyBalance(100), 0);
    assert.equal(rules.monthlyBalance(140), 0);
    assert.equal(
      rules.annualPointsFromMonthlyBalances([100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100]),
      1200
    );
    assert.equal(rules.primeBonusPercent(rules.annualPointsFromMonthlyBalances([100, 100, 100, 100, 100, 100])), 25);
    assert.equal(rules.primeBonusPercent(rules.annualPointsFromMonthlyBalances([100, 100, 100, 100, 100, 100, 100, 50])), 50);
  });
});

describe("badgeForPercent", () => {
  it("maps bonus tiers to UI badge classes", () => {
    assert.equal(rules.badgeForPercent(100), "b-green");
    assert.equal(rules.badgeForPercent(75), "b-blue");
    assert.equal(rules.badgeForPercent(50), "b-orange");
    assert.equal(rules.badgeForPercent(25), "b-red");
    assert.equal(rules.badgeForPercent(0), "b-red");
  });
});

describe("evaluateRhAlertsFromDeductions", () => {
  it("fires manual red from metadata flags", () => {
    const alerts = rules.evaluateRhAlertsFromDeductions([
      { severity: "light", points_deducted: 2, metadata: { immediate_red_alert: "oui" } }
    ]);
    assert.deepEqual(alerts.map((a) => a.alert_type), ["manual_red"]);
    assert.equal(alerts[0].severity_level, "red");
  });

  it("uses count=2 orange and count>=3 red (045 rules)", () => {
    const two = rules.evaluateRhAlertsFromStats({
      serious_deductions_count: 2,
      serious_points_total: 6,
      total_points_deducted: 6,
      has_manual_red: false
    });
    assert.deepEqual(two.map((a) => a.alert_type), ["serious_count_2"]);
    assert.equal(two[0].severity_level, "orange");

    const three = rules.evaluateRhAlertsFromStats({
      serious_deductions_count: 3,
      serious_points_total: 9,
      total_points_deducted: 9,
      has_manual_red: false
    });
    assert.deepEqual(three.map((a) => a.alert_type), ["serious_count_3"]);
    assert.equal(three[0].severity_level, "red");
  });

  it("stacks serious points and total points thresholds", () => {
    const alerts = rules.evaluateRhAlertsFromDeductions([
      { severity: "serious", points_deducted: 12 },
      { severity: "light", points_deducted: 10 }
    ]);
    const types = alerts.map((a) => a.alert_type).sort();
    assert.deepEqual(types, ["serious_points_10", "total_points_20"]);
  });

  it("ignores voided deductions", () => {
    const alerts = rules.evaluateRhAlertsFromDeductions([
      { severity: "serious", points_deducted: 20, voided_at: "2026-01-01T00:00:00Z" },
      { severity: "serious", points_deducted: 5 }
    ]);
    assert.deepEqual(alerts, []);
  });
});

describe("canPrepareWarningLetter", () => {
  it("allows red / serious_count_3 / manual_red only", () => {
    assert.equal(rules.canPrepareWarningLetter({ severity_level: "red", alert_type: "x" }), true);
    assert.equal(rules.canPrepareWarningLetter({ severity_level: "orange", alert_type: "serious_count_3" }), true);
    assert.equal(rules.canPrepareWarningLetter({ severity_level: "orange", alert_type: "manual_red" }), true);
    assert.equal(rules.canPrepareWarningLetter({ severity_level: "orange", alert_type: "serious_count_2" }), false);
    assert.equal(rules.canPrepareWarningLetter(null), false);
  });
});
