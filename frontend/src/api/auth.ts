import { apiClient } from './client'
import type { AuthResponse, LoginPayload, SignupPayload, User } from '../types/auth'

export async function signup(payload: SignupPayload): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/signup', {
    name: payload.name.trim(),
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
  })
  return data
}

export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/login', {
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
  })
  return data
}

export async function fetchCurrentUser(signal?: AbortSignal): Promise<User> {
  const { data } = await apiClient.get<User>('/auth/me', { signal })
  return data
}
