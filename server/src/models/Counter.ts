import { ClientSession, Schema, model } from 'mongoose';

const counterSchema = new Schema({ _id: { type: String }, seq: { type: Number, default: 0 } });
const Counter = model('Counter', counterSchema);

/** Atomic sequence generator: $inc on a single document is race-free. */
export async function nextIncidentNumber(session?: ClientSession): Promise<string> {
  const c = await Counter.findOneAndUpdate(
    { _id: 'incident' },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, session }
  );
  return `INC-${String(c!.seq).padStart(4, '0')}`;
}

/** Used by the seed script so manual sample numbers never collide with generated ones. */
export async function ensureCounterAtLeast(value: number): Promise<void> {
  await Counter.updateOne({ _id: 'incident' }, { $max: { seq: value } }, { upsert: true });
}
