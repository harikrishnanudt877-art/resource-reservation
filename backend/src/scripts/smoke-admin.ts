import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'

const terminal = createInterface({ input: stdin, output: stdout })
const baseUrl = (process.env.API_BASE_URL ?? 'http://127.0.0.1:5001').replace(/\/$/, '')

async function ask(label: string, fallback?: string): Promise<string> {
  const suffix = fallback ? ` [${fallback}]` : ''
  const answer = (await terminal.question(`${label}${suffix}: `)).trim()
  return answer || fallback || ''
}

async function main(): Promise<void> {
  console.log('\nCampusSphere live Admin API smoke test')
  console.log(`API: ${baseUrl}`)
  console.log('Password input is used only for this process; do not paste it into chat or commit it.\n')

  const campusSlug = await ask('Campus slug', 'sri-eshwar-college')
  const email = (await ask('Campus Admin email', 'a001@gmail.com')).toLowerCase()
  const password = await ask('Campus Admin password')
  if (!password) throw new Error('Password is required.')

  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ campusSlug, email, password }),
  })
  const loginBody = await login.json().catch(() => ({})) as {
    data?: { user?: { id?: string; email?: string; role?: string; campus?: { slug?: string } } }
    error?: { code?: string; message?: string }
  }

  if (!login.ok) {
    throw new Error(`Admin login failed (${login.status}): ${loginBody.error?.code ?? 'UNKNOWN'} - ${loginBody.error?.message ?? 'No error details'}`)
  }

  const user = loginBody.data?.user
  if (!user?.id || user.role !== 'admin' || user.campus?.slug !== campusSlug) {
    throw new Error(`Login returned an unexpected account or role: role=${user?.role ?? 'missing'}, campus=${user?.campus?.slug ?? 'missing'}`)
  }

  const setCookies = login.headers.getSetCookie()
  const cookieHeader = setCookies.map((value) => value.split(';', 1)[0]).filter(Boolean).join('; ')
  if (!cookieHeader.includes('cs_access=')) {
    throw new Error('Login succeeded but the cs_access authentication cookie was not returned.')
  }

  console.log(`PASS  Admin login: ${user.email} (${user.role}) @ ${user.campus.slug}`)
  console.log(`PASS  Access cookie issued; ${setCookies.length} Set-Cookie header(s) received.`)

  const checks = [
    ['Current user profile', '/api/auth/me'],
    ['Admin dashboard overview', '/api/admin/overview'],
    ['Admin dashboard metrics', '/api/dashboard/overview'],
    ['Manage users', '/api/admin/users'],
    ['Manage departments', '/api/admin/departments'],
    ['Manage buildings', '/api/admin/buildings'],
    ['Manage resources', '/api/admin/resources'],
    ['Admin notifications', '/api/admin/notifications'],
    ['Campus settings', '/api/admin/settings'],
    ['Resource directory', '/api/resources'],
    ['Reservation list', '/api/reservations'],
    ['Notification inbox', '/api/notifications'],
  ] as const

  let failures = 0
  for (const [label, path] of checks) {
    try {
      const response = await fetch(`${baseUrl}${path}`, {
        headers: { cookie: cookieHeader, accept: 'application/json' },
      })
      if (response.ok) {
        console.log(`PASS  ${label}: HTTP ${response.status}`)
      } else {
        failures += 1
        const body = await response.json().catch(() => ({})) as { error?: { code?: string; message?: string } }
        console.log(`FAIL  ${label}: HTTP ${response.status} ${body.error?.code ?? ''} ${body.error?.message ?? ''}`)
      }
    } catch (error) {
      failures += 1
      console.log(`FAIL  ${label}: ${error instanceof Error ? error.message : 'Request failed'}`)
    }
  }

  const logout = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { cookie: cookieHeader },
  })
  if (logout.status === 204) console.log('PASS  Admin logout: HTTP 204')
  else {
    failures += 1
    console.log(`FAIL  Admin logout: HTTP ${logout.status}`)
  }

  console.log(`\nResult: ${checks.length + 2 - failures}/${checks.length + 2} checks passed.`)
  if (failures) process.exitCode = 1
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Admin smoke test failed.')
    process.exitCode = 1
  })
  .finally(() => terminal.close())
