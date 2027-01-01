/**
 * ReminderScheduler Service
 *
 * Provides timezone-safe scheduled processing for student commute reminders.
 * Scans for due reminders, guarantees atomic state transitions, creates persistent
 * notifications, and prevents duplicate processing.
 */

const { reminderRepository } = require('../repositories/ReminderRepository');
const { notificationService } = require('./notificationService');
const { studentScheduleRepository } = require('../repositories/StudentScheduleRepository');
const { getMumbaiDayOfWeek, parseMumbaiTimeToEpoch } = require('../utils/timezone');
const { getConnection } = require('../db/connection');
const { calendarEventRepository } = require('../repositories/CalendarEventRepository');
const { holidayName, isWeeklyClass } = require('../utils/holidays');

class ReminderScheduler {
  constructor(
    remRepo = reminderRepository,
    notifSvc = notificationService,
    schedRepo = studentScheduleRepository,
    dbInstance = null
  ) {
    this.remRepo = remRepo;
    this.notifSvc = notifSvc;
    this.schedRepo = schedRepo;
    this.db = dbInstance;
    this.timer = null;
    this.isRunning = false;
  }

  get database() {
    return this.db || getConnection();
  }

  /**
   * Identifies all reminders that are due (scheduled_time <= asOfTime),
   * transitions them to 'triggered' atomically, and generates student notifications.
   *
   * @param {number} [asOfTime=Date.now()] - UTC epoch millisecond timestamp
   * @param {object} [options={}]
   * @returns {object} Processing report: { processedCount, triggeredIds }
   */
  processDueReminders(asOfTime = Date.now(), options = {}) {
    const limit = options.limit || 50;
    const dueReminders = this.remRepo.findDueReminders(asOfTime, limit);

    const triggeredIds = [];

    for (const reminder of dueReminders) {
      // No reminder for a class that a holiday has called off
      if (reminder.related_resource_type === 'calendar_event' && this._isCalledOff(reminder.related_resource_id)) {
        this.remRepo.updateStatus(reminder.id, 'cancelled');
        continue;
      }

      // Atomic status update: guarantees idempotency even if multiple scheduler ticks overlap
      const stmt = this.database.prepare(`
        UPDATE reminders 
        SET status = 'triggered', triggered_at = ?, updated_at = ? 
        WHERE id = ? AND status = 'scheduled'
      `);

      const result = stmt.run(asOfTime, asOfTime, reminder.id);

      // Only dispatch notification if this worker successfully transitioned the status
      if (result.changes === 1) {
        try {
          this.notifSvc.createNotification(reminder.user_id, {
            type: 'reminder',
            title: reminder.title,
            message: reminder.message || `Commute reminder: ${reminder.title}`,
            priority: 'high',
            related_resource_type: reminder.related_resource_type || 'reminder',
            related_resource_id: reminder.id,
            payload: {
              reminderId: reminder.id,
              scheduledTime: reminder.scheduled_time
            }
          });

          triggeredIds.push(reminder.id);
        } catch (err) {
          console.error(`[ReminderScheduler] Failed to create notification for reminder ${reminder.id}:`, err.message);
        }
      }
    }

    return {
      processedCount: triggeredIds.length,
      triggeredIds
    };
  }

  _isCalledOff(eventId) {
    const event = calendarEventRepository.findById(eventId);
    return Boolean(event) && isWeeklyClass(event) &&
      Boolean(holidayName(event.start_time, calendarEventRepository.findDayMarkers(event.user_id)));
  }

  /**
   * Scans recurring schedules for today in Mumbai time and schedules daily reminders
   * if reminder_enabled is true.
   *
   * @param {number} [asOfTime=Date.now()]
   * @param {number} [leadMinutes=30]
   * @returns {object} { scheduledCount, scheduleIds }
   */
  syncRecurringScheduleReminders(asOfTime = Date.now(), leadMinutes = 30) {
    const now = new Date(asOfTime);
    const todayDay = getMumbaiDayOfWeek(now);
    const scheduledIds = [];

    const activeSchedules = this.schedRepo.findActiveSchedulesForDay(todayDay);

    for (const schedule of activeSchedules) {
      if (!schedule.reminder_enabled) continue;

      try {
        if (holidayName(asOfTime, calendarEventRepository.findDayMarkers(schedule.user_id))) continue;

        const arrivalEpoch = parseMumbaiTimeToEpoch(schedule.target_arrival_time, now);
        const reminderTime = arrivalEpoch - (leadMinutes * 60 * 1000);

        // Only create if reminder is upcoming today (within the next 12 hours)
        if (reminderTime > asOfTime - 3600000 && reminderTime < asOfTime + 12 * 3600000) {
          // Any status counts: a reminder that already fired must not be recreated
          const existing = this.remRepo.findByUserId(schedule.user_id).find(r => r.related_resource_id === schedule.id && Math.abs(r.scheduled_time - reminderTime) < 300000);

          if (!existing) {
            this.remRepo.create({
              user_id: schedule.user_id,
              title: `Commute Routine: ${schedule.title}`,
              message: `Time to depart from ${schedule.origin} for arrival at ${schedule.destination} by ${schedule.target_arrival_time}`,
              scheduled_time: reminderTime,
              reminder_type: 'commute',
              related_resource_type: 'student_schedule',
              related_resource_id: schedule.id,
              status: 'scheduled'
            });
            scheduledIds.push(schedule.id);
          }
        }
      } catch (err) {
        // Skip invalid schedule times gracefully
      }
    }

    return {
      scheduledCount: scheduledIds.length,
      scheduleIds: scheduledIds
    };
  }

  /**
   * Evaluates transit disruptions, manages alert lifecycle, and delivers notifications.
   * Reuses the existing scheduler loop without creating an unnecessary second scheduler.
   *
   * @param {number} [asOfTime=Date.now()]
   * @param {object} [options={}]
   * @returns {Promise<object>}
   */
  async processCommuteDisruptionAlerts(asOfTime = Date.now(), options = {}) {
    const { commuteAlertProcessingService } = require('./commuteAlertProcessingService');
    return commuteAlertProcessingService.runProcessingJob({
      currentTime: asOfTime,
      trigger: options.trigger || 'scheduled',
      ...options
    });
  }

  /**
   * Starts background recurring processing.
   */
  startScheduler(options = {}) {
    if (this.isRunning) return;

    const intervalMs = options.intervalMs || 60000;
    this.isRunning = true;

    this.timer = setInterval(async () => {
      try {
        this.syncRecurringScheduleReminders();
      } catch (err) {
        console.error('[ReminderScheduler] Error while scheduling routine reminders:', err.message);
      }

      try {
        this.processDueReminders();
      } catch (err) {
        console.error('[ReminderScheduler] Error during scheduled reminder tick:', err.message);
      }

      try {
        await this.processCommuteDisruptionAlerts();
      } catch (err) {
        console.error('[ReminderScheduler] Error during scheduled commute alert tick:', err.message);
      }

      try {
        const { reportRepository } = require('../repositories/ReportRepository');
        reportRepository.clearPastDayReports();
      } catch (err) {
        console.error('[ReminderScheduler] Error during past-day report expiration tick:', err.message);
      }
    }, intervalMs);

    // Unref timer so node process can cleanly exit if needed
    if (this.timer && typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  /**
   * Stops background processing.
   */
  stopScheduler() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
  }

  isSchedulerRunning() {
    return this.isRunning;
  }
}

const reminderScheduler = new ReminderScheduler();

module.exports = {
  ReminderScheduler,
  reminderScheduler
};
