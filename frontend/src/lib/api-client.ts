import axios, { type InternalAxiosRequestConfig } from 'axios'

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  timeout: 10_000,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
  },
})

interface RetryableRequest extends InternalAxiosRequestConfig {
  _retry?: boolean
}

// Reuse one refresh operation when several requests receive 401 at the same time.
// Refresh tokens rotate on the server, so concurrent refresh calls can invalidate
// each other's newly issued cookies.
let refreshPromise: Promise<void> | null = null

function refreshCampusSession(): Promise<void> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${apiClient.defaults.baseURL}/auth/refresh`, {}, { withCredentials: true })
      .then(() => undefined)
      .finally(() => {
        refreshPromise = null
      })
  }

  return refreshPromise
}

apiClient.interceptors.response.use(undefined, async (error: unknown) => {
  if (!axios.isAxiosError(error)) return Promise.reject(error)
  const request = error.config as RetryableRequest | undefined
  const url = request?.url ?? ''
  if (
    error.response?.status !== 401 ||
    !request ||
    request._retry ||
    ['/auth/login', '/auth/register', '/auth/refresh', '/auth/accept-invitation'].some((path) => url.endsWith(path))
  ) {
    return Promise.reject(error)
  }

  request._retry = true
  try {
    await refreshCampusSession()
    return apiClient(request)
  } catch (refreshError) {
    return Promise.reject(refreshError)
  }
})
