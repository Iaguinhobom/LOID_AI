const KEY = 'loid-admin-password';

/** fetch que pede a senha quando o servidor responde 401. */
export async function adminFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const send = (password: string) => {
    const headers = new Headers(init.headers);
    if (password) headers.set('x-loid-password', encodeURIComponent(password));
    return fetch(input, { ...init, headers });
  };
  let saved = '';
  try {
    saved = sessionStorage.getItem(KEY) || '';
  } catch {}
  const first = await send(saved);
  if (first.status !== 401) return first;
  const typed = window.prompt('Senha do LOID para alterar sites publicados:')?.trim();
  if (!typed) return first;
  const second = await send(typed);
  if (second.status !== 401) {
    try {
      sessionStorage.setItem(KEY, typed);
    } catch {}
  }
  return second;
}
