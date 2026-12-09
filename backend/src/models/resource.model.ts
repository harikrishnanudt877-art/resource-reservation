
import { model, Schema, Types } from 'mongoose'

export const RESOURCE_STATUSES = [
  'AVAILABLE',
  'MAINTENANCE',
  'INACTIVE',
] as const

const resourceSchema = new Schema(
  {
    campusId: {
      type: Types.ObjectId,
      ref: 'Campus',
      required: true,
      index: true,
    },

    buildingId: {
      type: Types.ObjectId,
      ref: 'Building',
      required: true,
    },

    departmentId: {
      type: Types.ObjectId,
      ref: 'Department',
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },

    roomNumber: {
      type: String,
      trim: true,
      maxlength: 30,
    },

    capacity: {
      type: Number,
      required: true,
      min: 1,
      max: 2000,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 2000,
    },

    amenities: {
      type: [String],
      default: [],
    },

    imageUrl: {
      type: String,
      trim: true,
    },

    status: {
      type: String,
      enum: RESOURCE_STATUSES,
      default: 'AVAILABLE',
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    strict: 'throw',
  },
)

// Unique room numbers only when a non-empty room number exists.
resourceSchema.index(
  {
    campusId: 1,
    buildingId: 1,
    roomNumber: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      roomNumber: {
        $type: 'string',
        $gt: '',
      },
    },
  },
)

// Resource filtering index.
resourceSchema.index({
  campusId: 1,
  status: 1,
  category: 1,
  isActive: 1,
})

export const ResourceModel = model('Resource', resourceSchema)
