/** Contexto declarado: persistencia, precedencia, efectos sobre sugerencias y horario intacto. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AgentService } from '../../src/modules/agent/service.js';
import type { StudentContext } from '../../src/modules/context/schema.js';
import type { ContextService } from '../../src/modules/context/service.js';
import { companionFixtures, lima, propose } from '../support/companion.js';
import { createIntegrationApp } from '../support/integration-app.js';
import type { Script, Step } from '../support/scripted-model.js';

type Env = Awaited<ReturnType<typeof createIntegrationApp>>;
type View = Awaited<ReturnType<ContextService['get']>>;
type Turn = Awaited<ReturnType<AgentService['send']>>;
type Student = Awaited<ReturnType<ReturnType<typeof companionFixtures>['student']>>;
interface Failure {
  error: { code: string };
}
interface Slots {
  slots: { start: string; end: string }[];
}

let env: Env;
let fixtures: ReturnType<typeof companionFixtures>;

beforeAll(async () => {
  env = await createIntegrationApp();
  fixtures = companionFixtures(env);
});
afterAll(async () => {
  await env.close();
});

// El horario de partida: lunes 08–10 clase, 12–13 descanso, 14–18 trabajo.
const rest = { day: 'lunes' as const, start: '12:00', end: '13:00' };
const work = { day: 'lunes' as const, start: '14:00', end: '18:00', place: 'Oficina' };
const gym = { day: 'lunes' as const, start: '10:00', end: '11:00' };

const read = async (cookie: string) => (await env.call<View>(cookie, 'GET', '/api/context')).body;
async function declare(cookie: string, context: StudentContext) {
  const { version } = await read(cookie);
  const saved = await env.call<View>(cookie, 'PUT', '/api/context', { version, context });
  expect(saved.status).toBe(200);
  return saved.body;
}
const slots = async (cookie: string) =>
  (await env.call<Slots>(cookie, 'GET', '/api/companion/free-slots')).body.slots
    .filter((_, index) => index < 3)
    .map((s) => `${s.start}-${s.end}`);
const confirmed = async (cookie: string) =>
  (await env.call(cookie, 'GET', '/api/schedules/confirmed')).body;
const plan = async (who: Student, id = who.conversationId) =>
  (await env.call<Turn>(who.cookie, 'GET', `/api/conversations/${id}`)).body.plan;
const chat = async (who: Student, script: Script, content: string) => {
  env.model.script = script;
  const path = `/api/conversations/${who.conversationId}/messages`;
  return (await env.call<Turn>(who.cookie, 'POST', path, { content })).body;
};
const system = () => env.model.calls.at(-1)?.[0]?.text ?? '';
const sent = () => env.companionModel.calls.at(-1)?.map((m) => m.text) ?? [];
const evaluate = (who: Student, time: string, extra: Record<string, unknown> = {}) => {
  env.clock.now = lima(15, time);
  env.companionModel.script = propose(`2027-03-15@${time}`, extra);
  return env.companion.evaluate(who.userId, 'app_open');
};

describe('API del contexto', () => {
  it('guarda, versiona, borra y aísla', async () => {
    const who = await fixtures.student();
    const other = await fixtures.student();
    expect(await read(who.cookie)).toMatchObject({ context: {}, version: 0, updatedAt: null });

    const context = { commitments: [work], afterLastClass: 'go_home' as const };
    expect(await declare(who.cookie, context)).toMatchObject({ context, version: 1 });
    expect((await read(other.cookie)).context).toEqual({});

    const stale = await env.call<Failure>(who.cookie, 'PUT', '/api/context', {
      version: 0,
      context: {},
    });
    expect([stale.status, stale.body.error.code]).toEqual([409, 'version_conflict']);

    expect((await env.call(who.cookie, 'DELETE', '/api/context')).status).toBe(204);
    expect(await read(who.cookie)).toMatchObject({ context: {}, version: 2 });
    const stored = await env.pool.query<{ data: unknown }>(
      'select data from student_context where user_id = $1',
      [who.userId],
    );
    expect(stored.rows).toEqual([{ data: {} }]);
  });

  it('exige sesión y rechaza texto libre o preferencias repetidas', async () => {
    const who = await fixtures.student();
    const put = (context: unknown, cookie = who.cookie) =>
      env.call<Failure>(cookie, 'PUT', '/api/context', { version: 0, context });
    const morning = { type: 'shift', shift: 'morning' };

    expect((await env.call('', 'GET', '/api/context')).status).toBe(401);
    expect((await put({}, '')).status).toBe(401);
    expect((await put({ notes: 'texto' })).status).toBe(400);
    expect((await put({ preferences: [morning, morning] })).body.error.code).toBe(
      'invalid_context',
    );
    expect((await read(who.cookie)).version).toBe(0);
  });
});

describe('planificación', () => {
  it('inicia las conversaciones nuevas sin tocar los borradores existentes', async () => {
    const who = await fixtures.student();
    const before = await plan(who);
    await declare(who.cookie, {
      commitments: [gym],
      availability: [{ day: 'martes', start: '09:00', end: '12:00' }],
      homePlace: 'Surco',
      afterLastClass: 'go_home',
    });
    expect(await plan(who)).toEqual(before);

    const catalogs = await env.call<{ catalogs: { id: string }[] }>(
      who.cookie,
      'GET',
      '/api/catalogs',
    );
    const created = await env.call<{ id: string }>(who.cookie, 'POST', '/api/conversations', {
      catalogId: catalogs.body.catalogs[0]?.id,
    });
    expect(await plan(who, created.body.id)).toMatchObject({
      courses: [],
      commitments: [gym],
      homePlace: 'Surco',
    });
  });

  it('nunca cambia el horario confirmado y avisa de choques y reoptimización', async () => {
    const who = await fixtures.student();
    env.clock.now = lima(15, '10:00');
    const schedule = await confirmed(who.cookie);

    const view = await declare(who.cookie, {
      commitments: [{ day: 'lunes', start: '09:00', end: '11:00', place: 'Trabajo nuevo' }],
      protectedBlocks: [rest],
    });
    expect(view.conflicts).toMatchObject([
      { day: 'lunes', block: 'commitment', classStart: '08:00', classEnd: '10:00' },
    ]);
    expect(view.reoptimization.needed).toBe(true);
    // Choque, compromiso retirado (la oficina) y compromiso nuevo.
    expect(view.reoptimization.reasons).toHaveLength(3);
    expect(await confirmed(who.cookie)).toEqual(schedule);

    const turn = await chat(who, ['Revisa tu contexto.'], '¿Qué tengo?');
    expect(turn.notices.join(' ')).toContain('choca con una clase');
  });

  it('avisa si una clase queda fuera de la disponibilidad, sin cambiar el horario', async () => {
    const who = await fixtures.student();
    env.clock.now = lima(15, '10:00');
    const schedule = await confirmed(who.cookie);

    const view = await declare(who.cookie, {
      availability: [{ day: 'lunes', start: '09:00', end: '23:00' }],
    });
    expect(view.reoptimization).toMatchObject({ needed: true });
    expect(view.reoptimization.reasons).toHaveLength(1);
    expect(view.reoptimization.reasons[0]).toContain('fuera de tu disponibilidad');
    expect(await read(who.cookie)).toEqual(view);
    expect(await confirmed(who.cookie)).toEqual(schedule);

    const turn = await chat(who, ['Revisa tu contexto.'], '¿Qué tengo?');
    expect(turn.notices.join(' ')).toContain('fuera de tu disponibilidad');
  });

  it('declarar lo mismo que ya tenía el horario no pide reoptimizar', async () => {
    const who = await fixtures.student();
    const view = await declare(who.cookie, { commitments: [work], protectedBlocks: [rest] });
    expect(view).toMatchObject({ conflicts: [], reoptimization: { needed: false } });
  });
});

describe('disponibilidad', () => {
  it('descuenta compromisos y descansos nuevos, y nunca añade tiempo', async () => {
    const who = await fixtures.student();
    env.clock.now = lima(15, '10:00');
    const before = await slots(who.cookie);
    expect(before[0]).toBe('10:00-12:00');

    await declare(who.cookie, { commitments: [gym] });
    expect((await slots(who.cookie))[0]).toBe('11:00-12:00');

    // Quitar el trabajo del contexto no libera la tarde del horario confirmado.
    await declare(who.cookie, { commitments: [], protectedBlocks: [] });
    expect(await slots(who.cookie)).toEqual(before);
  });

  it('una sugerencia abierta que ya no cabe queda obsoleta y no se puede mover encima', async () => {
    const who = await fixtures.student();
    expect(await evaluate(who, '10:00')).toEqual({ status: 'suggested' });
    const [item] = await fixtures.recommendations(who.cookie);
    const decide = (body: object) =>
      env.call<Failure>(
        who.cookie,
        'POST',
        `/api/recommendations/${item?.id ?? ''}/decision`,
        body,
      );

    await declare(who.cookie, { protectedBlocks: [{ ...gym, start: '11:00', end: '12:00' }] });
    expect((await decide({ action: 'modify', start: '11:00' })).body.error.code).toBe(
      'does_not_fit',
    );

    await declare(who.cookie, { commitments: [gym] });
    expect((await fixtures.recommendations(who.cookie))[0]?.status).toBe('obsolete');
    expect((await decide({ action: 'accept' })).status).toBe(409);
  });
});

describe('disponibilidad semanal declarada', () => {
  const monday = (start: string, end: string) => ({ day: 'lunes' as const, start, end });
  const post = (who: Student, id: string, body: object) =>
    env.call<Failure>(who.cookie, 'POST', `/api/recommendations/${id}/decision`, body);
  const at = async (time: string) => {
    const who = await fixtures.student();
    env.clock.now = lima(15, time);
    return who;
  };

  it('recorta los espacios sin ampliarlos, y sin declararla no cambia nada', async () => {
    const who = await at('10:00');
    const before = await slots(who.cookie);

    await declare(who.cookie, {
      availability: [monday('06:00', '23:00'), { day: 'martes', start: '06:00', end: '23:00' }],
    });
    // Más amplia que el horario confirmado: la clase, el descanso y el trabajo siguen fuera.
    expect((await slots(who.cookie)).slice(0, 2)).toEqual(before.slice(0, 2));

    await declare(who.cookie, {
      availability: [monday('10:30', '11:30'), monday('19:00', '20:00')],
    });
    expect(await slots(who.cookie)).toEqual(['10:30-11:30', '19:00-20:00']);

    await declare(who.cookie, { availability: [] });
    expect(await slots(who.cookie)).toEqual([]);

    await declare(who.cookie, { afterLastClass: 'go_home' });
    expect(await slots(who.cookie)).toEqual(before);
  });

  it('genera dentro de ella, en la proactividad y en el chat', async () => {
    const who = await at('10:00');
    await declare(who.cookie, { availability: [monday('11:00', '12:00')] });
    // El tramo ya no sigue a la clase: hace falta otro motivo para sugerir.
    await env.call(who.cookie, 'POST', '/api/tasks', { title: 'Informe' });

    const [outside] = propose('2027-03-15@10:00');
    const rejected = await chat(who, [outside as Step, 'No encontré sitio.'], '¿Qué hago?');
    expect(rejected.recommendations).toEqual([]);

    env.companionModel.script = propose('2027-03-15@11:00', { minutes: 45 });
    expect(await env.companion.evaluate(who.userId, 'app_open')).toEqual({ status: 'suggested' });
    expect((await fixtures.recommendations(who.cookie))[0]).toMatchObject({
      start: '11:00',
      minutes: 45,
    });
  });

  it('solo deja modificar y aceptar dentro de ella', async () => {
    const who = await at('10:00');
    await evaluate(who, '10:00');
    const id = (await fixtures.recommendations(who.cookie))[0]?.id ?? '';
    await declare(who.cookie, { availability: [monday('10:00', '11:30')] });

    for (const change of [{ start: '11:00' }, { minutes: 105 }]) {
      const result = await post(who, id, { action: 'modify', ...change });
      expect(result.body.error.code).toBe('does_not_fit');
    }
    expect((await post(who, id, { action: 'modify', minutes: 90 })).status).toBe(200);
    expect((await post(who, id, { action: 'accept' })).status).toBe(200);

    // Ya aceptada: tampoco se puede mover fuera.
    const moved = await post(who, id, { action: 'modify', start: '11:00' });
    expect(moved.body.error.code).toBe('does_not_fit');
  });

  it('una abierta que queda fuera se vuelve obsoleta y no se puede aceptar', async () => {
    const who = await at('10:00');
    await evaluate(who, '10:00');
    const id = (await fixtures.recommendations(who.cookie))[0]?.id ?? '';

    await declare(who.cookie, { availability: [monday('10:30', '12:00')] });
    expect((await fixtures.recommendations(who.cookie))[0]?.status).toBe('obsolete');
    expect((await post(who, id, { action: 'accept' })).body.error.code).toBe(
      'recommendation_closed',
    );
  });
});

describe('acompañamiento', () => {
  it('entrega lo declarado al mismo agente sin llamadas de más', async () => {
    const who = await fixtures.student();
    await declare(who.cookie, {
      activities: { physical: { interest: 'yes' } },
      afterLastClass: 'go_home',
    });
    const calls = env.companionModel.calls.length;

    expect(await evaluate(who, '10:00', { kind: 'physical', title: 'Caminar un rato' })).toEqual({
      status: 'suggested',
    });
    // La propuesta y el cierre: igual que sin contexto.
    expect(env.companionModel.calls.length - calls).toBe(2);
    const message = sent().find((text) => text.startsWith('{')) ?? '';
    expect(message).toContain('"interesa":["physical"]');
    expect(message).toContain('"trasSuUltimaClaseSuele":"volver a casa"');
    expect(message).toContain('"despuesDeSuUltimaClase":true');
    expect((await fixtures.recommendations(who.cookie))[0]?.kind).toBe('physical');
  });

  it('no sugiere lo que declaró que no le interesa, y retira lo ya sugerido', async () => {
    const who = await fixtures.student();
    await declare(who.cookie, { activities: { study: { interest: 'no' } } });
    expect(await evaluate(who, '10:00')).toEqual({ status: 'nothing' });
    expect(await fixtures.recommendations(who.cookie)).toEqual([]);

    const other = await fixtures.student();
    await evaluate(other, '10:00');
    await declare(other.cookie, { activities: { study: { interest: 'no' } } });
    expect((await fixtures.recommendations(other.cookie))[0]?.status).toBe('obsolete');
  });

  it('la duración declarada prevalece sobre la propuesta', async () => {
    const who = await fixtures.student();
    await declare(who.cookie, { activities: { study: { interest: 'yes', minutes: 30 } } });
    await evaluate(who, '10:00', { minutes: 90 });
    expect((await fixtures.recommendations(who.cookie))[0]?.minutes).toBe(30);
  });

  it('descarta lo generado con un contexto que cambió entretanto', async () => {
    const who = await fixtures.student();
    const generate = env.companionModel._generate.bind(env.companionModel);
    let changed = false;
    env.companionModel._generate = async (messages) => {
      if (!changed) {
        changed = true;
        await declare(who.cookie, { activities: { rest: { interest: 'yes' } } });
      }
      return generate(messages);
    };
    try {
      expect(await evaluate(who, '10:00')).toEqual({ status: 'stale' });
    } finally {
      env.companionModel._generate = generate;
    }
    expect(await fixtures.recommendations(who.cookie)).toEqual([]);
  });
});

describe('conversación', () => {
  it('conoce el contexto vigente; lo que se diga en el momento no se guarda', async () => {
    const who = await fixtures.student();
    env.clock.now = lima(15, '10:00');
    await chat(who, ['Hola.'], 'Hola');
    expect(system()).not.toContain('Contexto declarado');

    const saved = await declare(who.cookie, {
      commitments: [gym],
      activities: { leisure: { interest: 'no' } },
    });
    await chat(who, ['Que descanses.'], 'Hoy me voy a casa');
    expect(system()).toContain('Contexto declarado');
    expect(system()).toContain('"noSugerir":["leisure"]');
    expect(await read(who.cookie)).toMatchObject({ version: saved.version });
  });

  it('atiende lo que el estudiante pide ahora aunque declarara que no le interesa', async () => {
    const who = await fixtures.student();
    env.clock.now = lima(15, '10:00');
    await declare(who.cookie, { activities: { leisure: { interest: 'no' } } });
    const [step] = propose('2027-03-15@10:00', { kind: 'leisure', title: 'Ver una película' });
    const turn = await chat(
      who,
      [step as Step, 'Te dejo la opción.'],
      'Hoy quiero ver una película',
    );

    expect(turn.recommendations).toMatchObject([{ kind: 'leisure', status: 'active' }]);
    expect((await fixtures.recommendations(who.cookie))[0]?.status).toBe('active');
  });
});
