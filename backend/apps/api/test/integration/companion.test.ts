/** Acompañamiento con reloj controlado, PostgreSQL, pg-boss y un modelo guionizado. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentService } from '../../src/modules/agent/service.js';
import { createCompanionQueue, SWEEP_QUEUE } from '../../src/modules/companion/queue.js';
import type { RecommendationView } from '../../src/modules/companion/service.js';
import { course, section, session } from '../support/extraction.js';
import { createIntegrationApp } from '../support/integration-app.js';
import type { Script } from '../support/scripted-model.js';

type Env = Awaited<ReturnType<typeof createIntegrationApp>>;
type Turn = Awaited<ReturnType<AgentService['send']>>;
interface Failure {
  error: { code: string };
}
interface Slots {
  slots: { slotId: string; start: string; end: string; minutes: number; signals: string[] }[];
}

/** 2027-03-15 es lunes. */
const lima = (day: number, time: string) => new Date(`2027-03-${String(day)}T${time}:00-05:00`);
const PERIOD = { enabled: true, periodStart: '2027-03-01', periodEnd: '2027-07-31' };

const catalog = {
  courses: [
    course({
      code: 'ZZ101',
      sections: [section({ sessions: [session({ day: 'Lunes', start: '08:00', end: '10:00' })] })],
    }),
  ],
};

let env: Env;
let users = 0;

/** Un estudiante con horario confirmado: lunes 08–10 clase, 12–13 descanso, 14–18 trabajo. */
async function student(target: Env = env, settings: object | null = PERIOD) {
  users += 1;
  const cookie = await target.signUp(`persona${String(users)}@example.com`);
  const catalogId = await target.createCatalog(cookie, catalog);
  const read = await target.call<{ courses: { id: string }[] }>(
    cookie,
    'GET',
    `/api/catalogs/${catalogId}`,
  );
  const { body } = await target.call<{ id: string }>(cookie, 'POST', '/api/conversations', {
    catalogId,
  });
  target.model.script = [
    {
      tool: 'update_plan',
      args: {
        courses: [{ courseId: read.body.courses[0]?.id }],
        availability: ['lunes', 'martes', 'viernes'].map((day) => ({
          day,
          start: '07:00',
          end: '22:00',
        })),
        commitments: [{ day: 'lunes', start: '14:00', end: '18:00', place: 'Oficina' }],
        protectedBlocks: [{ day: 'lunes', start: '12:00', end: '13:00' }],
      },
    },
    { tool: 'optimize_schedules' },
    'Listo.',
  ];
  const turn = await target.call<Turn>(cookie, 'POST', `/api/conversations/${body.id}/messages`, {
    content: 'configura',
  });
  const runId = turn.body.run?.id;
  const confirmed = await target.call<{ id: string }>(cookie, 'POST', '/api/schedules/confirm', {
    runId,
    rank: 1,
    acceptUnverifiedTravel: true,
  });
  const userId = (
    await target.pool.query<{ user_id: string }>(
      'select user_id from confirmed_schedule where id = $1',
      [confirmed.body.id],
    )
  ).rows[0]?.user_id as string;
  if (settings) await target.call(cookie, 'PUT', '/api/companion', settings);
  return { cookie, userId, conversationId: body.id, scheduleId: confirmed.body.id, runId };
}

const addTask = async (cookie: string, title = 'Informe de laboratorio', target: Env = env) =>
  (await target.call<{ id: string }>(cookie, 'POST', '/api/tasks', { title })).body.id;

const recommendations = async (cookie: string, target: Env = env) =>
  (
    await target.call<{ recommendations: RecommendationView[] }>(
      cookie,
      'GET',
      '/api/recommendations',
    )
  ).body.recommendations;

const decide = (cookie: string, id: string, body: object) =>
  env.call<RecommendationView & Failure>(
    cookie,
    'POST',
    `/api/recommendations/${id}/decision`,
    body,
  );

const propose = (slotId: string, extra: Record<string, unknown> = {}): Script => [
  {
    tool: 'propose_activity',
    args: {
      slotId,
      kind: 'study',
      title: 'Repasar ZZ101',
      reason: 'La clase acaba de terminar.',
      minutes: 45,
      ...extra,
    },
  },
  'Hecho.',
];

const count = async (table: string, userId: string) =>
  Number(
    (
      await env.pool.query<{ n: string }>(`select count(*) as n from ${table} where user_id = $1`, [
        userId,
      ])
    ).rows[0]?.n,
  );

beforeAll(async () => {
  env = await createIntegrationApp();
});
afterAll(async () => {
  await env.close();
});
beforeEach(() => {
  env.clock.now = lima(15, '10:30');
  env.companionModel.script = [];
});

describe('contexto y espacios libres', () => {
  it('usa el horario confirmado: sin clases, compromisos, descansos ni horas pasadas', async () => {
    const { cookie } = await student();
    const { body } = await env.call<Slots>(cookie, 'GET', '/api/companion/free-slots');
    expect(body.slots.map((s) => `${s.slotId.slice(8)}-${s.end}`)).toEqual([
      '15@10:30-12:00',
      '15@13:00-14:00',
      '15@18:00-22:00',
      '16@07:00-22:00',
    ]);
    expect(env.enqueued.map((e) => e.trigger)).toContain('schedule');
    expect(env.enqueued.map((e) => e.trigger)).toContain('activation');
  });

  it('no llama al modelo sin motivo, sin activar, fuera de periodo o sin horario', async () => {
    const { cookie, userId } = await student(env, null);
    const calls = env.companionModel.calls.length;
    const reason = () => env.companion.evaluate(userId, 'app_open');
    expect(await reason()).toEqual({ status: 'skipped', reason: 'disabled' });
    await env.call(cookie, 'PUT', '/api/companion', PERIOD);
    env.clock.now = lima(19, '09:00');
    expect(await reason()).toEqual({ status: 'skipped', reason: 'no_opportunity' });
    env.clock.now = new Date('2028-01-03T15:00:00Z');
    expect(await reason()).toEqual({ status: 'skipped', reason: 'outside_period' });
    const other = await env.signUp('sin-horario@example.com');
    await env.call(other, 'PUT', '/api/companion', PERIOD);
    expect((await env.call<Slots>(other, 'GET', '/api/companion/free-slots')).body.slots).toEqual(
      [],
    );
    expect(env.companionModel.calls).toHaveLength(calls);
  });
});

describe('recomendaciones', () => {
  it('sugiere, y aceptar o modificar no completa el pendiente ni cambia el horario', async () => {
    const { cookie, userId } = await student();
    const taskId = await addTask(cookie);
    env.companionModel.script = propose('2027-03-15@10:30', { kind: 'task', taskId });
    expect(await env.companion.evaluate(userId, 'task')).toEqual({ status: 'suggested' });
    const [first] = await recommendations(cookie);
    expect(first).toMatchObject({
      status: 'active',
      title: 'Informe de laboratorio',
      start: '10:30',
      end: '11:15',
      travelVerified: false,
    });
    const before = await env.call(cookie, 'GET', '/api/schedules/confirmed');
    const id = first?.id ?? '';

    expect((await decide(cookie, id, { action: 'modify', minutes: 200 })).body.error.code).toBe(
      'does_not_fit',
    );
    expect((await decide(cookie, id, { action: 'modify', start: '12:15' })).status).toBe(409);
    const moved = await decide(cookie, id, { action: 'modify', start: '13:00', minutes: 60 });
    expect(moved.body).toMatchObject({ status: 'active', start: '13:00', end: '14:00' });
    expect((await decide(cookie, id, { action: 'accept' })).body.status).toBe('accepted');

    const tasks = await env.call<{ tasks: { status: string }[] }>(cookie, 'GET', '/api/tasks');
    expect(tasks.body.tasks[0]?.status).toBe('pending');
    expect((await env.call(cookie, 'GET', '/api/schedules/confirmed')).body).toEqual(before.body);
    // Lo aceptado deja de contar como libre.
    const slots = await env.call<Slots>(cookie, 'GET', '/api/companion/free-slots');
    expect(slots.body.slots.map((s) => s.slotId)).not.toContain('2027-03-15@13:00');
    const { rows } = await env.pool.query<{ action: string }>(
      'select action from recommendation_decision where user_id = $1 order by created_at, action',
      [userId],
    );
    expect(rows.map((r) => r.action).sort()).toEqual(['accept', 'modify']);
  });

  it('no mueve una recomendación de un día pasado', async () => {
    const { cookie, userId } = await student();
    env.companionModel.script = propose('2027-03-15@10:30');
    await env.companion.evaluate(userId, 'app_open');
    const id = (await recommendations(cookie))[0]?.id ?? '';
    await decide(cookie, id, { action: 'accept' });
    env.clock.now = lima(16, '09:00');
    const moved = await decide(cookie, id, { action: 'modify', minutes: 30 });
    expect(moved.body.error.code).toBe('does_not_fit');
  });

  it('descarta explícitamente, pero ignorar no deja ningún rastro', async () => {
    const ignored = await student();
    env.companionModel.script = propose('2027-03-15@10:30');
    await env.companion.evaluate(ignored.userId, 'app_open');
    env.clock.now = lima(15, '11:30');
    const [expired] = await recommendations(ignored.cookie);
    expect(expired?.status).toBe('expired');
    expect((await decide(ignored.cookie, expired?.id ?? '', { action: 'accept' })).status).toBe(
      409,
    );
    expect(await count('recommendation_decision', ignored.userId)).toBe(0);

    env.clock.now = lima(15, '10:30');
    const dismissed = await student();
    env.companionModel.script = propose('2027-03-15@10:30');
    await env.companion.evaluate(dismissed.userId, 'app_open');
    const [active] = await recommendations(dismissed.cookie);
    const result = await decide(dismissed.cookie, active?.id ?? '', { action: 'dismiss' });
    expect(result.body.status).toBe('dismissed');
    expect(await count('recommendation_decision', dismissed.userId)).toBe(1);
  });

  it('no guarda lo que no cabe ni obliga a sugerir', async () => {
    const { cookie, userId } = await student();
    env.companionModel.script = propose('2027-03-15@10:30', { minutes: 500 });
    expect(await env.companion.evaluate(userId, 'app_open')).toEqual({ status: 'nothing' });
    expect(env.companionModel.toolResults().join()).toContain('No cabe');

    env.clock.now = lima(15, '18:00');
    env.companionModel.script = ['sin sugerencia'];
    expect(await env.companion.evaluate(userId, 'app_open')).toEqual({ status: 'nothing' });
    expect(await recommendations(cookie)).toEqual([]);
  });

  it('sustituye una justificación que inventa una hora', async () => {
    const { cookie, userId } = await student();
    env.companionModel.script = propose('2027-03-15@10:30', {
      reason: 'Tu examen es a las 16:45.',
    });
    await env.companion.evaluate(userId, 'app_open');
    expect((await recommendations(cookie))[0]?.reason).toBe('Acaba de terminar una clase.');
  });
});

describe('deduplicación y límites', () => {
  it('no repite al recargar y respeta la espera y el máximo diario', async () => {
    const { userId } = await student();
    const calls = env.companionModel.calls.length;
    const evaluate = () => env.companion.evaluate(userId, 'app_open');
    expect(await evaluate()).toEqual({ status: 'nothing' });
    env.clock.now = lima(15, '10:45');
    expect(await evaluate()).toEqual({ status: 'skipped', reason: 'cooldown' });
    expect(env.companionModel.calls).toHaveLength(calls + 1);

    // Pasada la espera, el primer espacio ya terminó: toca el siguiente, nunca el mismo.
    env.clock.now = lima(15, '13:45');
    expect(await evaluate()).toEqual({ status: 'nothing' });
    expect(env.companionModel.calls.at(-1)?.at(-1)?.text).not.toContain('15@10:');
    // Ese espacio ya se consultó y el martes no hay motivo: no se vuelve a llamar.
    env.clock.now = lima(15, '17:00');
    expect(await evaluate()).toEqual({ status: 'skipped', reason: 'no_opportunity' });
    // Un pendiente nuevo cambia el contexto.
    await env.pool.query("insert into task (user_id, title) values ($1, 'Informe')", [userId]);
    expect(await evaluate()).toEqual({ status: 'nothing' });
    env.clock.now = lima(15, '21:00');
    expect(await evaluate()).toEqual({ status: 'skipped', reason: 'daily_limit' });
  });

  it('dos evaluaciones a la vez invocan al modelo una sola vez', async () => {
    const { userId } = await student();
    const calls = env.companionModel.calls.length;
    const results = await Promise.all([
      env.companion.evaluate(userId, 'app_open'),
      env.companion.evaluate(userId, 'task'),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['nothing', 'skipped']);
    expect(env.companionModel.calls).toHaveLength(calls + 1);
  });

  it('una evaluación que no llama al modelo no gasta presupuesto ni inicia la espera', async () => {
    const limited = await createIntegrationApp({}, undefined, { dailyBudget: 1 });
    limited.clock.now = lima(19, '09:00');
    const { userId } = await student(limited);
    for (let i = 0; i < 5; i += 1) {
      expect(await limited.companion.evaluate(userId, 'app_open')).toEqual({
        status: 'skipped',
        reason: 'no_opportunity',
      });
    }
    const { rows } = await limited.pool.query('select 1 from companion_evaluation');
    expect(rows).toEqual([]);
    expect(limited.companionModel.calls).toHaveLength(0);
    // Sin espera ni presupuesto gastado: la primera oportunidad se evalúa al momento.
    limited.clock.now = lima(22, '10:30');
    expect(await limited.companion.evaluate(userId, 'app_open')).toEqual({ status: 'nothing' });
    await limited.close();
  });

  it('con los límites proactivos agotados, el chat sigue proponiendo', async () => {
    const limited = await createIntegrationApp({}, undefined, { dailyBudget: 1 });
    limited.clock.now = lima(15, '10:30');
    const { cookie, userId, conversationId } = await student(limited);
    limited.companionModel.script = propose('2027-03-15@10:30');
    await limited.companion.evaluate(userId, 'app_open');
    await limited.pool.query('update companion_evaluation set attempts = 3');
    expect(await limited.companion.evaluate(userId, 'app_open')).toMatchObject({
      status: 'skipped',
    });

    const [step] = propose('2027-03-15@10:30', { kind: 'rest', title: 'Pausa corta' });
    limited.model.script = [step as Script[number], 'Te propongo una pausa.'];
    const turn = await limited.call<Turn>(
      cookie,
      'POST',
      `/api/conversations/${conversationId}/messages`,
      { content: '¿Qué hago ahora?' },
    );
    expect(turn.body.recommendations).toMatchObject([{ source: 'chat', title: 'Pausa corta' }]);
    expect(await recommendations(cookie, limited)).toHaveLength(2);
    await limited.close();
  });

  it('respeta el presupuesto global', async () => {
    const limited = await createIntegrationApp({}, undefined, { dailyBudget: 1 });
    limited.clock.now = lima(15, '10:30');
    const first = await student(limited);
    const second = await student(limited);
    expect(await limited.companion.evaluate(first.userId, 'app_open')).toEqual({
      status: 'nothing',
    });
    expect(await limited.companion.evaluate(second.userId, 'app_open')).toEqual({
      status: 'skipped',
      reason: 'global_budget',
    });
    await limited.close();
  });
});

describe('cambios mientras se genera y fallos', () => {
  /** Ejecuta algo mientras el modelo «piensa». */
  function during(action: () => Promise<unknown>, script: Script) {
    const generate = env.companionModel._generate.bind(env.companionModel);
    env.companionModel.script = script;
    env.companionModel._generate = async (messages) => {
      env.companionModel._generate = generate;
      await action();
      return generate(messages);
    };
  }

  it('descarta la sugerencia si cambió el horario o se completó el pendiente', async () => {
    const changed = await student();
    during(
      () =>
        env.call(changed.cookie, 'POST', '/api/schedules/confirm', {
          runId: changed.runId,
          rank: 1,
          replaces: changed.scheduleId,
          acceptUnverifiedTravel: true,
        }),
      propose('2027-03-15@10:30'),
    );
    expect(await env.companion.evaluate(changed.userId, 'app_open')).toEqual({ status: 'stale' });

    const done = await student();
    const taskId = await addTask(done.cookie);
    during(
      () => env.call(done.cookie, 'PATCH', `/api/tasks/${taskId}`, { status: 'completed' }),
      propose('2027-03-15@10:30', { kind: 'task', taskId }),
    );
    expect(await env.companion.evaluate(done.userId, 'task')).toEqual({ status: 'stale' });
    expect(await count('recommendation', changed.userId)).toBe(0);
    expect(await count('recommendation', done.userId)).toBe(0);
  });

  it('desactivar aborta lo que está en curso y cancela lo abierto', async () => {
    const { cookie, userId } = await student();
    env.companionModel.script = propose('2027-03-15@10:30');
    await env.companion.evaluate(userId, 'app_open');
    await env.call(cookie, 'PUT', '/api/companion', { ...PERIOD, enabled: false });
    expect((await recommendations(cookie))[0]?.status).toBe('cancelled');

    const busy = await student();
    during(
      () => env.call(busy.cookie, 'PUT', '/api/companion', { ...PERIOD, enabled: false }),
      propose('2027-03-15@10:30'),
    );
    const result = await env.companion.evaluate(busy.userId, 'app_open');
    expect(['failed', 'stale']).toContain(result.status);
    expect(await count('recommendation', busy.userId)).toBe(0);
  });

  it('tras un 429 no guarda nada y el reintento funciona', async () => {
    const { cookie, userId } = await student();
    env.companionModel.script = [
      () => {
        throw Object.assign(new Error('cuota'), { statusCode: 429 });
      },
    ];
    await expect(env.companion.evaluate(userId, 'app_open')).rejects.toThrow('cuota');
    expect(await recommendations(cookie)).toEqual([]);
    env.companionModel.script = propose('2027-03-15@10:30');
    expect(await env.companion.evaluate(userId, 'app_open')).toEqual({ status: 'suggested' });
    const { rows } = await env.pool.query<{ attempts: number; status: string }>(
      'select attempts, status from companion_evaluation where user_id = $1',
      [userId],
    );
    expect(rows).toEqual([{ attempts: 2, status: 'suggested' }]);
  });
});

describe('aislamiento', () => {
  it('lo ajeno no se ve ni se cambia', async () => {
    const ana = await student();
    const beto = await student();
    const taskId = await addTask(ana.cookie);
    env.companionModel.script = propose('2027-03-15@10:30');
    await env.companion.evaluate(ana.userId, 'app_open');
    const id = (await recommendations(ana.cookie))[0]?.id ?? '';

    expect(await recommendations(beto.cookie)).toEqual([]);
    expect((await decide(beto.cookie, id, { action: 'dismiss' })).status).toBe(404);
    const patch = await env.call(beto.cookie, 'PATCH', `/api/tasks/${taskId}`, {
      status: 'completed',
    });
    expect(patch.status).toBe(404);
    expect((await env.call(beto.cookie, 'DELETE', `/api/tasks/${taskId}`)).status).toBe(404);
    for (const path of ['/api/tasks', '/api/recommendations', '/api/companion']) {
      expect((await env.call('', 'GET', path)).status).toBe(401);
    }
  });
});

describe('en el chat', () => {
  it('el mismo agente propone, y un 429 no deja la recomendación', async () => {
    const { cookie, conversationId } = await student();
    const say = (script: Script) => {
      env.model.script = script;
      return env.call<Turn & Failure>(
        cookie,
        'POST',
        `/api/conversations/${conversationId}/messages`,
        { content: '¿Qué hago ahora?' },
      );
    };
    const [step] = propose('2027-03-15@10:30');
    const failed = await say([
      step as Script[number],
      () => {
        throw Object.assign(new Error('cuota'), { statusCode: 429 });
      },
    ]);
    expect(failed.status).toBe(503);
    expect(await recommendations(cookie)).toEqual([]);

    const turn = await say([
      { tool: 'get_free_slots' },
      step as Script[number],
      'Te propongo repasar.',
    ]);
    expect(turn.body.recommendations).toMatchObject([{ source: 'chat', status: 'active' }]);

    const again = await say([step as Script[number], 'Ya la tienes.']);
    expect(again.body.recommendations).toEqual([]);
    expect(env.model.toolResults().join()).toContain('sin responder');
  });
});

describe('pg-boss', () => {
  it('procesa la apertura de la aplicación, reintenta un 429 y barre periódicamente', async () => {
    const holder: { queue?: ReturnType<typeof createCompanionQueue> } = {};
    const app = await createIntegrationApp({}, undefined, {
      enqueue: (userId, trigger) => holder.queue?.enqueue(userId, trigger) ?? Promise.resolve(),
    });
    app.clock.now = lima(15, '10:30');
    const first = await student(app, null);
    const real = createCompanionQueue(app.url, { pollingSeconds: 0.5, retryDelaySeconds: 1 });
    holder.queue = real;
    app.companionModel.script = [
      () => {
        throw Object.assign(new Error('cuota'), { statusCode: 429 });
      },
      ...propose('2027-03-15@10:30'),
    ];
    await real.start(app.companion);
    try {
      await app.call(first.cookie, 'PUT', '/api/companion', PERIOD);
      await vi.waitFor(
        async () => {
          expect(await recommendations(first.cookie, app)).toHaveLength(1);
        },
        { timeout: 20_000, interval: 250 },
      );
      expect((await real.boss.getSchedules()).map((s) => s.name)).toContain(SWEEP_QUEUE);

      // El barrido encola a los activados sin que nadie abra la aplicación.
      app.clock.now = lima(22, '10:30');
      app.companionModel.script = propose('2027-03-22@10:30');
      await real.boss.send(SWEEP_QUEUE, {});
      await vi.waitFor(
        async () => {
          expect(await recommendations(first.cookie, app)).toHaveLength(2);
        },
        { timeout: 20_000, interval: 250 },
      );
    } finally {
      await real.stop();
      await app.close();
    }
  }, 60_000);
});
