import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PiiRedactingLogger } from '../../../../shared/infrastructure/logging/pii-redacting.logger';
import { SendJourneyTurnRemindersUseCase } from '../../application/use-cases/send-journey-turn-reminders.use-case';

@Injectable()
export class JourneyReminderScheduler {
  private isRunning = false;

  constructor(
    private readonly sendJourneyTurnRemindersUseCase: SendJourneyTurnRemindersUseCase,
    private readonly logger: PiiRedactingLogger,
  ) {}

  @Cron('0 8,11,14,17,20 * * *', {
    name: 'journey-turn-reminders',
    timeZone: 'UTC',
  })
  async handleScheduledJourneyTurnReminders(): Promise<void> {
    if (process.env.NODE_ENV === 'test' || this.isRunning) {
      return;
    }

    this.isRunning = true;
    try {
      const summary = await this.sendJourneyTurnRemindersUseCase.execute();
      this.logger.log(
        {
          event: 'notifications.cron.journey_turn_reminders_completed',
          ...summary,
        },
        JourneyReminderScheduler.name,
      );
    } catch (error: unknown) {
      this.logger.error(
        {
          event: 'notifications.cron.journey_turn_reminders_failed',
          errorMessage: error instanceof Error ? error.message.slice(0, 300) : 'Unknown error',
        },
        JourneyReminderScheduler.name,
      );
    } finally {
      this.isRunning = false;
    }
  }
}
