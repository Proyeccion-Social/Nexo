// Panel de administración: carga de PDF de horarios, semestre activo y créditos.
import { api } from './api.js';
import { clear, errorMessage, field, h, toast } from './ui.js';

const POLL_MS = 3000;
let currentJob = null;

export async function renderAdmin(container, { onOfferChange }) {
  const status = h('div', { role: 'status', 'aria-live': 'polite' });
  const semesters = h('div', { class: 'cards' });
  const credits = h('div', {});

  const semester = h('input', { required: true, pattern: '\\d{4}-[13]', placeholder: '2026-1', maxlength: 6 });
  const files = h('input', { type: 'file', accept: 'application/pdf,.pdf', multiple: true, required: true });
  const activate = h('input', { type: 'checkbox', checked: true });
  const prune = h('input', { type: 'checkbox' });
  const submit = h('button', { class: 'button primary', type: 'submit' }, 'Cargar horarios');
  const form = h('form', { class: 'card admin-upload', onsubmit: async (event) => {
    event.preventDefault();
    const data = new FormData();
    data.set('semester', semester.value.trim());
    data.set('activate', String(activate.checked));
    data.set('prune', String(prune.checked));
    for (const file of files.files) data.append('files', file);
    submit.disabled = true;
    try {
      currentJob = (await api.admin.upload(data)).id;
      await follow();
    } catch (error) {
      toast(errorMessage(error), 'error');
      submit.disabled = false;
    }
  } },
  h('h2', {}, 'Cargar oferta desde PDF'),
  h('div', { class: 'row wrap' }, field('Semestre', semester, 'Formato AAAA-1 o AAAA-3.'),
    field('PDF de horarios', files, 'Hasta 10 archivos de 10 MB.')),
  h('label', { class: 'check' }, activate, ' Dejar como semestre activo (los horarios de otros semestres quedan en solo lectura)'),
  h('label', { class: 'check' }, prune, ' Retirar grupos que ya no aparecen (solo si subes todos los PDF del semestre)'),
  h('div', {}, submit), status);

  /** Consulta el avance hasta que la carga termine. */
  async function follow() {
    submit.disabled = true;
    while (currentJob && form.isConnected) {
      const job = await api.admin.job(currentJob);
      if (job.status === 'processing') {
        clear(status, h('p', { class: 'notice' }, 'Procesando los PDF… puede tardar varios minutos. Puedes seguir usando la aplicación.'));
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        continue;
      }
      currentJob = null;
      if (job.status === 'done') {
        const r = job.report;
        clear(status, h('p', { class: 'notice' }, `Semestre ${r.semester}: ${r.subjects} asignaturas, ${r.groups} grupos, ${r.sessions} sesiones. `
          + `Grupos retirados: ${r.removedGroups}. Asignaturas sin créditos: ${r.subjectsWithoutCredits}.`));
        toast('Oferta cargada.', 'success');
        await onOfferChange();
        await Promise.all([loadSemesters(), loadCredits()]);
      } else {
        clear(status, h('p', { class: 'form-error' }, job.error));
      }
    }
    submit.disabled = false;
  }

  async function loadSemesters() {
    const list = await api.admin.semesters();
    clear(semesters, list.length === 0 ? h('p', { class: 'empty' }, 'Aún no hay semestres.') : list.map((s) => h('article', { class: 'card' },
      h('h3', {}, s.code, s.active ? h('span', { class: 'badge badge-in' }, 'Activo') : null),
      h('p', {}, `${s.subjects} asignaturas · ${s.groups} grupos`),
      s.active ? null : h('button', { class: 'button small', type: 'button', onclick: async () => {
        if (!confirm(`¿Activar ${s.code}? Los horarios de otros semestres quedarán en solo lectura.`)) return;
        try {
          await api.admin.activate(s.id);
          await onOfferChange();
          await loadSemesters();
          toast(`Semestre ${s.code} activado.`, 'success');
        } catch (error) { toast(errorMessage(error), 'error'); }
      } }, 'Activar'))));
  }

  const query = h('input', { type: 'search', placeholder: 'Nombre o código', 'aria-label': 'Buscar asignaturas sin créditos' });
  let timer;
  query.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(loadCredits, 300); });

  async function save(items) {
    try {
      const result = await api.admin.setCredits(items);
      toast(`${result.updated} asignaturas actualizadas${result.notFound.length ? `; no encontradas: ${result.notFound.slice(0, 5).join(', ')}` : ''}.`,
        result.notFound.length ? 'warning' : 'success');
      await loadCredits();
    } catch (error) { toast(errorMessage(error), 'error'); }
  }

  async function loadCredits() {
    const { total, items } = await api.admin.missingCredits(query.value.trim());
    clear(credits, h('p', { class: 'muted' }, `${total} asignaturas sin créditos. Se muestran hasta 30.`),
      h('table', { class: 'entries' }, h('tbody', {}, items.map((item) => {
        const input = h('input', { type: 'number', min: 1, max: 30, 'aria-label': `Créditos de ${item.name}` });
        return h('tr', {}, h('td', {}, item.internalCode), h('td', {}, item.name), h('td', { class: 'credit-cell' }, input),
          h('td', {}, h('button', { class: 'button small', type: 'button', onclick: () => {
            const value = Number(input.value);
            if (!Number.isInteger(value) || value < 1 || value > 30) { toast('Escribe un número de 1 a 30.', 'error'); return; }
            save([{ internalCode: item.internalCode, credits: value }]);
          } }, 'Guardar')));
      }))));
  }

  const bulk = h('textarea', { rows: 4, placeholder: 'código,créditos (una asignatura por línea)\n8236,2', 'aria-label': 'Créditos en bloque' });
  const bulkButton = h('button', { class: 'button small', type: 'button', onclick: () => {
    const lines = bulk.value.split('\n').map((line) => line.trim()).filter(Boolean);
    const items = lines.map((line) => line.split(/[,;\t]/).map((part) => part.trim()))
      .map(([internalCode, value]) => ({ internalCode, credits: Number(value) }))
      .filter((item) => item.internalCode && Number.isInteger(item.credits) && item.credits >= 1 && item.credits <= 30);
    if (items.length === 0 || items.length !== lines.length) { toast('Cada línea debe ser «código,créditos» con créditos de 1 a 30.', 'error'); return; }
    save(items);
  } }, 'Guardar en bloque');

  clear(container, h('section', { class: 'page' }, h('h1', {}, 'Administración'), form,
    h('h2', {}, 'Semestres'), semesters,
    h('h2', {}, 'Créditos por asignatura'),
    h('p', { class: 'notice' }, 'Los PDF de horarios no traen créditos. Mientras falten, el límite de 21 no se puede verificar para esas asignaturas.'),
    h('div', { class: 'notes' }, bulk, bulkButton), field('Buscar sin créditos', query), credits));
  await Promise.all([loadSemesters(), loadCredits()]);
  if (currentJob) follow().catch((error) => toast(errorMessage(error), 'error'));
}
