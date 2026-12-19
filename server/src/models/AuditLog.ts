import { Schema, model } from 'mongoose';

const auditLogSchema = new Schema({
  actor: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  actorName: { type: String, required: true },
  action: { type: String, required: true },
  resourceType: { type: String, required: true, enum: ['user', 'service', 'incident', 'alert'] },
  resourceId: { type: String, required: true },
  metadata: { type: Schema.Types.Mixed, default: {} },
  timestamp: { type: Date, default: Date.now }
});

auditLogSchema.index({ timestamp: -1 });
auditLogSchema.index({ resourceType: 1, resourceId: 1 });
auditLogSchema.index({ actor: 1, timestamp: -1 });

// The ledger is append-only: block every update/delete path at the model level.
const blocked = ['updateOne', 'updateMany', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace', 'deleteOne', 'deleteMany'] as const;
for (const op of blocked) {
  auditLogSchema.pre(op as 'updateOne', function (next) {
    next(new Error('Audit log entries are immutable'));
  });
}

export const AuditLog = model('AuditLog', auditLogSchema);
