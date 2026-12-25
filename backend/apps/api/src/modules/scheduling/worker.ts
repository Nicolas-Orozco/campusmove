/** Hilo de trabajo: solo ejecuta el motor. No registra datos ni accede a nada más. */
import {
  generateSchedules,
  InvalidRequestError,
  type ScheduleRequest,
  type ScheduleResult,
} from '@campusmove/scheduling-engine';
import { parentPort } from 'node:worker_threads';

export type WorkerReply =
  { ok: true; result: ScheduleResult } | { ok: false; invalid: boolean; message: string };

function run(request: ScheduleRequest): WorkerReply {
  try {
    return { ok: true, result: generateSchedules(request) };
  } catch (error) {
    const invalid = error instanceof InvalidRequestError;
    // Fuera de la validación solo sale el tipo de error: el mensaje podría contener datos.
    const message = error instanceof Error ? (invalid ? error.message : error.name) : 'Error';
    return { ok: false, invalid, message };
  }
}

parentPort?.on('message', (request: ScheduleRequest) => {
  parentPort?.postMessage(run(request));
});
