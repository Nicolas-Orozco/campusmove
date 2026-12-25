/**
 * Ejecuta el motor fuera del hilo principal, con un número fijo de hilos y una cola acotada.
 * Cancelar o agotar el tiempo termina el hilo: es la única forma de detener una búsqueda en curso.
 */
import type { ScheduleRequest, ScheduleResult } from '@campusmove/scheduling-engine';
import { Worker } from 'node:worker_threads';
import { AppError } from '../../lib/errors.js';
import type { WorkerReply } from './worker.js';

export interface EnginePool {
  run: (request: ScheduleRequest, signal?: AbortSignal) => Promise<ScheduleResult>;
  stats: () => { threads: number; running: number; queued: number };
  close: () => Promise<void>;
}

export interface EnginePoolOptions {
  threads?: number;
  maxQueued?: number;
  timeoutMs?: number;
  /** Solo para pruebas. */
  workerUrl?: URL;
}

interface Job {
  request: ScheduleRequest;
  settle: (outcome: ScheduleResult | Error) => void;
}

interface Slot {
  worker: Worker;
  job: Job | null;
  /** Terminándose: aún ocupa sitio, pero no admite tareas. */
  retired: boolean;
}

const cancelled = () => new AppError(503, 'cancelled', 'La petición se canceló.');
const unavailable = () =>
  new AppError(
    503,
    'engine_busy',
    'Hay demasiadas búsquedas en curso. Inténtalo en unos segundos.',
  );

function spawn(url: URL | undefined): Worker {
  // En desarrollo y pruebas el código es TypeScript y el motor se lee de sus fuentes.
  const fromSource = import.meta.url.endsWith('.ts');
  const entry = fromSource ? './worker.dev.mjs' : './worker.js';
  return new Worker(url ?? new URL(entry, import.meta.url), {
    execArgv: fromSource && !url ? ['--conditions=@campusmove/source'] : [],
    env: {}, // El motor no necesita variables: los secretos no llegan al hilo.
    resourceLimits: { maxOldGenerationSizeMb: 256 },
  });
}

export function createEnginePool(options: EnginePoolOptions = {}): EnginePool {
  const { threads = 2, maxQueued = 8, timeoutMs = 20_000, workerUrl } = options;
  const slots = new Set<Slot>();
  const queue: Job[] = [];
  let closed = false;

  /** El hilo sigue ocupando su sitio hasta que termina de verdad. */
  async function discard(slot: Slot, error: Error): Promise<void> {
    const { job } = slot;
    slot.job = null;
    slot.retired = true;
    job?.settle(error);
    await slot.worker.terminate();
    slots.delete(slot);
    pump();
  }

  function start(): Slot {
    const slot: Slot = { worker: spawn(workerUrl), job: null, retired: false };
    slots.add(slot);
    slot.worker.on('message', (reply: WorkerReply) => {
      const { job } = slot;
      slot.job = null;
      slot.worker.unref();
      if (reply.ok) job?.settle(reply.result);
      else if (reply.invalid) job?.settle(new AppError(400, 'invalid_request', reply.message));
      else job?.settle(new Error(`El motor falló: ${reply.message}`));
      pump();
    });
    const crashed = () => {
      // Los hilos descartados a propósito ya no tienen tarea.
      if (!slot.job) return void slots.delete(slot);
      void discard(slot, new Error('El hilo del motor terminó inesperadamente'));
    };
    slot.worker.on('error', crashed);
    slot.worker.on('exit', crashed);
    return slot;
  }

  function pump(): void {
    while (!closed && queue.length > 0) {
      const idle = [...slots].find((slot) => slot.job === null && !slot.retired);
      const slot = idle ?? (slots.size < threads ? start() : undefined);
      if (!slot) return;
      const job = queue.shift() as Job;
      slot.job = job;
      slot.worker.ref();
      slot.worker.postMessage(job.request);
    }
  }

  return {
    run(request, signal) {
      if (signal?.aborted) return Promise.reject(cancelled());
      const free = threads - [...slots].filter((slot) => slot.job !== null || slot.retired).length;
      if (closed || queue.length >= maxQueued + free) return Promise.reject(unavailable());

      return new Promise<ScheduleResult>((resolve, reject) => {
        const stop = (error: Error) => {
          const position = queue.indexOf(job);
          if (position >= 0) {
            queue.splice(position, 1);
            job.settle(error);
            return;
          }
          const slot = [...slots].find((candidate) => candidate.job === job);
          if (slot) void discard(slot, error);
        };
        const onAbort = () => {
          stop(cancelled());
        };
        // El plazo incluye la espera en cola.
        const timer = setTimeout(() => {
          stop(new AppError(504, 'engine_timeout', 'La búsqueda tardó demasiado.'));
        }, timeoutMs);
        const job: Job = {
          request,
          settle: (outcome) => {
            clearTimeout(timer);
            signal?.removeEventListener('abort', onAbort);
            if (outcome instanceof Error) reject(outcome);
            else resolve(outcome);
          },
        };
        signal?.addEventListener('abort', onAbort, { once: true });
        queue.push(job);
        pump();
      });
    },

    stats: () => ({
      threads: slots.size,
      running: [...slots].filter((slot) => slot.job !== null).length,
      queued: queue.length,
    }),

    async close() {
      closed = true;
      for (const job of queue.splice(0)) job.settle(unavailable());
      await Promise.all([...slots].map((slot) => discard(slot, unavailable())));
    },
  };
}
