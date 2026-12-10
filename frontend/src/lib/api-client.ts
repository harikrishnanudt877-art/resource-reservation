import axios, { type InternalAxiosRequestConfig } from 'axios'

// Use the Vercel same-origin proxy in production and the Vite proxy in local development.
export const apiClient = axios.create({
  baseURL: '/api',
  timeout: 10_000,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
  },
})

interface RetryableRequest extends InternalAxiosRequestConfig {
  _retry?: boolean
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
    await axios.post('/api/auth/refresh', {}, { withCredentials: true })
    return apiClient(request)
  } catch (refreshError) {
    return Promise.reject(refreshError)
  }
})
