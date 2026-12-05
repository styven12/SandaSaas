import API from './api';

export const dashboardService = {
  // Récupère les métriques clés et l'historique
  getStats: async () => {
    const response = await API.get('/dashboard/stats');
    return response.data;
  },
  getSalesByZone: async (period) => {
    const response = await API.get('/dashboard/sales/by-zone', { params: { period } });
    return response.data;
  },
  getTopPlans: async (zoneId) => {
    const response = await API.get('/dashboard/sales/top-plans', { params: { zoneId } });
    return response.data;
  }
};