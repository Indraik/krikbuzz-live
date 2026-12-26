import { apiClient } from './client'

export interface HealthResponse {
  status: string
}

export async function checkHealth(signal?: AbortSignal): Promise<boolean> {
  const { data, status } = await apiClient.get<HealthResponse>('/health', {
    signal,
    timeout: 5000,
  })
  return status === 200 && data?.status === 'ok'
}
