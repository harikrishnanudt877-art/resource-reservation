import { describe, expect, it } from 'vitest'
import { campusDirectoryErrorMessage } from './campus-directory-error'

describe('campusDirectoryErrorMessage', () => {
  it('explains how to restore the local API after a proxy/network failure', () => {
    const error = Object.assign(new Error('Bad Gateway'), {
      isAxiosError: true,
      response: { status: 502 },
    })

    expect(campusDirectoryErrorMessage(error, true)).toContain('port 5001')
  })

  it('keeps API and production errors generic', () => {
    const serverError = Object.assign(new Error('Server error'), {
      isAxiosError: true,
      response: { status: 500 },
    })
    const networkError = Object.assign(new Error('Network error'), { isAxiosError: true })

    expect(campusDirectoryErrorMessage(serverError, true)).not.toContain('port 5001')
    expect(campusDirectoryErrorMessage(networkError, false)).not.toContain('port 5001')
  })
})
