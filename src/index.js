import { env } from './config/env.js'; // must load first: reads .env and validates it
import { connectDb, disconnectDb } from './config/db.js';
import { createApp } from './app.js';
import { dispatch } from './routes/push.js';
import { generateExpenses } from './services/bills.js';
import { generateTasks } from './routes/routines.js';
import { scheduleTrashPurge } from './services/library/trash.js';

try {
  await connectDb();
} catch (err) {
  // Name only: connection errors can echo parts of the connection string.
  console.error(`Could not connect to MongoDB (${err.name}). Is it running, and is MONGODB_URL right?`);
  process.exit(1);
}

scheduleTrashPurge();
const syncTasks = () => generateTasks().catch((error) => console.error('Recurring tasks:', error.name));
syncTasks();
setInterval(syncTasks, 60_000).unref();
const syncBills = () => generateExpenses().catch((error) => console.error('Recurring expenses', error.name));
syncBills();
setInterval(syncBills, 60_000).unref();
const check = () => dispatch().catch((error) => console.error('Reminder check:', error.name));
check();
setInterval(check, 30_000).unref();

const server = createApp().listen(env.port, () => {
  console.log(`Second Brain API on http://localhost:${env.port} (${env.nodeEnv})`);
});

const shutdown = (signal) => {
  console.log(`${signal} received, shutting down`);
  server.close(async () => {
    await disconnectDb();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
