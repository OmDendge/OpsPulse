import type { Server } from 'http';
import { createApp } from './app';
import { connectDb, disconnectDb } from './config/db';
import { env } from './config/env';

let server: Server | undefined;

async function shutdown(signal: string) {
  console.log(`[server] ${signal} received, shutting down`);
  // Stop accepting connections, let in-flight requests finish, then close the database. Force-exit if it hangs.
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  try {
    await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
    await disconnectDb();
    process.exit(0);
  } catch (err) {
    console.error('[server] error during shutdown:', err);
    process.exit(1);
  }
}

async function main() {
  await connectDb();
  const app = createApp();
  server = app.listen(env.PORT, () => console.log(`[server] OpsPulse API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`));
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => console.error('[server] unhandled promise rejection:', reason));

main().catch((err) => {
  console.error('[server] failed to start:', err.message);
  process.exit(1);
});
