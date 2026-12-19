import { Schema, model } from 'mongoose';
import { CHECK_RESULTS } from '../config/constants';

const serviceCheckSchema = new Schema({
  service: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
  result: { type: String, enum: CHECK_RESULTS, required: true },
  responseTime: { type: Number, min: 0, required: true }, // simulated milliseconds
  message: { type: String, default: '' },
  source: { type: String, enum: ['simulated', 'sample'], default: 'simulated' },
  checkedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  checkedAt: { type: Date, default: Date.now }
});

serviceCheckSchema.index({ service: 1, checkedAt: -1 });

export const ServiceCheck = model('ServiceCheck', serviceCheckSchema);
