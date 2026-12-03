import { NextResponse } from 'next/server';
import {
  canAccessModule,
  TABLE_READ_MODULES,
  TABLE_WRITE_MODULES,
} from '../../../lib/modulePermissions';
import { getAuthenticatedUser } from '../../../lib/server/auth';
import { getDatabasePool } from '../../../lib/server/database';

export const runtime = 'nodejs';

const TABLES = new Set([
  'atestados',
  'avaliacoes_embarque_mergulho',
  'certificados',
  'colaboradores',
  'emergency_kits',
  'equipamentos_sobressalentes',
  'exames_toxicologicos',
  'frentes_servico',
  'imc_records',
  'movements',
  'pre_embarque',
  'pre_mer_avaliacoes',
  'pressao_arterial',
  'refeicao',
  'registros_refeicoes',
  'vacinacao',
]);

interface Filter {
  column: string;
  value: string | number | boolean | null;
}

interface Order {
  column: string;
  ascending: boolean;
}

interface DataRequest {
  action: 'select' | 'insert' | 'update' | 'delete';
  filters?: Filter[];
  orders?: Order[];
  payload?: Record<string, unknown>[];
  offset?: number;
  limit?: number | null;
  count?: boolean;
  head?: boolean;
  returning?: boolean;
  single?: boolean;
}

function isSafeColumn(column: string) {
  return /^[\p{L}\p{N}_-]{1,128}$/u.test(column);
}

function jsonField(column: string) {
  if (!isSafeColumn(column)) {
    throw new Error('Nome de coluna inválido.');
  }
  return `payload ->> '${column}'`;
}

function sqlField(column: string) {
  if (column === 'id' || column === 'created_at' || column === 'updated_at') {
    return `"${column}"`;
  }
  return jsonField(column);
}

function rowToRecord(row: Record<string, unknown>) {
  const payload =
    typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
  return {
    ...(payload && typeof payload === 'object' ? payload : {}),
    id: Number(row.id),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function parseRows(rows: Record<string, unknown>[]) {
  return rows.map(rowToRecord);
}

function getDatabaseErrorMessage(error: unknown) {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String(error.code)
      : '';
  const message = error instanceof Error ? error.message : '';

  if (message.includes('SUPABASE_DATABASE_URL')) {
    return 'Banco não configurado. Revise SUPABASE_DATABASE_URL.';
  }
  if (code === '28P01') {
    return 'O Supabase recusou as credenciais do banco de dados.';
  }
  if (code === 'ECONNREFUSED' || code === 'ETIMEDOUT' || code === 'ENOTFOUND') {
    return 'Não foi possível conectar ao banco do Supabase.';
  }
  if (
    code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT'
  ) {
    return 'O certificado TLS do banco não é confiável. Configure SUPABASE_DB_CA.';
  }
  if (code === '42P01' || code === '3F000') {
    return 'O schema do Supabase está incompleto. Aplique database/supabase.sql.';
  }

  return 'Não foi possível concluir a operação no banco de dados.';
}

export async function POST(
  request: Request,
  context: { params: Promise<{ table: string }> }
) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { table } = await context.params;
  if (!TABLES.has(table)) {
    return NextResponse.json({ error: 'Tabela não permitida.' }, { status: 404 });
  }
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > 2 * 1024 * 1024) {
    return NextResponse.json({ error: 'A solicitação excede o limite de 2 MB.' }, { status: 413 });
  }

  let body: DataRequest;
  try {
    body = (await request.json()) as DataRequest;
  } catch {
    return NextResponse.json({ error: 'Corpo da solicitação inválido.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || !['select', 'insert', 'update', 'delete'].includes(body.action)) {
    return NextResponse.json({ error: 'Operação inválida.' }, { status: 400 });
  }
  const requiredModules =
    body.action === 'select'
      ? TABLE_READ_MODULES[table]
      : TABLE_WRITE_MODULES[table];
  if (!requiredModules || !canAccessModule(user.permissions, requiredModules)) {
    return NextResponse.json({ error: 'Sem permissão para acessar este módulo.' }, { status: 403 });
  }
  if ((table === 'emergency_kits' || table === 'movements') && body.action !== 'select') {
    return NextResponse.json(
      { error: 'Operações de estoque e histórico devem ser realizadas pelo módulo de medicamentos.' },
      { status: 403 }
    );
  }
  const isRestrictedMealUser =
    user.role !== 'admin' &&
    user.permissions.length === 1 &&
    user.permissions[0] === 'refeicao';
  const employeeScopedColumn: Record<string, string> = {
    colaboradores: 'codigo',
    imc_records: 'codigo',
    pre_embarque: 'colaborador_codigo',
    registros_refeicoes: 'colaborador_codigo',
  };
  const scopedColumn = isRestrictedMealUser
    ? employeeScopedColumn[table]
    : undefined;
  if (scopedColumn && !user.employeeCode) {
    return NextResponse.json(
      { error: 'Esta conta não está vinculada a um colaborador.' },
      { status: 403 }
    );
  }
  if (body.filters && body.filters.length > 50) {
    return NextResponse.json({ error: 'Limite de filtros excedido.' }, { status: 400 });
  }
  if (body.orders && body.orders.length > 10) {
    return NextResponse.json({ error: 'Limite de ordenações excedido.' }, { status: 400 });
  }

  try {
    const pool = getDatabasePool();
    const filters = [...(body.filters ?? [])];
    if (scopedColumn && user.employeeCode) {
      filters.push({ column: scopedColumn, value: user.employeeCode });
    }
    const whereParts: string[] = [];
    const whereValues: Array<string | number | boolean> = [];

    for (const filter of filters) {
      if (!filter || typeof filter.column !== 'string' || !isSafeColumn(filter.column)) {
        return NextResponse.json({ error: 'Filtro inválido.' }, { status: 400 });
      }
      if (filter.value === null) {
        whereParts.push(`${sqlField(filter.column)} IS NULL`);
      } else {
        if (filter.column === 'id' && !/^\d+$/.test(String(filter.value))) {
          return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 });
        }
        whereValues.push(filter.column === 'id' ? Number(filter.value) : String(filter.value));
        whereParts.push(`${sqlField(filter.column)} = $${whereValues.length}`);
      }
    }

    const whereSql = whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : '';

    if (body.action === 'insert') {
      const payloads = body.payload;
      if (!Array.isArray(payloads) || !payloads.length || payloads.length > 1000) {
        return NextResponse.json(
          { error: 'Informe entre 1 e 1000 registros por operação.' },
          { status: 400 }
        );
      }
      if (
        payloads.some(
          (payload) =>
            !payload ||
            typeof payload !== 'object' ||
            Array.isArray(payload)
        )
      ) {
        return NextResponse.json({ error: 'Registro inválido.' }, { status: 400 });
      }
      if (
        isRestrictedMealUser &&
        table === 'registros_refeicoes' &&
        payloads.some(
          (payload) => payload.colaborador_codigo !== user.employeeCode
        )
      ) {
        return NextResponse.json(
          { error: 'Só é permitido registrar refeições para o colaborador vinculado.' },
          { status: 403 }
        );
      }

      const values = payloads.map((payload) => {
        const { id: _id, created_at: _createdAt, updated_at: _updatedAt, ...record } = payload;
        return JSON.stringify(record);
      });

      const { rows } = await pool.query(
        `INSERT INTO continental."${table}" (payload) VALUES ${values.map((_, i) => `($${i + 1}::jsonb)`).join(', ')} RETURNING id, payload, created_at, updated_at`,
        values
      );
      const data = body.returning ? parseRows(rows) : null;
      return NextResponse.json({
        data: body.single && Array.isArray(data) ? data[0] ?? null : data,
        error: null,
        count: null,
      });
    }

    if (body.action === 'update') {
      const update = body.payload?.[0];
      if (!update || typeof update !== 'object' || Array.isArray(update)) {
        return NextResponse.json({ error: 'Dados de atualização inválidos.' }, { status: 400 });
      }
      const entries = Object.entries(update).filter(
        ([key]) => key !== 'id' && key !== 'created_at' && key !== 'updated_at'
      );
      if (entries.some(([key]) => !isSafeColumn(key))) {
        return NextResponse.json({ error: 'Campo de atualização inválido.' }, { status: 400 });
      }
      if (isRestrictedMealUser && scopedColumn && entries.some(([key, value]) => key === scopedColumn && value !== user.employeeCode)) {
        return NextResponse.json({ error: 'Não é permitido alterar o colaborador vinculado.' }, { status: 403 });
      }
      if (!entries.length) {
        return NextResponse.json({ data: body.returning ? [] : null, error: null, count: null });
      }
      const { rows } = await pool.query(
        `UPDATE continental."${table}" SET payload = payload || $${whereValues.length + 1}::jsonb, updated_at = now() ${whereSql} RETURNING id, payload, created_at, updated_at`,
        [...whereValues, JSON.stringify(Object.fromEntries(entries))]
      );
      if (!body.returning) {
        return NextResponse.json({ data: null, error: null, count: null });
      }
      const data = parseRows(rows);
      return NextResponse.json({
        data: body.single ? data[0] ?? null : data,
        error: null,
        count: null,
      });
    }

    if (body.action === 'delete') {
      const { rows: returningRows } = await pool.query(
        `DELETE FROM continental."${table}" ${whereSql} RETURNING id, payload, created_at, updated_at`,
        whereValues
      );
      return NextResponse.json({
        data: body.returning ? parseRows(returningRows) : null,
        error: null,
        count: null,
      });
    }

    let count: number | null = null;
    if (body.count) {
      const { rows: countRows } = await pool.query(
        `SELECT COUNT(*) AS total FROM continental."${table}" ${whereSql}`,
        whereValues
      );
      count = Number(countRows[0]?.total ?? 0);
    }

    if (body.head) {
      return NextResponse.json({ data: null, error: null, count });
    }

    const orderSql = (body.orders ?? [])
      .map((order) => {
        if (!order || typeof order.column !== 'string') {
          throw new Error('Ordenação inválida.');
        }
        if (!isSafeColumn(order.column)) {
          throw new Error('Campo de ordenação inválido.');
        }
        const expression = sqlField(order.column);
        return `${expression} ${order.ascending === false ? 'DESC' : 'ASC'}`;
      })
      .join(', ');
    const offset = Number.isInteger(body.offset) && (body.offset ?? 0) >= 0 ? body.offset! : 0;
    const limit =
      body.limit === null
        ? null
        : Number.isInteger(body.limit) && (body.limit ?? -1) >= 0
          ? Math.min(body.limit!, 10000)
          : 10000;
    const paginationSql =
      limit === null ? '' : ` LIMIT ${limit} OFFSET ${Math.min(offset, 1000000)}`;
    const { rows } = await pool.query(
      `SELECT id, payload, created_at, updated_at FROM continental."${table}" ${whereSql}${orderSql ? ` ORDER BY ${orderSql}` : ''}${paginationSql}`,
      whereValues
    );
    const data = parseRows(rows);

    return NextResponse.json({
      data: body.single ? data[0] ?? null : data,
      error: null,
      count,
    });
  } catch (error) {
    console.error(`Erro na consulta do Supabase da tabela ${table}:`, error);
    return NextResponse.json(
      { error: getDatabaseErrorMessage(error) },
      { status: 500 }
    );
  }
}
