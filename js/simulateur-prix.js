const COLIXO_PRICING = {
  basePrice: 6.50,
  pricePerKm: 0.85,
  pricePerKg: 0.15,
  minimumBillableWeight: 2,
  speedMultipliers: {
    eco: 1.00,
    priority: 1.25,
    express: 1.80
  }
};

const SPEED_LABELS = {
  eco: "Eco 48h",
  priority: "Priority 24h",
  express: "Express"
};

let simulatorMap = null;
let simulatorLayer = null;
let lastRouteCoords = null;

document.addEventListener("DOMContentLoaded", initPricingSimulator);

function initPricingSimulator() {
  const form = document.getElementById("pricingSimulatorForm");
  initMap();
  if (!form) return;

  form.addEventListener("submit", async event => {
    event.preventDefault();
    clearSimulatorError();

    const startAddress = document.getElementById("startAddress")?.value.trim() || "";
    const endAddress = document.getElementById("endAddress")?.value.trim() || "";
    const weightKg = Number(document.getElementById("weightKg")?.value || 0);
    const speed = document.getElementById("deliverySpeed")?.value || "eco";

    if (!startAddress) return showSimulatorError("Veuillez saisir une adresse de départ.");
    if (!endAddress) return showSimulatorError("Veuillez saisir une adresse d’arrivée.");
    if (!Number.isFinite(weightKg) || weightKg < 0.1) return showSimulatorError("Veuillez saisir un poids valide.");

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
      speedLabel: SPEED_LABELS[speed] || SPEED_LABELS.eco,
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
  const billableWeight = Math.max(weightKg, COLIXO_PRICING.minimumBillableWeight);
  const multiplier = COLIXO_PRICING.speedMultipliers[speed] || COLIXO_PRICING.speedMultipliers.eco;
  const rawPrice = COLIXO_PRICING.basePrice +
    (distanceKm * COLIXO_PRICING.pricePerKm) +
    (billableWeight * COLIXO_PRICING.pricePerKg);
  const finalPrice = roundToFiveCents(rawPrice * multiplier);

  return {
    billableWeight,
    basePrice: COLIXO_PRICING.basePrice,
    multiplier,
    finalPrice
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
    </dl>
    <p class="estimate-note">
      Ce prix est une estimation. Le tarif final peut être adapté selon le volume,
      les contraintes d’accès, l’assurance ou les conditions particulières de livraison.
    </p>
  `;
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

function formatKm(value) {
  return `${Number(value || 0).toFixed(1)} km`;
}

function formatKg(value) {
  return `${Number(value || 0).toFixed(1)} kg`;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
