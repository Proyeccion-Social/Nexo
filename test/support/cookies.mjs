/** Solicitud JSON a la API con la cookie de sesión que se le pase; devuelve la que responda el servidor. */
export async function call(baseUrl, path, { body = {}, cookie, token, method = 'POST', contentType = 'application/json', headers = {} } = {}) {
  const response = await fetch(`${baseUrl}/api/v1${path}`, {
    method,
    headers: { ...(contentType && { 'content-type': contentType }), ...(cookie && { cookie }),
      ...(token && { authorization: `Bearer ${token}` }), ...headers },
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  const setCookie = response.headers.get('set-cookie');
  return { status: response.status, body: text ? JSON.parse(text) : null, setCookie,
    cookie: setCookie?.split(';')[0], headers: response.headers };
}
