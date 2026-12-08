import axios, { type InternalAxiosRequestConfig } from 'axios'

export const platformApiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  timeout: 10_000,
  withCredentials: true,
  headers: { Accept: 'application/json' },
})

interface RetryablePlatformRequest extends InternalAxiosRequestConfig {
  _platformRetry?: boolean
}

platformApiClient.interceptors.response.use(undefined, async (error: unknown) => {
  if (!axios.isAxiosError(error)) return Promise.reject(error)
  const request = error.config as RetryablePlatformRequest | undefined
  const url = request?.url ?? ''
  if (
    error.response?.status !== 401 ||
    !request ||
    request._platformRetry ||
    ['/platform/auth/login', '/platform/auth/refresh'].some((path) => url.endsWith(path))
  ) {
    return Promise.reject(error)
  }

  request._platformRetry = true
  try {
    await axios.post(`${platformApiClient.defaults.baseURL}/platform/auth/refresh`, {}, { withCredentials: true })
    return platformApiClient(request)
  } catch (refreshError) {
    return Promise.reject(refreshError)
  }
})
