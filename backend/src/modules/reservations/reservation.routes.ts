import { Router } from 'express'
import mongoose, { Types } from 'mongoose'
import { z } from 'zod'
import { authenticate } from '../../middlewares/authenticate'
import { AuditLogModel } from '../../models/audit-log.model'
import { CampusModel } from '../../models/campus.model'
import { ReservationModel } from '../../models/reservation.model'
import { ReservationSlotModel } from '../../models/reservation-slot.model'
import { ResourceModel } from '../../models/resource.model'
import { NotificationModel } from '../../models/notification.model'
import { UserModel } from '../users/user.model'
import { HttpError } from '../../utils/http-error'
import { assertValidReservationTime, slotStartsBetween } from './reservation-time'

export const reservationRouter = Router()
reservationRouter.use(authenticate)

const bookingSchema = z.object({
  resourceId: z.string().regex(/^[a-f\d]{24}$/i),
  purpose: z.string().trim().min(5).max(500),
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime(),
})
const availabilitySchema = z.object({
  resourceId: z.string().regex(/^[a-f\d]{24}$/i),
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime(),
})
const reservationIdSchema = z.string().regex(/^[a-f\d]{24}$/i)

reservationRouter.get('/', async (request, response) => {
  const page = Math.max(1, Number(request.query.page) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(request.query.pageSize) || 25))
  const filter = {
    campusId: new Types.ObjectId(request.auth!.campusId),
    userId: new Types.ObjectId(request.auth!.userId),
  }
  const [items, total] = await Promise.all([
    ReservationModel.find(filter)
      .populate({ path: 'resourceId', select: 'name category buildingId roomNumber', match: { campusId: request.auth!.campusId } })
      .select('-campusId')
      .sort({ startAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    ReservationModel.countDocuments(filter),
  ])
  response.json({ data: items, pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } })
})

reservationRouter.get('/availability', async (request, response) => {
  const input = availabilitySchema.parse(request.query)
  const startAt = new Date(input.startAt)
  const endAt = new Date(input.endAt)
  const now = Date.now()
  assertValidReservationTime(startAt, endAt, now)

  const campusObjectId = new Types.ObjectId(request.auth!.campusId)
  const [campus, resource] = await Promise.all([
    CampusModel.findOne({ _id: campusObjectId, isActive: true }).lean(),
    ResourceModel.findOne({
      _id: input.resourceId,
      campusId: campusObjectId,
      isActive: true,
      status: 'AVAILABLE',
    }).select('_id').lean(),
  ])
  if (!campus || !resource) throw new HttpError(404, 'RESOURCE_NOT_AVAILABLE', 'Resource is not available at this campus')
  const policy = campus.reservationPolicy
  if (!policy) throw new HttpError(500, 'INVALID_CAMPUS_POLICY', 'Campus reservation settings are incomplete')
  const durationMs = endAt.getTime() - startAt.getTime()
  if (
    startAt.getTime() - now > policy.maxAdvanceDays * 86400000 ||
    durationMs > policy.maxDurationMinutes * 60000
  ) {
    throw new HttpError(422, 'RESERVATION_POLICY', 'The requested time exceeds campus reservation policy')
  }

  const slotStarts = slotStartsBetween(startAt, endAt)
  const [slotConflict, reservationConflict] = await Promise.all([
    ReservationSlotModel.exists({
      campusId: campusObjectId,
      resourceId: resource._id,
      slotStart: { $in: slotStarts },
    }),
    ReservationModel.exists({
      campusId: campusObjectId,
      resourceId: resource._id,
      status: { $in: ['PENDING', 'CONFIRMED'] },
      startAt: { $lt: endAt },
      endAt: { $gt: startAt },
    }),
  ])
  response.json({ data: { available: !slotConflict && !reservationConflict } })
})

reservationRouter.post('/', async (request, response) => {
  const input = bookingSchema.parse(request.body)
  const startAt = new Date(input.startAt)
  const endAt = new Date(input.endAt)
  const now = Date.now()
  assertValidReservationTime(startAt, endAt, now)

  const campusObjectId = new Types.ObjectId(request.auth!.campusId)
  const [campus, resource] = await Promise.all([
    CampusModel.findOne({ _id: campusObjectId, isActive: true }).lean(),
    ResourceModel.findOne({
      _id: input.resourceId,
      campusId: campusObjectId,
      isActive: true,
      status: 'AVAILABLE',
    }).select('_id').lean(),
  ])
  if (!campus || !resource) throw new HttpError(404, 'RESOURCE_NOT_AVAILABLE', 'Resource is not available at this campus')
  const policy = campus.reservationPolicy
  if (!policy) throw new HttpError(500, 'INVALID_CAMPUS_POLICY', 'Campus reservation settings are incomplete')
  const maxAdvanceMs = policy.maxAdvanceDays * 86400000
  const durationMs = endAt.getTime() - startAt.getTime()
  if (startAt.getTime() - now > maxAdvanceMs || durationMs > policy.maxDurationMinutes * 60000) {
    throw new HttpError(422, 'RESERVATION_POLICY', 'The requested time exceeds campus reservation policy')
  }

  const reservationConflict = await ReservationModel.exists({
    campusId: campusObjectId,
    resourceId: resource._id,
    status: { $in: ['PENDING', 'CONFIRMED'] },
    startAt: { $lt: endAt },
    endAt: { $gt: startAt },
  })
  if (reservationConflict) {
    throw new HttpError(409, 'RESOURCE_TIME_CONFLICT', 'This resource is already reserved for part of that time')
  }

  const reservationId = new Types.ObjectId()
  const slots = slotStartsBetween(startAt, endAt).map((slotStart) => ({
      campusId: campusObjectId,
      resourceId: resource._id,
      reservationId,
      slotStart,
    }))
  const session = await mongoose.startSession()
  try {
    await session.withTransaction(async () => {
      await ReservationModel.create([{
        _id: reservationId,
        campusId: campusObjectId,
        resourceId: resource._id,
        userId: new Types.ObjectId(request.auth!.userId),
        purpose: input.purpose,
        startAt,
        endAt,
        status: policy.requireApproval ? 'PENDING' : 'CONFIRMED',
      }], { session })
      await ReservationSlotModel.insertMany(slots, { session })
      const owner = await UserModel.findOne({
        _id: request.auth!.userId,
        campusId: campusObjectId,
      }).select('preferences').session(session).lean()
      if (owner?.preferences?.bookingUpdates !== false) {
        await NotificationModel.create([{
          campusId: campusObjectId,
          userId: new Types.ObjectId(request.auth!.userId),
          type: 'RESERVATION_CREATED',
          title: policy.requireApproval ? 'Reservation request submitted' : 'Reservation confirmed',
          message: policy.requireApproval
            ? 'Your reservation request is waiting for campus approval.'
            : 'Your campus reservation has been confirmed.',
        }], { session })
      }
      await AuditLogModel.create([{
        campusId: campusObjectId,
        actorId: request.auth!.userId,
        action: 'RESERVATION_CREATED',
        targetType: 'Reservation',
        targetId: reservationId.toString(),
        metadata: { resourceId: resource._id.toString() },
      }], { session })
    })
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      throw new HttpError(409, 'RESOURCE_TIME_CONFLICT', 'This resource is already reserved for part of that time')
    }
    throw error
  } finally {
    await session.endSession()
  }
  response.status(201).json({
    data: {
      id: reservationId,
      status: policy.requireApproval ? 'PENDING' : 'CONFIRMED',
      startAt,
      endAt,
    },
  })
})

reservationRouter.post('/:reservationId/cancel', async (request, response) => {
  const reservationId = reservationIdSchema.parse(request.params.reservationId)
  const session = await mongoose.startSession()
  let finalStatus: string | null = null
  try {
    await session.withTransaction(async () => {
      const reservation = await ReservationModel.findOne({
        _id: reservationId,
        campusId: request.auth!.campusId,
        userId: request.auth!.userId,
      }).session(session)
      if (!reservation) throw new HttpError(404, 'RESERVATION_NOT_FOUND', 'Reservation was not found')
      if (!['PENDING', 'CONFIRMED'].includes(reservation.status) || reservation.startAt <= new Date()) {
        throw new HttpError(409, 'RESERVATION_CANNOT_CANCEL', 'This reservation can no longer be cancelled')
      }
      reservation.status = 'CANCELLED'
      await reservation.save({ session })
      await ReservationSlotModel.deleteMany({ reservationId: reservation._id }).session(session)
      await AuditLogModel.create([{
        campusId: request.auth!.campusId,
        actorId: request.auth!.userId,
        action: 'RESERVATION_CANCELLED',
        targetType: 'Reservation',
        targetId: reservation.id,
        metadata: {},
      }], { session })
      finalStatus = reservation.status
    })
  } finally {
    await session.endSession()
  }
  response.json({ data: { id: reservationId, status: finalStatus } })
})
