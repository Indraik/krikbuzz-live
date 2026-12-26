const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const utf8Encoder = new TextEncoder()

export interface LoginFieldErrors {
  email?: string
  password?: string
}

export interface SignupFieldErrors {
  name?: string
  email?: string
  password?: string
  confirmPassword?: string
}

export function validateEmail(raw: string): string | undefined {
  const email = raw.trim()
  if (!email) return 'Email address is required.'
  if (email.length > 254) return 'Email address must be 254 characters or fewer.'
  if (!EMAIL_REGEX.test(email)) return 'Enter a valid email address.'
  return undefined
}

export function validateLoginForm(email: string, password: string): LoginFieldErrors {
  const errors: LoginFieldErrors = {}
  const emailErr = validateEmail(email)
  if (emailErr) errors.email = emailErr
  if (!password || password.trim().length === 0) {
    errors.password = 'Password is required.'
  }
  return errors
}

export function validateSignupForm(
  name: string,
  email: string,
  password: string,
  confirmPassword: string,
): SignupFieldErrors {
  const errors: SignupFieldErrors = {}
  const trimmedName = name.trim()

  if (!trimmedName) {
    errors.name = 'Full name is required.'
  } else if (trimmedName.length > 100) {
    errors.name = 'Name must be 100 characters or fewer.'
  }

  const emailErr = validateEmail(email)
  if (emailErr) errors.email = emailErr

  if (!password || password.trim().length === 0) {
    errors.password = 'Password is required.'
  } else if (password.length < 8) {
    errors.password = 'Password must be at least 8 characters.'
  } else if (utf8Encoder.encode(password).length > 72) {
    errors.password = 'Password must be 72 UTF-8 bytes or fewer.'
  }

  if (confirmPassword !== password) {
    errors.confirmPassword = 'Passwords do not match.'
  }

  return errors
}
