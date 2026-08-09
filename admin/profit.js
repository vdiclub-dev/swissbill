// ============================================================
// profit.js — Colixo Profit Engine (browser glue)
// Requires window.ColixoDispatchProfit (js/dispatch-profit.js)
// and window.ColixoDispatch exposed by transports-dispatch.html
// ============================================================
(function(window) {
'use strict';

var Core = window.ColixoDispatchProfit;
if (!Core) {
    console.error('[ColixoProfit] js/dispatch-profit.js must load before admin/profit.js');
    return;
}

function fmtCHF(n) {
    return new Intl.NumberFormat('fr-CH', {
        style:'currency', currency:'CHF',
        minimumFractionDigits:2, maximumFractionDigits:2
    }).format(Number(n) || 0);
}

function getTourAIAdvice(profit, missions) {
    if (!profit || !missions) return [];
    var advice = [];

    if (profit.marginPercent < 0) {
        advice.push({
            type: 'danger',
            msg:  '⚠ Tournée non rentable — perte ' + fmtCHF(-profit.profit)
        });
        var sorted = missions.slice().sort(function(a, b) {
            var scoreA = Core.missionRevenue(a) / Math.max(parseFloat(a.distance_km) || 8, 1);
            var scoreB = Core.missionRevenue(b) / Math.max(parseFloat(b.distance_km) || 8, 1);
            return scoreA - scoreB;
        });
        var worst = sorted[0];
        if (worst) {
            var wkm     = Math.round(parseFloat(worst.distance_km) || 8);
            var wrev    = Math.round(Core.missionRevenue(worst));
            var suggest = Core.suggestPrice(worst, profit);
            advice.push({
                type: 'action',
                msg:  '→ Mission ' + (worst.order_number || worst.id.slice(0,8)) + ' : ' + wkm + ' km pour ' + wrev + ' CHF — prix suggéré : ' + suggest + ' CHF'
            });
        }
        if (missions.length < 5) {
            advice.push({ type: 'action', msg: '→ Regrouper avec d\'autres missions pour diluer le coût fixe' });
        }
    } else if (profit.marginPercent < 15) {
        advice.push({ type: 'warning', msg: '⚡ Marge faible (' + profit.marginPercent + '%) — ajouter des missions ou réviser les prix' });
    }

    return advice;
}

function renderProfitBadge(tid) {
    var disp = window.ColixoDispatch;
    if (!disp) return '';
    var missions = disp.rows.filter(function(r) { return r.tournee_id === tid; });
    if (!missions.length) return '';

    var profit = Core.calculateTourProfit(missions);
    if (!profit) return '';

    var cls    = Core.profitClass(profit.marginPercent);
    var sign   = profit.profit >= 0 ? '+' : '';
    var advice = getTourAIAdvice(profit, missions);

    var advHtml = advice.map(function(a) {
        return '<div class="profit-advice profit-adv-' + a.type + '">' + a.msg + '</div>';
    }).join('');

    return '<div class="profit-badge ' + cls + '">'
        + '<div class="profit-row">'
        + '<span class="profit-item"><span class="profit-lbl">CA</span><b>' + fmtCHF(profit.revenue) + '</b></span>'
        + '<span class="profit-sep">·</span>'
        + '<span class="profit-item"><span class="profit-lbl">Coût</span><b>' + fmtCHF(profit.cost) + '</b></span>'
        + '<span class="profit-sep">·</span>'
        + '<span class="profit-item profit-result"><span class="profit-lbl">Profit</span><b>' + sign + fmtCHF(profit.profit) + '</b></span>'
        + '<span class="profit-margin-pill ' + cls + '">' + profit.marginPercent + '%</span>'
        + '</div>'
        + advHtml
        + '</div>';
}

function updateProfitDisplay() {
    var disp = window.ColixoDispatch;
    if (!disp) return;
    disp.tournees.forEach(function(t) {
        var el = document.getElementById('profit-' + t.id);
        if (el) el.innerHTML = renderProfitBadge(t.id);
    });
}

window.ColixoProfit = {
    calculateTourProfit:  Core.calculateTourProfit,
    calculateMissionCost: Core.calculateMissionCost,
    suggestPrice:         Core.suggestPrice,
    getTourAIAdvice:      getTourAIAdvice,
    renderProfitBadge:    renderProfitBadge,
    updateProfitDisplay:  updateProfitDisplay,
    profitClass:          Core.profitClass
};

})(window);
