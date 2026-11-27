// stats.js — Estadística B2 (NOMÉS convocatòries)
// Manté exports que el router usa: loadLastAttempt, loadRecentAttempts, renderLastAttempt, setupEstadistica

import { rtdb } from './firebase.js';
import { ref, query, orderByChild, limitToLast, get } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js';

function pct(encerts, total) {
  if (!total) return 0;
  return Math.round((encerts / total) * 100);
}

function fmt(ts) {
  try { return new Date(ts).toLocaleString(); } catch { return String(ts); }
}

// --- Lectures (per usuari) ---
export async function loadLastAttempt(uid) {
  const q = query(ref(rtdb, `users/${uid}/attempts`), orderByChild('timestamp'), limitToLast(1));
  const snap = await get(q);
  if (!snap.exists()) return null;
  const obj = snap.val();
  const id = Object.keys(obj)[0];
  return { id, ...obj[id] };
}

export async function loadRecentAttempts(uid, n = 50) {
  const q = query(ref(rtdb, `users/${uid}/attempts`), orderByChild('timestamp'), limitToLast(n));
  const snap = await get(q);
  if (!snap.exists()) return [];
  return Object.entries(snap.val())
    .map(([id, data]) => ({ id, ...data }))
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

export function renderLastAttempt(el, a) {
  if (!a) {
    el.innerHTML = '<p class="text-lg text-gray-200">Encara no hi ha cap prova registrada.</p>';
    return;
  }
  const p = (typeof a.percentatge === 'number') ? a.percentatge : pct(a.encerts, a.total);
  const title = (a.mode === 'convocatoria') ? `Convocatòria ${a.convocatoria || ''}` : 'Pràctica';
  el.innerHTML = `
    <div class="card-mini">
      <div class="text-2xl font-bold">${title}</div>
      <div class="text-sm text-gray-200 mt-1">${fmt(a.timestamp)}</div>
      <div class="text-xl font-bold mt-3">${p}%</div>
      <div class="text-sm text-gray-200">${a.encerts}/${a.total} · Blancs: ${a.blancs ?? 0}</div>
    </div>
  `;
}

// --- UI principal (només convocatòries) ---
function computeSummary(attempts) {
  const n = attempts.length;
  if (!n) return { n: 0, avgPct: 0, avgEnc: 0, bestPct: 0, bestEnc: 0, bestTot: 0 };

  let sumEnc = 0, sumTot = 0;
  let bestPct = -1, bestEnc = 0, bestTot = 0;

  for (const a of attempts) {
    const e = Number(a.encerts || 0);
    const t = Number(a.total || 0);
    sumEnc += e;
    sumTot += t;

    const p = (typeof a.percentatge === 'number') ? a.percentatge : pct(e, t);
    if (p > bestPct) { bestPct = p; bestEnc = e; bestTot = t; }
  }

  return {
    n,
    avgEnc: Math.round(sumEnc / n),
    avgPct: sumTot ? Math.round((sumEnc / sumTot) * 100) : 0,
    bestPct: Math.max(0, bestPct),
    bestEnc,
    bestTot
  };
}

function renderCards(cardsEl, s) {
  if (!cardsEl) return;
  cardsEl.innerHTML = `
    <div class="card-mini">
      <div class="text-sm text-gray-200">Convocatòries (intents)</div>
      <div class="text-3xl font-bold mt-1">${s.n}</div>
    </div>

    <div class="card-mini">
      <div class="text-sm text-gray-200">Mitjana %</div>
      <div class="text-3xl font-bold mt-1">${s.avgPct}%</div>
      <div class="progress mt-3"><span style="width:${s.avgPct}%"></span></div>
    </div>

    <div class="card-mini">
      <div class="text-sm text-gray-200">Mitjana encerts</div>
      <div class="text-3xl font-bold mt-1">${s.avgEnc}</div>
      <div class="text-sm text-gray-200 mt-1">sobre 30</div>
    </div>

    <div class="card-mini">
      <div class="text-sm text-gray-200">Millor %</div>
      <div class="text-3xl font-bold mt-1">${s.bestPct}%</div>
      <div class="text-sm text-gray-200 mt-1">${s.bestEnc}/${s.bestTot}</div>
    </div>
  `;
}

function renderRecent(recentEl, attempts) {
  if (!recentEl) return;
  if (!attempts.length) {
    recentEl.innerHTML = '<div class="text-gray-200">Encara no hi ha convocatòries registrades.</div>';
    return;
  }

  const recent = [...attempts]
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
    .slice(0, 20);

  recentEl.innerHTML = recent.map(a => {
    const p = (typeof a.percentatge === 'number') ? a.percentatge : pct(a.encerts, a.total);
    const title = a.convocatoria || 'Convocatòria';
    return `
      <div class="card-mini flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="font-bold">${title}</div>
          <div class="text-sm text-gray-200">${fmt(a.timestamp)}</div>
        </div>
        <div class="text-right">
          <div class="text-xl font-bold">${p}%</div>
          <div class="text-sm text-gray-200">${a.encerts}/${a.total}</div>
        </div>
      </div>
    `;
  }).join('');
}

export function setupEstadistica(allAttempts) {
  const cardsEl = document.getElementById('statsCards');
  const recentEl = document.getElementById('statsRecent');
  const hintEl = document.getElementById('statsHint');

  // Filtram només convocatòries
  const conv = (allAttempts || []).filter(a => a.mode === 'convocatoria');

  if (hintEl) {
    hintEl.textContent = 'Només convocatòries (B2).';
  }

  const s = computeSummary(conv);
  renderCards(cardsEl, s);
  renderRecent(recentEl, conv);

  // compatibilitat (si algun lloc ho demana)
  return { getCurrentRecommendation: () => ({ weak: null, mode: 'convocatoria' }) };
}
