import { prisma } from '../lib/prisma';
import { sendEmail } from '../lib/mailer';

export function isWithinQuietHours(
  now: Date,
  start?: string | null,
  end?: string | null
): boolean {
  if (!start || !end) return false;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return false;

  const currentMins = now.getHours() * 60 + now.getMinutes();
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;

  if (startMins <= endMins) {
    return currentMins >= startMins && currentMins < endMins;
  }
  // Overnight quiet hours e.g. 22:00 to 07:00
  return currentMins >= startMins || currentMins < endMins;
}

export async function createNotification(params: {
  userId: string;
  type: string;
  title: string;
  body: string;
  sendEmailToo?: boolean;
}) {
  const user = await prisma.user.findUnique({
    where: { id: params.userId },
    include: { settings: true },
  });
  if (!user) return null;

  const inQuietHours = isWithinQuietHours(
    new Date(),
    user.settings?.quietHoursStart,
    user.settings?.quietHoursEnd
  );

  const notification = await prisma.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
    },
  });

  if (params.sendEmailToo && user.settings?.notifyEmail && !inQuietHours) {
    await sendEmail({
      to: user.email,
      subject: `[Kendra] ${params.title}`,
      text: params.body,
      html: `<div style="font-family:sans-serif;padding:16px"><h2>${params.title}</h2><p>${params.body}</p></div>`,
    });
  }

  return notification;
}

export async function processDueReminders(): Promise<number> {
  const now = new Date();
  const due = await prisma.reminder.findMany({
    where: {
      sentAt: null,
      remindAt: { lte: now },
    },
    include: {
      user: { include: { settings: true } },
    },
    take: 50,
  });

  let processed = 0;
  for (const rem of due) {
    const inQuiet = isWithinQuietHours(
      now,
      rem.user.settings?.quietHoursStart,
      rem.user.settings?.quietHoursEnd
    );
    if (inQuiet) continue; // Delay delivery until quiet hours end per BRD 11.8

    if (rem.channel === 'IN_APP' || rem.channel === 'BOTH') {
      await prisma.notification.create({
        data: {
          userId: rem.userId,
          type: rem.refType,
          title: `Reminder: ${rem.title}`,
          body: `Scheduled reminder for ${rem.title}`,
        },
      });
    }

    if ((rem.channel === 'EMAIL' || rem.channel === 'BOTH') && rem.user.settings?.notifyEmail) {
      await sendEmail({
        to: rem.user.email,
        subject: `[Kendra Reminder] ${rem.title}`,
        text: `Hi ${rem.user.name}, this is your reminder for: ${rem.title}`,
        html: `<p>Hi ${rem.user.name},</p><p>This is your reminder for: <strong>${rem.title}</strong></p>`,
      });
    }

    await prisma.reminder.update({
      where: { id: rem.id },
      data: { sentAt: now },
    });
    processed++;
  }
  return processed;
}
