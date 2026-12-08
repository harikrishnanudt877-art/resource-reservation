import assert from 'node:assert/strict'
import test from 'node:test'
import { assertValidReservationTime, slotStartsBetween } from '../src/modules/reservations/reservation-time'

test('reservation time slots include the start and exclude the end', () => {
  const startAt = new Date('2026-03-01T10:15:00.000Z')
  const endAt = new Date('2026-03-01T11:15:00.000Z')
  const now = Date.parse('2026-03-01T10:00:00.000Z')

  assert.doesNotThrow(() => assertValidReservationTime(startAt, endAt, now))
  assert.deepEqual(
    slotStartsBetween(startAt, endAt).map((slot) => slot.toISOString()),
    [
      '2026-03-01T10:15:00.000Z',
      '2026-03-01T10:30:00.000Z',
      '2026-03-01T10:45:00.000Z',
      '2026-03-01T11:00:00.000Z',
    ],
  )
})

test('reservation time validation rejects past and off-grid times', () => {
  const now = Date.parse('2026-03-01T10:00:00.000Z')
  assert.throws(
    () => assertValidReservationTime(new Date(now - 15 * 60_000), new Date(now), now),
    /Choose future start and end times/,
  )
  assert.throws(
    () => assertValidReservationTime(
      new Date('2026-03-01T10:05:00.000Z'),
      new Date('2026-03-01T11:05:00.000Z'),
      now,
    ),
    /Choose future start and end times/,
  )
})
