import { Schema, model } from 'mongoose';
import { ALERT_STATUSES, SEVERITIES } from '../config/constants';

const alertSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, default: '', maxlength: 1000 },
    service: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
    severity: { type: String, enum: SEVERITIES, required: true },
    source: { type: String, enum: ['simulated_check', 'manual', 'sample'], default: 'simulated_check' },
    triggerEvent: { type: String, default: '' },
    check: { type: Schema.Types.ObjectId, ref: 'ServiceCheck', default: null },
    relatedIncident: { type: Schema.Types.ObjectId, ref: 'Incident', default: null },
    status: { type: String, enum: ALERT_STATUSES, default: 'open' }
  },
  { timestamps: { createdAt: true, updatedAt: true } }
);

alertSchema.index({ createdAt: -1 });
alertSchema.index({ service: 1, createdAt: -1 });
alertSchema.index({ status: 1, severity: 1 });
alertSchema.index({ relatedIncident: 1 });

export const Alert = model('Alert', alertSchema);
