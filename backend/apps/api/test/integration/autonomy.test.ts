/** Las sugerencias son opcionales: no presumen dónde está el estudiante ni lo obligan a nada. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AUTONOMY } from '../../src/modules/agent/identity.js';
import type { AgentService } from '../../src/modules/agent/service.js';
import { companionFixtures, lima, propose } from '../support/companion.js';
import { createIntegrationApp } from '../support/integration-app.js';
import type { Script } from '../support/scripted-model.js';

type Env = Awaited<ReturnType<typeof createIntegrationApp>>;
type Turn = Awaited<ReturnType<AgentService['send']>>;

const PRESUMPTUOUS = 'Ya que estás en la universidad, puedes estudiar sin desplazarte.';
// Más de 80 caracteres: debe guardarse entera.
const CONDITIONAL =
  'Si decides quedarte en la universidad después de clase, podrías aprovechar parte de este espacio para repasar ZZ101.';

let env: Env;
let fixtures: ReturnType<typeof companionFixtures>;

beforeAll(async () => {
  env = await createIntegrationApp();
  fixtures = companionFixtures(env);
});
afterAll(async () => {
  await env.close();
});

const chat = async (
  who: { cookie: string; conversationId: string },
  script: Script,
  content: string,
) => {
  env.model.script = script;
  const path = `/api/conversations/${who.conversationId}/messages`;
  return (await env.call<Turn>(who.cookie, 'POST', path, { content })).body;
};
const system = (model: Env['model']) => model.calls.at(-1)?.[0]?.text ?? '';

describe('autonomía del estudiante', () => {
  it.each([
    ['conserva una justificación condicional', CONDITIONAL, CONDITIONAL],
    [
      'sustituye una que presume dónde está',
      PRESUMPTUOUS,
      'Si decides quedarte un rato después de clase, podrías aprovechar parte de este espacio.',
    ],
  ])('proactiva: %s', async (_name, reason, stored) => {
    const who = await fixtures.student();
    env.clock.now = lima(15, '10:00');
    env.companionModel.script = propose('2027-03-15@10:00', { reason });
    expect(await env.companion.evaluate(who.userId, 'app_open')).toEqual({ status: 'suggested' });

    const [item] = await fixtures.recommendations(who.cookie);
    expect(item?.reason).toBe(stored);
    // La duración y la hora estructuradas no cambian por la redacción.
    expect(item).toMatchObject({ start: '10:00', minutes: 45, status: 'active' });
    expect(system(env.companionModel)).toContain(AUTONOMY);
  });

  it('chat: aplica la misma comprobación a lo que se registra', async () => {
    const who = await fixtures.student();
    env.clock.now = lima(15, '10:00');
    const [step] = propose('2027-03-15@10:00', { reason: PRESUMPTUOUS });
    const turn = await chat(who, [step as Script[number], 'Te dejo una opción.'], '¿Qué hago?');

    expect(turn.recommendations).toHaveLength(1);
    expect(turn.recommendations[0]?.reason).not.toContain('desplazarte');
    expect(system(env.model)).toContain(AUTONOMY);
  });

  it('una intención del momento no se vuelve preferencia ni restricción', async () => {
    const who = await fixtures.student();
    env.clock.now = lima(15, '10:00');
    const before = await env.call<Turn>(
      who.cookie,
      'GET',
      `/api/conversations/${who.conversationId}`,
    );
    const turn = await chat(who, ['Vale, que descanses.'], 'Me voy a casa a descansar.');

    expect(turn.recommendations).toEqual([]);
    expect(turn.plan).toEqual(before.body.plan);
    expect((await env.call(who.cookie, 'GET', '/api/companion/profile')).body).toMatchObject({
      preferences: [],
      durations: [],
    });
    expect(system(env.model)).toContain('no la registres con update_plan');

    // En el turno siguiente el modelo todavía la tiene presente.
    await chat(who, ['De acuerdo.'], '¿Algo más?');
    expect(env.model.calls.at(-1)?.map((m) => m.text)).toContain('Me voy a casa a descansar.');
  });
});
