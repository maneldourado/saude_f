import { NextResponse } from 'next/server';
import type { PoolClient } from 'pg';
import { canAccessModule } from '../../lib/modulePermissions';
import { getAuthenticatedUser, type AuthenticatedUser } from '../../lib/server/auth';
import { getDatabasePool } from '../../lib/server/database';

export const runtime = 'nodejs';

type RecordData = Record<string, unknown>;

class InventoryError extends Error {}
class InventoryForbiddenError extends Error {}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function quantity(value: unknown): number {
  if (!Number.isSafeInteger(value) || Number(value) <= 0) {
    throw new InventoryError('Informe uma quantidade inteira maior que zero.');
  }
  return Number(value);
}

function id(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new InventoryError('Identificador inválido.');
  }
  return parsed;
}

function today(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((value) => value.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function validDate(value: unknown): boolean {
  const date = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

async function equipmentDetails(client: PoolClient, data: RecordData): Promise<RecordData> {
  const certificate = text(data.certificado_calibracao);
  const url = text(data.certificado_url);
  const calibrated = text(data.data_calibragem);
  const next = text(data.data_proxima_calibracao);
  const prefix = '/api/files/medicamentos-equipamentos/';
  if (!certificate || !url.startsWith(prefix) ||
      !validDate(calibrated) || !validDate(next) || next < calibrated) {
    throw new InventoryError('Informe o certificado e datas de calibração válidas.');
  }
  let key: string;
  try {
    key = url.slice(prefix.length).split('/').map(decodeURIComponent).join('/');
  } catch {
    throw new InventoryError('Caminho do certificado inválido.');
  }
  const file = await client.query(
    'SELECT id FROM continental.app_files WHERE bucket = $1 AND file_key = $2',
    ['medicamentos-equipamentos', key]
  );
  if (!file.rows.length) throw new InventoryError('O documento do certificado não foi encontrado.');
  return {
    certificado_calibracao: certificate, certificado_url: url,
    data_calibragem: calibrated, data_proxima_calibracao: next,
  };
}

async function insert(client: PoolClient, table: 'emergency_kits' | 'movements', payload: RecordData) {
  const result = await client.query(
    `INSERT INTO continental."${table}" (payload) VALUES ($1::jsonb) RETURNING id`,
    [JSON.stringify(payload)]
  );
  return Number(result.rows[0].id);
}

async function update(client: PoolClient, itemId: number, payload: RecordData) {
  await client.query(
    'UPDATE continental.emergency_kits SET payload = payload || $2::jsonb, updated_at = now() WHERE id = $1',
    [itemId, JSON.stringify(payload)]
  );
}

async function getItem(client: PoolClient, itemId: number): Promise<RecordData> {
  const result = await client.query('SELECT payload FROM continental.emergency_kits WHERE id = $1', [itemId]);
  const item = result.rows[0]?.payload as RecordData | undefined;
  if (!item || item.archived === true) throw new InventoryError('Item não encontrado ou arquivado.');
  return item;
}

function snapshot(item: RecordData): RecordData {
  return {
    item_name: item.name,
    category: item.category,
    certificado_calibracao: item.certificado_calibracao || null,
    certificado_url: item.certificado_url || null,
    data_calibragem: item.data_calibragem || null,
    data_proxima_calibracao: item.data_proxima_calibracao || null,
  };
}

function sameCertificate(a: RecordData, b: RecordData): boolean {
  return Boolean(text(a.certificado_calibracao)) &&
    ['certificado_calibracao', 'certificado_url', 'data_calibragem', 'data_proxima_calibracao']
      .every((key) => (a[key] || null) === (b[key] || null));
}

async function execute(client: PoolClient, body: RecordData, user: AuthenticatedUser) {
  const recordMovement = (payload: RecordData) =>
    insert(client, 'movements', {
      ...payload, operation_id: body.operationId,
      actor_id: user.id, actor_username: user.username, actor_name: user.displayName,
    });
  if (body.action === 'add') {
    const raw = body.item;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new InventoryError('Item inválido.');
    const input = raw as RecordData;
    const name = text(input.name);
    const category = text(input.category);
    const location = text(input.location);
    const amount = quantity(input.quantity);
    const batch = text(input.batch) || null;
    const expiry = text(input.expiry_date);
    if (!name || !location || !['medicamento', 'equipamento', 'consumivel', 'outro'].includes(category)) {
      throw new InventoryError('Preencha nome, categoria e localização.');
    }
    if (category !== 'equipamento' && !validDate(expiry)) throw new InventoryError('Informe uma validade válida.');
    const details = category === 'equipamento' ? await equipmentDetails(client, input) : {};
    let item: RecordData = {
      name, category, location, quantity: amount,
      expiry_date: category === 'equipamento' ? '' : expiry,
      last_inspection: today(), batch: category === 'equipamento' ? null : batch,
      notes: text(input.notes) || null, ...details,
    };
    let itemId: number;
    const existing = category === 'equipamento' ? { rows: [] } : await client.query(
      `SELECT id, payload FROM continental.emergency_kits
       WHERE payload->>'name' = $1 AND payload->>'category' = $2 AND payload->>'location' = $3
         AND COALESCE(payload->>'batch', '') = $4 AND COALESCE(payload->>'archived', 'false') <> 'true'
       ORDER BY id LIMIT 1`,
      [name, category, location, batch || '']
    );
    if (existing.rows.length) {
      const current = existing.rows[0].payload as RecordData;
      if (current.expiry_date !== expiry) {
        throw new InventoryError('Este lote já existe com outra validade. Confira os dados antes de continuar.');
      }
      itemId = Number(existing.rows[0].id);
      item = current;
      await update(client, itemId, { quantity: Number(current.quantity) + amount });
    } else {
      itemId = await insert(client, 'emergency_kits', item);
    }
    await recordMovement({
      item_id: itemId, type: 'in', quantity: amount, batch,
      destination: location, notes: text(input.notes) || 'Entrada no estoque', ...snapshot(item),
    });
    return;
  }

  const itemId = id(body.itemId);
  const item = await getItem(client, itemId);
  if (body.action === 'archive') {
    if (item.category === 'medicamento' && user.role !== 'admin') {
      throw new InventoryForbiddenError('Somente administradores podem arquivar medicamentos.');
    }
    await update(client, itemId, { archived: true });
    await recordMovement({
      item_id: itemId, type: 'removed', quantity: item.quantity, batch: item.batch || null,
      source: item.location, notes: 'Item arquivado', ...snapshot(item),
    });
    return;
  }
  if (body.action === 'calibrate') {
    if (item.category !== 'equipamento') throw new InventoryError('Somente equipamentos podem ser calibrados.');
    const details = await equipmentDetails(client, body);
    await update(client, itemId, details);
    await recordMovement({
      item_id: itemId, type: 'calibration', quantity: item.quantity, source: item.location,
      previous_certificado_calibracao: item.certificado_calibracao || null,
      previous_certificado_url: item.certificado_url || null,
      notes: 'Atualização de calibração', ...snapshot({ ...item, ...details }),
    });
    return;
  }
  if (body.action !== 'send' && body.action !== 'discard') throw new InventoryError('Operação inválida.');
  const amount = quantity(body.quantity);
  const current = Number(item.quantity);
  if (!Number.isSafeInteger(current) || current < amount) throw new InventoryError('Quantidade insuficiente em estoque. Atualize a página.');
  const isEquipment = item.category === 'equipamento';
  if (isEquipment && body.action === 'discard') throw new InventoryError('Equipamentos não podem ser descartados por validade de medicamento.');
  const date = text(isEquipment ? item.data_proxima_calibracao : item.expiry_date);
  if (isEquipment && body.action === 'send' && (!validDate(date) || date < today())) {
    throw new InventoryError('Atualize a calibração vencida ou ausente antes do envio.');
  }
  if (!isEquipment) {
    const limit = new Date(`${today()}T00:00:00Z`);
    limit.setUTCDate(limit.getUTCDate() + 60);
    const restricted = validDate(date) && date <= limit.toISOString().slice(0, 10);
    if (body.action === 'send' && restricted) throw new InventoryError('O item está vencido ou próximo do vencimento.');
    if (body.action === 'discard' && !restricted) throw new InventoryError('O descarte só é permitido para itens vencidos ou próximos do vencimento.');
  }
  const destination = text(body.destination);
  if (body.action === 'send' && (!destination || destination === item.location)) {
    throw new InventoryError('Informe um destino diferente da origem.');
  }
  await update(client, itemId, { quantity: current - amount });
  if (body.action === 'send') {
    const candidates = await client.query(
      `SELECT id, payload FROM continental.emergency_kits
       WHERE payload->>'name' = $1 AND payload->>'category' = $2 AND payload->>'location' = $3
         AND COALESCE(payload->>'archived', 'false') <> 'true' ORDER BY id`,
      [item.name, item.category, destination]
    );
    const destinationRow = candidates.rows.find((row) => {
      const candidate = row.payload as RecordData;
      return candidate.expiry_date === item.expiry_date &&
        (isEquipment ? sameCertificate(candidate, item) : (candidate.batch || null) === (item.batch || null));
    });
    let destinationId: number;
    if (destinationRow) {
      destinationId = Number(destinationRow.id);
      await update(client, destinationId, { quantity: Number(destinationRow.payload.quantity) + amount });
    } else {
      destinationId = await insert(client, 'emergency_kits', {
        ...item, quantity: amount, location: destination, last_inspection: today(),
      });
    }
    await recordMovement({
      item_id: destinationId, type: 'in', quantity: amount, batch: item.batch || null,
      source: item.location, destination, notes: text(body.notes) || 'Recebimento por transferência', ...snapshot(item),
    });
  }
  await recordMovement({
    item_id: itemId, type: body.action === 'send' ? 'out' : 'discard', quantity: amount,
    batch: item.batch || null, source: item.location,
    destination: body.action === 'send' ? destination : 'Descarte',
    notes: text(body.notes) || (body.action === 'send' ? `Transferência para ${destination}` : 'Descarte por vencimento'),
    ...snapshot(item),
  });
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  if (!canAccessModule(user.permissions, ['medicamentos'])) {
    return NextResponse.json({ error: 'Sem permissão para acessar este módulo.' }, { status: 403 });
  }
  let body: RecordData;
  try {
    body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('invalid');
  } catch {
    return NextResponse.json({ error: 'Solicitação inválida.' }, { status: 400 });
  }
  if (typeof body.operationId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.operationId)) {
    return NextResponse.json({ error: 'Identificador de operação inválido.' }, { status: 400 });
  }
  let client: PoolClient | undefined;
  try {
    client = await getDatabasePool().connect();
    await client.query('BEGIN');
    await client.query('LOCK TABLE continental.emergency_kits, continental.movements IN SHARE ROW EXCLUSIVE MODE');
    const previous = await client.query(
      "SELECT id FROM continental.movements WHERE payload->>'operation_id' = $1 LIMIT 1",
      [body.operationId]
    );
    if (previous.rows.length) {
      await client.query('COMMIT');
      return NextResponse.json({ ok: true, replayed: true });
    }
    await execute(client, body, user);
    await client.query('COMMIT');
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (client) await client.query('ROLLBACK');
    if (error instanceof InventoryForbiddenError) return NextResponse.json({ error: error.message }, { status: 403 });
    if (error instanceof InventoryError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('Erro na operação de estoque:', error);
    return NextResponse.json({ error: 'Não foi possível concluir a operação de estoque.' }, { status: 500 });
  } finally {
    client?.release();
  }
}
