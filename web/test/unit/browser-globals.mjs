/** Almacenamiento y fetch mínimos para probar en Node el código que habla con el navegador. */
class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.get(key) ?? null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
  clear() { this.#values.clear(); }
}

for (const name of ['localStorage', 'sessionStorage']) {
  Object.defineProperty(globalThis, name, { value: new MemoryStorage(), configurable: true, writable: true });
}

/** Reemplaza `fetch` por respuestas fijas y registra lo que se pide. */
export function fakeApi(answer) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const call = { url, method: init.method, headers: init.headers, body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body };
    calls.push(call);
    const { status = 200, body = null, text } = await answer(call);
    return new Response(status === 204 ? null : text ?? JSON.stringify(body), { status });
  };
  return calls;
}
