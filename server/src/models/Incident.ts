import { Schema, model, InferSchemaType, HydratedDocument } from 'mongoose';
import { ACTIVE_STATUSES, INCIDENT_ORIGINS, INCIDENT_STATUSES, SEVERITIES } from '../config/constants';

export const TIMELINE_TYPES = [
  'created',
  'note',
  'status_change',
  'severity_change',
  'assignment',
  'check_result',
  'resolution',
  'update'
] as const;

// Timeline events are embedded: they are always read together with their incident and are append-only.
const timelineSchema = new Schema(
  {
    type: { type: String, enum: TIMELINE_TYPES, required: true },
    message: { type: String, required: true, maxlength: 2000 },
    actor: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, required: true },
    at: { type: Date, default: Date.now },
    metadata: { type: Schema.Types.Mixed, default: undefined }
  },
  { _id: true }
);

const incidentSchema = new Schema(
  {
    incidentNumber: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 4000, default: '' },
    service: { type: Schema.Types.ObjectId, ref: 'Service', required: true, index: true },
    severity: { type: String, enum: SEVERITIES, required: true },
    status: { type: String, enum: INCIDENT_STATUSES, default: 'OPEN', required: true },
    isActive: { type: Boolean, default: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    resolutionSummary: { type: String, trim: true, maxlength: 4000, default: '' },
    resolvedAt: { type: Date, default: null },
    origin: { type: String, enum: INCIDENT_ORIGINS, default: 'manual' },
    timeline: { type: [timelineSchema], default: [] }
  },
  { timestamps: true }
);

// Keep isActive in sync with status whenever a document is saved.
incidentSchema.pre('validate', function (next) {
  this.isActive = (ACTIVE_STATUSES as string[]).includes(this.status);
  next();
});

incidentSchema.index({ status: 1, createdAt: -1 });
incidentSchema.index({ severity: 1, createdAt: -1 });
incidentSchema.index({ assignedTo: 1, status: 1 });
incidentSchema.index({ createdAt: -1 });
// Database-level guarantee: at most ONE active incident per service, even under concurrent requests.
incidentSchema.index({ service: 1 }, { unique: true, partialFilterExpression: { isActive: true }, name: 'one_active_incident_per_service' });

export type IncidentAttrs = InferSchemaType<typeof incidentSchema>;
export type IncidentDoc = HydratedDocument<IncidentAttrs>;
export const Incident = model('Incident', incidentSchema);
