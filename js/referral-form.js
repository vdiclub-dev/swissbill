/**
 * Client referral form validation helpers.
 * Pure — no DOM / Supabase. Used by client/js/referrals.js.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoReferralForm = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function normalizeText(value) {
    return String(value == null ? "" : value).trim();
  }

  function normalizeEmail(value) {
    return normalizeText(value).toLowerCase();
  }

  function normalizePhone(value) {
    return normalizeText(value).replace(/[^\d+]/g, "");
  }

  function readField(formData, key) {
    if (!formData) return "";
    if (typeof formData.get === "function") return formData.get(key);
    return formData[key];
  }

  /**
   * Validate a referral FormData-like object or plain map.
   * Returns { valid, errors, payload }.
   */
  function validateReferralForm(formData) {
    var payload = {
      recommended_company_name: normalizeText(readField(formData, "recommended_company_name")),
      recommended_contact_name: normalizeText(readField(formData, "recommended_contact_name")),
      recommended_contact_role: normalizeText(readField(formData, "recommended_contact_role")),
      recommended_email: normalizeEmail(readField(formData, "recommended_email")),
      recommended_phone: normalizePhone(readField(formData, "recommended_phone")),
      recommended_city: normalizeText(readField(formData, "recommended_city")),
      recommended_canton: normalizeText(readField(formData, "recommended_canton")),
      recommended_sector: normalizeText(readField(formData, "recommended_sector")),
      estimated_daily_parcels: normalizeText(readField(formData, "estimated_daily_parcels")),
      message: normalizeText(readField(formData, "message")),
      consent_confirmed: readField(formData, "consent_confirmed") === "on"
    };

    var errors = [];
    if (!payload.recommended_company_name) {
      errors.push("Le nom de l’entreprise est obligatoire.");
    }
    if (!payload.recommended_email && !payload.recommended_phone) {
      errors.push("Ajoutez au minimum un email ou un telephone.");
    }
    if (!payload.recommended_city) {
      errors.push("La ville est obligatoire.");
    }
    if (!payload.consent_confirmed) {
      errors.push("Le consentement professionnel est obligatoire.");
    }
    if (
      payload.recommended_email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.recommended_email)
    ) {
      errors.push("L’email du contact n’est pas valide.");
    }

    if (payload.estimated_daily_parcels) {
      var parcels = Number(payload.estimated_daily_parcels);
      if (!Number.isInteger(parcels) || parcels < 0) {
        errors.push("Le volume estime doit etre un nombre entier positif.");
      } else {
        payload.estimated_daily_parcels = parcels;
      }
    } else {
      payload.estimated_daily_parcels = null;
    }

    return { valid: errors.length === 0, errors: errors, payload: payload };
  }

  return {
    normalizeText: normalizeText,
    normalizeEmail: normalizeEmail,
    normalizePhone: normalizePhone,
    validateReferralForm: validateReferralForm
  };
});
