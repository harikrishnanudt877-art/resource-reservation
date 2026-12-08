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

// Platform sessions have independent cookies and refresh-token rotation.
let platformRefreshPromise: Promise<void> | null = null

function refreshPlatformSession(): Promise<void> {
  if (!platformRefreshPromise) {
    platformRefreshPromise = axios
      .post(`${platformApiClient.defaults.baseURL}/platform/auth/refresh`, {}, { withCredentials: true })
      .then(() => undefined)
      .finally(() => {
        platformRefreshPromise = null
      })
  }

  return platformRefreshPromise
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
    await refreshPlatformSession()
    return platformApiClient(request)
  } catch (refreshError) {
    return Promise.reject(refreshError)
  }
})
