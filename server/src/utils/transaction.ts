import mongoose, { ClientSession } from 'mongoose';

function transactionsUnsupported(err: unknown): boolean {
  const e = err as { code?: number; message?: string };
  return e?.code === 20 || /Transaction numbers are only allowed|replica set member or mongos/i.test(e?.message ?? '');
}

/**
 * Runs `fn` inside a MongoDB transaction when the deployment supports it
 * (replica set / Atlas). On a standalone mongod, transactions are impossible, so
 * we fall back to running the same writes without a session. The first write fails
 * before anything is persisted, so the fallback never double-writes.
 */
export async function runInTransaction<T>(fn: (session: ClientSession | undefined) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err) {
    if (transactionsUnsupported(err)) return fn(undefined);
    throw err;
  } finally {
    await session.endSession();
  }
}
