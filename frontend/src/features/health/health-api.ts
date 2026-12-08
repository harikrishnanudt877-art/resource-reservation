import { apiClient } from '../../lib/api-client'

export interface HealthResponse {
  status: 'ok'
  service: 'CampusSphere API'
  timestamp: string
  database: 'connected' | 'disconnected'
}

export const healthApi = {
  getHealth: async () => {
    const { data } = await apiClient.get<HealthResponse>('/health')
    return data
  },
}
