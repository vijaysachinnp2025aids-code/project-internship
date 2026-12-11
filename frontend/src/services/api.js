const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1'

let accessToken = null

async function readResponse(response) {
  const result = await response.json()
  if (!response.ok || !result.success) throw new Error(result.message || 'Request failed')
  return result.data
}

export async function authenticate(mode, input) {
  const response = await fetch(`${API_URL}/auth/${mode}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(input),
  })
  const data = await readResponse(response)
  accessToken = data.accessToken
  return data.user
}

export async function getAccessToken(forceRefresh = false) {
  if (accessToken && !forceRefresh) return accessToken
  const response = await fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
  })
  const data = await readResponse(response)
  accessToken = data.accessToken
  return accessToken
}

export async function apiRequest(path, { method = 'GET', body } = {}) {
  const send = async (token) => fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    credentials: 'include',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })

  let token = await getAccessToken()
  let response = await send(token)
  if (response.status === 401) {
    accessToken = null
    token = await getAccessToken()
    response = await send(token)
  }
  return readResponse(response)
}

export function getApiOrigin() {
  return new URL(API_URL).origin
}
