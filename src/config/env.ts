/** Configuración leída del entorno en un solo lugar. Sin secretos en el repositorio. */
export interface Env {
  port: number;
}

export function readEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const port = Number(source.PORT ?? 3000);
  return { port: Number.isInteger(port) && port > 0 ? port : 3000 };
}
