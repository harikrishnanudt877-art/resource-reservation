
import { randomBytes, createHash } from 'node:crypto'
import { Router, type Request } from 'express'
import mongoose, { Types, type ClientSession } from 'mongoose'
import { z } from 'zod'
import { authenticate, requireRoles } from '../../middlewares/authenticate'
import { AuditLogModel } from '../../models/audit-log.model'
import { AuthSessionModel } from '../../models/auth-session.model'
import { BuildingModel } from '../../models/building.model'
import { CampusModel } from '../../models/campus.model'
import { DepartmentModel } from '../../models/department.model'
import { FacultyInvitationModel } from '../../models/faculty-invitation.model'
import { NotificationModel } from '../../models/notification.model'
import { ReservationModel } from '../../models/reservation.model'
import { ReservationSlotModel } from '../../models/reservation-slot.model'
import { ResourceModel, RESOURCE_STATUSES } from '../../models/resource.model'
import { UserModel } from '../users/user.model'
import { HttpError } from '../../utils/http-error'
import { CacheService } from '../../services/cache.service'

export const adminRouter = Router()
adminRouter.use(authenticate, requireRoles('ADMIN'))

const objectId = z.string().regex(/^[a-f\d]{24}$/i)

const departmentBody = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(20).toUpperCase(),
})

const buildingBody = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(20).toUpperCase(),
  address: z.string().trim().max(250).optional(),
})

const resourceBody = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  buildingId: objectId,
  departmentId: objectId.optional(),
  roomNumber: z.string().trim().max(30).optional(),
  capacity: z.number().int().min(1).max(2000),
  description: z.string().trim().max(2000).optional(),
  amenities: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  imageUrl: z.url().max(2048).optional(),
  status: z.enum(RESOURCE_STATUSES).default('AVAILABLE'),
})

const invitationBody = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().trim().max(254).toLowerCase(),
  departmentIds: z.array(objectId).min(1).max(50),
  permissions: z.array(z.enum(['students:approve'])).max(10).default([]),
})

const broadcastBody = z.object({
  title: z.string().trim().min(3).max(160),
  message: z.string().trim().min(5).max(1000),
  roles: z.array(z.enum(['ADMIN', 'FACULTY', 'STUDENT'])).min(1).max(3),
  departmentId: objectId.optional(),
})

const settingsBody = z.object({
  registrationOpen: z.boolean().optional(),
  reservationPolicy: z.object({
    maxAdvanceDays: z.number().int().min(1).max(365),
    maxDurationMinutes: z.number().int().min(15).max(1440),
    requireApproval: z.boolean(),
  }).optional(),
}).refine((value) => Object.keys(value).length > 0)

const statusBody = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
  reason: z.string().trim().min(5).max(1000).optional(),
}).refine((value) => value.status !== 'SUSPENDED' || Boolean(value.reason), {
  message: 'A reason is required when suspending an account',
  path: ['reason'],
})

const campusId = (request: Request) =>
  new Types.ObjectId(request.auth!.campusId)

const audit = (
  request: Request,
  action: string,
  targetType: string,
  targetId: string,
  metadata: Record<string, unknown> = {},
  session?: ClientSession,
) => {
  const record = {
    campusId: campusId(request),
    actorId: request.auth!.userId,
    action,
    targetType,
    targetId,
    metadata,
  }

  return session
    ? AuditLogModel.create([record], { session })
    : AuditLogModel.create(record)
}

function pageValues(request: Request, defaultSize = 25) {
  return {
    page: Math.max(1, Number(request.query.page) || 1),
    pageSize: Math.min(
      100,
      Math.max(1, Number(request.query.pageSize) || defaultSize),
    ),
  }
}

// ADMIN OVERVIEW

adminRouter.get('/overview', async (request, response) => {
  const campus = campusId(request)

  const start = new Date()
  start.setHours(0, 0, 0, 0)

  const [resources, reservationsToday, users, pendingStudents, upcoming] =
    await Promise.all([
      ResourceModel.countDocuments({
        campusId: campus,
        isActive: true,
        status: 'AVAILABLE',
      }),

      ReservationModel.countDocuments({
        campusId: campus,
        startAt: { $gte: start },
        status: { $in: ['PENDING', 'CONFIRMED'] },
      }),

      UserModel.countDocuments({
        campusId: campus,
        status: 'ACTIVE',
      }),

      UserModel.countDocuments({
        campusId: campus,
        role: 'STUDENT',
        status: 'PENDING',
      }),

      ReservationModel.find({
        campusId: campus,
        endAt: { $gte: new Date() },
        status: { $in: ['PENDING', 'CONFIRMED'] },
      })
        .populate({
          path: 'resourceId',
          select: 'name buildingId',
          match: { campusId: campus },
        })
        .sort({ startAt: 1 })
        .limit(5)
        .lean(),
    ])

  const weekStart = new Date()
  weekStart.setDate(weekStart.getDate() - 6)
  weekStart.setHours(0, 0, 0, 0)

  const chart = await ReservationModel.aggregate([
    {
      $match: {
        campusId: campus,
        startAt: { $gte: weekStart },
        status: { $in: ['PENDING', 'CONFIRMED', 'COMPLETED'] },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$startAt',
          },
        },
        bookings: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ])

  response.json({
    data: {
      metrics: {
        activeResources: resources,
        reservationsToday,
        campusMembers: users,
        pendingStudents,
      },
      chart: chart.map((item) => ({
        day: item._id,
        bookings: item.bookings,
      })),
      upcoming,
    },
  })
})

// USERS

adminRouter.get('/users', async (request, response) => {
  const { page, pageSize } = pageValues(request)

  const filter: Record<string, unknown> = {
    campusId: campusId(request),
  }

  if (
    typeof request.query.role === 'string' &&
    ['ADMIN', 'FACULTY', 'STUDENT'].includes(request.query.role)
  ) {
    filter.role = request.query.role
  }

  if (
    typeof request.query.status === 'string' &&
    ['ACTIVE', 'PENDING', 'REJECTED', 'SUSPENDED'].includes(request.query.status)
  ) {
    filter.status = request.query.status
  }

  if (typeof request.query.search === 'string' && request.query.search.trim()) {
    const escaped = request.query.search
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { email: { $regex: escaped, $options: 'i' } },
      { registerNumber: { $regex: escaped, $options: 'i' } },
    ]
  }

  const [items, total] = await Promise.all([
    UserModel.find(filter)
      .select('-campusId -passwordHash')
      .populate({
        path: 'departmentId',
        select: 'name code',
        match: { campusId: campusId(request) },
      })
      .sort({ createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),

    UserModel.countDocuments(filter),
  ])

  response.json({
    data: items,
    pagination: {
      page,
      pageSize,
      total,
      pages: Math.ceil(total / pageSize),
    },
  })
})

adminRouter.patch('/users/:userId/status', async (request, response) => {
  const userId = objectId.parse(request.params.userId)
  const input = statusBody.parse(request.body)

  if (userId === request.auth!.userId) {
    throw new HttpError(400, 'SELF_STATUS_CHANGE', 'You cannot change your own account status')
  }

  const user = await UserModel.findOne({
    _id: userId,
    campusId: campusId(request),
  })

  if (!user) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'User was not found')
  }

  if (
    input.status === 'ACTIVE' &&
    user.status !== 'SUSPENDED' &&
    user.status !== 'ACTIVE'
  ) {
    throw new HttpError(409, 'APPROVAL_REQUIRED', 'Pending or rejected student applications must use the approval workflow')
  }

  if (user.role === 'ADMIN' && input.status === 'SUSPENDED') {
    const activeAdmins = await UserModel.countDocuments({
      campusId: campusId(request),
      role: 'ADMIN',
      status: 'ACTIVE',
    })

    if (user.status === 'ACTIVE' && activeAdmins <= 1) {
      throw new HttpError(409, 'LAST_ADMIN', 'The campus must retain at least one active administrator')
    }
  }

  user.status = input.status
  user.deactivatedAt = input.status === 'SUSPENDED' ? new Date() : undefined

  await user.save()

  await Promise.all([
    audit(
      request,
      input.status === 'SUSPENDED' ? 'USER_SUSPENDED' : 'USER_REACTIVATED',
      'User',
      userId,
      { reason: input.reason },
    ),

    ...(input.status === 'SUSPENDED'
      ? [
          AuthSessionModel.updateMany(
            {
              campusId: campusId(request),
              userId: user._id,
              revokedAt: { $exists: false },
            },
            { $set: { revokedAt: new Date() } },
          ),

          NotificationModel.create({
            campusId: campusId(request),
            userId: user._id,
            type: 'ACCOUNT_SUSPENDED',
            title: 'Account suspended',
            message: 'Your account has been suspended. Contact your campus administrator for assistance.',
          }),
        ]
      : []),
  ])

  response.json({
    data: {
      id: user.id,
      status: user.status,
    },
  })
})

// DEPARTMENTS

adminRouter.get('/departments', async (request, response) => {
  const items = await DepartmentModel.find({
    campusId: campusId(request),
  })
    .sort({ name: 1 })
    .lean()

  response.json({ data: items })
})

adminRouter.post('/departments', async (request, response) => {
  const input = departmentBody.parse(request.body)
  const departmentCampusId = campusId(request)

  const duplicate = await DepartmentModel.exists({
    campusId: departmentCampusId,
    $or: [{ code: input.code }, { name: input.name }],
  })

  if (duplicate) {
    throw new HttpError(409, 'DEPARTMENT_ALREADY_EXISTS', 'A department with this name or code already exists at this campus')
  }

  const department = await DepartmentModel.create({
    ...input,
    campusId: departmentCampusId,
  })

  await audit(request, 'DEPARTMENT_CREATED', 'Department', department.id, {
    code: department.code,
  })

  response.status(201).json({ data: department })
})

adminRouter.patch('/departments/:departmentId', async (request, response) => {
  const departmentId = objectId.parse(request.params.departmentId)

  const input = departmentBody
    .partial()
    .extend({ isActive: z.boolean().optional() })
    .parse(request.body)

  const duplicateFilters: ({ code: string } | { name: string })[] = []

  if (input.code) duplicateFilters.push({ code: input.code })
  if (input.name) duplicateFilters.push({ name: input.name })

  if (duplicateFilters.length) {
    const duplicate = await DepartmentModel.exists({
      campusId: campusId(request),
      _id: { $ne: departmentId },
      $or: duplicateFilters,
    })

    if (duplicate) {
      throw new HttpError(409, 'DEPARTMENT_ALREADY_EXISTS', 'A department with this name or code already exists at this campus')
    }
  }

  const department = await DepartmentModel.findOneAndUpdate(
    {
      _id: departmentId,
      campusId: campusId(request),
    },
    { $set: input },
    { new: true, runValidators: true },
  )

  if (!department) {
    throw new HttpError(404, 'DEPARTMENT_NOT_FOUND', 'Department was not found')
  }

  await audit(request, 'DEPARTMENT_UPDATED', 'Department', departmentId, {
    fields: Object.keys(input),
  })

  response.json({ data: department })
})

// BUILDINGS

adminRouter.get('/buildings', async (request, response) => {
  const items = await BuildingModel.find({
    campusId: campusId(request),
  })
    .sort({ name: 1 })
    .lean()

  response.json({ data: items })
})

adminRouter.post('/buildings', async (request, response) => {
  const input = buildingBody.parse(request.body)

  const building = await BuildingModel.create({
    ...input,
    campusId: campusId(request),
  })

  await audit(request, 'BUILDING_CREATED', 'Building', building.id, {
    code: building.code,
  })

  response.status(201).json({ data: building })
})

adminRouter.patch('/buildings/:buildingId', async (request, response) => {
  const buildingId = objectId.parse(request.params.buildingId)

  const input = buildingBody
    .partial()
    .extend({ isActive: z.boolean().optional() })
    .parse(request.body)

  const building = await BuildingModel.findOneAndUpdate(
    {
      _id: buildingId,
      campusId: campusId(request),
    },
    { $set: input },
    { new: true, runValidators: true },
  )

  if (!building) {
    throw new HttpError(404, 'BUILDING_NOT_FOUND', 'Building was not found')
  }

  await audit(request, 'BUILDING_UPDATED', 'Building', buildingId, {
    fields: Object.keys(input),
  })

  response.json({ data: building })
})

// RESOURCES

adminRouter.get('/resources', async (request, response) => {
  const { page, pageSize } = pageValues(request, 30)
  const activeCampusId = campusId(request)

  const filter: Record<string, unknown> = {
    campusId: activeCampusId,
  }

  if (typeof request.query.search === 'string' && request.query.search.trim()) {
    const escaped = request.query.search
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

    const buildingIds = await BuildingModel.distinct('_id', {
      campusId: activeCampusId,
      $or: [
        { name: { $regex: escaped, $options: 'i' } },
        { code: { $regex: escaped, $options: 'i' } },
      ],
    })

    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { category: { $regex: escaped, $options: 'i' } },
      { roomNumber: { $regex: escaped, $options: 'i' } },
      { buildingId: { $in: buildingIds } },
    ]
  }

  const [items, total] = await Promise.all([
    ResourceModel.find(filter)
      .populate({
        path: 'buildingId',
        select: 'name code',
        match: { campusId: activeCampusId },
      })
      .select('-campusId')
      .sort({ name: 1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),

    ResourceModel.countDocuments(filter),
  ])

  response.json({
    data: items,
    pagination: {
      page,
      pageSize,
      total,
      pages: Math.ceil(total / pageSize),
    },
  })
})

adminRouter.post('/resources', async (request, response) => {
  const input = resourceBody.parse(request.body)
  const activeCampusId = campusId(request)

  const [building, department] = await Promise.all([
    BuildingModel.findOne({
      _id: input.buildingId,
      campusId: activeCampusId,
      isActive: true,
    })
      .select('_id')
      .lean(),

    input.departmentId
      ? DepartmentModel.findOne({
          _id: input.departmentId,
          campusId: activeCampusId,
          isActive: true,
        })
          .select('_id')
          .lean()
      : Promise.resolve(true),
  ])

  if (!building || !department) {
    throw new HttpError(422, 'INVALID_RESOURCE_LOCATION', 'Choose an active building and department at this campus')
  }

  const resource = await ResourceModel.create({
    ...input,
    campusId: activeCampusId,
  })

  await CacheService.invalidateCampusResources(activeCampusId.toString())

  await audit(request, 'RESOURCE_CREATED', 'Resource', resource.id, {
    name: resource.name,
  })

  response.status(201).json({ data: resource })
})

adminRouter.patch('/resources/:resourceId', async (request, response) => {
  const resourceId = objectId.parse(request.params.resourceId)

  const input = resourceBody
    .partial()
    .extend({ isActive: z.boolean().optional() })
    .parse(request.body)

  const activeCampusId = campusId(request)

  if (input.buildingId) {
    const building = await BuildingModel.exists({
      _id: input.buildingId,
      campusId: activeCampusId,
    })

    if (!building) {
      throw new HttpError(422, 'INVALID_BUILDING', 'Building must belong to this campus')
    }
  }

  if (input.departmentId) {
    const department = await DepartmentModel.exists({
      _id: input.departmentId,
      campusId: activeCampusId,
    })

    if (!department) {
      throw new HttpError(422, 'INVALID_DEPARTMENT', 'Department must belong to this campus')
    }
  }

  const resource = await ResourceModel.findOneAndUpdate(
    {
      _id: resourceId,
      campusId: activeCampusId,
    },
    { $set: input },
    { new: true, runValidators: true },
  )

  if (!resource) {
    throw new HttpError(404, 'RESOURCE_NOT_FOUND', 'Resource was not found')
  }

  await CacheService.invalidateCampusResources(activeCampusId.toString())

  await audit(request, 'RESOURCE_UPDATED', 'Resource', resourceId, {
    fields: Object.keys(input),
  })

  response.json({ data: resource })
})

// FACULTY INVITATIONS

adminRouter.post('/faculty-invitations', async (request, response) => {
  const input = invitationBody.parse(request.body)
  const departmentIds = [...new Set(input.departmentIds)]

  const departments = await DepartmentModel.countDocuments({
    campusId: campusId(request),
    isActive: true,
    _id: { $in: departmentIds },
  })

  if (departments !== departmentIds.length) {
    throw new HttpError(422, 'INVALID_DEPARTMENT', 'All assigned departments must belong to this campus')
  }

  const existing = await UserModel.exists({
    campusId: campusId(request),
    email: input.email,
  })

  if (existing) {
    throw new HttpError(409, 'USER_EXISTS', 'An account with this email already exists')
  }

  const rawToken = randomBytes(32).toString('base64url')

  const invitation = await FacultyInvitationModel.create({
    campusId: campusId(request),
    email: input.email,
    name: input.name,
    departmentIds,
    permissions: input.permissions,
    tokenHash: createHash('sha256').update(rawToken).digest('hex'),
    expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
    invitedBy: request.auth!.userId,
  })

  await audit(request, 'FACULTY_INVITED', 'FacultyInvitation', invitation.id, {
    email: input.email,
    departmentIds,
  })

  response.status(201).json({
    data: {
      id: invitation.id,
      email: invitation.email,
      expiresAt: invitation.expiresAt,
      invitationToken: rawToken,
      delivery: 'manual',
    },
  })
})

// NOTIFICATIONS

adminRouter.get('/notifications', async (request, response) => {
  const { page, pageSize } = pageValues(request)

  const filter = {
    campusId: campusId(request),
    action: 'CAMPUS_NOTIFICATION_BROADCAST',
  }

  const [items, total] = await Promise.all([
    AuditLogModel.find(filter)
      .populate({
        path: 'actorId',
        select: 'name email',
        match: { campusId: campusId(request) },
      })
      .sort({ createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),

    AuditLogModel.countDocuments(filter),
  ])

  response.json({
    data: items,
    pagination: {
      page,
      pageSize,
      total,
      pages: Math.ceil(total / pageSize),
    },
  })
})

adminRouter.post('/notifications', async (request, response) => {
  const input = broadcastBody.parse(request.body)

  const filter: Record<string, unknown> = {
    campusId: campusId(request),
    status: 'ACTIVE',
    role: { $in: input.roles },
  }

  if (input.departmentId) {
    const department = await DepartmentModel.exists({
      _id: input.departmentId,
      campusId: campusId(request),
      isActive: true,
    })

    if (!department) {
      throw new HttpError(422, 'INVALID_DEPARTMENT', 'Department must belong to this campus')
    }

    filter.$or = [
      { departmentId: input.departmentId },
      { authorizedDepartmentIds: input.departmentId },
    ]
  }

  filter['preferences.campusAnnouncements'] = { $ne: false }

  const recipients = await UserModel.find(filter).select('_id').lean()

  const notifications = recipients.map((recipient) => ({
    campusId: campusId(request),
    userId: recipient._id,
    type: 'CAMPUS_ANNOUNCEMENT',
    title: input.title,
    message: input.message,
  }))

  if (notifications.length) {
    await NotificationModel.insertMany(notifications, { ordered: true })
  }

  await audit(request, 'CAMPUS_NOTIFICATION_BROADCAST', 'Notification', 'broadcast', {
    title: input.title,
    roles: input.roles,
    departmentId: input.departmentId,
    recipients: notifications.length,
  })

  response.status(201).json({
    data: { sent: notifications.length },
  })
})

// SETTINGS

adminRouter.get('/settings', async (request, response) => {
  const campus = await CampusModel.findById(campusId(request))
    .select('name slug registrationOpen reservationPolicy allowedEmailDomains')
    .lean()

  if (!campus) {
    throw new HttpError(404, 'CAMPUS_NOT_FOUND', 'Campus was not found')
  }

  response.json({ data: campus })
})

adminRouter.patch('/settings', async (request, response) => {
  const input = settingsBody.parse(request.body)

  const campus = await CampusModel.findOneAndUpdate(
    { _id: campusId(request) },
    { $set: input },
    { new: true, runValidators: true },
  ).select('name slug registrationOpen reservationPolicy allowedEmailDomains')

  if (!campus) {
    throw new HttpError(404, 'CAMPUS_NOT_FOUND', 'Campus was not found')
  }

  await audit(request, 'CAMPUS_SETTINGS_UPDATED', 'Campus', campus.id, {
    fields: Object.keys(input),
  })

  response.json({ data: campus })
})

// AUDIT LOGS

adminRouter.get('/audit-logs', async (request, response) => {
  const { page, pageSize } = pageValues(request)

  const filter = {
    campusId: campusId(request),
  }

  const [items, total] = await Promise.all([
    AuditLogModel.find(filter)
      .populate({
        path: 'actorId',
        select: 'name email',
        match: { campusId: campusId(request) },
      })
      .sort({ createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),

    AuditLogModel.countDocuments(filter),
  ])

  response.json({
    data: items,
    pagination: {
      page,
      pageSize,
      total,
      pages: Math.ceil(total / pageSize),
    },
  })
})

// RESERVATION REPORT

adminRouter.get('/reports/reservations.csv', async (request, response) => {
  const from =
    typeof request.query.from === 'string'
      ? new Date(request.query.from)
      : new Date(Date.now() - 30 * 86400000)

  const to =
    typeof request.query.to === 'string'
      ? new Date(request.query.to)
      : new Date()

  if (
    !Number.isFinite(from.getTime()) ||
    !Number.isFinite(to.getTime()) ||
    from > to
  ) {
    throw new HttpError(422, 'INVALID_DATE_RANGE', 'Provide a valid report date range')
  }

  const rows = await ReservationModel.find({
    campusId: campusId(request),
    startAt: { $gte: from, $lte: to },
  })
    .populate({
      path: 'resourceId',
      select: 'name',
      match: { campusId: campusId(request) },
    })
    .populate({
      path: 'userId',
      select: 'name email',
      match: { campusId: campusId(request) },
    })
    .sort({ startAt: 1 })
    .limit(10000)
    .lean()

  const escapeCsv = (value: unknown) =>
    `"${String(value ?? '').replace(/"/g, '""')}"`

  const csv = [
    ['resource', 'user', 'email', 'purpose', 'startAt', 'endAt', 'status']
      .map(escapeCsv)
      .join(','),

    ...rows.map((row) => {
      const resource = row.resourceId as unknown as { name?: string } | null
      const user = row.userId as unknown as {
        name?: string
        email?: string
      } | null

      return [
        resource?.name,
        user?.name,
        user?.email,
        row.purpose,
        row.startAt.toISOString(),
        row.endAt.toISOString(),
        row.status,
      ]
        .map(escapeCsv)
        .join(',')
    }),
  ].join('\r\n')

  await audit(request, 'RESERVATION_REPORT_EXPORTED', 'Reservation', 'csv', {
    from: from.toISOString(),
    to: to.toISOString(),
  })

  response.type('text/csv').attachment('campussphere-reservations.csv').send(csv)
})

// RESERVATIONS

adminRouter.get('/reservations', async (request, response) => {
  const { page, pageSize } = pageValues(request)

  const filter = {
    campusId: campusId(request),
  }

  const [items, total] = await Promise.all([
    ReservationModel.find(filter)
      .populate({
        path: 'resourceId',
        select: 'name buildingId',
        match: { campusId: campusId(request) },
      })
      .populate({
        path: 'userId',
        select: 'name email',
        match: { campusId: campusId(request) },
      })
      .sort({ startAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),

    ReservationModel.countDocuments(filter),
  ])

  response.json({
    data: items,
    pagination: {
      page,
      pageSize,
      total,
      pages: Math.ceil(total / pageSize),
    },
  })
})

adminRouter.patch('/reservations/:reservationId', async (request, response) => {
  const reservationId = objectId.parse(request.params.reservationId)

  const input = z.object({
    status: z.enum(['CONFIRMED', 'REJECTED', 'CANCELLED']),
  }).parse(request.body)

  const session = await mongoose.startSession()

  try {
    await session.withTransaction(async () => {
      const reservation = await ReservationModel.findOne({
        _id: reservationId,
        campusId: campusId(request),
      }).session(session)

      if (!reservation) {
        throw new HttpError(404, 'RESERVATION_NOT_FOUND', 'Reservation was not found')
      }

      if (!['PENDING', 'CONFIRMED'].includes(reservation.status)) {
        throw new HttpError(409, 'RESERVATION_FINAL', 'This reservation can no longer be changed')
      }

      reservation.status = input.status
      reservation.reviewedBy = new Types.ObjectId(request.auth!.userId)
      reservation.reviewedAt = new Date()

      await reservation.save({ session })

      if (input.status === 'REJECTED' || input.status === 'CANCELLED') {
        await ReservationSlotModel.deleteMany({
          reservationId: reservation._id,
        }).session(session)
      }

      await Promise.all([
        audit(
          request,
          `RESERVATION_${input.status}`,
          'Reservation',
          reservationId,
          {},
          session,
        ),

        NotificationModel.create(
          [{
            campusId: campusId(request),
            userId: reservation.userId,
            type: `RESERVATION_${input.status}`,
            title: `Reservation ${input.status.toLowerCase()}`,
            message: `Your reservation has been ${input.status.toLowerCase()} by a campus administrator.`,
          }],
          { session },
        ),
      ])
    })
  } finally {
    await session.endSession()
  }

  response.json({
    data: {
      id: reservationId,
      status: input.status,
    },
  })
})
