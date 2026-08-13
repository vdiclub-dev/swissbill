/**
 * Public demande-transport lead validation (honeypot / consent / contact).
 * Pure — safe to unit-test in Node without a browser.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoPublicLeadValidate = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /**
   * @param {object} payload Lead fields (company_name, city, email, phone, …)
   * @param {object} flags { honeypot, consent, recentSubmit }
   * @returns {string[]} Human-readable errors (empty = ok)
   */
  function validatePublicLead(payload, flags) {
    payload = payload || {};
    flags = flags || {};
    var errors = [];
    if (flags.honeypot) errors.push("Demande bloquée.");
    if (!payload.company_name) errors.push("Le nom de l'entreprise est obligatoire.");
    if (!payload.city) errors.push("La ville est obligatoire.");
    if (!payload.email && !payload.phone) {
      errors.push("Ajoutez au moins un email ou un téléphone.");
    }
    if (payload.email && !EMAIL_RE.test(String(payload.email))) {
      errors.push("L'email n'est pas valide.");
    }
    if (!flags.consent) {
      errors.push("Veuillez accepter d'être recontacté par Colixo.");
    }
    if (flags.recentSubmit) {
      errors.push("Patientez quelques secondes avant de renvoyer une demande.");
    }
    return errors;
  }

  return {
    validatePublicLead: validatePublicLead
  };
});
