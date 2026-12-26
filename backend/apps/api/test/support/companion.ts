/** Escenario común del acompañamiento. */
import type { AgentService } from '../../src/modules/agent/service.js';
import type { RecommendationView } from '../../src/modules/companion/service.js';
import { course, section, session } from './extraction.js';
import type { createIntegrationApp } from './integration-app.js';
import type { Script } from './scripted-model.js';

type Env = Awaited<ReturnType<typeof createIntegrationApp>>;
type Turn = Awaited<ReturnType<AgentService['send']>>;

/** 2027-03-15 es lunes. */
export const lima = (day: number, time: string) =>
  new Date(`2027-03-${String(day)}T${time}:00-05:00`);
export const PERIOD = { enabled: true, periodStart: '2027-03-01', periodEnd: '2027-07-31' };

const catalog = {
  courses: [
    course({
      code: 'ZZ101',
      sections: [section({ sessions: [session({ day: 'Lunes', start: '08:00', end: '10:00' })] })],
    }),
  ],
};

export const propose = (slotId: string, extra: Record<string, unknown> = {}): Script => [
  {
    tool: 'propose_activity',
    args: {
      slotId,
      kind: 'study',
      title: 'Repasar ZZ101',
      reason: 'Si te quedas después de clase, podrías repasar.',
      minutes: 45,
      ...extra,
    },
  },
  'Hecho.',
];

let users = 0;

export function companionFixtures(env: Env) {
  /** Un estudiante con horario confirmado: lunes 08–10 clase, 12–13 descanso, 14–18 trabajo. */
  async function student(settings: object | null = PERIOD) {
    users += 1;
    const cookie = await env.signUp(`persona${String(users)}@example.com`);
    const catalogId = await env.createCatalog(cookie, catalog);
    const read = await env.call<{ courses: { id: string }[] }>(
      cookie,
      'GET',
      `/api/catalogs/${catalogId}`,
    );
    const { body } = await env.call<{ id: string }>(cookie, 'POST', '/api/conversations', {
      catalogId,
    });
    env.model.script = [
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
    const turn = await env.call<Turn>(cookie, 'POST', `/api/conversations/${body.id}/messages`, {
      content: 'configura',
    });
    const runId = turn.body.run?.id;
    const confirmed = await env.call<{ id: string }>(cookie, 'POST', '/api/schedules/confirm', {
      runId,
      rank: 1,
      acceptUnverifiedTravel: true,
    });
    const userId = (
      await env.pool.query<{ user_id: string }>(
        'select user_id from confirmed_schedule where id = $1',
        [confirmed.body.id],
      )
    ).rows[0]?.user_id as string;
    if (settings) await env.call(cookie, 'PUT', '/api/companion', settings);
    return { cookie, userId, conversationId: body.id, scheduleId: confirmed.body.id, runId };
  }

  const recommendations = async (cookie: string) =>
    (
      await env.call<{ recommendations: RecommendationView[] }>(
        cookie,
        'GET',
        '/api/recommendations',
      )
    ).body.recommendations;

  return { student, recommendations };
}
