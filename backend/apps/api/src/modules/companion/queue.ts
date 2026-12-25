/** pg-boss: una evaluación por estudiante a la vez, barrido periódico y reintentos. */
import { PgBoss } from 'pg-boss';
import type { CompanionService, Trigger } from './service.js';

export const EVALUATE_QUEUE = 'companion.evaluate';
export const SWEEP_QUEUE = 'companion.sweep';
const SWEEP_CRON = '*/15 * * * *';

export interface QueueOptions {
  /** Primera espera entre reintentos; luego crece. */
  retryDelaySeconds?: number;
  pollingSeconds?: number;
  cron?: string;
}

interface Job {
  userId: string;
  trigger: Trigger;
}

export function createCompanionQueue(connectionString: string, options: QueueOptions = {}) {
  const boss = new PgBoss({ connectionString, max: 4 });
  boss.on('error', (error: Error) => {
    console.error(`Error de pg-boss: ${error.name}`);
  });
  let started = false;

  async function enqueue(userId: string, trigger: Trigger): Promise<void> {
    if (!started) return;
    // `singletonKey`: si ya hay uno en espera para este estudiante, no se añade otro.
    await boss.send(EVALUATE_QUEUE, { userId, trigger } satisfies Job, { singletonKey: userId });
  }

  return {
    boss,
    enqueue,

    async start(companion: Pick<CompanionService, 'evaluate' | 'activeStudents'>) {
      await boss.start();
      await boss.createQueue(EVALUATE_QUEUE, {
        policy: 'stately',
        retryLimit: 2,
        retryDelay: options.retryDelaySeconds ?? 60,
        retryBackoff: true,
        expireInSeconds: 120,
      });
      await boss.createQueue(SWEEP_QUEUE, { policy: 'stately', retryLimit: 0 });
      const polling = { pollingIntervalSeconds: options.pollingSeconds ?? 2 };
      await boss.work<Job>(EVALUATE_QUEUE, polling, async ([job]) => {
        if (job) await companion.evaluate(job.data.userId, job.data.trigger, job.signal);
      });
      await boss.work(SWEEP_QUEUE, polling, async () => {
        for (const userId of await companion.activeStudents()) await enqueue(userId, 'periodic');
      });
      await boss.schedule(SWEEP_QUEUE, options.cron ?? SWEEP_CRON);
      started = true;
    },

    async stop() {
      started = false;
      await boss.stop({ graceful: true, timeout: 5_000 });
    },
  };
}

export type CompanionQueue = ReturnType<typeof createCompanionQueue>;
