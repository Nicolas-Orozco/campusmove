/**
 * Recorrido completo por la API real: importación, preferencias, optimización, confirmación,
 * acompañamiento y aprendizaje. El modelo se sustituye donde no se pida Gemini, y cada paso dice
 * de dónde salen sus datos.
 */
import type { ClientTool } from '@langchain/core/tools';
import { createApp } from '../src/app.js';
import type { Database } from '../src/db/client.js';
import { createAgentRunner, type AgentRunner } from '../src/modules/agent/runner.js';
import { createAgentService } from '../src/modules/agent/service.js';
import { createAuth } from '../src/modules/auth/auth.js';
import { addDays, localTime, toInstant, weekday } from '../src/modules/companion/clock.js';
import { createCompanionService } from '../src/modules/companion/service.js';
import type { Extractor } from '../src/modules/enrollment-import/extractor.js';
import { createContextService } from '../src/modules/context/service.js';
import { createImportService } from '../src/modules/enrollment-import/service.js';
import { createEnginePool } from '../src/modules/scheduling/engine-pool.js';
import { createRunService } from '../src/modules/scheduling/runs.js';
import { createSchedulingService } from '../src/modules/scheduling/service.js';
import * as data from './data.js';

export interface DemoOptions {
  db: Database;
  secret: string;
  now?: Date;
  /** Gemini para la extracción y para la última sugerencia; sin él, todo es precargado o simulado. */
  live?: { extractor: Extractor; model: Parameters<typeof createAgentRunner>[0] };
  log?: (line: string) => void;
}

const invoke = async (tools: ClientTool[], name: string, args: object) => {
  const tool = tools.find((t) => t.name === name);
  if (!tool) throw new Error(`Falta la herramienta ${name}`);
  await tool.invoke(args);
};

/** Ocupa el lugar del modelo en la proactividad: propone estudiar 60 minutos en el espacio dado. */
const simulatedSuggestion: AgentRunner = async ({ tools, message }) => {
  const { espacio } = JSON.parse(message) as { espacio: { slotId: string } };
  await invoke(tools, 'propose_activity', {
    slotId: espacio.slotId,
    kind: 'study',
    title: 'Avanzar el informe de Bases de Datos',
    reason: 'Si decides dedicarle un rato, podrías avanzar este pendiente.',
    minutes: 60,
  });
  return { text: 'Hecho.', modelCalls: 0, toolCalls: 1 };
};

export async function runDemo({ db, secret, now = new Date(), live, log = () => {} }: DemoOptions) {
  const clock = { now };
  const engines = createEnginePool();
  const imports = createImportService({
    db,
    extractor: live?.extractor ?? (() => Promise.resolve(data.extraction)),
  });
  const scheduling = createSchedulingService({
    getCatalog: (userId, id) => imports.getCatalog(userId, id),
    engine: engines.run,
  });
  const companionWith = (runner: AgentRunner) =>
    createCompanionService({ db, runner, now: () => clock.now });
  const companion = companionWith(simulatedSuggestion);
  const runs = createRunService({ db, listCatalogs: (userId) => imports.listCatalogs(userId) });

  let courseIds: string[] = [];
  const agent = createAgentService({
    db,
    getCatalog: (userId, id) => imports.getCatalog(userId, id),
    scheduling,
    runs,
    // Ocupa el lugar del modelo: entrega las preferencias de la demo y pide optimizar.
    runner: async ({ tools }) => {
      await invoke(tools, 'update_plan', {
        ...data.plan,
        courses: courseIds.map((courseId) => ({ courseId })),
      });
      await invoke(tools, 'optimize_schedules', {});
      return { text: 'Listo.', modelCalls: 0, toolCalls: 2 };
    },
  });
  const app = createApp({
    checkDatabase: () => Promise.resolve(true),
    auth: createAuth({ db, secret, baseURL: 'http://localhost:3000', trustedOrigins: [] }),
    imports,
    scheduling,
    agent,
    runs,
    companion,
    context: createContextService(db),
    publicOrigin: 'http://localhost:3000',
  });

  let cookie = '';
  async function call<T>(method: string, path: string, body?: object | FormData): Promise<T> {
    const form = body instanceof FormData;
    const response = await app.request(path, {
      method,
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        ...(!form && { 'content-type': 'application/json' }),
      },
      ...(body && { body: form ? body : JSON.stringify(body) }),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`${method} ${path} → ${String(response.status)} ${text}`);
    cookie ||= response.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
    return (text ? JSON.parse(text) : null) as T;
  }

  try {
    const { user } = await call<{ user: { id: string } }>(
      'POST',
      '/api/auth/sign-up/email',
      data.DEMO_USER,
    );

    const form = new FormData();
    form.set('text', data.renderMaterial(data.extraction));
    const imported = await call<{ id: string; version: number }>('POST', '/api/imports', form);
    log(`[${live ? 'GEMINI' : 'PRECARGADO'}] Importación: borrador extraído de la oferta`);
    const { catalogId } = await call<{ catalogId: string }>(
      'POST',
      `/api/imports/${imported.id}/confirm`,
      { version: imported.version },
    );
    const catalog = await call<{ courses: { id: string }[] }>('GET', `/api/catalogs/${catalogId}`);
    courseIds = catalog.courses.map((c) => c.id);
    log(`[REAL] Catálogo validado y confirmado: ${String(courseIds.length)} cursos`);

    const conversation = await call<{ id: string }>('POST', '/api/conversations', { catalogId });
    const turn = await call<{
      run: { id: string; result: { alternatives: { score: number; travelVerified: boolean }[] } };
    }>('POST', `/api/conversations/${conversation.id}/messages`, {
      content: 'Arma mi horario con mis preferencias',
    });
    const [best] = turn.run.result.alternatives;
    if (!best) throw new Error('El motor no encontró un horario con estos datos.');
    log('[PRECARGADO] Preferencias, trabajo, almuerzo y traslados (sin modelo)');
    log(
      `[REAL] Optimización: ${String(turn.run.result.alternatives.length)} alternativas; la primera ` +
        `puntúa ${String(best.score)}, traslados ${best.travelVerified ? '' : 'no '}verificados`,
    );
    await call('POST', '/api/schedules/confirm', {
      runId: turn.run.id,
      rank: 1,
      acceptUnverifiedTravel: true,
    });
    log('[REAL] Horario confirmado (no es la matrícula oficial)');

    const today = localTime(now).date;
    await call('PUT', '/api/companion', {
      enabled: true,
      periodStart: addDays(today, -60),
      periodEnd: addDays(today, 120),
    });
    for (const { dueInDays, ...task } of data.tasks) {
      await call('POST', '/api/tasks', { ...task, dueDate: addDays(today, dueInDays) });
    }
    log('[REAL] Acompañamiento activado y pendientes creados');

    // Domingos pasados: día sin clases ni trabajo, así hay espacio con cualquier horario.
    const daysSinceSunday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 7) % 7 || 7;
    const lastSunday = addDays(today, -daysSinceSunday);
    if (weekday(lastSunday) !== 'domingo') throw new Error('Fecha de demostración mal calculada.');

    /** Evalúa en una fecha pasada y devuelve la sugerencia creada. */
    async function suggest(weeksAgo: number, service = companion) {
      clock.now = toInstant(addDays(lastSunday, -7 * weeksAgo), 10 * 60);
      const result = await service.evaluate(user.id, 'app_open');
      if (result.status !== 'suggested') return { result, item: undefined };
      const list = await call<{
        recommendations: {
          id: string;
          kind: string;
          date: string;
          minutes: number;
          status: string;
        }[];
      }>('GET', '/api/recommendations');
      return { result, item: list.recommendations.find((r) => r.status === 'active') };
    }

    for (const weeksAgo of [3, 2, 1]) {
      const { item } = await suggest(weeksAgo);
      if (!item) throw new Error('No se generó la sugerencia de ejemplo.');
      await call('POST', `/api/recommendations/${item.id}/decision`, {
        action: 'modify',
        minutes: 30,
      });
      log(
        `[PRECARGADO] ${item.date}: sugerencia simulada de ${String(item.minutes)} min; ` +
          'el estudiante la deja en 30',
      );
    }
    const profile = await call<{ durations: { kind: string; minutes: number }[] }>(
      'GET',
      '/api/companion/profile',
    );
    log(`[REAL] Perfil aprendido: ${JSON.stringify(profile.durations)}`);

    const final = await suggest(0, live ? companionWith(createAgentRunner(live.model)) : companion);
    if (!final.item) {
      log(`[GEMINI] El modelo no sugirió nada (${final.result.status}); es una respuesta válida`);
    } else {
      const { kind, minutes } = final.item;
      // La duración aprendida es por categoría: el modelo puede elegir otra.
      const adapted = profile.durations.some((d) => d.kind === kind);
      log(
        `[${live ? 'GEMINI' : 'SIMULADO'}] Nueva sugerencia de tipo «${kind}», ${String(minutes)} min; ` +
          (adapted
            ? '[REAL] con la duración aprendida'
            : 'sin adaptar: no hay duración aprendida para ese tipo'),
      );
    }

    return {
      catalogCourses: courseIds.length,
      alternatives: turn.run.result.alternatives.length,
      travelVerified: best.travelVerified,
      durations: profile.durations,
      lastMinutes: final.item?.minutes ?? null,
    };
  } finally {
    await engines.close();
  }
}
