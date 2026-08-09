/**
 * Pure helpers for the admin simulator tariff grid.
 * Safe to unit-test in Node without DOM / Supabase.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoSimulateurTarifsHelpers = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var SERVICE_OPTIONS = [
    { value: "eco", label: "Eco 48h" },
    { value: "priority", label: "Priority 24h" },
    { value: "express", label: "Express" }
  ];

  function slugify(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  /** Deduplicate codes within a save batch (label → slug, then _2, _3…). */
  function ensureUniqueCode(rawCode, label, usedCodes) {
    var used = usedCodes || new Set();
    var code = slugify(rawCode || label);
    if (!code) return "";
    var baseCode = code;
    var suffix = 2;
    while (used.has(code)) {
      code = baseCode + "_" + suffix;
      suffix += 1;
    }
    used.add(code);
    return code;
  }

  function normalizeTariff(row) {
    row = row || {};
    return {
      id: row.id || null,
      code: row.code || "",
      label: row.label || "",
      service_type: row.service_type || "eco",
      base_price_chf: Number(row.base_price_chf || 0),
      price_per_km_chf: Number(row.price_per_km_chf || 0),
      price_per_kg_chf: Number(row.price_per_kg_chf || 0),
      multiplier: Number(row.multiplier || 1),
      minimum_billable_weight_kg: Number(row.minimum_billable_weight_kg || 2),
      is_active: row.is_active !== false,
      sort_order: Number(row.sort_order || 100),
      admin_notes: row.admin_notes || ""
    };
  }

  function toDbPayload(row) {
    return {
      code: row.code,
      label: row.label,
      service_type: row.service_type,
      base_price_chf: row.base_price_chf,
      price_per_km_chf: row.price_per_km_chf,
      price_per_kg_chf: row.price_per_kg_chf,
      multiplier: row.multiplier,
      minimum_billable_weight_kg: row.minimum_billable_weight_kg,
      is_active: row.is_active,
      sort_order: row.sort_order,
      admin_notes: row.admin_notes
    };
  }

  function isValidServiceType(service) {
    return SERVICE_OPTIONS.some(function (option) {
      return option.value === service;
    });
  }

  function formatSaveError(error) {
    var message = String((error && error.message) || error || "");
    if (
      message.indexOf("pricing_simulator_tariffs_code_key") !== -1 ||
      message.indexOf("duplicate key") !== -1
    ) {
      return "Ce nom ou ce code tarif existe déjà. Laissez le code vide, ou choisissez un nom plus précis.";
    }
    if (
      message.indexOf("row-level security") !== -1 ||
      message.indexOf("permission denied") !== -1
    ) {
      return "Supabase bloque l’enregistrement. Exécutez le SQL 051 puis reconnectez-vous à l’admin.";
    }
    if (message.indexOf("Service tarif invalide") !== -1) {
      return "Choisissez Eco, Priority ou Express dans la colonne Service.";
    }
    if (message.indexOf("Nom tarif obligatoire") !== -1) {
      return "Le nom du tarif est obligatoire.";
    }
    return message || "Impossible de sauvegarder les tarifs.";
  }

  return {
    SERVICE_OPTIONS: SERVICE_OPTIONS,
    slugify: slugify,
    ensureUniqueCode: ensureUniqueCode,
    normalizeTariff: normalizeTariff,
    toDbPayload: toDbPayload,
    isValidServiceType: isValidServiceType,
    formatSaveError: formatSaveError
  };
});
