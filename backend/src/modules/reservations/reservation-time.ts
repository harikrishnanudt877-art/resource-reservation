import { HttpError } from '../../utils/http-error'

export const reservationSlotLengthMs = 15 * 60 * 1000

export function assertValidReservationTime(startAt: Date, endAt: Date, now: number): void {
  if (
    startAt.getTime() <= now ||
    endAt <= startAt ||
    startAt.getTime() % reservationSlotLengthMs !== 0 ||
    endAt.getTime() % reservationSlotLengthMs !== 0 ||
    (endAt.getTime() - startAt.getTime()) % reservationSlotLengthMs !== 0
  ) {
    throw new HttpError(422, 'INVALID_RESERVATION_TIME', 'Choose future start and end times on 15-minute boundaries')
  }
}

export function slotStartsBetween(startAt: Date, endAt: Date): Date[] {
  const slotStarts: Date[] = []
  for (let slot = startAt.getTime(); slot < endAt.getTime(); slot += reservationSlotLengthMs) {
    slotStarts.push(new Date(slot))
  }
  return slotStarts
}
