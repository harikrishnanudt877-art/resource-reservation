
import { Router } from 'express'
import { Types } from 'mongoose'
import { z } from 'zod'
import { authenticate } from '../../middlewares/authenticate'
import { cacheResponse } from '../../middlewares/cache-response'
import { ResourceModel } from '../../models/resource.model'
import { HttpError } from '../../utils/http-error'

export const resourceRouter = Router()

resourceRouter.use(authenticate)

// GET /api/resources/categories
resourceRouter.get(
  '/categories',
  cacheResponse({
    keyPrefix: 'resources',
    ttl: 60,
    buildKey: () => 'categories',
  }),
  async (request, response) => {
    const categories = await ResourceModel.distinct('category', {
      campusId: request.auth!.campusId,
      isActive: true,
      status: { $ne: 'INACTIVE' },
    })

    response.json({ data: categories.sort() })
  },
)

// GET /api/resources
resourceRouter.get(
  '/',
  cacheResponse({
    keyPrefix: 'resources',
    ttl: 30,
    buildKey: (request) => {
      const query = Object.fromEntries(
        Object.entries(request.query).sort(([a], [b]) =>
          a.localeCompare(b),
        ),
      )

      return `list:${JSON.stringify(query)}`
    },
  }),
  async (request, response) => {
    const page = Math.max(1, Number(request.query.page) || 1)
    const pageSize = Math.min(
      100,
      Math.max(1, Number(request.query.pageSize) || 24),
    )

    const filter: Record<string, unknown> = {
      campusId: new Types.ObjectId(request.auth!.campusId),
      isActive: true,
      status: { $ne: 'INACTIVE' },
    }

    if (
      typeof request.query.category === 'string' &&
      request.query.category.trim()
    ) {
      filter.category = request.query.category.trim()
    }

    if (
      request.query.status === 'AVAILABLE' ||
      request.query.status === 'MAINTENANCE'
    ) {
      filter.status = request.query.status
    }

    if (
      typeof request.query.search === 'string' &&
      request.query.search.trim()
    ) {
      const escaped = request.query.search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { category: { $regex: escaped, $options: 'i' } },
      ]
    }

    const [items, total] = await Promise.all([
      ResourceModel.find(filter)
        .populate({
          path: 'buildingId',
          select: 'name code address',
          match: { campusId: request.auth!.campusId },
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
  },
)

// GET /api/resources/:resourceId
resourceRouter.get(
  '/:resourceId',
  cacheResponse({
    keyPrefix: 'resources',
    ttl: 30,
    buildKey: (request) => `detail:${request.params.resourceId}`,
  }),
  async (request, response) => {
    const resourceId = z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .parse(request.params.resourceId)

    const resource = await ResourceModel.findOne({
      _id: resourceId,
      campusId: request.auth!.campusId,
      isActive: true,
    })
      .populate({
        path: 'buildingId',
        select: 'name code address',
        match: { campusId: request.auth!.campusId },
      })
      .select('-campusId')
      .lean()

    if (!resource) {
      throw new HttpError(
        404,
        'RESOURCE_NOT_FOUND',
        'Resource was not found',
      )
    }

    response.json({ data: resource })
  },
)
