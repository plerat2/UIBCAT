// repesca_feedback.js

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
  return escapeHtml(str).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

export function initRepescaFeedback() {
  const data = JSON.parse(
    sessionStorage.getItem('repescaFeedback') || '{}'
  );

  const preguntes = data.preguntes || [];
  const respostes = data.respostesUsuari || [];

  const wrap = document.getElementById('repescaList');
  if (!wrap) return;

  if (!preguntes.length) {
    wrap.innerHTML = `
      <div class="p-4 rounded-xl border border-green-300 bg-green-500/10 text-lg">
        ✅ No hi havia errades.
      </div>`;
    return;
  }

  wrap.innerHTML = preguntes.map((q, i) => {
    const respostaUsuari = respostes[i];
    const correcta = q.resposta;

    const opcionsHtml = Object.entries(q.opcions).map(([lletra, text]) => {
      if (!text) return '';
      let cls = 'border border-white/20 bg-white/5';

      if (lletra === correcta) {
        cls = 'border border-green-300 bg-green-500/10';
      } else if (lletra === respostaUsuari) {
        cls = 'border border-red-300 bg-red-500/10';
      }

      return `
        <div class="p-3 rounded-lg ${cls}">
          <strong>${lletra}</strong> — ${boldify(text)}
        </div>`;
    }).join('');

    return `
      <div class="p-6 rounded-2xl bg-white/10">
        <div class="font-bold text-xl mb-3">
          ${i + 1}. ${boldify(q.enunciat)}
        </div>

        <div class="space-y-2">
          ${opcionsHtml}
        </div>
      </div>`;
  }).join('');
}
