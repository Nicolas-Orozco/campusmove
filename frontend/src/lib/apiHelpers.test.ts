import { describe, expect, it } from 'vitest';
import { extractErrorCode, mapApiError } from '../api/errors';
import {
  hashCourseTag,
  isoToLimaDay,
  isoToLimaTime,
  mapCampusAndModality,
  toIdString,
} from '../api/mappers';

describe('api error mapping', () => {
  it('maps required status/code pairs to exact Spanish messages', () => {
    expect(mapApiError(401, 'unauthenticated').redirectToLogin).toBe(true);
    expect(mapApiError(401, 'integration_token_required').message).toBe(
      'No hay conexión con el entorno de prueba. Avisa al equipo de backend.',
    );
    expect(mapApiError(403, 'forbidden_origin').message).toBe(
      'Abre la app en http://localhost:5173.',
    );
    expect(mapApiError(429).message).toBe(
      'El asistente está saturado. Reintenta en un minuto.',
    );
    expect(mapApiError(502).message).toBe(
      'El servidor no está disponible. Reintenta en unos minutos.',
    );
    expect(mapApiError(530).message).toBe(
      'El servidor no está disponible. Reintenta en unos minutos.',
    );
    expect(mapApiError(undefined, undefined, true).message).toBe(
      'No se pudo conectar con el servidor.',
    );
  });

  it('extracts error codes from flat and nested payloads', () => {
    expect(extractErrorCode({ code: 'unauthenticated' })).toBe(
      'unauthenticated',
    );
    expect(extractErrorCode({ error: { code: 'forbidden_origin' } })).toBe(
      'forbidden_origin',
    );
    expect(extractErrorCode(null)).toBeUndefined();
  });
});

describe('api mapper helpers', () => {
  it('converts ISO timestamps into America/Lima Day and HH:MM', () => {
    // 2026-10-08T21:30:00Z = Thursday 16:30 in America/Lima (UTC-5)
    expect(isoToLimaDay('2026-10-08T21:30:00Z')).toBe('JU');
    expect(isoToLimaTime('2026-10-08T21:30:00Z')).toBe('16:30');
    // Sunday returns null
    expect(isoToLimaDay('2026-10-11T15:00:00Z')).toBeNull();
  });

  it('maps campus and modality combinations cleanly', () => {
    expect(mapCampusAndModality('Monterrico', 'virtual')).toBe('virtual');
    expect(mapCampusAndModality('San Isidro', 'presencial')).toBe('san-isidro');
    expect(mapCampusAndModality('Villa', 'presencial')).toBe('villa');
    expect(mapCampusAndModality('San Miguel', 'presencial')).toBe('san-miguel');
    expect(mapCampusAndModality(null, null)).toBeUndefined();
  });

  it('hashes course codes deterministically into 1..6 and stringifies ids', () => {
    const first = hashCourseTag('MAT-201');
    expect(first).toBe(hashCourseTag('mat-201'));
    expect(first).toBeGreaterThanOrEqual(1);
    expect(first).toBeLessThanOrEqual(6);
    expect(toIdString(42)).toBe('42');
  });
});
