// db.js — Desa intents a Realtime Database (NOMÉS per usuari)

import { rtdb } from './firebase.js';
import {
  ref,
  push,
  set
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js';

// Desa a:
// - users/{uid}/attempts/{pushId}
export async function saveAttempt(report) {
  if (!report || !report.uid) {
    throw new Error('Report incomplet');
  }

  const uid = report.uid;

  // Cream un nou node d'intent
  const userRef = push(ref(rtdb, `users/${uid}/attempts`));
  const pushId = userRef.key;

  // Guardam l'informe complet
  await set(userRef, report);

  return pushId;
}