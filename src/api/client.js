export async function apiRequest(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...options.headers },
      ...options,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('CyberTime is temporarily unavailable. Please try again shortly.');
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && ![
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/forgot-password',
    '/api/auth/reset-password',
    '/api/auth/me',
  ].includes(path)) {
    window.dispatchEvent(new Event('cybertime:session-expired'));
  }
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}
