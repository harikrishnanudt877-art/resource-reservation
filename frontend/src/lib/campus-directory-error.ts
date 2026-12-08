import axios from 'axios'

export function campusDirectoryErrorMessage(error: unknown, isDevelopment: boolean): string {
  const genericMessage = 'Campus directory could not be loaded. Please try again or contact your campus administrator.'

  if (!isDevelopment || !axios.isAxiosError(error)) return genericMessage

  if (!error.response || error.response.status === 502 || error.response.status === 503) {
    return 'CampusSphere API is unavailable. Start the backend on port 5001, then try again.'
  }

  return genericMessage
}
