// practica.js — Corpus clàssic, preparació 2027 i simulacre 2027
import { shuffle } from './utils.js';
import { preguntesClassic as preguntesClassicRaw } from './practica_classic.js';
import { preguntes2027 as preguntes2027Raw } from './2027_practica.js';

export const CATEGORIES_CLASSIC = [
  'Fonètica', 'Ortografia', 'Gramàtica', 'Lèxic',
  'Literatura', 'Dialectologia', 'Sociolingüística'
];

export const CATEGORIES_2027 = [
  'Fonètica', 'Ortografia', 'Morfologia', 'Sintaxi', 'Lèxic',
  'Literatura', 'Marc social, cultural i històric',
  'Dialectologia', 'Sociolingüística'
];

// Compatibilitat amb codi anterior.
export const CATEGORIES = CATEGORIES_2027;

export const MODEL_SIMULACRE_2027 = [
  ['Fonètica', 5],
  ['Ortografia', 6],
  ['Morfologia', 5],
  ['Sintaxi', 4],
  ['Lèxic', 4],
  ['Marc social, cultural i històric', 3],
  ['Literatura', 2],
  ['Dialectologia', 2],
  ['Sociolingüística', 3]
];

function norm(cat) {
  const c = String(cat || '').trim();
  const low = c.toLocaleLowerCase('ca');
  const map = {
    'fonètica': 'Fonètica',
    'ortografia': 'Ortografia',
    'gramàtica': 'Gramàtica',
    'gramatica': 'Gramàtica',
    'morfologia': 'Morfologia',
    'sintaxi': 'Sintaxi',
    'lèxic': 'Lèxic',
    'lexic': 'Lèxic',
    'vocabulari': 'Lèxic',
    'literatura': 'Literatura',
    'dialectologia': 'Dialectologia',
    'sociolingüística': 'Sociolingüística',
    'sociolinguistica': 'Sociolingüística',
    'marc social, cultural i històric': 'Marc social, cultural i històric'
  };
  return map[low] || c;
}

function adaptQuestion(q, prefix) {
  if (q?.opcions && q?.resposta) {
    return { ...q, categoria: norm(q.categoria) };
  }
  const opcions = {};
  for (const l of ['A', 'B', 'C', 'D']) {
    const text = q?.[`opcio${l}`];
    if (text != null && String(text).trim()) opcions[l] = String(text).trim();
  }
  const resposta = String(q?.correcta || q?.respostaLletra || '').trim().toUpperCase();
  return {
    id: q?.id || `${prefix}_${Math.random().toString(36).slice(2, 10)}`,
    convocatoria: String(q?.convocatoria || '2027'),
    categoria: norm(q?.categoria),
    enunciat: String(q?.enunciat || ''),
    opcions,
    resposta,
    respostaText: q?.respostaText || q?.resposta_correcta || opcions[resposta] || '',
    ...(q?.explicacio ? { explicacio: q.explicacio } : {})
  };
}

const classic = preguntesClassicRaw.map(q => adaptQuestion(q, 'classic'));
const corpus2027 = preguntes2027Raw.map(q => adaptQuestion(q, '2027'));

function takeRandom(pool, n) {
  const copy = [...pool];
  shuffle(copy);
  return copy.slice(0, Number(n));
}

export async function prepararPractica({ tipus = '2027', cats = [], n = 30 } = {}) {
  if (tipus === 'simulacre2027') {
    const prova = [];
    for (const [categoria, quantitat] of MODEL_SIMULACRE_2027) {
      const disponibles = corpus2027.filter(q => q.categoria === categoria);
      if (disponibles.length < quantitat) {
        throw new Error(`No hi ha prou preguntes de ${categoria}: ${disponibles.length}/${quantitat}`);
      }
      prova.push(...takeRandom(disponibles, quantitat));
    }
    return prova; // ordre oficial per blocs; 34 preguntes
  }

  const bank = tipus === 'classic' ? classic : corpus2027;
  const wanted = new Set((cats?.length ? cats : (tipus === 'classic' ? CATEGORIES_CLASSIC : CATEGORIES_2027)).map(norm));
  return takeRandom(bank.filter(q => wanted.has(q.categoria)), n);
}

// Es conserva per compatibilitat amb el router i la progressió actuals.
export function mostrarAvisPractica() {}
