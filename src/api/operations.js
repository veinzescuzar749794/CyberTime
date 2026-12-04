import { apiRequest } from './client.js';

export const getOperationsFloor = () => apiRequest('/api/operations/floor');
export const getOperationsSessionHistory = ({ from, to, page }) => {
  const query = new URLSearchParams({ from, to, page: String(page) });
  return apiRequest(`/api/operations/sessions?${query}`);
};
export const getOperationsRates = async () => (await apiRequest('/api/operations/rates')).packages;
export const createStation = (payload) => apiRequest('/api/operations/stations', {
  method: 'POST',
  body: JSON.stringify(payload),
});
export const createRatePackage = (payload) => apiRequest('/api/operations/rates', {
  method: 'POST',
  body: JSON.stringify(payload),
});
export const updateRatePackage = (id, payload) => apiRequest(`/api/operations/rates/${id}`, {
  method: 'PUT',
  body: JSON.stringify(payload),
});
export const startStationSession = (stationId, userId, packageId) => apiRequest(`/api/operations/stations/${stationId}/sessions`, {
  method: 'POST',
  body: JSON.stringify({ userId, packageId }),
});
export const topUpStation = (stationId, amount) => apiRequest(`/api/operations/stations/${stationId}/topups`, {
  method: 'POST',
  body: JSON.stringify({ amount }),
});
export const endStationSession = (stationId) => apiRequest(`/api/operations/stations/${stationId}/end`, {
  method: 'POST',
});
