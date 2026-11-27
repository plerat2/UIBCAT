export async function loadView(name){
  const url = `./views/${name}.html?v=${Date.now()}`; // cache-bust
  const app = document.getElementById('app');

  try{
    const res = await fetch(url);
    if(!res.ok){
      const msg = `❌ No s'ha pogut carregar la vista: ${url} (HTTP ${res.status})`;
      console.error(msg);
      if(app) app.innerHTML = `<div class="p-6 text-white">${msg}</div>`;
      return;
    }

    const html = await res.text();
    if(app) app.innerHTML = html;

    // Debug útil (no molesta, només consola)
    console.log(`✅ Vista carregada: ${url} (${html.length} caràcters)`);

  }catch(e){
    console.error('❌ Error fetch loadView:', e);
    if(app) app.innerHTML = `<div class="p-6 text-white">❌ Error carregant la vista ${name}. Mira consola.</div>`;
  }
}

export function shuffle(arr){
  for(let i=arr.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1));
    [arr[i],arr[j]]=[arr[j],arr[i]];
  }
  return arr;
}