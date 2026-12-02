import 'server-only';

import { Pool } from 'pg';

declare global {
  var __continentalPostgresPool: Pool | undefined;
}

export function getDatabasePool() {
  if (!globalThis.__continentalPostgresPool) {
    const connectionString = process.env.SUPABASE_DATABASE_URL;
    if (!connectionString) {
      throw new Error('Configure SUPABASE_DATABASE_URL.');
    }
    let url: URL;
    try {
      url = new URL(connectionString);
    } catch {
      throw new Error('SUPABASE_DATABASE_URL não é uma URL válida.');
    }
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) {
      throw new Error('SUPABASE_DATABASE_URL deve ser uma URL PostgreSQL.');
    }
    if (['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert'].some((key) => url.searchParams.has(key))) {
      throw new Error('Remova os parâmetros SSL da URL e configure SUPABASE_DB_CA quando necessário.');
    }

    globalThis.__continentalPostgresPool = new Pool({
      connectionString,
      max: 3,
      ssl: {
        rejectUnauthorized: true,
        ...(process.env.SUPABASE_DB_CA ? { ca: process.env.SUPABASE_DB_CA } : {}),
      },
    });
  }
  return globalThis.__continentalPostgresPool;
}
