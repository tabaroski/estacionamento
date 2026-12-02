import type { Db } from '../src/db/db.js';
import { criarDbPglite } from '../src/db/pglite.js';

/** PostgreSQL de verdade (compilado para WebAssembly), em memória, já migrado. */
export function criarDbMemoria(): Promise<Db> {
  return criarDbPglite();
}
