import { createApp } from '../../src/app.js';
import type { AgentService } from '../../src/modules/agent/service.js';
import type { ContextService } from '../../src/modules/context/service.js';
import type { CompanionService } from '../../src/modules/companion/service.js';
import type { RunService } from '../../src/modules/scheduling/runs.js';
import type { ImportService } from '../../src/modules/enrollment-import/service.js';
import type { SchedulingService } from '../../src/modules/scheduling/service.js';

/** App para probar rutas que no tocan autenticación ni importaciones. */
export function testApp(checkDatabase: () => Promise<boolean>) {
  return createApp({
    checkDatabase,
    auth: {
      handler: () => Promise.resolve(new Response(null, { status: 404 })),
      getUserId: () => Promise.resolve(null),
    },
    imports: {} as ImportService,
    scheduling: {} as SchedulingService,
    agent: {} as AgentService,
    runs: {} as RunService,
    companion: {} as CompanionService,
    context: {} as ContextService,
  });
}
