const COLIXO_PRICING = {
  minimumBillableWeight: 2,
  tariffs: [
    { id: "eco", label: "Eco 48h", basePrice: 6.50, pricePerKm: 0.85, pricePerKg: 0.15, multiplier: 1.00, active: true },
    { id: "priority", label: "Priority 24h", basePrice: 6.50, pricePerKm: 0.85, pricePerKg: 0.15, multiplier: 1.25, active: true },
    { id: "express", label: "Express", basePrice: 6.50, pricePerKm: 0.85, pricePerKg: 0.15, multiplier: 1.80, active: true }
  ]
};

const POSTE_COMPARISON_TARIFFS = [
  {
    id: "economique",
    label: "Economique",
    tiers: [
      { label: "Jusqu’à 2 kg", maxWeight: 2, price: 9.00 },
      { label: "Jusqu’à 10 kg", maxWeight: 10, price: 12.00 },
      { label: "Jusqu’à 30 kg", maxWeight: 30, price: 21.00 },
      { label: "Encombrant", maxWeight: Infinity, price: 31.00 }
    ]
  },
  {
    id: "priority",
    label: "PostPac Priority",
    tiers: [
      { label: "Jusqu’à 2 kg", maxWeight: 2, price: 10.50 },
      { label: "Jusqu’à 10 kg", maxWeight: 10, price: 13.50 },
      { label: "Jusqu’à 30 kg", maxWeight: 30, price: 22.50 },
      { label: "Encombrant", maxWeight: Infinity, price: 32.50 }
    ]
  },
  {
    id: "express",
    label: "Express",
    tiers: [
      { label: "Jusqu’à 2 kg", maxWeight: 2, price: 17.00 },
      { label: "Jusqu’à 10 kg", maxWeight: 10, price: 23.00 },
      { label: "Jusqu’à 30 kg", maxWeight: 30, price: 29.00 },
      { label: "Encombrant", maxWeight: Infinity, price: 38.00 }
    ]
  }
];

const TARIFF_STORAGE_KEY = "colixo_simulator_tariff_grid_v1";

let simulatorMap = null;
let simulatorLayer = null;
let lastRouteCoords = null;
let tariffGrid = [];
let simulatorInitialized = false;

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initPricingSimulator);
} else {
  initPricingSimulator();
}

function initPricingSimulator() {
  if (simulatorInitialized) return;
  simulatorInitialized = true;

  const form = document.getElementById("pricingSimulatorForm");
  tariffGrid = loadTariffGrid();
  renderDeliverySpeedOptions();
  renderTariffGrid();
  bindTariffGridActions();
  initMap();
  if (!form) return;

  form.addEventListener("submit", async event => {
    event.preventDefault();
    clearSimulatorError();

    const startAddress = document.getElementById("startAddress")?.value.trim() || "";
    const endAddress = document.getElementById("endAddress")?.value.trim() || "";
    const weightKg = Number(document.getElementById("weightKg")?.value || 0);
    const speed = document.getElementById("deliverySpeed")?.value || "";

    if (!startAddress) return showSimulatorError("Veuillez saisir une adresse de départ.");
    if (!endAddress) return showSimulatorError("Veuillez saisir une adresse d’arrivée.");
    if (!Number.isFinite(weightKg) || weightKg < 0.1) return showSimulatorError("Veuillez saisir un poids valide.");
    if (!getTariffById(speed)) return showSimulatorError("Veuillez sélectionner un tarif actif.");

    await runSimulation({ startAddress, endAddress, weightKg, speed });
  });
}

async function runSimulation({ startAddress, endAddress, weightKg, speed }) {
  const button = document.getElementById("calculatePriceBtn");
  const buttonLabel = button?.querySelector("span");
  const originalLabel = buttonLabel?.textContent || "Calculer le prix";

  try {
    if (button) button.disabled = true;
    if (buttonLabel) buttonLabel.textContent = "Calcul en cours...";

    const distanceKm = await calculateRouteDistance(startAddress, endAddress);
    const priceInfo = calculateColixoPrice(distanceKm, weightKg, speed);
    const result = {
      startAddress,
      endAddress,
      distanceKm,
      weightKg,
      speed,
      ...priceInfo
    };

    updateMap(lastRouteCoords?.startCoords, lastRouteCoords?.endCoords);
    displaySimulationResult(result);
  } catch (error) {
    showSimulatorError(error.publicMessage || "Impossible de calculer l’itinéraire pour le moment.");
  } finally {
    if (button) button.disabled = false;
    if (buttonLabel) buttonLabel.textContent = originalLabel;
  }
}

async function geocodeAddress(address) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("accept-language", "fr");
  url.searchParams.set("countrycodes", "ch");
  url.searchParams.set("q", address);

  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json" }
  });

  if (!response.ok) {
    throw createPublicError("Impossible de calculer l’itinéraire pour le moment.");
  }

  const results = await response.json();
  const match = Array.isArray(results) ? results[0] : null;
  if (!match?.lat || !match?.lon) return null;

  return {
    lat: Number(match.lat),
    lng: Number(match.lon),
    label: match.display_name || address
  };
}

async function calculateRouteDistance(startAddress, endAddress) {
  const [startCoords, endCoords] = await Promise.all([
    geocodeAddress(startAddress),
    geocodeAddress(endAddress)
  ]);

  if (!startCoords) throw createPublicError("Adresse de départ introuvable.");
  if (!endCoords) throw createPublicError("Adresse d’arrivée introuvable.");

  const routeUrl = `https://router.project-osrm.org/route/v1/driving/${startCoords.lng},${startCoords.lat};${endCoords.lng},${endCoords.lat}?overview=false`;
  const response = await fetch(routeUrl, { headers: { Accept: "application/json" } });

  if (!response.ok) {
    throw createPublicError("Impossible de calculer l’itinéraire pour le moment.");
  }

  const data = await response.json();
  const distanceMeters = data?.routes?.[0]?.distance;
  if (!Number.isFinite(distanceMeters)) {
    throw createPublicError("Impossible de calculer l’itinéraire pour le moment.");
  }

  lastRouteCoords = { startCoords, endCoords };
  return Math.round((distanceMeters / 1000) * 10) / 10;
}

function calculateColixoPrice(distanceKm, weightKg, speed) {
  const tariff = getTariffById(speed) || getActiveTariffs()[0] || COLIXO_PRICING.tariffs[0];
  const billableWeight = Math.max(weightKg, COLIXO_PRICING.minimumBillableWeight);
  const basePrice = Number(tariff.basePrice || 0);
  const pricePerKm = Number(tariff.pricePerKm || 0);
  const pricePerKg = Number(tariff.pricePerKg || 0);
  const distancePrice = distanceKm * pricePerKm;
  const weightPrice = billableWeight * pricePerKg;
  const subtotalBeforeMultiplier = basePrice + distancePrice + weightPrice;
  const multiplier = Number(tariff.multiplier || 1);
  const finalPrice = roundToFiveCents(subtotalBeforeMultiplier * multiplier);
  const posteComparison = calculatePosteComparison(billableWeight, finalPrice, tariff);

  return {
    billableWeight,
    tariff,
    speedLabel: tariff.label,
    basePrice,
    pricePerKm,
    pricePerKg,
    distancePrice,
    weightPrice,
    subtotalBeforeMultiplier,
    multiplier,
    finalPrice,
    posteComparison
  };
}

function roundToFiveCents(amount) {
  return Math.round(amount * 20) / 20;
}

function initMap() {
  const mapEl = document.getElementById("simulatorMap");
  if (!mapEl || !window.L) return;

  simulatorMap = L.map(mapEl, {
    scrollWheelZoom: false,
    zoomControl: true
  }).setView([46.8182, 8.2275], 8);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap"
  }).addTo(simulatorMap);

  simulatorLayer = L.layerGroup().addTo(simulatorMap);
}

function updateMap(startCoords, endCoords) {
  if (!simulatorMap || !simulatorLayer || !startCoords || !endCoords || !window.L) return;

  simulatorLayer.clearLayers();
  const start = [startCoords.lat, startCoords.lng];
  const end = [endCoords.lat, endCoords.lng];

  L.marker(start).addTo(simulatorLayer).bindPopup("Départ");
  L.marker(end).addTo(simulatorLayer).bindPopup("Arrivée");
  L.polyline([start, end], {
    color: "#f97316",
    weight: 4,
    opacity: 0.9
  }).addTo(simulatorLayer);

  simulatorMap.fitBounds([start, end], { padding: [42, 42], maxZoom: 14 });
}

function displaySimulationResult(result) {
  const target = document.getElementById("simulationResult");
  if (!target) return;

  target.className = "result-content";
  target.innerHTML = `
    <div class="price-badge">
      <span>Prix estimé</span>
      <strong>${formatChf(result.finalPrice)}</strong>
    </div>
    <dl class="result-list">
      <div><dt>Adresse de départ</dt><dd>${escapeHtml(result.startAddress)}</dd></div>
      <div><dt>Adresse d’arrivée</dt><dd>${escapeHtml(result.endAddress)}</dd></div>
      <div><dt>Distance estimée</dt><dd>${formatKm(result.distanceKm)}</dd></div>
      <div><dt>Poids réel</dt><dd>${formatKg(result.weightKg)}</dd></div>
      <div><dt>Poids facturé</dt><dd>${formatKg(result.billableWeight)}</dd></div>
      <div><dt>Vitesse</dt><dd>${escapeHtml(result.speedLabel)}</dd></div>
      <div class="result-section-label">Détail du calcul</div>
      <div><dt>Base fixe</dt><dd>${formatChf(result.basePrice)}</dd></div>
      <div><dt>Prix kilomètres</dt><dd>${formatKm(result.distanceKm)} × ${formatChf(result.pricePerKm)}/km = ${formatChf(result.distancePrice)}</dd></div>
      <div><dt>Prix poids</dt><dd>${formatKg(result.billableWeight)} × ${formatChf(result.pricePerKg)}/kg = ${formatChf(result.weightPrice)}</dd></div>
      <div><dt>Sous-total</dt><dd>${formatChf(result.subtotalBeforeMultiplier)}</dd></div>
      <div><dt>Coefficient</dt><dd>${escapeHtml(result.speedLabel)} · x${formatNumber(result.multiplier)} = ${formatChf(result.finalPrice)}</dd></div>
    </dl>
    ${renderPosteComparison(result)}
    <p class="estimate-note">
      Ce prix est une estimation. Le tarif final peut être adapté selon le volume,
      les contraintes d’accès, l’assurance ou les conditions particulières de livraison.
    </p>
  `;
}

function calculatePosteComparison(billableWeight, colixoPrice, tariff) {
  const selectedPosteTariffId = getComparablePosteTariffId(tariff);
  const references = POSTE_COMPARISON_TARIFFS.map(posteTariff => {
    const tier = getPosteTierForWeight(billableWeight, posteTariff);
    return {
      id: posteTariff.id,
      label: posteTariff.label,
      tierLabel: tier.label,
      price: tier.price
    };
  });
  const selected = references.find(reference => reference.id === selectedPosteTariffId) || references[0];

  return {
    selected,
    references,
    difference: roundToFiveCents(colixoPrice - selected.price)
  };
}

function getComparablePosteTariffId(tariff) {
  const value = `${tariff?.id || ""} ${tariff?.label || ""}`.toLowerCase();
  if (value.includes("express")) return "express";
  if (value.includes("prio") || value.includes("24")) return "priority";
  return "economique";
}

function getPosteTierForWeight(weightKg, posteTariff) {
  return posteTariff.tiers.find(tier => weightKg <= tier.maxWeight) || posteTariff.tiers[posteTariff.tiers.length - 1];
}

function renderPosteComparison(result) {
  const comparison = result.posteComparison;
  if (!comparison?.selected) return "";
  const diffClass = comparison.difference > 0 ? "higher" : comparison.difference < 0 ? "lower" : "equal";
  return `
    <section class="poste-comparison" aria-label="Comparaison avec la tarification Poste">
      <div class="poste-comparison-head">
        <span>Comparaison Poste</span>
        <strong>${escapeHtml(comparison.selected.label)} · ${escapeHtml(comparison.selected.tierLabel)}</strong>
      </div>
      <div class="comparison-lines">
        <div><span>Prix Colixo estimé</span><strong>${formatChf(result.finalPrice)}</strong></div>
        <div><span>Référence Poste comparable</span><strong>${formatChf(comparison.selected.price)}</strong></div>
        <div class="comparison-diff ${diffClass}"><span>Écart</span><strong>${formatSignedChf(comparison.difference)}</strong></div>
      </div>
      <div class="poste-reference-grid">
        ${comparison.references.map(reference => `
          <div class="${reference.id === comparison.selected.id ? "selected" : ""}">
            <span>${escapeHtml(reference.label)}</span>
            <small>${escapeHtml(reference.tierLabel)}</small>
            <strong>${formatChf(reference.price)}</strong>
          </div>
        `).join("")}
      </div>
      <p>Comparaison indicative basée sur le poids facturé. La grille Poste affichée ici ne tient pas compte de la distance, de la ramasse, des contraintes d’accès ou du service Colixo porte-à-porte.</p>
    </section>
  `;
}

function loadTariffGrid() {
  try {
    const stored = JSON.parse(localStorage.getItem(TARIFF_STORAGE_KEY) || "null");
    if (Array.isArray(stored) && stored.length) {
      const sanitized = stored.map(sanitizeTariff).filter(Boolean);
      if (sanitized.length) return sanitized;
    }
  } catch (_) {}
  return COLIXO_PRICING.tariffs.map(tariff => ({ ...tariff }));
}

function saveTariffGrid() {
  try {
    localStorage.setItem(TARIFF_STORAGE_KEY, JSON.stringify(tariffGrid));
    return true;
  } catch (_) {
    showTariffGridMessage("Le navigateur bloque la sauvegarde locale. Les tarifs restent modifiés jusqu’au rechargement.", "error");
    return false;
  }
}

function bindTariffGridActions() {
  document.getElementById("addTariffRowBtn")?.addEventListener("click", () => {
    tariffGrid.push({
      id: `tarif-${Date.now()}`,
      label: "Nouveau tarif",
      basePrice: 6.50,
      pricePerKm: 0.85,
      pricePerKg: 0.15,
      multiplier: 1,
      active: true
    });
    renderTariffGrid();
    showTariffGridMessage("Nouvelle ligne ajoutée. Cliquez sur Sauver pour la conserver.", "info");
  });

  document.getElementById("saveTariffGridBtn")?.addEventListener("click", () => {
    const nextGrid = collectTariffGridFromInputs();
    if (!nextGrid.some(tariff => tariff.active)) return showTariffGridMessage("Gardez au moins un tarif actif.", "error");
    tariffGrid = nextGrid;
    const saved = saveTariffGrid();
    renderDeliverySpeedOptions();
    renderTariffGrid();
    if (saved) showTariffGridMessage("Grille tarifaire sauvegardée dans ce navigateur.", "ok");
  });

  document.getElementById("resetTariffGridBtn")?.addEventListener("click", () => {
    tariffGrid = COLIXO_PRICING.tariffs.map(tariff => ({ ...tariff }));
    const saved = saveTariffGrid();
    renderDeliverySpeedOptions();
    renderTariffGrid();
    if (saved) showTariffGridMessage("Grille Colixo par défaut restaurée.", "ok");
  });
}

function renderDeliverySpeedOptions() {
  const select = document.getElementById("deliverySpeed");
  if (!select) return;
  const previous = select.value;
  const activeTariffs = getActiveTariffs();
  select.innerHTML = activeTariffs.length
    ? activeTariffs.map(tariff => `<option value="${escapeHtml(tariff.id)}">${escapeHtml(tariff.label)}</option>`).join("")
    : `<option value="">Aucun tarif actif</option>`;
  if (activeTariffs.some(tariff => tariff.id === previous)) select.value = previous;
}

function renderTariffGrid() {
  const body = document.getElementById("tariffGridBody");
  if (!body) return;
  body.innerHTML = tariffGrid.map((tariff, index) => `
    <tr data-index="${index}">
      <td><input id="tariff-label-${index}" type="text" value="${escapeHtml(tariff.label)}" placeholder="Nom du tarif"></td>
      <td><input id="tariff-base-${index}" type="number" min="0" step="0.05" value="${formatInputNumber(tariff.basePrice)}"></td>
      <td><input id="tariff-km-${index}" type="number" min="0" step="0.01" value="${formatInputNumber(tariff.pricePerKm)}"></td>
      <td><input id="tariff-kg-${index}" type="number" min="0" step="0.01" value="${formatInputNumber(tariff.pricePerKg)}"></td>
      <td><input id="tariff-multiplier-${index}" type="number" min="0" step="0.05" value="${formatInputNumber(tariff.multiplier)}"></td>
      <td><label class="table-toggle"><input id="tariff-active-${index}" type="checkbox" ${tariff.active ? "checked" : ""}><span>Actif</span></label></td>
      <td><button class="icon-button danger" type="button" onclick="removeTariffRow(${index})" aria-label="Supprimer ${escapeHtml(tariff.label)}"><i class="fas fa-trash"></i></button></td>
    </tr>
  `).join("");
}

function collectTariffGridFromInputs() {
  const rows = [];
  for (let index = 0; index < tariffGrid.length; index++) {
    const label = document.getElementById(`tariff-label-${index}`)?.value.trim() || "";
    const basePrice = readMoneyInput(`tariff-base-${index}`);
    const pricePerKm = readMoneyInput(`tariff-km-${index}`);
    const pricePerKg = readMoneyInput(`tariff-kg-${index}`);
    const multiplier = readMoneyInput(`tariff-multiplier-${index}`, 1);
    const active = document.getElementById(`tariff-active-${index}`)?.checked === true;
    const sanitized = sanitizeTariff({
      id: tariffGrid[index]?.id || slugify(label || `tarif-${index + 1}`),
      label,
      basePrice,
      pricePerKm,
      pricePerKg,
      multiplier,
      active
    });
    if (sanitized) rows.push(sanitized);
  }
  return rows;
}

window.removeTariffRow = function removeTariffRow(index) {
  tariffGrid.splice(index, 1);
  renderTariffGrid();
  showTariffGridMessage("Ligne supprimée. Cliquez sur Sauver pour confirmer.", "info");
};

function sanitizeTariff(tariff) {
  const label = String(tariff?.label || "").trim();
  if (!label) return null;
  return {
    id: String(tariff.id || slugify(label)).trim() || slugify(label),
    label,
    basePrice: Math.max(0, Number(tariff.basePrice || 0)),
    pricePerKm: Math.max(0, Number(tariff.pricePerKm || 0)),
    pricePerKg: Math.max(0, Number(tariff.pricePerKg || 0)),
    multiplier: Math.max(0, Number(tariff.multiplier || 1)),
    active: tariff.active !== false
  };
}

function getActiveTariffs() {
  return tariffGrid.filter(tariff => tariff.active !== false);
}

function getTariffById(id) {
  return getActiveTariffs().find(tariff => tariff.id === id) || null;
}

function readMoneyInput(id, fallback = 0) {
  const value = String(document.getElementById(id)?.value || "").replace(",", ".");
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function showTariffGridMessage(message, type = "info") {
  const target = document.getElementById("tariffGridMessage");
  if (!target) return;
  target.textContent = message;
  target.className = `tariff-grid-message visible ${type}`;
}

function slugify(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || `tarif-${Date.now()}`;
}

function formatInputNumber(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? String(Math.round(number * 100) / 100) : "0";
}

function showSimulatorError(message) {
  const target = document.getElementById("simulatorError");
  if (!target) return;
  target.textContent = message;
  target.classList.add("visible");
}

function clearSimulatorError() {
  const target = document.getElementById("simulatorError");
  if (!target) return;
  target.textContent = "";
  target.classList.remove("visible");
}

function createPublicError(message) {
  const error = new Error(message);
  error.publicMessage = message;
  return error;
}

function formatChf(value) {
  return `${Number(value || 0).toFixed(2)} CHF`;
}

function formatSignedChf(value) {
  const number = Number(value || 0);
  if (number === 0) return "0.00 CHF";
  return `${number > 0 ? "+" : "-"}${Math.abs(number).toFixed(2)} CHF`;
}

function formatKm(value) {
  return `${Number(value || 0).toFixed(1)} km`;
}

function formatKg(value) {
  return `${Number(value || 0).toFixed(1)} kg`;
}

function formatNumber(value) {
  return Number(value || 0).toFixed(2).replace(/\.00$/, "");
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
