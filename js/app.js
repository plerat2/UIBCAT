// app.js — Motor de prova + guardat a RTDB
import { estilOpcio, estilSeleccionada, estilCorrecta, estilIncorrecta } from './styles.js';
import { buildReport } from './report.js';
import { saveAttempt } from './db.js';
import { showToast } from './toast.js';

let estat = {
  preguntes: [],
  index: 0,
  respostesUsuari: [],
  mode: 'convocatoria', // 'convocatoria' | 'practica' | 'repesca'
  user: null,
  convocatoria: null,
  startTs: null,
  stage: null,
  counted: []
};

// ---------- helpers ----------
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, m => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[m]));
}

function boldify(str) {
  const safe = escapeHtml(str);
  return safe.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

// ---------- iniciar prova ----------
export function iniciarProva(preguntes, { mode = 'convocatoria', user = null, convocatoria = null, stage = null } = {}) {
  estat.preguntes = preguntes;
  estat.index = 0;
  estat.respostesUsuari = new Array(preguntes.length).fill(null);
  estat.mode = mode;
  estat.user = user;
  estat.convocatoria = convocatoria;
  estat.stage = stage;
  estat.counted = new Array(preguntes.length).fill(false);
  estat.startTs = Date.now();
  pintarPregunta();
}

function pintarPregunta() {
  const q = estat.preguntes[estat.index];

  document.getElementById('prova-titol').textContent =
    estat.mode === 'convocatoria'
      ? `Prova ${q.convocatoria}`
      : estat.mode === 'repesca'
        ? 'Repesca'
        : `Pràctica · ${q.categoria}`;

  document.getElementById('prova-progres').textContent =
    `${estat.index + 1} / ${estat.preguntes.length}`;

  document.getElementById('enunciat').innerHTML = boldify(q.enunciat);

  const cont = document.getElementById('opcions');
  cont.innerHTML = '';

  for (const [lletra, text] of Object.entries(q.opcions)) {
    if (!text) continue;
    const div = document.createElement('div');
    div.className = estilOpcio + ' opcio';
    div.dataset.lletra = lletra;
    div.innerHTML = `<strong>${lletra}</strong> — ${boldify(text)}`;
    div.addEventListener('click', () => seleccionar(div));
    cont.appendChild(div);
  }

  const sel = estat.respostesUsuari[estat.index];
  if (sel) {
    const node = cont.querySelector(`[data-lletra="${sel}"]`);
    if (node) node.className = estilOpcio + ' ' + estilSeleccionada + ' opcio';
  }

  document.getElementById('btnAnterior').disabled = estat.index === 0;
  document.getElementById('btnSeguent').disabled = estat.index === estat.preguntes.length - 1;
}

function seleccionar(div) {
  const cont = document.getElementById('opcions');
  cont.querySelectorAll('.opcio').forEach(o => o.className = estilOpcio + ' opcio');

  div.className = estilOpcio + ' ' + estilSeleccionada + ' opcio';
  const lletra = div.dataset.lletra;
  estat.respostesUsuari[estat.index] = lletra;

  // feedback immediat NOMÉS a pràctica
  if (estat.mode === 'practica') {
    const correcte = estat.preguntes[estat.index].resposta;
    cont.querySelectorAll('.opcio').forEach(o => {
      if (o.dataset.lletra === correcte) {
        o.className = estilOpcio + ' ' + estilCorrecta + ' opcio';
      } else if (o.dataset.lletra === lletra) {
        o.className = estilOpcio + ' ' + estilIncorrecta + ' opcio';
      }
    });
  }
}

export function anterior() {
  if (estat.index > 0) {
    estat.index--;
    pintarPregunta();
  }
}

export function seguent() {
  if (estat.index < estat.preguntes.length - 1) {
    estat.index++;
    pintarPregunta();
  }
}

// ---------- ACABAR ----------
export async function acabar() {
  const endTs = Date.now();

  const report = buildReport({
    user: estat.user,
    mode: estat.mode === 'convocatoria' ? 'convocatoria' : 'practica',
    convocatoria: estat.mode === 'convocatoria' ? estat.convocatoria : null,
    preguntes: estat.preguntes,
    respostesUsuari: estat.respostesUsuari,
    startTs: estat.startTs,
    endTs
  });

  // ✅ SI ACABA UNA REPESCA → ANAM AL FEEDBACK (PAS 2)
  if (estat.mode === 'repesca') {
    sessionStorage.setItem('repescaFeedback', JSON.stringify({
      preguntes: estat.preguntes,
      respostesUsuari: estat.respostesUsuari
    }));
    location.hash = '#/repesca/feedback';
    return;
  }

  // Guardar intent només per convocatòria / pràctica
  try {
    if (report.uid && report.email) {
      await saveAttempt(report);
      showToast('Les dades s’han desat correctament.', 'ok');
    }
  } catch (e) {
    console.warn('No s’ha pogut desar l’intent:', e);
  }

  // ✅ PREPARAR REPESCA (PAS 1)
  const wrongQuestions = estat.preguntes
    .map((q, i) => ({ ...q, userAnswer: estat.respostesUsuari[i] }))
    .filter(q => q.userAnswer !== q.resposta);

  sessionStorage.setItem('repescaQuestions', JSON.stringify(wrongQuestions));
  sessionStorage.setItem('repescaFrom', 'convocatoria');

  const hasErrors = wrongQuestions.length > 0;

  document.getElementById('app').innerHTML = `
    <div class="min-h-screen flex items-center justify-center px-6">
      <div class="glass-card max-w-4xl w-full p-10 text-white">

        <h2 class="text-4xl font-heading font-bold mb-3">Resultats</h2>

        <p class="text-2xl mb-2">
          Encerts: <strong>${report.encerts}</strong> / ${report.total}
          · <strong>${report.percentatge}%</strong>
        </p>

        <p class="text-lg mb-7">
          Blancs: <strong>${report.blancs}</strong>
          ${report.tempsSegons != null ? ` · Temps: <strong>${report.tempsSegons}s</strong>` : ''}
        </p>

        <div class="flex gap-4 mb-8 flex-wrap">
          ${hasErrors ? `
            <button id="btnRepesca"
              class="bg-blue-600 hover:bg-blue-500 text-white px-7 py-4 text-xl rounded-xl font-bold">
              🔁 Repetir les preguntes errades
            </button>
          ` : ''}

          <a href="#/home"
             class="bg-white/15 hover:bg-white/25 text-white px-7 py-4 text-xl rounded-xl font-bold">
            Tornar a l’inici
          </a>

          <a href="#/estadistica"
             class="bg-white/15 hover:bg-white/25 text-white px-7 py-4 text-xl rounded-xl font-bold">
            Estadística
          </a>
        </div>

        ${!hasErrors ? `
          <div class="p-4 rounded-xl border border-green-300 bg-green-500/10 text-lg">
            ✅ Cap errada. Molt bé!
          </div>
        ` : `
          <p class="text-lg text-gray-200">
            Has tingut ${wrongQuestions.length} errades.
            Pots repetir-les sense pistes abans de veure les solucions.
          </p>
        `}
      </div>
    </div>
  `;

  if (hasErrors) {
    document.getElementById('btnRepesca').onclick = () => {
      location.hash = '#/repesca/run';
    };
  }
}
