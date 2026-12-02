import 'server-only';

import { readFileSync } from 'node:fs';
import path from 'node:path';
import mysql, { type Pool } from 'mysql2/promise';

declare global {
  var __continentalMysqlPool: Pool | undefined;
}

export function getMysqlPool() {
  const host = process.env.MYSQL_HOST;
  const database = process.env.MYSQL_DATABASE;
  const user = process.env.MYSQL_USER;
  const password = process.env.MYSQL_PASSWORD;

  if (!host || !database || !user || !password) {
    throw new Error(
      'MySQL is not configured. Set MYSQL_HOST, MYSQL_DATABASE, MYSQL_USER, and MYSQL_PASSWORD in .env.local.'
    );
  }

  if (!globalThis.__continentalMysqlPool) {
    const localHosts = ['localhost', '127.0.0.1', '::1'];
    const isLocalHost = localHosts.includes(host.toLowerCase());
    const sslEnabled = process.env.MYSQL_SSL === 'true';
    if (!isLocalHost && !sslEnabled) {
      throw new Error(
        'MYSQL_SSL=true is required for remote MySQL connections.'
      );
    }

    const portValue = Number(process.env.MYSQL_PORT || '3306');
    if (!Number.isInteger(portValue) || portValue < 1 || portValue > 65535) {
      throw new Error('MYSQL_PORT must be a valid TCP port.');
    }

    const sslCaPath = process.env.MYSQL_SSL_CA;
    const ssl = sslEnabled
      ? {
          rejectUnauthorized: true,
          ...(sslCaPath
            ? {
                ca: readFileSync(
                  path.resolve(process.cwd(), sslCaPath),
                  'utf8'
                ),
              }
            : {}),
        }
      : undefined;

    globalThis.__continentalMysqlPool = mysql.createPool({
      host,
      port: portValue,
      database,
      user,
      password,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      decimalNumbers: true,
      dateStrings: true,
      ...(ssl ? { ssl } : {}),
    });
  }

  return globalThis.__continentalMysqlPool;
}
