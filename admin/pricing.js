// ============================================================
// pricing.js — Colixo Dynamic Pricing Engine (browser glue)
// Requires window.ColixoDispatchPricing (js/dispatch-pricing.js)
// and window.ColixoDispatch (exposed by transports-dispatch.html)
// ============================================================
(function(window) {
'use strict';

var Core = window.ColixoDispatchPricing;
if (!Core) {
    console.error('[ColixoPrice] js/dispatch-pricing.js must load before admin/pricing.js');
    return;
}

var HISTORY_KEY = 'colixo_price_history';

function getSystemLoad() {
    var disp = window.ColixoDispatch;
    if (!disp) return 'normal';
    var active = disp.rows.filter(function(r) {
        return ['pending','planned','in_transit'].indexOf(r.status) >= 0;
    }).length;
    var drivers = disp.chauffeurs.length || 1;
    return Core.getSystemLoadFromCounts(active, drivers);
}

function getTourDensity(tourneeId) {
    if (!tourneeId) return 'empty';
    var disp = window.ColixoDispatch;
    if (!disp) return 'normal';
    var missions = disp.rows.filter(function(r) { return r.tournee_id === tourneeId; });
    return Core.getTourDensityFromCount(missions.length, true);
}

function readHistory() {
    try {
        var raw = localStorage.getItem(HISTORY_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch (_) {
        return {};
    }
}

function adjustBasedOnHistory(basePrice, serviceType) {
    return Core.historyAdjustment(readHistory(), serviceType);
}

function recordOutcome(serviceType, price, accepted) {
    try {
        var next = Core.applyOutcome(readHistory(), serviceType, accepted);
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch (_) {}
}

function calculateDynamicPrice(params) {
    params = params || {};
    var density = getTourDensity(params.tourneeId || null);
    var load = getSystemLoad();
    var histAdj = adjustBasedOnHistory(0, params.serviceType || 'standard');
    return Core.calculateDynamicPrice({
        km: params.km,
        serviceType: params.serviceType,
        isUrgent: params.isUrgent,
        density: density,
        load: load,
        histAdj: histAdj
    });
}

window.ColixoPrice = {
    calculateDynamicPrice: calculateDynamicPrice,
    adjustBasedOnHistory:  adjustBasedOnHistory,
    getSystemLoad:         getSystemLoad,
    recordOutcome:         recordOutcome
};

})(window);
