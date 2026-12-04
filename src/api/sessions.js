import { apiRequest } from './client.js';

export const getMySession = async () => (await apiRequest('/api/sessions/me')).session;
export const getSessionPackages = async () => (await apiRequest('/api/sessions/packages')).packages;
export const extendMySession = (packageId) => apiRequest('/api/sessions/me/extensions', {
  method: 'POST',
  body: JSON.stringify({ packageId }),
});
