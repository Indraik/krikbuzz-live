export type UserRole = 'FAN' | 'ADMIN'

export interface User {
  id: number
  email: string
  name: string
  role: UserRole
}

export interface AuthResponse {
  token: string
  user: User
}

export interface LoginPayload {
  email: string
  password: string
}

export interface SignupPayload {
  name: string
  email: string
  password: string
}

export type AuthStatus = 'idle' | 'restoring' | 'authenticated' | 'unauthenticated'
