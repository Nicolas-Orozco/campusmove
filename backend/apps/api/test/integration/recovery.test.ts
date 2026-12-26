/** Cron real de pg-boss y recuperación tras reinicios, sin duplicar recomendaciones. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCompanionQueue, SWEEP_QUEUE } from '../../src/modules/companion/queue.js';
import { createCompanionService } from '../../src/modules/companion/service.js';
import type { AgentRunner } from '../../src/modules/agent/runner.js';
import { companionFixtures, lima, propose } from '../support/companion.js';
import { createIntegrationApp } from '../support/integration-app.js';

type Env = Awaited<ReturnType<typeof createIntegrationApp>>;
type Queue = ReturnType<typeof createCompanionQueue>;

const queues: Queue[] = [];
let env: Env;

/** El acompañamiento encola en la cola que esté «viva» en cada momento. */
async function start() {
  const holder: { queue?: Queue } = {};
  env = await createIntegrationApp({}, undefined, {
    enqueue: (userId, trigger) => holder.queue?.enqueue(userId, trigger) ?? Promise.resolve(),
  });
  env.clock.now = lima(15, '10:30');
  return holder;
}

function newQueue(cron?: string): Queue {
  const queue = createCompanionQueue(env.url, {
    pollingSeconds: 0.5,
    retryDelaySeconds: 1,
    ...(cron && { cron }),
  });
  queues.push(queue);
  return queue;
}

const recommendations = (cookie: string) => companionFixtures(env).recommendations(cookie);
const jobs = async (name: string) =>
  (
    await env.pool.query<{ state: string; data: { trigger?: string } | null }>(
      'select state, data from pgboss.job where name = $1',
      [name],
    )
  ).rows;

afterEach(async () => {
  for (const queue of queues.splice(0)) await queue.stop();
  await env.close();
});

describe('cron de pg-boss', () => {
  it('dispara el barrido por sí solo y genera la recomendación', async () => {
    await start();
    // Activado antes de que exista la cola: nada se encola a mano.
    const who = await companionFixtures(env).student();
    env.companionModel.script = propose('2027-03-15@10:30');
    await newQueue('* * * * *').start(env.companion);

    await vi.waitFor(
      async () => {
        expect(await recommendations(who.cookie)).toHaveLength(1);
      },
      { timeout: 150_000, interval: 1_000 },
    );
    expect((await jobs(SWEEP_QUEUE)).length).toBeGreaterThan(0);
    expect((await jobs('companion.evaluate')).map((j) => j.data?.trigger)).toEqual(['periodic']);
  }, 180_000);
});

describe('recuperación tras un reinicio', () => {
  it('un trabajo encolado antes de reiniciar se procesa una sola vez', async () => {
    const holder = await start();
    const who = await companionFixtures(env).student();
    const first = newQueue();
    await first.start(env.companion);
    await first.boss.offWork('companion.evaluate');
    holder.queue = first;
    await env.companion.notify(who.userId, 'app_open');
    await first.stop();
    expect((await jobs('companion.evaluate')).map((j) => j.state)).toEqual(['created']);

    env.companionModel.script = propose('2027-03-15@10:30');
    const second = newQueue();
    holder.queue = second;
    await second.start(env.companion);
    await vi.waitFor(
      async () => {
        expect(await recommendations(who.cookie)).toHaveLength(1);
      },
      { timeout: 20_000, interval: 250 },
    );

    // Barridos repetidos tras el reinicio no la duplican.
    await second.boss.send(SWEEP_QUEUE, {});
    await vi.waitFor(
      async () => {
        const states = (await jobs('companion.evaluate')).map((j) => j.state);
        expect(states).toEqual(['completed', 'completed']);
      },
      { timeout: 20_000, interval: 250 },
    );
    expect(await recommendations(who.cookie)).toHaveLength(1);
    expect(env.companionModel.calls).toHaveLength(2);
  });

  it('una evaluación cortada a medias se repite a los 10 minutos, sin duplicar', async () => {
    await start();
    const who = await companionFixtures(env).student();
    let resume = () => {};
    const gate = new Promise<void>((resolve) => (resume = resolve));
    let called = () => {};
    const reached = new Promise<void>((resolve) => (called = resolve));
    /** El proceso que «muere»: su modelo no contesta. */
    const hanging: AgentRunner = async ({ tools }) => {
      const [step] = propose('2027-03-15@10:30');
      await tools
        .find((tool) => tool.name === 'propose_activity')
        ?.invoke(typeof step === 'object' ? (step.args ?? {}) : {});
      called();
      await gate;
      return { text: 'Hecho.', modelCalls: 2, toolCalls: 1 };
    };
    const dying = createCompanionService({ db: env.db, runner: hanging, now: () => env.clock.now });
    const lost = dying.evaluate(who.userId, 'app_open');
    await reached;

    env.clock.now = lima(15, '10:35');
    expect(await env.companion.evaluate(who.userId, 'periodic')).toEqual({
      status: 'skipped',
      reason: 'cooldown',
    });

    env.clock.now = lima(15, '10:41');
    env.companionModel.script = propose('2027-03-15@10:41');
    expect(await env.companion.evaluate(who.userId, 'periodic')).toEqual({ status: 'suggested' });

    // Si el proceso anterior llegara a contestar, su propuesta se descarta.
    resume();
    expect(await lost).toEqual({ status: 'stale' });
    expect(await recommendations(who.cookie)).toHaveLength(1);
  });
});
