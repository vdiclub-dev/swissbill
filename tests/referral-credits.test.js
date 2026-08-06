"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const credits = require("../client/js/referral-credits.js");

const SAMPLE = [
  { status: "available", amount_chf: 40, remaining_amount_chf: 25, used_amount_chf: 15 },
  { status: "partially_used", amount_chf: 20, remaining_amount_chf: 5, used_amount_chf: 15 },
  { status: "used", amount_chf: 10, remaining_amount_chf: 0, used_amount_chf: 10 },
  { status: "cancelled", amount_chf: 50, remaining_amount_chf: 50, used_amount_chf: 0 }
];

describe("referral credit aggregates", () => {
  it("sums totals while ignoring cancelled credits", () => {
    assert.equal(credits.calculateTotalCredits(SAMPLE), 70);
    assert.equal(credits.calculateUsedCredits(SAMPLE), 40);
  });

  it("only counts remaining amounts on available/partially_used rows", () => {
    assert.equal(credits.calculateAvailableCredits(SAMPLE), 30);
    assert.equal(credits.calculateAvailableCredits([]), 0);
    assert.equal(credits.calculateAvailableCredits(null), 0);
  });
});

describe("simulateInvoiceCreditDeduction", () => {
  it("caps deduction at max percent of the invoice (default 50%)", () => {
    const result = credits.simulateInvoiceCreditDeduction(100, 80);
    assert.equal(result.max_deduction_chf, 50);
    assert.equal(result.credit_applied_chf, 50);
    assert.equal(result.amount_to_pay_chf, 50);
    assert.equal(result.remaining_credit_chf, 30);
  });

  it("never applies more credit than available", () => {
    const result = credits.simulateInvoiceCreditDeduction(200, 20, 50);
    assert.equal(result.credit_applied_chf, 20);
    assert.equal(result.amount_to_pay_chf, 180);
    assert.equal(result.remaining_credit_chf, 0);
  });

  it("handles invalid inputs safely", () => {
    const result = credits.simulateInvoiceCreditDeduction(-10, -5, "x");
    assert.equal(result.invoice_total_chf, 0);
    assert.equal(result.available_credit_chf, 0);
    assert.equal(result.credit_applied_chf, 0);
    assert.equal(result.amount_to_pay_chf, 0);
  });
});
