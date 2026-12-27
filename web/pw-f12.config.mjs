import base from './playwright.config.mjs';
export default { ...base, reporter: 'list', projects: base.projects.map((p) => ({ ...p, dependencies: [], ...(!/firefox|webkit/.test(p.name) && { use: { ...p.use, channel: 'chrome' } }) })) };
