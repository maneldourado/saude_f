import 'server-only';

import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { cookies } from 'next/headers';
import type { RowDataPacket } from 'mysql2';
import { APP_MODULES, type AppModuleId } from '../modulePermissions';
import { getMysqlPool } from './mysql';

export const SESSION_COOKIE_NAME = 'chms_session';
export const SESSION_DURATION_SECONDS = 8 * 60 * 60;

interface SessionPayload {
  userId: number;
  expiresAt: number;
}

export interface AuthenticatedUser {
  id: number;
  username: string;
  displayName: string;
  employeeCode: string | null;
  role: 'admin' | 'user';
  permissions: AppModuleId[];
}

const PASSWORD_HASH_N = 16384;
const PASSWORD_HASH_R = 8;
const PASSWORD_HASH_P = 1;
const PASSWORD_HASH_LENGTH = 64;

export function getSessionSecret() {
  const secret = process.env.APP_SESSION_SECRET;

  if (!secret) {
    throw new Error('Configure APP_SESSION_SECRET in .env.local.');
  }
  if (Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('APP_SESSION_SECRET must contain at least 32 bytes.');
  }

  return secret;
}

export function hashPassword(password: string) {
  if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 256) {
    throw new Error('A senha deve ter entre 12 e 256 bytes.');
  }

  const salt = randomBytes(16);
  const derivedKey = scryptSync(password, salt, PASSWORD_HASH_LENGTH, {
    N: PASSWORD_HASH_N,
    r: PASSWORD_HASH_R,
    p: PASSWORD_HASH_P,
    maxmem: 64 * 1024 * 1024,
  });

  return [
    'scrypt',
    PASSWORD_HASH_N,
    PASSWORD_HASH_R,
    PASSWORD_HASH_P,
    salt.toString('base64url'),
    derivedKey.toString('base64url'),
  ].join('$');
}

export function verifyPassword(provided: string, encodedHash: string) {
  const [algorithm, n, r, p, saltValue, keyValue, ...extra] =
    encodedHash.split('$');
  if (
    algorithm !== 'scrypt' ||
    n !== String(PASSWORD_HASH_N) ||
    r !== String(PASSWORD_HASH_R) ||
    p !== String(PASSWORD_HASH_P) ||
    !saltValue ||
    !keyValue ||
    extra.length > 0
  ) {
    return false;
  }

  try {
    const salt = Buffer.from(saltValue, 'base64url');
    const expectedKey = Buffer.from(keyValue, 'base64url');
    if (salt.length !== 16 || expectedKey.length !== PASSWORD_HASH_LENGTH) {
      return false;
    }

    const providedKey = scryptSync(provided, salt, PASSWORD_HASH_LENGTH, {
      N: PASSWORD_HASH_N,
      r: PASSWORD_HASH_R,
      p: PASSWORD_HASH_P,
      maxmem: 64 * 1024 * 1024,
    });
    return timingSafeEqual(providedKey, expectedKey);
  } catch {
    return false;
  }
}

export function createSessionToken(secret: string, userId: number) {
  const payload: SessionPayload = {
    userId,
    expiresAt: Date.now() + SESSION_DURATION_SECONDS * 1000,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  return `${encodedPayload}.${signature}`;
}

function verifySessionToken(token: string | undefined, secret: string) {
  if (!token) return null;

  const [encodedPayload, providedSignature, ...extra] = token.split('.');
  if (!encodedPayload || !providedSignature || extra.length > 0) return null;

  const expectedSignature = createHmac('sha256', secret)
    .update(encodedPayload)
    .digest();
  const signatureBuffer = Buffer.from(providedSignature, 'base64url');
  if (
    signatureBuffer.length !== expectedSignature.length ||
    !timingSafeEqual(signatureBuffer, expectedSignature)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (
      !Number.isSafeInteger(payload.userId) ||
      payload.userId <= 0 ||
      !Number.isFinite(payload.expiresAt) ||
      payload.expiresAt <= Date.now()
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const secret = getSessionSecret();
  const session = verifySessionToken(
    token,
    secret
  );
  if (!session) return null;

  const pool = getMysqlPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT u.id, u.username, u.display_name, u.employee_code, u.role, p.module_id
     FROM app_users u
     LEFT JOIN app_user_module_permissions p ON p.user_id = u.id
     WHERE u.id = ? AND u.is_active = 1`,
    [session.userId]
  );
  if (!rows.length) return null;

  const row = rows[0];
  const role = row.role === 'admin' ? 'admin' : 'user';
  const allowedModuleIds = new Set(APP_MODULES.map(({ id }) => id));
  const permissions =
    role === 'admin'
      ? APP_MODULES.map(({ id }) => id)
      : [...new Set(
          rows
            .map((permissionRow) => permissionRow.module_id)
            .filter((moduleId): moduleId is AppModuleId =>
              allowedModuleIds.has(moduleId as AppModuleId)
            )
        )];

  return {
    id: Number(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    employeeCode:
      typeof row.employee_code === 'string' ? row.employee_code : null,
    role,
    permissions,
  };
}

export async function hasAuthenticatedSession() {
  return Boolean(await getAuthenticatedUser());
}
