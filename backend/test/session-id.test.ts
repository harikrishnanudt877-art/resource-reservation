import assert from 'node:assert/strict'
import test from 'node:test'
import { Types } from 'mongoose'
import { AuthSessionModel } from '../src/models/auth-session.model'
import { createSessionId } from '../src/modules/auth/session-id'

test('session identifiers match the AuthSession ObjectId schema', async () => {
  const sessionId = createSessionId()
  const session = new AuthSessionModel({
    _id: sessionId,
    campusId: new Types.ObjectId(),
    userId: new Types.ObjectId(),
    refreshTokenHash: 'test-hash',
    expiresAt: new Date(Date.now() + 60_000),
  })

  assert.match(sessionId, /^[a-f\d]{24}$/i)
  assert.equal(session._id.toString(), sessionId)
  await session.validate()
})
