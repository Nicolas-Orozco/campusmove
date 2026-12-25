/** Las decisiones de la API cambian lo que ve el agente y lo que se guarda. Modelo guionizado. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AgentService } from '../../src/modules/agent/service.js';
import type { Profile } from '../../src/modules/companion/profile.js';
import type { RecommendationView } from '../../src/modules/companion/service.js';
import { createIntegrationApp } from '../support/integration-app.js';
import { companionFixtures, lima, propose } from '../support/companion.js';
import type { Step } from '../support/scripted-model.js';

let env: Awaited<ReturnType<typeof createIntegrationApp>>;
let fixtures: ReturnType<typeof companionFixtures>;

beforeAll(async () => {
  env = await createIntegrationApp();
  fixtures = companionFixtures(env);
});
afterAll(async () => {
  await env.close();
});

type Student = Awaited<ReturnType<ReturnType<typeof companionFixtures>['student']>>;
type Action = { action: string; minutes?: number; start?: string };

/** Lunes sucesivos de 2027. */
const MONDAYS = ['03-01', '03-08', '03-15', '03-22', '03-29', '04-05', '04-12'];

const profileOf = async (cookie: string) =>
  (await env.call<Profile>(cookie, 'GET', '/api/companion/profile')).body;

/** Una semana: el agente propone 90 minutos tras la clase y el estudiante decide (o no). */
async function week(who: Student, index: number, actions: Action[], kind = 'study') {
  const date = `2027-${MONDAYS[index] ?? ''}`;
  env.clock.now = new Date(`${date}T10:30:00-05:00`);
  env.companionModel.script = propose(`${date}@10:30`, { kind, minutes: 90 });
  expect(await env.companion.evaluate(who.userId, 'app_open')).toEqual({ status: 'suggested' });
  const list = await fixtures.recommendations(who.cookie);
  const latest = list[0] as RecommendationView;
  for (const body of actions) {
    const done = await env.call(
      who.cookie,
      'POST',
      `/api/recommendations/${latest.id}/decision`,
      body,
    );
    expect(done.status).toBe(200);
  }
  return latest;
}

const shorten: Action[] = [{ action: 'modify', minutes: 30 }, { action: 'accept' }];
/** Lo que el servicio le mandó al agente en la última evaluación. */
const lastMessage = () =>
  env.companionModel.calls.at(-1)?.find((m) => m.type === 'human')?.text ?? '';

describe('adaptación', () => {
  it('tras tres cambios de duración, la siguiente sugerencia sale ajustada sin más llamadas', async () => {
    const who = await fixtures.student();
    for (const index of [0, 1, 2]) await week(who, index, shorten);
    const learned = await profileOf(who.cookie);
    expect(learned.durations).toMatchObject([{ kind: 'study', minutes: 30, samples: 3 }]);
    expect(learned.decisions).toEqual({ accept: 3, modify: 3, dismiss: 0 });

    const calls = env.companionModel.calls.length;
    const adapted = await week(who, 3, []);
    // El modelo pidió 90: el código aplica lo aprendido.
    expect(adapted).toMatchObject({ minutes: 30, end: '11:00' });
    expect(lastMessage()).toContain('Para estudio o repaso prefiere unos 30 min');
    expect(env.companionModel.calls.length - calls).toBe(2);
  });

  it('lo que pide el estudiante en el chat prevalece sobre lo aprendido', async () => {
    const who = await fixtures.student();
    for (const index of [0, 1, 2]) await week(who, index, [{ action: 'modify', minutes: 60 }]);
    env.clock.now = lima(22, '10:30');
    env.model.script = [
      { tool: 'get_free_slots' },
      propose('2027-03-22@10:30', { minutes: 45 })[0] as Step,
      'Listo.',
    ];
    const turn = await env.call<Awaited<ReturnType<AgentService['send']>>>(
      who.cookie,
      'POST',
      `/api/conversations/${who.conversationId}/messages`,
      { content: 'Quiero repasar 45 minutos' },
    );
    expect(turn.body.recommendations).toMatchObject([{ minutes: 45 }]);
    expect(env.model.toolResults().join()).toContain('prefiere unos 60 min');
  });

  it('la duración estimada de un pendiente prevalece sobre la aprendida', async () => {
    const who = await fixtures.student();
    const created = await env.call<{ id: string }>(who.cookie, 'POST', '/api/tasks', {
      title: 'Ficha corta',
      estimatedMinutes: 20,
    });
    const taskId = created.body.id;
    for (const index of [0, 1, 2]) {
      const date = `2027-${MONDAYS[index] ?? ''}`;
      env.clock.now = new Date(`${date}T10:30:00-05:00`);
      env.companionModel.script = propose(`${date}@10:30`, { kind: 'task', taskId, minutes: 90 });
      await env.companion.evaluate(who.userId, 'app_open');
      const [latest] = await fixtures.recommendations(who.cookie);
      await env.call(who.cookie, 'POST', `/api/recommendations/${latest?.id ?? ''}/decision`, {
        action: 'modify',
        minutes: 60,
      });
    }
    expect((await profileOf(who.cookie)).durations).toMatchObject([{ kind: 'task', minutes: 60 }]);
    env.clock.now = lima(22, '10:30');
    env.companionModel.script = propose('2027-03-22@10:30', { kind: 'task', taskId, minutes: 90 });
    await env.companion.evaluate(who.userId, 'app_open');
    expect((await fixtures.recommendations(who.cookie))[0]?.minutes).toBe(20);
  });

  it('no aprende de lo ignorado ni de una sola decisión', async () => {
    const who = await fixtures.student();
    for (const index of [0, 1, 2]) await week(who, index, []);
    await week(who, 3, [{ action: 'dismiss' }]);
    expect(await profileOf(who.cookie)).toEqual({
      decisions: { accept: 0, modify: 0, dismiss: 1 },
      preferences: [],
      durations: [],
    });
  });

  it('los descartes llegan al agente como tendencia y no quitan espacios', async () => {
    const who = await fixtures.student();
    for (const index of [0, 1, 2]) await week(who, index, [{ action: 'dismiss' }], 'leisure');
    env.clock.now = lima(22, '10:30');
    const slots = await env.call<{ slots: unknown[] }>(
      who.cookie,
      'GET',
      '/api/companion/free-slots',
    );
    expect(slots.body.slots.length).toBeGreaterThan(1);
    env.companionModel.script = ['sin sugerencia'];
    expect(await env.companion.evaluate(who.userId, 'app_open')).toEqual({ status: 'nothing' });
    expect(lastMessage()).toContain('Suele descartar ocio por la mañana');
  });
});

describe('restablecimiento', () => {
  const EMPTY = {
    decisions: { accept: 0, modify: 0, dismiss: 0 },
    preferences: [],
    durations: [],
  };
  const reset = (cookie: string) => env.call(cookie, 'DELETE', '/api/companion/profile');
  const history = async (userId: string) =>
    (
      await env.pool.query<Record<string, unknown>>(
        'select * from recommendation_decision where user_id = $1 order by id',
        [userId],
      )
    ).rows;

  it('olvida lo anterior sin borrar el historial y vuelve a aprender de lo nuevo', async () => {
    const who = await fixtures.student();
    for (const index of [0, 1, 2]) await week(who, index, shorten);
    const stored = await history(who.userId);
    expect(stored).toHaveLength(6);

    expect((await reset(who.cookie)).status).toBe(204);
    expect(await profileOf(who.cookie)).toEqual(EMPTY);
    expect(await history(who.userId)).toEqual(stored);
    expect(await fixtures.recommendations(who.cookie)).toHaveLength(3);
    // Sin perfil, la duración que propone el agente ya no se ajusta.
    expect(await week(who, 3, [{ action: 'modify', minutes: 45 }])).toMatchObject({ minutes: 90 });

    // Dos decisiones nuevas no bastan: las anteriores no completan el mínimo.
    await week(who, 4, [{ action: 'modify', minutes: 45 }]);
    expect((await profileOf(who.cookie)).durations).toEqual([]);
    await week(who, 5, [{ action: 'modify', minutes: 45 }]);
    expect((await profileOf(who.cookie)).durations).toMatchObject([{ minutes: 45, samples: 3 }]);
    expect(await week(who, 6, [])).toMatchObject({ minutes: 45 });
    expect(await history(who.userId)).toHaveLength(9);
  });

  it('cuenta una vez cada recomendación, también si se decidió antes y después', async () => {
    const who = await fixtures.student();
    let last = '';
    for (const index of [0, 1, 2]) {
      last = (await week(who, index, [{ action: 'modify', minutes: 30 }])).id;
    }
    env.clock.now = lima(15, '10:35');
    await reset(who.cookie);
    await reset(who.cookie);

    // La última recomendación sigue abierta: se decide varias veces tras el reinicio.
    env.clock.now = lima(15, '10:40');
    for (const body of [
      { action: 'modify', minutes: 40 },
      { action: 'modify', minutes: 45 },
      { action: 'accept' },
    ]) {
      const path = `/api/recommendations/${last}/decision`;
      expect((await env.call(who.cookie, 'POST', path, body)).status).toBe(200);
    }
    expect(await profileOf(who.cookie)).toEqual({
      ...EMPTY,
      decisions: { accept: 1, modify: 2, dismiss: 0 },
    });

    // Dos recomendaciones nuevas, con varias decisiones cada una: tres muestras en total.
    const twice: Action[] = [{ action: 'modify', minutes: 50 }, ...shorten];
    for (const index of [3, 4]) await week(who, index, twice);
    expect((await profileOf(who.cookie)).durations).toMatchObject([{ samples: 3 }]);
  });

  it('solo afecta a quien lo pide', async () => {
    const who = await fixtures.student();
    const other = await fixtures.student();
    for (const index of [0, 1, 2]) await week(who, index, shorten);
    for (const index of [0, 1, 2]) await week(other, index, shorten);
    const before = await profileOf(other.cookie);
    expect(before.durations).toHaveLength(1);

    expect((await env.call('', 'GET', '/api/companion/profile')).status).toBe(401);
    expect((await reset('')).status).toBe(401);
    expect((await reset(who.cookie)).status).toBe(204);
    expect(await profileOf(who.cookie)).toEqual(EMPTY);
    expect(await profileOf(other.cookie)).toEqual(before);
  });
});

describe('restablecimiento durante una generación', () => {
  /** Detiene el modelo en su respuesta número `call`, reinicia el perfil y lo deja terminar. */
  async function resetWhilePaused<T>(
    model: typeof env.model,
    call: number,
    cookie: string,
    generation: () => Promise<T>,
  ): Promise<T> {
    const generate = model._generate.bind(model);
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    let paused = () => {};
    const reached = new Promise<void>((resolve) => (paused = resolve));
    let calls = 0;
    model._generate = async (messages) => {
      calls += 1;
      if (calls === call) {
        paused();
        await gate;
      }
      return generate(messages);
    };
    try {
      const running = generation();
      await reached;
      const reset = await env.call(cookie, 'DELETE', '/api/companion/profile');
      expect(reset.status).toBe(204);
      release();
      return await running;
    } finally {
      model._generate = generate;
    }
  }
  const decisions = async (userId: string) =>
    (
      await env.pool.query<{ id: string }>(
        'select id from recommendation_decision where user_id = $1 order by id',
        [userId],
      )
    ).rows;

  it('la evaluación proactiva descarta lo generado con el perfil anterior', async () => {
    const who = await fixtures.student();
    for (const index of [0, 1, 2]) await week(who, index, shorten);
    const stored = await decisions(who.userId);

    env.clock.now = lima(22, '10:30');
    env.companionModel.script = propose('2027-03-22@10:30', { minutes: 90 });
    const result = await resetWhilePaused(env.companionModel, 1, who.cookie, () =>
      env.companion.evaluate(who.userId, 'app_open'),
    );
    expect(result).toEqual({ status: 'stale' });
    expect(await fixtures.recommendations(who.cookie)).toHaveLength(3);
    expect(await decisions(who.userId)).toEqual(stored);
  });

  it('el chat no registra la propuesta y lo avisa', async () => {
    const who = await fixtures.student();
    for (const index of [0, 1, 2]) await week(who, index, shorten);
    const stored = await decisions(who.userId);

    env.clock.now = lima(22, '10:30');
    env.model.script = [
      { tool: 'get_free_slots' },
      propose('2027-03-22@10:30', { minutes: 30 })[0] as Step,
      'Te propongo repasar.',
    ];
    // Se pausa en la última respuesta: el agente ya leyó las tendencias y propuso.
    const turn = await resetWhilePaused(env.model, 3, who.cookie, () =>
      env.call<Awaited<ReturnType<AgentService['send']>>>(
        who.cookie,
        'POST',
        `/api/conversations/${who.conversationId}/messages`,
        { content: '¿Qué hago ahora?' },
      ),
    );
    expect(turn.status).toBe(200);
    expect(turn.body.recommendations).toEqual([]);
    expect(turn.body.notices.join(' ')).toContain('no se registró');
    expect(await fixtures.recommendations(who.cookie)).toHaveLength(3);
    expect(await decisions(who.userId)).toEqual(stored);
  });

  it('sin nada aprendido, el reinicio no descarta la sugerencia', async () => {
    const who = await fixtures.student();
    env.clock.now = lima(22, '10:30');
    env.companionModel.script = propose('2027-03-22@10:30');
    const result = await resetWhilePaused(env.companionModel, 1, who.cookie, () =>
      env.companion.evaluate(who.userId, 'app_open'),
    );
    expect(result).toEqual({ status: 'suggested' });
  });
});
