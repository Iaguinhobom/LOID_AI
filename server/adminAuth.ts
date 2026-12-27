/** Protege alterações em sites publicados com o secret APP_ACCESS_PASSWORD. */
export async function checkAdmin(
  request: Request,
  password: string | undefined
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const expected = (password || '').trim();
  if (!expected) {
    return { ok: false, status: 503, error: 'Configure o secret APP_ACCESS_PASSWORD no Worker.' };
  }
  const given = request.headers.get('x-loid-password') || '';
  const digest = async (v: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  const [a, b] = await Promise.all([digest(encodeURIComponent(expected)), digest(given)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0 ? { ok: true } : { ok: false, status: 401, error: 'Senha incorreta ou ausente.' };
}
