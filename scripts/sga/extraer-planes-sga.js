// Guarda los planes de estudio del SGA con la sesión que ya está abierta en Chrome (R167).
// Abre «Otros Planes de Estudio», entra en cada carrera y en cada uno de sus planes (205, 325, 335…), y guarda la página del
// plan y la de sus requisitos. Si se vuelve a ejecutar en la misma carpeta, se salta lo que ya quedó bien guardado: para
// traer cambios de la universidad, se empieza con una carpeta vacía.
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
  const pulsar = el => pasar(() => {
    // Que todo se abra dentro del marco y no en otra pestaña.
    el.removeAttribute('target');
    el.closest('form')?.removeAttribute('target');
    const w = marco.contentWindow;
    w.open = u => { w.location.href = new URL(u, w.location.href).href; return w; };
    el.click();
  });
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
  const CODIGO = /(?:^|\s)(\d{1,4})\s*[-–—.]?\s+([A-Za-zÀ-ÿ][^\d]{3,120})/g;
  // Un elemento por lupa, con el código y el nombre de su fila. El orden es estable entre cargas.
  function carreras(doc) {
    const filas = new Map();
    for (const el of doc.querySelectorAll(ENLACES)) {
      const fila = el.closest('tr') || el.closest('li') || el.parentElement;
      const celdas = [...(fila.cells || [fila])], suya = el.closest('td,th');
      const k = Math.max(0, celdas.indexOf(suya));
      const hasta = limpio(celdas.slice(0, k + 1).map(c => c.textContent).join(' '));
      const todo = limpio(celdas.map(c => c.textContent).join(' '));
      if (todo.length > 600) continue;
      const m = [...hasta.matchAll(CODIGO)].pop() || [...todo.matchAll(CODIGO)][0];
      if (!m) continue;
      const imagen = el.matches('input[type=image]') || !!el.querySelector('img');
      if (!filas.has(fila)) filas.set(fila, []);
      filas.get(fila).push({ codigo: m[1].padStart(3, '0'), nombre: limpio(m[2]), el, imagen });
    }
    const lista = [];
    for (const xs of filas.values()) {
      const conImagen = xs.filter(x => x.imagen);
      const porCodigo = new Map(xs.map(x => [x.codigo, x]).reverse());
      lista.push(...(conImagen.length ? conImagen : porCodigo.values()));
    }
    // Un enlace con onclick por dentro y por fuera cuenta una sola vez.
    return lista.filter(x => !lista.some(y => y !== x && x.el.contains(y.el)));
  }
  const cuerpo = doc => { const c = doc.body.cloneNode(true); c.querySelectorAll('script,style').forEach(x => x.remove()); return limpio(c.textContent); };
  const planes = doc => [...new Set([...cuerpo(doc).matchAll(/PLAN DE ESTUDIOS[^\d]{0,40}N[ÚU]MERO\s*(\d+)/gi)].map(m => m[1]))];
  const requisitosDe = doc => (cuerpo(doc).match(/REQUISITOS DEL PLAN DE ESTUDIOS\s+(\d+)/i) || [])[1] || '';
  const esSeleccion = doc => /seleccione la profundizacion/.test(sinTildes(doc.body.textContent));
  // Las filas de «Seleccione la Profundización»: número de plan y dirección.
  const profundizaciones = doc => [...doc.querySelectorAll('tr[onclick]')].map(f => ({
    plan: limpio(f.cells[0]?.textContent), nombre: limpio(f.cells[1]?.textContent), url: enlace(f, doc.baseURI),
  })).filter(x => /^\d+$/.test(x.plan) && x.url);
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
    const resumen = [['codigo', 'carrera', 'archivo', 'planes_en_la_pagina', 'materias', 'estado']];
    const leer = async nombre => {
      try {
        const t = await (await (await carpeta.getFileHandle(nombre)).getFile()).text();
        return new DOMParser().parseFromString(t, 'text/html');
      } catch { return null; }
    };
    const guardarResumen = () => guardar('000-resumen.csv', '\ufeff' + resumen.map(f => f.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n'));
    const vacios = [];
    // Guarda un plan ya abierto y después sus requisitos.
    async function guardarPlan(c, p, plan) {
      const sufijo = plan ? '-' + plan : '', archivo = c.codigo + '-plan' + sufijo + '.html';
      const n = materias(p), nums = planes(p);
      const mal = !n ? 'REVISAR: sin materias' : plan && !nums.includes(plan) ? 'REVISAR: el número no coincide' : 'ok';
      await guardar(archivo, html(p));
      resumen.push([c.codigo, c.nombre, archivo, nums.join(' '), n, mal]);
      log('   ' + (plan || nums.join(' ') || 'plan') + ': ' + n + ' materias');
      if (!n) vacios.push(archivo);
      const req = elemento(p, /requisitos\s*del\s*plan/);
      if (!req) { resumen.push([c.codigo, c.nombre, '', plan || nums.join(' '), '', 'sin enlace de requisitos']); return; }
      await turno();
      const q = await pulsar(req), numero = requisitosDe(q), ar = c.codigo + '-requisitos' + sufijo + '.html';
      await guardar(ar, html(q));
      resumen.push([c.codigo, c.nombre, ar, numero, '', nums.includes(numero) ? 'ok' : 'REVISAR: requisitos de otro plan']);
    }
    // Lo que quedó completo en una pasada anterior no se repite.
    async function yaEsta(c, plan) {
      const sufijo = plan ? '-' + plan : '', a = c.codigo + '-plan' + sufijo + '.html', b = c.codigo + '-requisitos' + sufijo + '.html';
      const p = await leer(a);
      if (!p || !materias(p)) return false;
      const nums = planes(p), q = await leer(b);
      if (plan && !nums.includes(plan)) return false;
      if (elemento(p, /requisitos\s*del\s*plan/) && !(q && nums.includes(requisitosDe(q)))) return false;
      resumen.push([c.codigo, c.nombre, a, nums.join(' '), materias(p), 'ok']);
      resumen.push(q ? [c.codigo, c.nombre, b, requisitosDe(q), '', 'ok'] : [c.codigo, c.nombre, '', nums.join(' '), '', 'sin enlace de requisitos']);
      log('   ' + (plan || nums.join(' ')) + ': ya estaba');
      return true;
    }
    let fallosSeguidos = 0;
    try {
      const { docs, ajenos } = documentos();
      let urlLista = null;
      for (const d of docs) if ((urlLista = buscar(d, d.baseURI, /otros\s*planes\s*de\s*estudio/))) break;
      if (!urlLista) {
        // Copia de lo que vio, sin valores de formularios, para saber por qué no encontró el enlace.
        const partes = docs.map(d => {
          const c = d.documentElement.cloneNode(true);
          c.querySelectorAll('script,#extractor-sga').forEach(x => x.remove());
          c.querySelectorAll('input').forEach(x => x.removeAttribute('value'));
          return '<!-- DOCUMENTO -->\n' + c.outerHTML;
        });
        await guardar('000-pagina.html', '<meta charset="utf-8">\n<!-- marcos de otra dirección: ' + ajenos.map(u => new URL(u).host).join(', ') + ' -->\n' + partes.join('\n'));
        if (ajenos.length) {
          const b = document.createElement('button');
          b.textContent = 'Abrir los planes en su propia pestaña';
          b.style.cssText = boton.style.cssText + ';margin-top:8px';
          b.onclick = () => window.open(ajenos[0], '_blank');
          salida.before(b);
          throw new Error('los planes están en un marco de otra dirección. Pulsa «Abrir los planes en su propia pestaña» y pega este mismo código allá');
        }
        throw new Error('no encuentro «Otros Planes de Estudio». Quedó 000-pagina.html en la carpeta para revisarla');
      }
      log('Abriendo la lista…');
      const lista = await ir(urlLista);
      const items = carreras(lista).map(({ codigo, nombre }) => ({ codigo, nombre }));
      await guardar('000-lista.html', html(lista, !items.length));
      log('Carreras encontradas: ' + items.length);
      if (!items.length) throw new Error('no reconocí las carreras. Quedó guardada 000-lista.html para revisarla');
      for (const [i, c] of items.entries()) {
        log(`[${i + 1}/${items.length}] ${c.codigo} ${c.nombre}`);
        try {
          if (await yaEsta(c)) continue;
          await turno();
          const actual = carreras(i ? await ir(urlLista) : lista)[i];
          if (!actual || actual.codigo !== c.codigo) throw new Error('la lista cambió de orden');
          const p = await pulsar(actual.el);
          if (esSeleccion(p)) {
            const opciones = profundizaciones(p);
            if (!opciones.length) throw new Error('no pude leer las profundizaciones');
            log('   ' + opciones.length + ' profundizaciones: ' + opciones.map(o => o.plan).join(', '));
            // Quita la pantalla de selección que una versión anterior guardó como si fuera el plan.
            const viejo = await leer(c.codigo + '-plan.html');
            if (viejo && esSeleccion(viejo)) await carpeta.removeEntry(c.codigo + '-plan.html').catch(() => {});
            for (const o of opciones) {
              if (await yaEsta(c, o.plan)) continue;
              try { await turno(); await guardarPlan(c, await ir(o.url), o.plan); }
              catch (e) {
                if (e.sesion) throw e;
                log('   ERROR en ' + o.plan + ': ' + e.message);
                resumen.push([c.codigo, c.nombre, '', o.plan, '', 'ERROR: ' + e.message]);
              }
            }
          } else await guardarPlan(c, p);
          fallosSeguidos = 0;
        } catch (e) {
          log('   ERROR: ' + e.message);
          resumen.push([c.codigo, c.nombre, '', '', '', 'ERROR: ' + e.message]);
          if (e.sesion || ++fallosSeguidos >= 3) throw new Error('me detuve: ' + e.message);
        } finally { await guardarResumen(); }
      }
      log('\nTERMINADO. Falta guardar los electivos con el otro script.' + (vacios.length ? '\nSin materias en el SGA: ' + vacios.join(', ') : ''));
    } catch (e) {
      log('\nSE DETUVO: ' + e.message);
      resumen.push(['', '', '', '', '', 'SE DETUVO: ' + e.message]);
    }
    await guardarResumen();
    pausa.style.display = 'none';
    boton.disabled = false;
  };
})();
