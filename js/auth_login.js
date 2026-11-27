import { auth } from './firebase.js';
import { signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

const form = document.getElementById('login-form');
const err = document.getElementById('login-error');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  err.classList.add('hidden');
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  try{
    await signInWithEmailAndPassword(auth, email, password);
    window.location = 'index.html#/home';
  }catch{
    err.classList.remove('hidden');
  }
});
