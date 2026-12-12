import cron from 'node-cron';
import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { processDueReminders } from './services/notifications.service';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`Kendra API running on http://localhost:${env.PORT}`);
  console.log(`OpenAPI Docs at http://localhost:${env.PORT}/api/docs`);
});

// Check due reminders every minute, respecting quiet hours
const reminderTask = cron.schedule('* * * * *', async () => {
  try {
    await processDueReminders();
  } catch (err) {
    console.error('Reminder scheduler error:', err);
  }
});

async function shutdown() {
  reminderTask.stop();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
