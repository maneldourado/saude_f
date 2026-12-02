import { NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2';
import {
  createSessionToken,
  getSessionSecret,
  SESSION_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
  verifyPassword,
} from '../../../lib/server/auth';
import { getMysqlPool } from '../../../lib/server/mysql';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  let body: { username?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Corpo da solicitação inválido.' }, { status: 400 });
  }

  if (
    typeof body.username !== 'string' ||
    !/^[a-zA-Z0-9._-]{3,64}$/.test(body.username.trim()) ||
    typeof body.password !== 'string' ||
    Buffer.byteLength(body.password, 'utf8') > 256
  ) {
    return NextResponse.json(
      { error: 'Informe um usuário e uma senha válidos.' },
      { status: 400 }
    );
  }

  let secret: string;
  try {
    secret = getSessionSecret();
  } catch (error) {
    console.error('Configuração de autenticação inválida:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Autenticação não configurada.' },
      { status: 503 }
    );
  }

  try {
    const pool = getMysqlPool();
    const username = body.username.trim().toLowerCase();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, password_hash
       FROM app_users
       WHERE username = ? AND is_active = 1
       LIMIT 1`,
      [username]
    );

    if (!rows.length || !verifyPassword(body.password, String(rows[0].password_hash))) {
      return NextResponse.json(
        { error: 'Usuário ou senha incorretos.' },
        { status: 401 }
      );
    }

    const response = NextResponse.json({ authenticated: true });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      createSessionToken(secret, Number(rows[0].id)),
      {
        httpOnly: true,
        secure:
          process.env.NODE_ENV === 'production' ||
          process.env.APP_COOKIE_SECURE === 'true',
        sameSite: 'strict',
        path: '/',
        maxAge: SESSION_DURATION_SECONDS,
      }
    );

    return response;
  } catch (error) {
    console.error('Falha ao autenticar usuário:', error);
    return NextResponse.json(
      { error: 'Não foi possível autenticar. Verifique a conexão com o MySQL.' },
      { status: 503 }
    );
  }
}
