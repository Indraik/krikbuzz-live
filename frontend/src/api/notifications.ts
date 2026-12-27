import { apiClient, type AppAxiosRequestConfig } from './client'
import type {
  PushSubscribePayload,
  PushUnsubscribePayload,
  VapidPublicKeyResponse,
} from '../types/notifications'

export async function fetchVapidPublicKey(signal?: AbortSignal): Promise<VapidPublicKeyResponse> {
  const config: AppAxiosRequestConfig = { signal, skipAuthExpiry: true }
  const { data } = await apiClient.get<VapidPublicKeyResponse>(
    '/notifications/vapid-public-key',
    config,
  )
  return data
}

export async function subscribeWicketAlerts(
  matchId: string,
  payload: PushSubscribePayload,
): Promise<void> {
  const config: AppAxiosRequestConfig = { skipAuthExpiry: true }
  await apiClient.post(
    `/matches/${encodeURIComponent(matchId)}/notifications/subscribe`,
    payload,
    config,
  )
}

export async function unsubscribeWicketAlerts(
  matchId: string,
  payload: PushUnsubscribePayload,
): Promise<void> {
  const config: AppAxiosRequestConfig = { skipAuthExpiry: true }
  await apiClient.post(
    `/matches/${encodeURIComponent(matchId)}/notifications/unsubscribe`,
    payload,
    config,
  )
}
