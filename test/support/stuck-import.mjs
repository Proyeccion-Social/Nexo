// Proceso que inicia una carga y nunca la termina, para detenerlo a mitad (R133).
import { createApplication } from '../../dist/app.js';
import { SQL_EXECUTOR } from '../../dist/database/sql-executor.js';
import { ImportJobs } from '../../dist/offer/import-jobs.js';

const app = await createApplication();
app.useLogger(false);
await app.init();
const jobs = new ImportJobs(app.get(SQL_EXECUTOR), { extract: () => new Promise(() => {}) });
const job = await jobs.start([], { semester: '2097-1', activate: false, prune: false });
process.send(job.id);
setInterval(() => {}, 1000);
