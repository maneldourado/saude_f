import { NextResponse } from 'next/server';
import {
  APP_MODULES,
  type AppModuleId,
} from '../../../lib/modulePermissions';
import { getAuthenticatedUser, hashPassword } from '../../../lib/server/auth';
import { getDatabasePool } from '../../../lib/server/database';

export const runtime = 'nodejs';

const allowedModuleIds = new Set<string>(APP_MODULES.map(({ id }) => id));

function parseModuleIds(value: unknown): AppModuleId[] | null {
  if (!Array.isArray(value) || value.some((id) => typeof id !== 'string')) {
    return null;
  }
  if (value.some((id) => !allowedModuleIds.has(id))) return null;
  return [...new Set(value)] as AppModuleId[];
}

function parseEmployeeCode(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const employeeCode = value.trim();
  return employeeCode.length > 0 && employeeCode.length <= 64
    ? employeeCode
    : undefined;
}

function isDuplicateEntry(error: unknown) {
  return (
    error &&
    typeof error === 'object' &&
    'code' in error &&
    error.code === '23505'
  );
}

async function employeeExists(employeeCode: string) {
  const pool = getDatabasePool();
  const { rows } = await pool.query(
    `SELECT id FROM continental.colaboradores
     WHERE payload ->> 'codigo' = $1
     LIMIT 1`,
    [employeeCode]
  );
  return rows.length > 0;
}

async function getAdministrator() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      user: null,
      response: NextResponse.json({ error: 'Não autenticado.' }, { status: 401 }),
    };
  }
  if (user.role !== 'admin') {
    return {
      user: null,
      response: NextResponse.json({ error: 'Acesso restrito ao ADM.' }, { status: 403 }),
    };
  }
  return { user, response: null };
}

export async function GET() {
  try {
    const { response } = await getAdministrator();
    if (response) return response;

    const pool = getDatabasePool();
    const { rows } = await pool.query(
      `SELECT u.id, u.username, u.display_name, u.employee_code,
              u.role, u.is_active, p.module_id
       FROM continental.app_users u
       LEFT JOIN continental.app_user_module_permissions p ON p.user_id = u.id
       ORDER BY u.role, u.display_name, p.module_id`
    );
    const users = new Map<number, {
      id: number;
      username: string;
      displayName: string;
      role: 'admin' | 'user';
      active: boolean;
      employeeCode: string | null;
      moduleIds: string[];
    }>();

    for (const row of rows) {
      const id = Number(row.id);
      let account = users.get(id);
      if (!account) {
        account = {
          id,
          username: String(row.username),
          displayName: String(row.display_name),
          employeeCode:
            typeof row.employee_code === 'string' ? row.employee_code : null,
          role: row.role === 'admin' ? 'admin' : 'user',
          active: Boolean(row.is_active),
          moduleIds: [],
        };
        users.set(id, account);
      }
      if (typeof row.module_id === 'string') account.moduleIds.push(row.module_id);
    }

    return NextResponse.json({ users: [...users.values()] });
  } catch (error) {
    console.error('Falha ao listar usuários:', error);
    return NextResponse.json(
      { error: 'Não foi possível carregar os usuários.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { response } = await getAdministrator();
    if (response) return response;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
    }

    const username =
      typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const displayName =
      typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const moduleIds = parseModuleIds(body.moduleIds);
    const employeeCode = parseEmployeeCode(body.employeeCode);
    if (!/^[a-z0-9._-]{3,64}$/.test(username)) {
      return NextResponse.json(
        { error: 'O usuário deve ter de 3 a 64 caracteres válidos.' },
        { status: 400 }
      );
    }
    if (!displayName || displayName.length > 120) {
      return NextResponse.json(
        { error: 'Informe um nome exibido com até 120 caracteres.' },
        { status: 400 }
      );
    }
    if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 256) {
      return NextResponse.json(
        { error: 'A senha deve ter entre 12 e 256 bytes.' },
        { status: 400 }
      );
    }
    if (!moduleIds) {
      return NextResponse.json({ error: 'Lista de módulos inválida.' }, { status: 400 });
    }
    if (employeeCode === undefined) {
      return NextResponse.json({ error: 'Código de colaborador inválido.' }, { status: 400 });
    }
    if (moduleIds.includes('refeicao') && !employeeCode) {
      return NextResponse.json(
        { error: 'Vincule um colaborador para liberar o módulo de refeição.' },
        { status: 400 }
      );
    }
    if (employeeCode && !(await employeeExists(employeeCode))) {
      return NextResponse.json(
        { error: 'O código informado não corresponde a um colaborador cadastrado.' },
        { status: 400 }
      );
    }

    const pool = getDatabasePool();
    const connection = await pool.connect();
    try {
      await connection.query('BEGIN');
      const { rows: inserted } = await connection.query(
        `INSERT INTO continental.app_users
           (username, display_name, employee_code, password_hash, role)
         VALUES ($1, $2, $3, $4, 'user') RETURNING id`,
        [username, displayName, employeeCode, hashPassword(password)]
      );
      if (moduleIds.length) {
        await connection.query(
          `INSERT INTO continental.app_user_module_permissions (user_id, module_id)
           VALUES ${moduleIds.map((_, i) => `($${i * 2 + 1}, $${i * 2 + 2})`).join(', ')}`,
          moduleIds.flatMap((moduleId) => [inserted[0].id, moduleId])
        );
      }
      await connection.query('COMMIT');
      return NextResponse.json({ created: true }, { status: 201 });
    } catch (error) {
      await connection.query('ROLLBACK');
      if (isDuplicateEntry(error)) {
        return NextResponse.json(
          { error: 'Esse nome de usuário ou vínculo de colaborador já está em uso.' },
          { status: 409 }
        );
      }
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Falha ao criar usuário:', error);
    return NextResponse.json(
      { error: 'Não foi possível criar o usuário.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const { user: administrator, response } = await getAdministrator();
    if (response) return response;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
    }

    const userId = Number(body.userId);
    const moduleIds = parseModuleIds(body.moduleIds);
    const employeeCode = parseEmployeeCode(body.employeeCode);
    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      !moduleIds ||
      employeeCode === undefined ||
      typeof body.active !== 'boolean'
    ) {
      return NextResponse.json({ error: 'Dados de usuário inválidos.' }, { status: 400 });
    }
    if (moduleIds.includes('refeicao') && !employeeCode) {
      return NextResponse.json(
        { error: 'Vincule um colaborador para liberar o módulo de refeição.' },
        { status: 400 }
      );
    }
    if (employeeCode && !(await employeeExists(employeeCode))) {
      return NextResponse.json(
        { error: 'O código informado não corresponde a um colaborador cadastrado.' },
        { status: 400 }
      );
    }
    if (userId === administrator?.id) {
      return NextResponse.json(
        { error: 'Não é possível alterar o próprio acesso ADM.' },
        { status: 400 }
      );
    }

    const pool = getDatabasePool();
    const { rows: targetRows } = await pool.query(
      'SELECT role FROM continental.app_users WHERE id = $1 LIMIT 1',
      [userId]
    );
    if (!targetRows.length) {
      return NextResponse.json({ error: 'Usuário não encontrado.' }, { status: 404 });
    }
    if (targetRows[0].role !== 'user') {
      return NextResponse.json(
        { error: 'Apenas contas de usuário podem ser alteradas neste painel.' },
        { status: 403 }
      );
    }

    const connection = await pool.connect();
    try {
      await connection.query('BEGIN');
      await connection.query(
        'UPDATE continental.app_users SET is_active = $1, employee_code = $2, updated_at = now() WHERE id = $3',
        [body.active, employeeCode, userId]
      );
      await connection.query(
        'DELETE FROM continental.app_user_module_permissions WHERE user_id = $1',
        [userId]
      );
      if (moduleIds.length) {
        await connection.query(
          `INSERT INTO continental.app_user_module_permissions (user_id, module_id)
           VALUES ${moduleIds.map((_, i) => `($${i * 2 + 1}, $${i * 2 + 2})`).join(', ')}`,
          moduleIds.flatMap((moduleId) => [userId, moduleId])
        );
      }
      await connection.query('COMMIT');
      return NextResponse.json({ updated: true });
    } catch (error) {
      await connection.query('ROLLBACK');
      if (isDuplicateEntry(error)) {
        return NextResponse.json(
          { error: 'Esse colaborador já está vinculado a outra conta.' },
          { status: 409 }
        );
      }
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Falha ao atualizar permissões:', error);
    return NextResponse.json(
      { error: 'Não foi possível atualizar as permissões.' },
      { status: 500 }
    );
  }
}
