import { Schema, model } from 'mongoose';
import { ENVIRONMENTS, HEALTH_STATUSES, MONITORING_MODES } from '../config/constants';

const serviceSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    environment: { type: String, enum: ENVIRONMENTS, required: true },
    owner: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    healthStatus: { type: String, enum: HEALTH_STATUSES, default: 'healthy' },
    monitoringMode: { type: String, enum: MONITORING_MODES, default: 'simulated' },
    lastCheckedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

// A service name is unique within an environment (Payment API can exist in staging and production).
serviceSchema.index({ name: 1, environment: 1 }, { unique: true });
serviceSchema.index({ healthStatus: 1 });
serviceSchema.index({ owner: 1 });

export const Service = model('Service', serviceSchema);
