import { describe, expect, it } from 'vitest'
import { emitWithAck } from './notesSocket'

describe('emitWithAck', () => {
  it('resolves acknowledged socket requests', async () => {
    const socket = {
      timeout: () => ({
        emit: (_event, _payload, acknowledge) => acknowledge(null, { success: true, data: 'saved' }),
      }),
    }

    await expect(emitWithAck(socket, 'note:update', {})).resolves.toMatchObject({ data: 'saved' })
  })

  it('rejects failed acknowledgements with the server error code', async () => {
    const socket = {
      timeout: () => ({
        emit: (_event, _payload, acknowledge) => acknowledge(null, {
          success: false,
          code: 'VERSION_CONFLICT',
          message: 'Draft conflict',
        }),
      }),
    }

    await expect(emitWithAck(socket, 'note:update', {})).rejects.toMatchObject({
      code: 'VERSION_CONFLICT',
      message: 'Draft conflict',
    })
  })

  it('rejects when the acknowledgement times out', async () => {
    const socket = {
      timeout: () => ({
        emit: (_event, _payload, acknowledge) => acknowledge(new Error('timeout')),
      }),
    }

    await expect(emitWithAck(socket, 'note:update', {})).rejects.toThrow('did not acknowledge')
  })
})
