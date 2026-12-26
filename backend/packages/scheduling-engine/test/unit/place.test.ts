import { describe, expect, it } from 'vitest';
import { generateSchedules } from '../../src/index.js';
import { placeKey } from '../../src/timetable.js';
import { course, section, session, WEEK } from './support.js';

describe('nombres de sede', () => {
  it.each([
    'Monterrico',
    'Sede Monterrico',
    'SEDE: Monterrico',
    'Campus  Monterrico',
    ' campus:monterrico ',
  ])('«%s» es el mismo lugar', (place) => {
    expect(placeKey(place)).toBe('monterrico');
  });

  it.each([
    ['San Isidro', 'San Miguel'],
    ['Sede Monterrico', 'Monterrico Norte'],
    ['Sedeño', 'ño'],
    ['Campus', 'Sede'],
    ['Nueva Sede Villa', 'Villa'],
  ])('no confunde «%s» con «%s»', (a, b) => {
    expect(placeKey(a)).not.toBe(placeKey(b));
  });

  it('verifica un traslado declarado sin el prefijo del catálogo', () => {
    const result = generateSchedules({
      availability: WEEK,
      courses: [
        course('c1', section('a', [session('lunes', 8, 10)], { campus: 'Sede Monterrico' })),
        course('c2', section('b', [session('lunes', 12, 14)], { campus: 'San Isidro' })),
      ],
      travelTimes: [{ from: 'Monterrico', to: 'Sede San Isidro', minutes: 30 }],
    });
    expect(result.alternatives[0]?.travelVerified).toBe(true);
  });
});
