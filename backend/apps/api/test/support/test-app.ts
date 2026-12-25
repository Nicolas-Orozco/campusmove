import { createApp } from '../../src/app.js';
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
  });
}
