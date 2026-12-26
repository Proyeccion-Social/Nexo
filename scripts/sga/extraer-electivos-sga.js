// Guarda el «Portafolio de Electivos Extrínsecos» del SGA con la sesión que ya está abierta en Chrome (R167).
// Si el SGA pide elegir una opción antes, entra en cada una.
// Se pega en la consola del navegador, en la página del SGA. No pide ni lee la clave, y no envía nada a ningún sitio: solo
// escribe en la carpeta que se elija. Las páginas guardadas traen enlaces de la sesión: no se comparten ni se suben.
// El proceso completo está en data/study-plans/README.md.
(() => {
  const PAUSA = 500, LIMITE = 40000;
  const limpio = s => (s || '').replace(/\s+/g, ' ').trim();
  const sinTildes = s => limpio(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const mismoSitio = u => /^https?:$/.test(u.protocol) && u.host === location.host;

  document.getElementById('extractor-sga')?.remove();
  const caja = document.createElement('div');
  caja.id = 'extractor-sga';
  caja.style.cssText = 'position:fixed;right:16px;bottom:16px;width:520px;z-index:2147483647;background:#fff;color:#111;border:2px solid #0096e0;border-radius:8px;padding:12px;font:14px Arial;box-shadow:0 4px 20px #0006';
  const boton = document.createElement('button');
  boton.textContent = 'Elegir la carpeta y empezar';
  boton.style.cssText = 'padding:8px 12px;font-size:14px;cursor:pointer';
  let enPausa = false;
  const pausa = document.createElement('button');
  pausa.textContent = 'Pausar';
  pausa.style.cssText = boton.style.cssText + ';margin-left:8px;display:none';
  pausa.onclick = () => { enPausa = !enPausa; pausa.textContent = enPausa ? 'Seguir' : 'Pausar'; log(enPausa ? '   (pausa al terminar la página actual)' : '   (sigo)'); };
  const turno = async () => { await espera(PAUSA); while (enPausa) await espera(300); };
  const salida = document.createElement('pre');
  salida.style.cssText = 'max-height:160px;overflow:auto;white-space:pre-wrap;margin:10px 0 0;font:12px Consolas,monospace';
  const marco = document.createElement('iframe');
  marco.style.cssText = 'width:100%;height:220px;border:1px solid #ccc;margin-top:8px;background:#fff';
  caja.append(boton, pausa, salida, marco);
  document.body.append(caja);
  const log = t => { salida.textContent += t + '\n'; salida.scrollTop = salida.scrollHeight; };

  // Ejecuta una acción en el marco y espera a que la página nueva termine de cargar.
  async function pasar(accion) {
    const antesDoc = marco.contentDocument, antesTexto = antesDoc && antesDoc.body ? cuerpo(antesDoc) : '';
    accion();
    const fin = Date.now() + LIMITE;
    let previo = null, iguales = 0, ajeno = 0;
    while (Date.now() < fin) {
      await espera(300);
      let d = null;
      try { d = marco.contentDocument; } catch {}
      if (!d) { if (++ajeno > 30) throw new Error('el SGA llevó a otra dirección'); continue; }
      ajeno = 0;
      if (!d.body || d.readyState !== 'complete') { iguales = 0; continue; }
      if (d.querySelector('input[type=password]')) { const e = new Error('se cerró la sesión del SGA'); e.sesion = true; throw e; }
      const t = cuerpo(d);
      if (!t || (d === antesDoc && t === antesTexto)) { iguales = 0; continue; }
      iguales = t === previo ? iguales + 1 : 0;
      previo = t;
      if (iguales >= 2) return d;
    }
    throw new Error('la página no terminó de cargar');
  }
  const ir = url => pasar(() => { marco.contentWindow.location.href = url; });
  // Dirección de un enlace, también si va en onclick o javascript:
  const enlace = (a, base) => {
    let h = a.getAttribute('href') || '';
    if (!h || /^(#|javascript:)/i.test(h)) {
      const m = (h + ' ' + (a.getAttribute('onclick') || '')).match(/['"]([^'"]*(?:\.php|\?)[^'"]*)['"]/);
      if (!m) return null;
      h = m[1];
    }
    try {
      const u = new URL(h, base);
      if (!mismoSitio(u)) return null;
      u.protocol = location.protocol;
      return u.href;
    } catch { return null; }
  };
  // De un formulario solo mira los botones: nunca un campo donde alguien escribe.
  const ENLACES = 'a,area,[onclick]:not(input,textarea,select),input[type=image],input[type=submit],input[type=button],button';
  const rotulo = el => sinTildes(el.textContent + ' ' + (el.title || '') + ' ' + (el.value || '') + ' ' + (el.alt || '') + ' ' + [...el.querySelectorAll('img')].map(i => i.alt + ' ' + i.title).join(' '));
  const elemento = (doc, patron) => {
    const todos = [...doc.querySelectorAll(ENLACES)];
    // Primero el texto del propio enlace; después el de su celda, si es corta.
    for (const texto of [rotulo, el => { const c = el.closest('td,li,div'); const t = c ? rotulo(c) : ''; return t.length < 80 ? t : ''; }])
      for (const a of todos) if (patron.test(texto(a))) return a;
    return null;
  };
  const buscar = (doc, base, patron) => { const e = elemento(doc, patron); return e && enlace(e, base); };
  // La página y todos sus marcos internos que se puedan leer.
  function documentos() {
    const docs = [], ajenos = [];
    const ver = d => {
      docs.push(d);
      for (const f of d.querySelectorAll('iframe,frame')) {
        let dentro = null;
        try { dentro = f.contentDocument; } catch {}
        if (dentro && dentro.body) ver(dentro);
        else if (/^https:\/\/([\w-]+\.)*udistrital\.edu\.co\//.test(f.src)) ajenos.push(f.src);
      }
    };
    ver(document);
    return { docs, ajenos };
  }
  const cuerpo = doc => { const c = doc.body.cloneNode(true); c.querySelectorAll('script,style').forEach(x => x.remove()); return limpio(c.textContent); };
  const materias = doc => [...doc.querySelectorAll('tr')].filter(f => f.cells.length >= 5 && /^\d+$/.test(limpio(f.cells[0].textContent))).length;

  boton.onclick = async () => {
    let carpeta;
    try { carpeta = await window.showDirectoryPicker({ mode: 'readwrite' }); }
    catch (e) { log('No se eligió carpeta: ' + e.message); return; }
    boton.disabled = true; pausa.style.display = '';
    const guardar = async (nombre, texto) => {
      const f = await (await carpeta.getFileHandle(nombre, { create: true })).createWritable();
      await f.write(texto); await f.close();
    };
    const html = (d, conScripts) => {
      const c = d.documentElement.cloneNode(true);
      if (!conScripts) c.querySelectorAll('script').forEach(x => x.remove());
      c.querySelectorAll('meta[charset],meta[http-equiv="Content-Type" i],base').forEach(x => x.remove());
      const meta = document.createElement('meta'); meta.setAttribute('charset', 'utf-8');
      const base = document.createElement('base'); base.setAttribute('href', d.baseURI);
      (c.querySelector('head') || c).prepend(meta, base);
      return '<!DOCTYPE html>\n' + c.outerHTML;
    };
    try {
      const { docs } = documentos();
      let url = null;
      for (const d of docs) if ((url = buscar(d, d.baseURI, /portafolio\s*de\s*electivos/))) break;
      if (!url) throw new Error('no encuentro «Portafolio de Electivos Extrinsecos» en esta página');
      log('Abriendo el portafolio…');
      const p = await ir(url), n = materias(p);
      await guardar('000-electivos-extrinsecos.html', html(p));
      log('Guardado 000-electivos-extrinsecos.html: ' + n + ' materias');
      const opciones = n ? [] : [...p.querySelectorAll('tr[onclick]')].map(f => ({ nombre: limpio(f.textContent), url: enlace(f, p.baseURI) })).filter(x => x.url);
      for (const [i, o] of opciones.entries()) {
        await turno();
        const q = await ir(o.url), nombre = '000-electivos-extrinsecos-' + String(i + 1).padStart(2, '0') + '.html';
        await guardar(nombre, html(q));
        log(`[${i + 1}/${opciones.length}] ${o.nombre}: ${materias(q)} materias`);
      }
      log('\nTERMINADO.');
    } catch (e) { log('\nSE DETUVO: ' + e.message); }
    boton.disabled = false;
  };
})();
