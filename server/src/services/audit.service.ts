import { ClientSession } from 'mongoose';
import { AuditLog } from '../models/AuditLog';

export interface Actor {
  id: string | null;
  name: string;
}

export const SYSTEM_ACTOR: Actor = { id: null, name: 'System' };

export async function recordAudit(
  actor: Actor,
  action: string,
  resourceType: 'user' | 'service' | 'incident' | 'alert',
  resourceId: unknown,
  metadata: Record<string, unknown> = {},
  session?: ClientSession
) {
  await AuditLog.create(
    [{ actor: actor.id, actorName: actor.name, action, resourceType, resourceId: String(resourceId), metadata }],
    { session }
  );
}
