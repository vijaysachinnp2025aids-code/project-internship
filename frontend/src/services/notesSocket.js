import { getAccessToken, getApiOrigin } from './api'

export async function createNotesSocket(token) {
  const { io } = await import('socket.io-client')
  return io(getApiOrigin(), {
    auth: callback => {
      getAccessToken(true)
        .then(accessToken => callback({ token: accessToken }))
        .catch(() => callback({ token }))
    },
    autoConnect: false,
    withCredentials: true,
  })
}

export function emitWithAck(socket, event, payload, timeout = 5000) {
  return new Promise((resolve, reject) => {
    socket.timeout(timeout).emit(event, payload, (error, response) => {
      if (error) {
        reject(new Error('The server did not acknowledge the update'))
      } else if (!response?.success) {
        const failure = new Error(response?.message || 'Socket request failed')
        failure.code = response?.code
        failure.data = response?.data
        reject(failure)
      } else {
        resolve(response)
      }
    })
  })
}
