/** La base de demostración, separada de la de desarrollo en el mismo PostgreSQL. */
export const DEMO_DATABASE = 'campusmove_demo';

export function databaseUrl(base: string, name: string): string {
  const url = new URL(base);
  url.pathname = `/${name}`;
  return url.toString();
}
