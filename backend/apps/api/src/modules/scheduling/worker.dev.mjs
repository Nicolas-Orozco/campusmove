// Solo para desarrollo y pruebas: `tsx` debe registrarse dentro de cada hilo.
import { register } from 'tsx/esm/api';

register();
await import('./worker.ts');
