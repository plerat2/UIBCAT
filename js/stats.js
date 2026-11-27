// stats.js — Estadística (UIB/CATALÀ B2) — versió robusta
// Objectiu: que funcioni tant amb la vista "estadistica.html" (UIB: evolucio/cats/feedback)
// com amb la vista antiga (B2: statsCards/statsRecent/btnConv/btnPract/btnTots).
// Exports usats pel router: loadLastAttempt, loadRecentAttempts, renderLastAttempt, setupEstadistica

import { rtdb } from './firebase.js';
import { ref, query, orderByChild, limitToLast, get } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js';

const TARGET = 60;

function pct(encerts, total) {
  if (!total) return 0;
  return Math.round((encerts / total) * 100);
}

function fmt(ts) {
  try { return new Date(ts).toLocaleString(); }
  catch { return String(ts); }
}

function normalizeArea(a) {
  const ar = a?.area ?? a?.areaId ?? null;
  const n = Number(ar);
  return Number.isFinite(n) ? n : null;
}

function titleLabel(a) {
  const ar = normalizeArea(a);
  const tipus = a?.tipus ? (a.tipus === 'oral' ? 'Oral' : 'Escrita') : null;
  const base = (a?.mode === 'convocatoria')
    ? `Convocatòria · ${a.convocatoria ?? 'Prova'}`
    : `Pràctica${tipus ? ` · ${tipus}` : ''}${a?.categoria ? ` · ${a.categoria}` : ''}${a?.subtestLabel ? ` · ${a.subtestLabel}` : ''}`;
  return ar ? `${base} · Àrea ${ar}` : base;
}

function isPass(a) {
  const e = Number(a?.encerts || 0);
  const t = Number(a?.total || 0);
  const p = (typeof a?.percentatge === 'number') ? a.percentatge : pct(e, t);
  return p >= TARGET;
}

// --- RTDB loaders ---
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
  if (!el) return;
  if (!a) {
    el.innerHTML = '<div class="text-gray-200">Encara no hi ha cap prova registrada.</div>';
    return;
  }
  const e = Number(a.encerts || 0);
  const t = Number(a.total || 0);
  const p = (typeof a.percentatge === 'number') ? a.percentatge : pct(e, t);
  const ok = p >= TARGET;
  el.innerHTML = `
    <div class="card-mini ${ok ? 'border border-blue-300/20 bg-blue-500/10' : ''}">
      <div class="font-extrabold">${titleLabel(a)} ${ok ? '✅ Assolit' : ''}</div>
      <div class="text-sm opacity-80">${fmt(a.timestamp)}</div>
      <div class="text-2xl font-black mt-1">${p}%</div>
      <div class="text-sm opacity-90">${e}/${t} · Blancs: ${a.blancs ?? 0}</div>
    </div>
  `;
}

// --- Helpers per estadística ---
function filterAttempts(allAttempts, mode) {
  const list = allAttempts || [];
  if (mode === 'practica') return list.filter(a => a?.mode === 'practica');
  if (mode === 'convocatoria') return list.filter(a => a?.mode === 'convocatoria');
  return [...list];
}

function getAttemptPct(a) {
  const e = Number(a?.encerts || 0);
  const t = Number(a?.total || 0);
  return (typeof a?.percentatge === 'number') ? a.percentatge : pct(e, t);
}

function computeCategoryAverages(attempts) {
  // categoria pot venir com a.categoria, a.cat o a.category
  const by = new Map();
  for (const a of (attempts || [])) {
    const cat = a?.categoria ?? a?.cat ?? a?.category ?? null;
    if (!cat) continue;
    const p = getAttemptPct(a);
    const cur = by.get(cat) || { n: 0, sum: 0, best: -1, lastTs: 0 };
    cur.n += 1;
    cur.sum += p;
    cur.best = Math.max(cur.best, p);
    cur.lastTs = Math.max(cur.lastTs, Number(a.timestamp || 0));
    by.set(cat, cur);
  }
  const rows = [...by.entries()].map(([cat, v]) => ({
    categoria: cat,
    intents: v.n,
    mitjana: v.n ? Math.round(v.sum / v.n) : 0,
    millor: Math.max(0, v.best),
    darrer: v.lastTs,
  }));
  rows.sort((a, b) => (a.mitjana - b.mitjana) || (b.intents - a.intents));
  return rows;
}

function pickRecommendation(attempts, mode) {
  // Recomanam la categoria més feble (mitjana més baixa) amb mínim 2 intents.
  const cats = computeCategoryAverages(attempts).filter(r => r.intents >= 2);
  if (!cats.length) return { weak: null, mode };
  return { weak: cats[0].categoria, mode };
}

// --- Render UI nova (UIB) ---
function renderUIB(allAttempts) {
  const evolEl = document.getElementById('evolucio');
  const catsEl = document.getElementById('cats');
  const fbEl = document.getElementById('feedback');
  const modeHint = document.getElementById('modeHint');
  const uibWrap = document.getElementById('uibWrap');
  const uibYearSelect = document.getElementById('uibYearSelect');
  const uibTable = document.getElementById('uibTable');
  const uibDetail = document.getElementById('uibDetail');

  const radios = [...document.querySelectorAll('input[name="modeStats"]')];
  let mode = radios.find(r => r.checked)?.value || 'tots';

  function setHint() {
    if (!modeHint) return;
    modeHint.textContent = (mode === 'convocatoria')
      ? `Convocatòries UIB — es marquen les proves ≥${TARGET}% com a assolides.`
      : (mode === 'practica')
      ? `Pràctica — es marquen els intents ≥${TARGET}% com a assolits.`
      : `Tot — pràctica + convocatòries (marca ≥${TARGET}%).`;
  }

  function renderEvolucio(list) {
    if (!evolEl) return;
    if (!list.length) { evolEl.textContent = 'Encara no hi ha intents.'; return; }

    const recent = [...list].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 20);
    evolEl.innerHTML = recent.map(a => {
      const p = getAttemptPct(a);
      const ok = p >= TARGET;
      return `
        <div class="card-mini ${ok ? 'border border-blue-300/20 bg-blue-500/10' : ''}">
          <div class="font-extrabold">${titleLabel(a)}${ok ? ' <span class="opacity-90">✅</span>' : ''}</div>
          <div class="text-sm opacity-75">${fmt(a.timestamp)}</div>
          <div class="text-sm opacity-90">${p}% · ${Number(a.encerts||0)}/${Number(a.total||0)}</div>
        </div>
      `;
    }).join('');
  }

  function renderCats(list) {
    if (!catsEl) return;
    const rows = computeCategoryAverages(list);
    if (!rows.length) { catsEl.textContent = 'No hi ha categories (encara).'; return; }

    // Mostram 10 categories: primeres febles i algunes fortes
    const weakest = rows.slice(0, 6);
    const strongest = [...rows].sort((a,b) => (b.mitjana - a.mitjana)).slice(0, 4);
    const pick = [...weakest, ...strongest].filter((v,i,self)=> self.findIndex(x=>x.categoria===v.categoria)===i);

    catsEl.innerHTML = pick.map(r => {
      const bar = Math.min(100, Math.max(0, r.mitjana));
      return `
        <div class="card-mini">
          <div class="flex items-center justify-between gap-3">
            <div class="font-extrabold">${r.categoria}</div>
            <div class="text-sm opacity-80">${r.mitjana}% · ${r.intents} intents</div>
          </div>
          <div class="progress mt-2"><span style="width:${bar}%"></span></div>
        </div>
      `;
    }).join('');
  }

  function renderFeedback(list) {
    if (!fbEl) return;
    const n = list.length;
    const passN = list.filter(isPass).length;
    if (!n) { fbEl.textContent = 'Encara no hi ha dades. Fes una pràctica o una convocatòria 🙂'; return; }

    const msg = passN
      ? `💙 Bona feina! Tens ${passN}/${n} intents assolits (≥${TARGET}%).`
      : `💪 Ànims! Quan arribis al ${TARGET}% en un intent, aquí el veuràs com a assolit.`;

    fbEl.textContent = msg;
  }

  function renderUIBConvocatories(list) {
    if (!uibWrap || !uibYearSelect || !uibTable || !uibDetail) return;

    if (mode !== 'convocatoria') {
      uibWrap.classList.add('hidden');
      return;
    }
    uibWrap.classList.remove('hidden');

    const conv = (list || []).filter(a => a?.mode === 'convocatoria' && a?.convocatoria != null);
    if (!conv.length) {
      uibTable.textContent = 'Encara no hi ha convocatòries registrades.';
      uibDetail.textContent = 'Selecciona un any.';
      uibYearSelect.innerHTML = '';
      return;
    }

    // darrer intent per any
    const byYear = new Map();
    for (const a of conv) {
      const y = String(a.convocatoria);
      const cur = byYear.get(y);
      if (!cur || (a.timestamp || 0) > (cur.timestamp || 0)) byYear.set(y, a);
    }

    const years = [...byYear.keys()].sort();
    uibYearSelect.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');

    function renderTable() {
      uibTable.innerHTML = years.map(y => {
        const a = byYear.get(y);
        const p = getAttemptPct(a);
        const ok = p >= TARGET;
        return `
          <div class="card-mini ${ok ? 'border border-blue-300/20 bg-blue-500/10' : ''}">
            <div class="flex items-center justify-between gap-3">
              <div class="font-extrabold">${y}${ok ? ' ✅' : ''}</div>
              <div class="text-sm opacity-80">${p}% · ${Number(a.encerts||0)}/${Number(a.total||0)}</div>
            </div>
            <div class="text-sm opacity-70">${fmt(a.timestamp)}</div>
          </div>
        `;
      }).join('');
    }

    function renderDetail(year) {
      const a = byYear.get(String(year));
      if (!a) { uibDetail.textContent = 'Selecciona un any.'; return; }
      const p = getAttemptPct(a);
      const ok = p >= TARGET;
      uibDetail.innerHTML = `
        <div class="card-mini ${ok ? 'border border-blue-300/20 bg-blue-500/10' : ''}">
          <div class="font-extrabold">Convocatòria ${a.convocatoria}${ok ? ' ✅ Assolit' : ''}</div>
          <div class="text-sm opacity-75">${fmt(a.timestamp)}</div>
          <div class="text-2xl font-black mt-1">${p}%</div>
          <div class="text-sm opacity-90">${Number(a.encerts||0)}/${Number(a.total||0)} · Blancs: ${a.blancs ?? 0}</div>
        </div>
      `;
    }

    renderTable();
    renderDetail(uibYearSelect.value || years[years.length-1]);

    uibYearSelect.onchange = () => renderDetail(uibYearSelect.value);
  }

  function renderAll() {
    mode = radios.find(r => r.checked)?.value || 'tots';
    setHint();
    const list = filterAttempts(allAttempts, mode);
    renderEvolucio(list);
    renderCats(list);
    renderFeedback(list);
    renderUIBConvocatories(list);
  }

  radios.forEach(r => r.addEventListener('change', renderAll));
  renderAll();

  return { getCurrentRecommendation: () => pickRecommendation(filterAttempts(allAttempts, mode), mode) };
}

// --- Render UI antiga (B2) ---
function renderB2(allAttempts) {
  const cardsEl = document.getElementById('statsCards');
  const recentEl = document.getElementById('statsRecent');
  const hintEl = document.getElementById('statsHint');
  const btnConv = document.getElementById('btnConv');
  const btnPract = document.getElementById('btnPract');
  const btnTots = document.getElementById('btnTots');

  let mode = 'tots';

  function applyActive() {
    btnConv?.classList.toggle('active', mode === 'conv');
    btnPract?.classList.toggle('active', mode === 'pract');
    btnTots?.classList.toggle('active', mode === 'tots');
    if (hintEl) {
      hintEl.textContent = (mode === 'conv')
        ? `Convocatòries — blau si ≥${TARGET}%.`
        : (mode === 'pract')
        ? `Pràctica — blau si ≥${TARGET}%.`
        : `Tot — blau si ≥${TARGET}%.`;
    }
  }

  function filter() {
    if (mode === 'conv') return (allAttempts || []).filter(a => a?.mode === 'convocatoria');
    if (mode === 'pract') return (allAttempts || []).filter(a => a?.mode === 'practica');
    return [...(allAttempts || [])];
  }

  function renderCards(list) {
    if (!cardsEl) return;
    const n = list.length;
    const passN = list.filter(isPass).length;
    cardsEl.innerHTML = `
      <div class="card-mini md:col-span-2">
        <div class="font-extrabold">Objectiu</div>
        <div class="text-2xl font-black">≥ ${TARGET}%</div>
        <div class="text-sm opacity-90">Assolits: ${passN}/${n}</div>
      </div>
    `;
  }

  function renderRecent(list) {
    if (!recentEl) return;
    if (!list.length) { recentEl.innerHTML = '<div class="text-gray-200">Encara no hi ha intents.</div>'; return; }
    const recent = [...list].sort((a,b)=> (b.timestamp||0)-(a.timestamp||0)).slice(0,20);
    recentEl.innerHTML = recent.map(a => {
      const p = getAttemptPct(a);
      const ok = p >= TARGET;
      return `
        <div class="card-mini ${ok ? 'border border-blue-300/20 bg-blue-500/10' : ''}">
          <div class="font-extrabold">${titleLabel(a)}${ok ? ' ✅' : ''}</div>
          <div class="text-sm opacity-75">${fmt(a.timestamp)}</div>
          <div class="text-sm opacity-90">${p}% · ${Number(a.encerts||0)}/${Number(a.total||0)}</div>
        </div>
      `;
    }).join('');
  }

  function render() {
    applyActive();
    const list = filter();
    renderCards(list);
    renderRecent(list);
  }

  btnConv?.addEventListener('click', () => { mode = 'conv'; render(); });
  btnPract?.addEventListener('click', () => { mode = 'pract'; render(); });
  btnTots?.addEventListener('click', () => { mode = 'tots'; render(); });

  render();
  return { getCurrentRecommendation: () => ({ weak: null, mode }) };
}

// --- Entry point ---
export function setupEstadistica(allAttempts) {
  // Detecta quina UI tenim carregada
  if (document.getElementById('evolucio') || document.getElementById('feedback') || document.getElementById('modeHint')) {
    return renderUIB(allAttempts);
  }
  return renderB2(allAttempts);
}
