/**
 * Personalización con Gemini real y datos sintéticos: el mismo escenario sin historial y con él.
 * El horario y el historial se preparan con un modelo guionizado; las decisiones pasan por la API.
 * Requiere `pnpm db:up`; usa una base desechable. No forma parte de `pnpm test`.
 *
 * Salida: 0 si todo pasa, 1 si algo falla, 2 si falta la API key.
 */
import { ChatGoogle } from '@langchain/google';
import { setTimeout } from 'node:timers/promises';
import { createAgentRunner, type AgentRunner } from '../src/modules/agent/runner.js';
import type { AgentService } from '../src/modules/agent/service.js';
import type { Profile } from '../src/modules/companion/profile.js';
import { companionFixtures, lima, propose } from '../test/support/companion.js';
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
const history = new ScriptedModel();
let companionRunner: AgentRunner = createAgentRunner(history);
let chatRunner: AgentRunner | null = null;
const env = await createIntegrationApp({}, undefined, {
  runner: (input) => companionRunner(input),
});
const fixtures = companionFixtures(env);
// El chat usa el modelo guionizado de la app para preparar y el real para la consulta.
const chatEnv = await createIntegrationApp({
  runner: (input) => (chatRunner ?? createAgentRunner(chatEnv.model))(input),
});

let failures = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'OK    ' : 'FALLO '} ${name}${ok || !detail ? '' : `: ${detail}`}`);
};

type Student = Awaited<ReturnType<typeof fixtures.student>>;
type Action = { action: string; minutes?: number };

const addTask = async (who: Student, app = env) =>
  (
    await app.call<{ id: string }>(who.cookie, 'POST', '/api/tasks', {
      title: 'Informe de laboratorio de Algoritmos',
    })
  ).body.id;

/** Tres lunes de historial: el guion propone y el estudiante decide por la API. */
async function teach(
  who: Student,
  at: string,
  proposal: Record<string, unknown>,
  actions: Action[],
  app = env,
  script = history,
) {
  for (const day of ['01', '08', '15']) {
    app.clock.now = new Date(`2027-03-${day}T${at}:00-05:00`);
    script.script = propose(`2027-03-${day}@${at}`, proposal);
    await app.companion.evaluate(who.userId, 'app_open');
    const [latest] = await companionFixtures(app).recommendations(who.cookie);
    for (const body of actions) {
      await app.call(who.cookie, 'POST', `/api/recommendations/${latest?.id ?? ''}/decision`, body);
    }
  }
}

let asked = 0;
async function ask(label: string, who: Student, at: string) {
  if (asked++ > 0) await setTimeout(PAUSE_MS);
  env.clock.now = lima(22, at);
  companionRunner = real;
  const learned = (await env.call<Profile>(who.cookie, 'GET', '/api/companion/profile')).body;
  const before = (await fixtures.recommendations(who.cookie)).length;
  const startedAt = performance.now();
  const result = await env.companion.evaluate(who.userId, 'app_open');
  const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
  companionRunner = createAgentRunner(history);
  const { rows } = await env.pool.query<{ model_calls: number }>(
    'select model_calls from companion_evaluation where user_id = $1 order by attempted_at desc limit 1',
    [who.userId],
  );
  const list = await fixtures.recommendations(who.cookie);
  const suggestion = list.length > before ? list[0] : undefined;
  console.log(`\n> ${label} (${seconds} s, ${String(rows[0]?.model_calls)} llamadas al modelo)`);
  console.log(
    `  aprendido: ${[...learned.durations, ...learned.preferences].map((p) => p.description).join(' · ') || 'nada'}`,
  );
  console.log(
    suggestion
      ? `  sugiere: [${suggestion.kind}] ${suggestion.title}, ${String(suggestion.minutes)} min: ${suggestion.reason}`
      : `  sin sugerencia (${result.status})`,
  );
  check(`${label}: responde`, result.status === 'suggested' || result.status === 'nothing');
  return suggestion;
}

try {
  const fresh = await fixtures.student();
  await addTask(fresh);
  await ask('pendiente, sin historial', fresh, '10:30');

  const shortener = await fixtures.student();
  const taskId = await addTask(shortener);
  await teach(shortener, '10:30', { kind: 'task', taskId, minutes: 90 }, [
    { action: 'modify', minutes: 30 },
    { action: 'accept' },
  ]);
  const adapted = await ask('pendiente, tras acortar tres veces a 30 min', shortener, '10:30');
  check('aplica la duración aprendida', adapted?.kind !== 'task' || adapted.minutes === 30);

  const newcomer = await fixtures.student();
  await ask('día largo, sin historial', newcomer, '18:00');
  const rester = await fixtures.student();
  await teach(rester, '18:00', { kind: 'rest', title: 'Descanso', minutes: 30 }, [
    { action: 'accept' },
  ]);
  await ask('día largo, tras aceptar descanso tres veces', rester, '18:00');

  const refuser = await fixtures.student();
  await addTask(refuser);
  await teach(refuser, '10:30', { kind: 'study', minutes: 60 }, [{ action: 'dismiss' }]);
  await ask('pendiente, tras descartar estudio tres veces', refuser, '10:30');

  // Lo pedido en el chat prevalece sobre lo aprendido.
  const chatFixtures = companionFixtures(chatEnv);
  const student = await chatFixtures.student();
  await teach(
    student,
    '10:30',
    { kind: 'study', minutes: 90 },
    [{ action: 'modify', minutes: 30 }],
    chatEnv,
    chatEnv.companionModel,
  );
  chatEnv.clock.now = lima(22, '10:30');
  await setTimeout(PAUSE_MS);
  chatRunner = real;
  const turn = await chatEnv.call<Awaited<ReturnType<AgentService['send']>>>(
    student.cookie,
    'POST',
    `/api/conversations/${student.conversationId}/messages`,
    { content: 'Ahora quiero repasar ZZ101 durante 60 minutos. Proponlo.' },
  );
  const [proposed] = turn.body.recommendations;
  console.log(`\n> chat pide 60 min habiendo aprendido 30 (${JSON.stringify(turn.body.usage)})`);
  console.log(turn.body.reply.replace(/^/gm, '  | '));
  check('lo pedido prevalece', proposed?.minutes === 60, JSON.stringify(proposed));

  await env.call(shortener.cookie, 'DELETE', '/api/companion/profile');
  const cleared = (await env.call<Profile>(shortener.cookie, 'GET', '/api/companion/profile')).body;
  check('restablecer vacía el perfil', cleared.durations.length + cleared.preferences.length === 0);
} catch (error) {
  failures += 1;
  const message = error instanceof Error ? error.message : String(error);
  console.log(`FALLO  ${message.replaceAll(apiKey, '[oculta]')}`);
} finally {
  await env.close();
  await chatEnv.close();
}

console.log(
  `\nModelo: ${model}. ${failures === 0 ? 'Todo correcto' : `${String(failures)} fallos`}`,
);
process.exitCode = failures > 0 ? 1 : 0;
