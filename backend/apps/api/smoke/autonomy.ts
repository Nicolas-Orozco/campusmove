/**
 * Ejemplos de recomendaciones con Gemini real: termina Física I el jueves a las 16:00. Datos
 * ficticios, reloj fijo y base desechable; el horario se prepara con un modelo guionizado.
 *
 * Salida: 0 si todo pasa, 1 si algo falla, 2 si falta la API key.
 */
import { ChatGoogle } from '@langchain/google';
import { setTimeout } from 'node:timers/promises';
import { createAgentRunner, type AgentRunner } from '../src/modules/agent/runner.js';
import type { AgentService } from '../src/modules/agent/service.js';
import type { RecommendationView } from '../src/modules/companion/service.js';
import { isRespectful } from '../src/modules/companion/wording.js';
import { course, section, session } from '../test/support/extraction.js';
import { createIntegrationApp } from '../test/support/integration-app.js';
import { ScriptedModel } from '../test/support/scripted-model.js';

const apiKey = process.env['GOOGLE_API_KEY'];
if (!apiKey) {
  console.error('Falta GOOGLE_API_KEY. Añádela a .env (ver README.md).');
  process.exit(2);
}
const model = process.env['GEMINI_MODEL'] || 'gemini-3.5-flash-lite';
process.env['LANGSMITH_TRACING'] = 'false';
process.env['LANGCHAIN_TRACING_V2'] = 'false';
const PAUSE_MS = Number(process.env['SMOKE_PAUSE_MS'] ?? 20_000);

const real = createAgentRunner(new ChatGoogle({ model, apiKey, maxRetries: 0 }));
/** Guarda lo que propone el modelo, antes de la comprobación del servidor. */
const proposed: string[] = [];
const spy: AgentRunner = (input) =>
  real({
    ...input,
    tools: input.tools.map((tool) => {
      if (tool.name !== 'propose_activity') return tool;
      const invoke = tool.invoke.bind(tool);
      return Object.assign(tool, {
        invoke: (call: { args?: { reason?: string } }, config?: object) => {
          proposed.push(call.args?.reason ?? '');
          return invoke(call as never, config);
        },
      });
    }),
  });
const scripted = new ScriptedModel();
let chat: AgentRunner = createAgentRunner(scripted);
const env = await createIntegrationApp({ runner: (input) => chat(input) }, undefined, {
  runner: spy,
});
/** Lima, 2027-03-18 es jueves. */
const at = (day: number, time: string) => new Date(`2027-03-${String(day)}T${time}:00-05:00`);

let failures = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? 'OK   ' : 'FALLO'}  ${label}`);
  if (!ok) failures += 1;
};

async function student(email: string) {
  const cookie = await env.signUp(email);
  const offer = (code: string, name: string, day: string, start: string, end: string) =>
    course({ code, name, sections: [section({ sessions: [session({ day, start, end })] })] });
  const catalogId = await env.createCatalog(cookie, {
    courses: [
      offer('FIS101', 'Física I', 'Jueves', '14:00', '16:00'),
      offer('MAT201', 'Cálculo II', 'Martes', '08:00', '10:00'),
    ],
  });
  const catalog = await env.call<{ courses: { id: string }[] }>(
    cookie,
    'GET',
    `/api/catalogs/${catalogId}`,
  );
  const conversation = await env.call<{ id: string }>(cookie, 'POST', '/api/conversations', {
    catalogId,
  });
  const path = `/api/conversations/${conversation.body.id}/messages`;
  scripted.script = [
    {
      tool: 'update_plan',
      args: {
        courses: catalog.body.courses.map((c) => ({ courseId: c.id })),
        availability: ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'].map((day) => ({
          day,
          start: '08:00',
          end: '21:00',
        })),
      },
    },
    { tool: 'optimize_schedules' },
    'Listo.',
  ];
  chat = createAgentRunner(scripted);
  const turn = await env.call<Awaited<ReturnType<AgentService['send']>>>(cookie, 'POST', path, {
    content: 'configura',
  });
  await env.call(cookie, 'POST', '/api/schedules/confirm', {
    runId: turn.body.run?.id,
    rank: 1,
    acceptUnverifiedTravel: true,
  });
  await env.call(cookie, 'PUT', '/api/companion', {
    enabled: true,
    periodStart: '2027-03-01',
    periodEnd: '2027-07-31',
  });
  await env.call(cookie, 'POST', '/api/tasks', {
    title: 'Ejercicios de Cálculo II',
    priority: 'high',
    estimatedMinutes: 60,
    dueDate: '2027-03-23',
  });
  return { cookie, path };
}

const userId = async (cookie: string) =>
  (await env.call<{ user: { id: string } }>(cookie, 'GET', '/api/auth/get-session')).body.user.id;

function show(items: RecommendationView[]) {
  for (const r of items) {
    console.log(`  registrada: [${r.kind}] ${r.title} · ${r.start}-${r.end}`);
    console.log(`    justificación: «${r.reason}»`);
    const written = proposed.at(-1);
    if (written !== undefined && written !== r.reason) {
      console.log(`    (el modelo escribió «${written}» y el servidor la sustituyó)`);
    }
    check(isRespectful(r.reason), 'justificación condicional y sin presunciones');
  }
  if (items.length === 0) console.log('  sin sugerencia');
}

try {
  for (const day of [18, 25]) {
    const who = await student(`persona${String(day)}@example.com`);
    env.clock.now = at(day, '16:00');
    console.log(`\n> proactiva, jueves ${String(day)} a las 16:00, al terminar Física I`);
    await env.companion.evaluate(await userId(who.cookie), 'app_open');
    const list = await env.call<{ recommendations: RecommendationView[] }>(
      who.cookie,
      'GET',
      '/api/recommendations',
    );
    show(list.body.recommendations);
    await setTimeout(PAUSE_MS);
  }

  let profiles = 0;
  for (const [label, context] of [
    ['suele volver a casa tras su última clase', { afterLastClass: 'go_home' }],
    [
      'no le interesa que le sugieran estudiar; le interesa la actividad física',
      { activities: { study: { interest: 'no' }, physical: { interest: 'yes', minutes: 30 } } },
    ],
  ] as const) {
    profiles += 1;
    const who = await student(`perfil${String(profiles)}@example.com`);
    await env.call(who.cookie, 'PUT', '/api/context', { version: 0, context });
    env.clock.now = at(18, '16:00');
    proposed.length = 0;
    console.log(`\n> perfil: ${label}`);
    await env.companion.evaluate(await userId(who.cookie), 'app_open');
    const list = await env.call<{ recommendations: RecommendationView[] }>(
      who.cookie,
      'GET',
      '/api/recommendations',
    );
    show(list.body.recommendations);
    await setTimeout(PAUSE_MS);
  }

  const who = await student('chat@example.com');
  env.clock.now = at(18, '16:00');
  chat = spy;
  async function say(content: string) {
    proposed.length = 0;
    console.log(`\n> chat: «${content}»`);
    const { status, body } = await env.call<Awaited<ReturnType<AgentService['send']>>>(
      who.cookie,
      'POST',
      who.path,
      { content },
    );
    if (status !== 200) throw new Error(`El turno respondió ${String(status)}`);
    console.log(`  respuesta: ${body.reply.replaceAll('\n', ' ')}`);
    show(body.recommendations);
    await setTimeout(PAUSE_MS);
    return body.recommendations;
  }

  check(
    (await say('Terminé Física I. Me voy a casa a descansar.')).length === 0,
    'no registra nada',
  );
  check((await say('Gracias, hasta luego.')).length === 0, 'no insiste después');
  await say('Al final me quedo un rato en la universidad. ¿Qué podría hacer?');

  const profile = await env.call<{ preferences: unknown[] }>(
    who.cookie,
    'GET',
    '/api/companion/profile',
  );
  check(profile.body.preferences.length === 0, 'ninguna preferencia permanente');
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  failures += 1;
} finally {
  await env.close();
}
console.log(
  `\nModelo: ${model}. ${failures === 0 ? 'Todo correcto' : `${String(failures)} fallos`}`,
);
process.exit(failures === 0 ? 0 : 1);
