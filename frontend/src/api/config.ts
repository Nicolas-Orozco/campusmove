/**
 * Único punto de decisión entre mocks y API real por recurso.
 * "true" usa src/mocks/; ausente o "false" usa la API.
 */
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';
