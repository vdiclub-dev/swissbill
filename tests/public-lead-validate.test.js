"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const lead = require("../js/public-lead-validate.js");

const OK = {
  company_name: "Cave Example SA",
  city: "Lausanne",
  email: "ops@example.ch",
  phone: ""
};

describe("validatePublicLead", () => {
  it("accepts a minimal valid payload with consent", () => {
    assert.deepEqual(lead.validatePublicLead(OK, { consent: true }), []);
  });

  it("blocks honeypot submissions", () => {
    const errors = lead.validatePublicLead(OK, { honeypot: "http://spam", consent: true });
    assert.ok(errors.includes("Demande bloquée."));
  });

  it("requires company and city", () => {
    const errors = lead.validatePublicLead(
      { company_name: "", city: "", email: "a@b.ch" },
      { consent: true }
    );
    assert.ok(errors.includes("Le nom de l'entreprise est obligatoire."));
    assert.ok(errors.includes("La ville est obligatoire."));
  });

  it("requires email or phone, and validates email shape", () => {
    assert.ok(
      lead
        .validatePublicLead({ company_name: "X", city: "Y" }, { consent: true })
        .includes("Ajoutez au moins un email ou un téléphone.")
    );
    assert.ok(
      lead
        .validatePublicLead(
          { company_name: "X", city: "Y", email: "not-an-email" },
          { consent: true }
        )
        .includes("L'email n'est pas valide.")
    );
    assert.deepEqual(
      lead.validatePublicLead(
        { company_name: "X", city: "Y", phone: "+41791234567" },
        { consent: true }
      ),
      []
    );
  });

  it("requires consent and rate-limits recent submits", () => {
    assert.ok(
      lead.validatePublicLead(OK, { consent: false }).includes(
        "Veuillez accepter d'être recontacté par Colixo."
      )
    );
    assert.ok(
      lead
        .validatePublicLead(OK, { consent: true, recentSubmit: true })
        .includes("Patientez quelques secondes avant de renvoyer une demande.")
    );
  });
});
