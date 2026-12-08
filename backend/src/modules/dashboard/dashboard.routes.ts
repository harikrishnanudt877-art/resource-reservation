import { Router } from 'express'
import { Types } from 'mongoose'
import { z } from 'zod'
import { authenticate } from '../../middlewares/authenticate'
import { CampusModel } from '../../models/campus.model'
import { ReservationModel } from '../../models/reservation.model'
import { ResourceModel } from '../../models/resource.model'
import { UserModel } from '../users/user.model'
import { HttpError } from '../../utils/http-error'

export const dashboardRouter = Router()
dashboardRouter.use(authenticate)

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())
const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1)

dashboardRouter.get('/overview', async (request, response) => {
  const range = z.enum(['week', 'month']).catch('week').parse(request.query.range)
  const actor = request.auth!
  const campusId = new Types.ObjectId(actor.campusId)
  const now = new Date()
  const from = startOfDay(now)
  from.setDate(from.getDate() - (range === 'week' ? 6 : 29))
  const chartFrom = from
  const monthStart = startOfMonth(now)

  if (actor.role === 'ADMIN') {
    const [activeResources, reservationsToday, campusMembers, pendingStudents, chart, upcoming, activity] = await Promise.all([
      ResourceModel.countDocuments({ campusId, isActive: true, status: 'AVAILABLE' }),
      ReservationModel.countDocuments({ campusId, startAt: { $gte: startOfDay(now) }, status: { $in: ['PENDING', 'CONFIRMED'] } }),
      UserModel.countDocuments({ campusId, status: 'ACTIVE' }),
      UserModel.countDocuments({ campusId, role: 'STUDENT', status: 'PENDING' }),
      ReservationModel.aggregate([
        { $match: { campusId, startAt: { $gte: chartFrom }, status: { $in: ['PENDING', 'CONFIRMED', 'COMPLETED'] } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$startAt' } }, bookings: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      ReservationModel.find({
        campusId, endAt: { $gte: now }, status: { $in: ['PENDING', 'CONFIRMED'] },
      }).populate({ path: 'resourceId', select: 'name buildingId roomNumber', match: { campusId } })
        .sort({ startAt: 1 }).limit(5).lean(),
      ReservationModel.find({ campusId }).populate({ path: 'resourceId', select: 'name', match: { campusId } })
        .sort({ createdAt: -1 }).limit(5).lean(),
    ])
    response.json({
      data: {
        role: actor.role,
        metrics: { activeResources, reservationsToday, campusMembers, pendingStudents },
        chart: chart.map((item) => ({ day: item._id, bookings: item.bookings })),
        upcoming,
        activity: activity.map((item) => ({
          id: item._id,
          action: `reserved ${(item.resourceId as unknown as { name?: string } | null)?.name ?? 'a campus resource'}`,
          when: item.createdAt,
        })),
      },
    })
    return
  }

  const memberFilter = { campusId, userId: new Types.ObjectId(actor.userId) }
  const [bookings, availableSpaces, chart, upcoming, activity, pendingApplications] = await Promise.all([
    ReservationModel.find({ ...memberFilter, startAt: { $gte: monthStart }, status: { $in: ['PENDING', 'CONFIRMED', 'COMPLETED'] } }).select('startAt endAt').lean(),
    ResourceModel.countDocuments({ campusId, isActive: true, status: 'AVAILABLE' }),
    ReservationModel.aggregate([
      { $match: { ...memberFilter, startAt: { $gte: chartFrom }, status: { $in: ['PENDING', 'CONFIRMED', 'COMPLETED'] } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$startAt' } }, bookings: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    ReservationModel.find({
      ...memberFilter, endAt: { $gte: now }, status: { $in: ['PENDING', 'CONFIRMED'] },
    }).populate({ path: 'resourceId', select: 'name buildingId roomNumber', match: { campusId } })
      .sort({ startAt: 1 }).limit(5).lean(),
    ReservationModel.find(memberFilter).populate({ path: 'resourceId', select: 'name', match: { campusId } })
      .sort({ createdAt: -1 }).limit(5).lean(),
    actor.role === 'FACULTY'
      ? UserModel.countDocuments({
          campusId,
          role: 'STUDENT',
          status: 'PENDING',
          departmentId: { $in: actor.departmentIds.map((id) => new Types.ObjectId(id)) },
        })
      : Promise.resolve(0),
  ])
  const hoursThisMonth = bookings.reduce((total, item) => total + (item.endAt.getTime() - item.startAt.getTime()) / 3600000, 0)
  const campus = await CampusModel.findById(campusId).select('name').lean()
  if (!campus) throw new HttpError(401, 'UNAUTHENTICATED', 'Campus is no longer available')
  response.json({
    data: {
      role: actor.role,
      campusName: campus.name,
      metrics: { bookingsThisMonth: bookings.length, hoursThisMonth: Math.round(hoursThisMonth * 10) / 10, availableSpaces, pendingApplications },
      chart: chart.map((item) => ({ day: item._id, bookings: item.bookings })),
      upcoming,
      activity: activity.map((item) => ({
        id: item._id,
        action: `reserved ${(item.resourceId as unknown as { name?: string } | null)?.name ?? 'a campus resource'}`,
        when: item.createdAt,
      })),
    },
  })
})
