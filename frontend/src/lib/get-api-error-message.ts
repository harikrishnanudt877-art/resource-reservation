import axios from 'axios'

interface ApiValidationIssue {
  path?: Array<string | number>
  message?: string
}

interface ApiErrorResponse {
  error?: {
    code?: string
    message?: string
    details?: unknown
  }
}

function isValidationIssue(value: unknown): value is ApiValidationIssue {
  if (
    typeof value !== 'object'
    || value === null
    || !('message' in value)
    || typeof value.message !== 'string'
  ) return false

  return !('path' in value)
    || (Array.isArray(value.path) && value.path.every((part) => typeof part === 'string' || typeof part === 'number'))
}

export function getApiErrorMessage(error: unknown): string {
  const fallback = 'We could not complete your request. Please try again.'
  if (!axios.isAxiosError<ApiErrorResponse>(error)) return fallback

  const apiError = error.response?.data?.error
  if (!apiError) return fallback

  if (apiError.code === 'VALIDATION_ERROR' && Array.isArray(apiError.details)) {
    const issues = apiError.details
      .filter(isValidationIssue)
      .map((issue) => {
        const path = issue.path?.map(String).join('.') || 'request'
        return `${path}: ${issue.message}`
      })
    if (issues.length) return `Please check ${issues.join('; ')}.`
  }

  return apiError.message || fallback
}
