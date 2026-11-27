// router.js — rutes + estadística (NET)
console.log('✅ ROUTER NOU CARREGAT', new Date().toISOString());
import { loadView } from './utils.js';
import { requireAuth, doLogout, isAdmin } from './auth_common.js';
import { ANYS } from './convocatories/index.js';
import { loadConvocatoria } from './loader.js';
import { iniciarProva, anterior, seguent, acabar } from './app.js';
import { CATEGORIES_CLASSIC, CATEGORIES_2027, prepararPractica, mostrarAvisPractica } from './practica.js';
import { loadLastAttempt, loadRecentAttempts, setupEstadistica } from './stats.js';

window.addEventListener('hashchange', router);
window.addEventListener('load', router);

// ====== Progrés (nivells) ======
const GOAL_TRAINING = 100;
const GOAL_PRACTICE = 100;
const TOTAL_GOAL = 1000;

function pKey(uid, stage){ return `progress_${stage}_${uid}`; }
function getProgress(uid, stage){ return Number(localStorage.getItem(pKey(uid, stage)) || 0); }
function getTotalProgress(uid){ return Number(localStorage.getItem(`progress_total_${uid}`) || 0); }
function hasTraining(uid){ return getProgress(uid, 'training') >= GOAL_TRAINING; }
function hasPractice(uid){ return getProgress(uid, 'practice') >= GOAL_PRACTICE; }

// ====== UI: barra de progrés visible ======

// ====== Recuperació de progrés (anti-bucle) ======
let _progressRecovered = false;
async function ensureProgressRecovered(uid) {
  if (_progressRecovered) return;
  const tr = getProgress(uid, 'training');
  const pr = getProgress(uid, 'practice');
  if (tr >= GOAL_TRAINING && pr >= GOAL_PRACTICE) { _progressRecovered = true; return; }
  try {
    const attempts = await loadRecentAttempts(uid, 600);
    const pract = (attempts || []).filter(a => a && a.mode === 'practica');
    const sumTotals = (stage) => pract
      .filter(a => (a.stage || a.practiceStage || '') === stage)
      .reduce((acc, a) => acc + Number(a.total || 0), 0);
    const sumNoStage = pract
      .filter(a => !(a.stage || a.practiceStage))
      .reduce((acc, a) => acc + Number(a.total || 0), 0);
    const trTotal = sumTotals('training');
    const prTotal = sumTotals('practice') + sumNoStage;
    const trFixed = Math.max(tr, Math.min(GOAL_TRAINING, trTotal));
    const prFixed = Math.max(pr, Math.min(GOAL_PRACTICE, prTotal));
    if (trFixed != tr) localStorage.setItem(pKey(uid, 'training'), String(trFixed));
    if (prFixed != pr) localStorage.setItem(pKey(uid, 'practice'), String(prFixed));
    const totKey = `progress_total_${uid}`;
    const tot = getTotalProgress(uid);
    const totFixed = Math.max(tot, trTotal + prTotal);
    if (totFixed != tot) localStorage.setItem(totKey, String(totFixed));
  } catch (e) {
    console.warn('No he pogut reconstruir el progrés des de RTDB:', e);
  }
  _progressRecovered = true;
}

function ensureProgressUI(stage, uid) {
  const root = document.getElementById('app');
  if (!root) return;

  const existing = document.getElementById('progressWrap');
  if (existing) existing.remove();

  const goal = (stage === 'training') ? GOAL_TRAINING : GOAL_PRACTICE;
  const count = getProgress(uid, stage);
  const total = getTotalProgress(uid);
  const pct = Math.min(100, Math.round((count / goal) * 100));
  const label = (stage === 'training') ? 'Entrenament' : 'Pràctica';

  const wrap = document.createElement('div');
  wrap.id = 'progressWrap';
  wrap.className = 'mb-6 p-4 rounded-2xl bg-white/10 border border-white/10 text-white';

  wrap.innerHTML = `
    <div class="flex items-center justify-between gap-4 flex-wrap">
      <div class="text-lg font-bold">${label}: <span id="progressCount">${count}</span> / ${goal}</div>
      <div class="text-lg font-bold">Total: <span id="totalCount">${total}</span> / ${TOTAL_GOAL}</div>
      <div class="text-sm opacity-90" id="progressHint"></div>
    </div>
    <div class="mt-3 w-full h-3 rounded-full bg-white/10 overflow-hidden">
      <div id="progressBar" class="h-3 bg-green-500" style="width:${pct}%"></div>
    </div>
    <div class="mt-3 text-sm opacity-90">Nota: l’entrenament compta dins les pràctiques a l’estadística.</div>
  `;

  const hint = wrap.querySelector('#progressHint');
 if (hint) {
  if (count < goal) {
    if (stage === 'training') {
      hint.textContent = `En arribar a ${GOAL_TRAINING} preguntes d'entrenament, es desbloqueja la Pràctica.`;
    } else {
      hint.textContent = `En arribar a ${GOAL_PRACTICE} preguntes de pràctica, es desbloquegen les Convocatòries.`;
    }
  } else {
    hint.textContent = ''; // ✅ ja no molestam
  }
}

  root.prepend(wrap);
}

function updateProgressUI(stage, uid, countOverride = null) {
  const goal = (stage === 'training') ? GOAL_TRAINING : GOAL_PRACTICE;
  const count = (countOverride != null) ? countOverride : getProgress(uid, stage);
  const pct = Math.min(100, Math.round((count / goal) * 100));

  const countEl = document.getElementById('progressCount');
  const barEl = document.getElementById('progressBar');
  const totalEl = document.getElementById('totalCount');

  if (countEl) countEl.textContent = String(count);
  if (barEl) barEl.style.width = pct + '%';
  if (totalEl) totalEl.textContent = String(getTotalProgress(uid));
}

async function router() {
  const user = await requireAuth();
  await ensureProgressRecovered(user.uid);
  const h = location.hash || '#/home';

  if (h === '#/entrenament') {
    location.replace('#/practica');
    return;
  }

  if (h === '#/home') {
    await loadView('home');
    const whoEl = document.getElementById('who');
    if (whoEl) whoEl.textContent = `Sessió: ${user.email}`;
    const adminWrap = document.getElementById('adminLinkWrap');
    if (adminWrap) adminWrap.classList.toggle('hidden', !isAdmin(user.email));

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', doLogout);
    return;
  }

  // ===== Pràctica: recull clàssic, preparació 2027 i simulacre =====
  if (h === '#/entrenament' || h === '#/practica') {
    await loadView('practica');

    const stage = h === '#/entrenament' ? 'training' : 'practice';
    ensureProgressUI(stage, user.uid);
    if (getProgress(user.uid, stage) < (stage === 'training' ? GOAL_TRAINING : GOAL_PRACTICE)) {
      mostrarAvisPractica();
    }

    let mode = h === '#/entrenament' ? 'classic' : '2027';
    const wrap = document.getElementById('cats');
    const custom = document.getElementById('customPractice');
    const simulacreInfo = document.getElementById('simulacreInfo');
    const startBtn = document.getElementById('startPractice');
    const modeButtons = [...document.querySelectorAll('.practice-mode')];

    function categoriesForMode() {
      return mode === 'classic' ? CATEGORIES_CLASSIC : CATEGORIES_2027;
    }

    function renderCategories() {
      wrap.innerHTML = categoriesForMode().map(c => `
        <label class="flex items-center gap-3 bg-white/5 rounded-xl px-4 py-3 text-lg">
          <input type="checkbox" value="${c}" checked>
          <span>${c}</span>
        </label>
      `).join('');
    }

    function updateModeUI() {
      const simulacre = mode === 'simulacre2027';
      custom.classList.toggle('hidden', simulacre);
      simulacreInfo.classList.toggle('hidden', !simulacre);

      modeButtons.forEach(btn => {
        const active = btn.dataset.mode === mode;
        btn.classList.toggle('border-blue-300', active && mode !== 'simulacre2027');
        btn.classList.toggle('border-emerald-300', active && mode === 'simulacre2027');
        btn.classList.toggle('border-transparent', !active);
      });

      if (!simulacre) renderCategories();
      startBtn.textContent = simulacre
        ? 'Comença el simulacre 2027 · 34 preguntes'
        : mode === 'classic'
          ? 'Comença amb el recull clàssic'
          : 'Comença la preparació 2027';
    }

    modeButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        updateModeUI();
      });
    });
    updateModeUI();

    startBtn.addEventListener('click', async () => {
      const warn = document.getElementById('warn');
      try {
        let questions;
        if (mode === 'simulacre2027') {
          questions = await prepararPractica({ tipus: mode });
        } else {
          const cats = [...wrap.querySelectorAll('input[type=checkbox]:checked')].map(i => i.value);
          const mixCats = document.getElementById('mixCats');
          const n = Number(document.querySelector('input[name=n]:checked')?.value || 30);
          const finalCats = mixCats.checked ? cats : (cats.length ? [cats[0]] : []);
          questions = await prepararPractica({ tipus: mode, cats: finalCats, n });
        }

        if (!questions.length) {
          warn.textContent = 'No hi ha preguntes amb aquesta selecció.';
          warn.classList.remove('hidden');
          return;
        }
        warn.classList.add('hidden');
        sessionStorage.setItem('practiceQuestions', JSON.stringify(questions));
        sessionStorage.setItem('practiceStage', stage);
        sessionStorage.setItem('practiceMode', mode);
        location.hash = '#/practica/run';
      } catch (e) {
        console.error(e);
        warn.textContent = e?.message || 'No s’ha pogut preparar la prova.';
        warn.classList.remove('hidden');
      }
    });
    return;
  }

  // ===== Run pràctica/entrenament =====
  if (h === '#/practica/run') {
    const qs = JSON.parse(sessionStorage.getItem('practiceQuestions') || '[]');
    const stage = sessionStorage.getItem('practiceStage') || 'practice';

    await loadView('prova');
    ensureProgressUI(stage, user.uid);

    iniciarProva(qs, { mode: 'practica', user, stage });

    const onProg = (ev) => {
      if (ev?.detail?.stage === stage) updateProgressUI(stage, user.uid, ev.detail.count);
    };
    const onTotal = () => updateProgressUI(stage, user.uid);

    window.addEventListener('progressUpdated', onProg);
    window.addEventListener('totalProgressUpdated', onTotal);

    window.addEventListener('hashchange', function cleanupOnce(){
      window.removeEventListener('progressUpdated', onProg);
      window.removeEventListener('totalProgressUpdated', onTotal);
      window.removeEventListener('hashchange', cleanupOnce);
    });

    wire();
    return;
  }

  // ===== Convocatòries (proves reals) =====
  if (h === '#/convocatories') {
    // Bloqueig fins a 100 de pràctica
    if (!hasPractice(user.uid)) {
      alert(`🔒 Les convocatòries s'habiliten després de ${GOAL_PRACTICE} preguntes de pràctica. Ara: ${getProgress(user.uid,'practice')}/${GOAL_PRACTICE}`);
      location.hash = '#/practica';
      return;
    }

    await loadView('convocatories');

    const yearsEl = document.getElementById('years');
    if (!yearsEl) return;

    // 1) Estat per any: fet / assolit (≥60%) segons intents desats
    const statusByYear = Object.create(null);
    try {
      const attempts = await loadRecentAttempts(user.uid, 400);
      const convAttempts = (attempts || []).filter(a => a && a.mode === 'convocatoria' && a.convocatoria != null);

      for (const a of convAttempts) {
        const year = String(a.convocatoria);
        const encerts = Number(a.encerts || 0);
        const total = Number(a.total || 0);
        const p = (typeof a.percentatge === 'number') ? a.percentatge : (total ? Math.round((encerts / total) * 100) : 0);

        // Prioritat: Assolit > Fet
        if (p >= 60) statusByYear[year] = 'assolit';
        else if (!statusByYear[year]) statusByYear[year] = 'fet';
      }
    } catch (e) {
      console.warn('No he pogut calcular estats de convocatòries (anys):', e);
    }

    // 2) Render: targetes HTML (no markdown) + data-status per al CSS
    yearsEl.innerHTML = ANYS.map(y => {
      const year = String(y);
      const st = statusByYear[year];
      const statusAttr = st ? ` data-status="${st}"` : '';
      return `<a href="#/prova/${year}"${statusAttr} aria-label="Convocatòria ${year}">${year}</a>`;
    }).join('');

    return;
  }

  if (h.startsWith('#/prova/')) {
    if (!hasPractice(user.uid)) {
      alert(`🔒 Encara no tens convocatòries desbloquejades. Fes pràctica: ${getProgress(user.uid,'practice')}/${GOAL_PRACTICE}`);
      location.hash = '#/practica';
      return;
    }

    const any = h.split('/')[2];
    const q = await loadConvocatoria(any);
    await loadView('prova');
    iniciarProva(q, { mode: 'convocatoria', user, convocatoria: any });
    wire();
    return;
  }

    if (h === '#/darrera') {
    await loadView('darrera');
    const last = await loadLastAttempt(user.uid);
    const m = await import('./stats.js');
    m.renderLastAttempt(document.getElementById('lastWrap'), last);
    return;
  }

  if (h === '#/recursos') {
  await loadView('recursos');
  const m = await import('./recursos_page.js');
  m.initRecursosPage();
  return;
  }
 if (h === '#/estadistica') {
    await loadView('estadistica');
    const hintEl = document.getElementById('statsHint');
    try {
      if (hintEl) hintEl.textContent = 'Carregant intents…';
      const attempts = await loadRecentAttempts(user.uid, 200);
      if (hintEl) hintEl.textContent = `Intents carregats: ${attempts.length}`;
      setupEstadistica(attempts);
    } catch (e) {
      console.error('Error carregant estadística:', e);
      if (hintEl) hintEl.textContent = '⚠️ Error carregant dades (mira consola/permisos RTDB).';
    }
    return;
  }

if (h === '#/admin') {
    if (!isAdmin(user.email)) {
      alert('Accés només per al professor/admin');
      location.hash = '#/home';
      return;
    }
    await loadView('admin');
    const m = await import('./admin.js');
    await m.initAdmin(user);
    return;
  }

  if (h === '#/consell') {
    await loadView('consell');
    const m = await import('./consell.js');
    await m.initConsell();
    return;
  }

  // ✅ FEEDBACK FINAL DE REPESCA (ÚNIC I CORRECTE)
if (h.startsWith('#/repesca/feedback')) {
  console.log('➡️ Entrant a feedback de repesca', h);
  await loadView('repesca_feedback');
  const m = await import('./repesca_feedback.js');
  m.initRepescaFeedback();
  return;
}

// 🔁 REPESCA (repetir errades sense pistes)
if (h === '#/repesca/run') {
  const qs = JSON.parse(
    sessionStorage.getItem('repescaQuestions') || '[]'
  );
  
  if (!qs.length) {
    alert('No hi ha preguntes errades per repetir.');
    location.hash = '#/home';
    return;
  }

  await loadView('prova');

  iniciarProva(qs, {
    mode: 'repesca',
    user: user
  });

  wire();
  return;
}
  location.hash = '#/home';
}

function wire() {
  document.getElementById('btnAnterior').addEventListener('click', anterior);
  document.getElementById('btnSeguent').addEventListener('click', seguent);
  document.getElementById('btnAcabar').addEventListener('click', () => acabar());
}
