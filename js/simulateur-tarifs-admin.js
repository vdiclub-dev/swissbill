(function () {
  "use strict";

  const SERVICE_OPTIONS = [
    { value: "eco", label: "Eco 48h" },
    { value: "priority", label: "Priority 24h" },
    { value: "express", label: "Express" }
  ];

  const state = {
    auth: null,
    tariffs: []
  };

  document.addEventListener("DOMContentLoaded", initTariffAdmin);

  async function initTariffAdmin() {
    try {
      if (typeof window.colixoRequireRoute !== "function") {
        throw new Error("Protection admin indisponible. Rechargez la page.");
      }

      state.auth = await window.colixoRequireRoute({
        roles: ["admin", "super_admin"],
        legacyRoles: ["admin", "super_admin"],
        redirectTo: "../login/index.html"
      });
      if (!state.auth) return;

      bindActions();
      await loadTariffs();
    } catch (error) {
      showMessage(error.message || "Impossible de charger la grille tarifaire.", "error");
    }
  }

  function getDb() {
    return window.SUPABASE_CLIENT || window.supabaseClient || null;
  }

  function getAdminCredentials() {
    const profile = state.auth?.profile || {};
    const adminId = state.auth?.userId || profile.id || state.auth?.authUser?.id || null;
    const adminCode = profile.code_usr ||
      profile.code ||
      profile.code_acces ||
      profile.code_connexion ||
      (typeof window.colixoGetStoredCode === "function" ? window.colixoGetStoredCode() : null);

    if (!adminId || !adminCode) {
      throw new Error("Session admin incomplète. Déconnectez-vous puis reconnectez-vous.");
    }

    return {
      p_admin_id: adminId,
      p_code: adminCode
    };
  }

  function bindActions() {
    document.getElementById("refreshTariffsBtn")?.addEventListener("click", loadTariffs);
    document.getElementById("addTariffBtn")?.addEventListener("click", addTariffRow);
    document.getElementById("saveTariffsBtn")?.addEventListener("click", saveTariffs);
  }

  async function loadTariffs() {
    const db = getDb();
    if (!db) throw new Error("Client Supabase indisponible.");

    setBusy(true);
    try {
      const { data, error } = await db.rpc("admin_pricing_simulator_list_tariffs", getAdminCredentials());

      if (error) throw error;

      state.tariffs = (data || []).map(normalizeTariff);
      renderTariffs();
      showMessage("Grille tarifaire chargée.", "ok");
    } catch (error) {
      state.tariffs = [];
      renderTariffs();
      showMessage(
        "Impossible de charger les tarifs. Exécutez le SQL 050 dans Supabase, puis rechargez la page.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  function addTariffRow() {
    state.tariffs.push({
      id: null,
      code: "",
      label: "",
      service_type: "eco",
      base_price_chf: 0,
      price_per_km_chf: 0,
      price_per_kg_chf: 0,
      multiplier: 1,
      minimum_billable_weight_kg: 2,
      is_active: false,
      sort_order: nextSortOrder(),
      admin_notes: "",
      isNew: true
    });
    renderTariffs();
    showMessage("Nouvelle ligne ajoutée. Saisissez le nom du tarif, puis sauvez. Le code peut rester vide.", "info");
  }

  async function saveTariffs() {
    const db = getDb();
    if (!db) return showMessage("Client Supabase indisponible.", "error");

    let rows;
    try {
      rows = collectRows();
    } catch (error) {
      return showMessage(error.message, "error");
    }

    setBusy(true);
    try {
      const credentials = getAdminCredentials();
      for (const row of rows) {
        const payload = toDbPayload(row);
        const { data, error } = await db.rpc("admin_pricing_simulator_upsert_tariff", {
          ...credentials,
          p_tariff_id: row.id || null,
          p_payload: payload
        });
        if (error) throw error;
        row.id = data || row.id;
      }

      showMessage("Grille tarifaire sauvegardée.", "ok");
      await loadTariffs();
    } catch (error) {
      showMessage(formatSaveError(error), "error");
    } finally {
      setBusy(false);
    }
  }

  function renderTariffs() {
    const body = document.getElementById("tariffAdminBody");
    if (!body) return;

    if (!state.tariffs.length) {
      body.innerHTML = `<tr><td colspan="11" class="empty-row">Aucun tarif configuré.</td></tr>`;
      return;
    }

    body.innerHTML = state.tariffs.map((tariff, index) => `
      <tr data-index="${index}">
        <td><input id="tariff-code-${index}" value="${escapeHtml(tariff.code)}" autocomplete="off"></td>
        <td><input id="tariff-label-${index}" value="${escapeHtml(tariff.label)}" placeholder="Ex. Livraison régionale"></td>
        <td>
          <select id="tariff-service-${index}">
            ${SERVICE_OPTIONS.map(option => `
              <option value="${option.value}" ${option.value === tariff.service_type ? "selected" : ""}>${option.label}</option>
            `).join("")}
          </select>
        </td>
        <td><input id="tariff-base-${index}" type="number" min="0" step="0.05" value="${formatInputNumber(tariff.base_price_chf)}"></td>
        <td><input id="tariff-km-${index}" type="number" min="0" step="0.01" value="${formatInputNumber(tariff.price_per_km_chf)}"></td>
        <td><input id="tariff-kg-${index}" type="number" min="0" step="0.01" value="${formatInputNumber(tariff.price_per_kg_chf)}"></td>
        <td><input id="tariff-multiplier-${index}" type="number" min="0" step="0.05" value="${formatInputNumber(tariff.multiplier)}"></td>
        <td><input id="tariff-min-weight-${index}" type="number" min="0" step="0.1" value="${formatInputNumber(tariff.minimum_billable_weight_kg)}"></td>
        <td><input id="tariff-sort-${index}" type="number" step="1" value="${Number(tariff.sort_order || 100)}"></td>
        <td><input id="tariff-active-${index}" type="checkbox" ${tariff.is_active ? "checked" : ""} aria-label="Tarif actif"></td>
        <td><textarea id="tariff-notes-${index}" placeholder="Note interne">${escapeHtml(tariff.admin_notes || "")}</textarea></td>
      </tr>
    `).join("");
  }

  function collectRows() {
    const usedCodes = new Set();
    return state.tariffs.map((tariff, index) => {
      const label = document.getElementById(`tariff-label-${index}`)?.value.trim() || "";
      const rawCode = document.getElementById(`tariff-code-${index}`)?.value || "";
      const service = document.getElementById(`tariff-service-${index}`)?.value || "";
      let code = slugify(rawCode || label);

      if (!label) throw new Error(`Ligne ${index + 1}: nom obligatoire.`);
      if (!code) throw new Error(`Ligne ${index + 1}: code automatique impossible. Modifiez le nom.`);
      if (!SERVICE_OPTIONS.some(option => option.value === service)) throw new Error(`Ligne ${index + 1}: service invalide.`);

      const baseCode = code;
      let suffix = 2;
      while (usedCodes.has(code)) {
        code = `${baseCode}_${suffix}`;
        suffix += 1;
      }
      usedCodes.add(code);

      return {
        id: tariff.id,
        code,
        label,
        service_type: service,
        base_price_chf: readNumber(`tariff-base-${index}`),
        price_per_km_chf: readNumber(`tariff-km-${index}`),
        price_per_kg_chf: readNumber(`tariff-kg-${index}`),
        multiplier: readNumber(`tariff-multiplier-${index}`, 1),
        minimum_billable_weight_kg: readNumber(`tariff-min-weight-${index}`, 2),
        sort_order: Math.round(readNumber(`tariff-sort-${index}`, 100)),
        is_active: document.getElementById(`tariff-active-${index}`)?.checked === true,
        admin_notes: document.getElementById(`tariff-notes-${index}`)?.value.trim() || null
      };
    });
  }

  function normalizeTariff(row) {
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

  function nextSortOrder() {
    return state.tariffs.reduce((max, tariff) => Math.max(max, Number(tariff.sort_order || 0)), 0) + 10;
  }

  function readNumber(id, fallback = 0) {
    const value = String(document.getElementById(id)?.value || "").replace(",", ".");
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  }

  function setBusy(isBusy) {
    ["refreshTariffsBtn", "addTariffBtn", "saveTariffsBtn"].forEach(id => {
      const button = document.getElementById(id);
      if (button) button.disabled = isBusy;
    });
  }

  function showMessage(message, type = "info") {
    const target = document.getElementById("tariffAdminMessage");
    if (!target) return;
    target.textContent = message;
    target.className = `admin-message visible ${type}`;
  }

  function formatSaveError(error) {
    const message = String(error?.message || error || "");
    if (message.includes("pricing_simulator_tariffs_code_key") || message.includes("duplicate key")) {
      return "Ce nom ou ce code tarif existe déjà. Laissez le code vide, ou choisissez un nom plus précis.";
    }
    if (message.includes("row-level security") || message.includes("permission denied")) {
      return "Supabase bloque l’enregistrement. Exécutez le SQL 051 puis reconnectez-vous à l’admin.";
    }
    if (message.includes("Service tarif invalide")) {
      return "Choisissez Eco, Priority ou Express dans la colonne Service.";
    }
    if (message.includes("Nom tarif obligatoire")) {
      return "Le nom du tarif est obligatoire.";
    }
    return message || "Impossible de sauvegarder les tarifs.";
  }

  function slugify(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  function formatInputNumber(value) {
    const number = Number(value || 0);
    return Number.isFinite(number) ? String(Math.round(number * 10000) / 10000) : "0";
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
})();
