import { describe, expect, it } from 'vitest';
import type { CalendarBlock, Suggestion } from '../types/calendar';
import { getSuggestionContext } from './suggestionContext';

function makeBlock(overrides: Partial<CalendarBlock> = {}): CalendarBlock {
  return {
    id: 'b1',
    kind: 'fixed',
    title: 'Física I',
    tag: 1,
    day: 'JU',
    start: '14:00',
    end: '16:00',
    campus: 'monterrico',
    origin: 'import',
    ...overrides,
  };
}

function makeSuggestion(overrides: Partial<Suggestion> = {}): Suggestion {
  return {
    id: 's1',
    block: makeBlock({
      id: 'sb1',
      kind: 'flexible',
      title: 'Repaso de Física I',
      start: '16:30',
      end: '17:30',
      campus: undefined,
      origin: 'agent',
    }),
    reason: 'Si decides quedarte, podrías repasar.',
    status: 'pending',
    ...overrides,
  };
}

describe('getSuggestionContext', () => {
  it('derives contextLine, place, and title from nearby prev block and appends next campus when different', () => {
    const prev = makeBlock({
      id: 'prev',
      title: 'Física I',
      start: '14:00',
      end: '16:00',
      campus: 'monterrico',
    });
    const next = makeBlock({
      id: 'next',
      title: 'Cálculo II',
      start: '18:00',
      end: '20:00',
      campus: 'villa',
    });

    expect(getSuggestionContext(makeSuggestion(), [prev, next])).toEqual({
      contextLine: 'Jueves · Física I termina a las 16:00 · luego vas a Villa',
      place: 'Monterrico',
      title: 'Repaso de Física I en Monterrico',
    });
  });

  it('uses next block when there is no prev block', () => {
    const next = makeBlock({
      id: 'next',
      title: 'Cálculo II',
      start: '18:00',
      end: '20:00',
      campus: 'villa',
    });
    expect(getSuggestionContext(makeSuggestion(), [next])).toEqual({
      contextLine: 'Jueves · antes de Cálculo II (18:00)',
      place: 'Villa',
      title: 'Repaso de Física I en Villa',
    });
  });

  it('returns day without classes and no invented place when day is empty or blocks are >90 min away / virtual', () => {
    expect(getSuggestionContext(makeSuggestion(), [])).toEqual({
      contextLine: 'Jueves · día sin clases',
      place: undefined,
      title: 'Repaso de Física I',
    });

    const farPrev = makeBlock({
      id: 'prev',
      end: '13:00',
      campus: 'monterrico',
    });
    const virtualPrev = makeBlock({
      id: 'vprev',
      end: '16:00',
      campus: 'virtual',
    });
    expect(getSuggestionContext(makeSuggestion(), [farPrev]).place).toBe(
      undefined,
    );
    expect(getSuggestionContext(makeSuggestion(), [virtualPrev]).place).toBe(
      undefined,
    );
  });

  it('prefers backend-provided contextLine and place over computed values', () => {
    const sug = makeSuggestion({
      contextLine: 'Jueves · cerca de tu clase de laboratorio',
      place: 'San Isidro',
    });
    const prev = makeBlock({
      id: 'prev',
      end: '16:00',
      campus: 'monterrico',
    });
    expect(getSuggestionContext(sug, [prev])).toEqual({
      contextLine: 'Jueves · cerca de tu clase de laboratorio',
      place: 'San Isidro',
      title: 'Repaso de Física I en San Isidro',
    });
  });
});
