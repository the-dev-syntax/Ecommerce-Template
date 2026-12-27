import { Document, Model, model, models, Schema } from 'mongoose'

export interface IAuditLog extends Omit<Document, '_id'> {
  _id: string
  actorId: string
  actorEmail: string
  action: string
  entityType: string
  entityId: string
  before?: unknown
  after?: unknown
  metadata?: Record<string, unknown>
  createdAt: Date
  updatedAt: Date
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    actorId: { type: String, required: true, index: true },
    actorEmail: { type: String, default: '' },
    action: { type: String, required: true, index: true },
    entityType: { type: String, required: true, index: true },
    entityId: { type: String, default: '' },
    before: { type: Schema.Types.Mixed },
    after: { type: Schema.Types.Mixed },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
)

auditLogSchema.index({ createdAt: -1 })
auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 })

const AuditLog =
  (models.AuditLog as Model<IAuditLog>) ||
  model<IAuditLog>('AuditLog', auditLogSchema)

export default AuditLog
