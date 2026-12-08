import { Router } from 'express'
import { z } from 'zod'
import { CampusModel } from '../../models/campus.model'
import { DepartmentModel } from '../../models/department.model'
import { validate } from '../../middlewares/validate'

export const campusRouter = Router()
const campusParams = z.object({ campusId: z.string().regex(/^[a-f\d]{24}$/i) })

campusRouter.get('/', async (_request, response) => {
  const campuses = await CampusModel.find({ isActive: true })
    .select('_id name slug registrationOpen')
    .sort({ name: 1 })
    .lean()
  response.json({
    data: campuses.map((campus) => ({
      id: campus._id.toString(),
      name: campus.name,
      slug: campus.slug,
      registrationOpen: campus.registrationOpen,
    })),
  })
})

campusRouter.get('/:campusId/departments', validate({ params: campusParams }), async (request, response) => {
  const { campusId } = campusParams.parse(request.params)
  const campus = await CampusModel.findOne({ _id: campusId, isActive: true, registrationOpen: true }).select('_id').lean()
  if (!campus) {
    response.json({ data: [] })
    return
  }
  const departments = await DepartmentModel.find({ campusId: campus._id, isActive: true })
    .select('name code')
    .sort({ name: 1 })
    .lean()
  response.json({ data: departments })
})
