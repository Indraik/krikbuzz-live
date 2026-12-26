import { create } from 'zustand'
import { checkHealth } from '../api/health'
import type { HealthStatus, SocketConnectionStatus } from '../types/common'

interface HealthState {
  healthStatus: HealthStatus
  lastCheckedAt: string | null
  socketStatus: SocketConnectionStatus
  checkBackendHealth: (signal?: AbortSignal) => Promise<void>
}

export const useHealthStore = create<HealthState>((set) => ({
  healthStatus: 'checking',
  lastCheckedAt: null,
  // Real WebSocket handler is pending on backend; never fabricate a connected socket.
  socketStatus: 'unavailable',

  checkBackendHealth: async (signal) => {
    set({ healthStatus: 'checking' })
    try {
      const ok = await checkHealth(signal)
      if (!signal?.aborted) {
        set({
          healthStatus: ok ? 'online' : 'offline',
          lastCheckedAt: new Date().toISOString(),
        })
      }
    } catch {
      if (!signal?.aborted) {
        set({
          healthStatus: 'offline',
          lastCheckedAt: new Date().toISOString(),
        })
      }
    }
  },
}))
