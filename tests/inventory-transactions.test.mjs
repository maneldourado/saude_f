import { before, beforeEach, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';

const read = promisify(readFile);
let db;
let failMovement = false;
let post;

before(async () => {
  db = await PGlite.create();
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated;');
  await db.exec(await read(new URL('../database/supabase.sql', import.meta.url), 'utf8'));
  const source = readFileSync(new URL('../app/api/inventory/route.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const mocks = {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } },
    '../../lib/modulePermissions': { canAccessModule: (permissions) => permissions.includes('medicamentos') },
    '../../lib/server/auth': { getAuthenticatedUser: async () => ({ id: 1, permissions: ['medicamentos'] }) },
    '../../lib/server/database': { getDatabasePool: () => ({ connect: async () => ({
      query: async (sql, params) => {
        if (failMovement && sql.includes('INSERT INTO continental."movements"')) {
          failMovement = false;
          throw new Error('injected movement failure');
        }
        return db.query(sql, params);
      },
      release() {},
    }) }) },
  };
  runInNewContext(code, {
    module, exports: module.exports, console: { error() {} }, Date, Intl,
    require: (name) => {
      if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
      return mocks[name];
    },
  });
  post = module.exports.POST;
});

beforeEach(async () => {
  failMovement = false;
  await db.exec('DELETE FROM continental.movements; DELETE FROM continental.emergency_kits; DELETE FROM continental.app_files;');
});
after(async () => { await db?.close(); });

async function request(body, operationId = randomUUID()) {
  return post({ json: async () => ({ ...body, operationId }) });
}

async function item(payload) {
  const result = await db.query(
    'INSERT INTO continental.emergency_kits (payload) VALUES ($1::jsonb) RETURNING id',
    [JSON.stringify(payload)]
  );
  return Number(result.rows[0].id);
}

async function rows(table) {
  return (await db.query(`SELECT id, payload FROM continental.${table} ORDER BY id`)).rows;
}

async function certificate(key) {
  await db.query(
    `INSERT INTO continental.app_files (bucket, file_key, storage_name, original_name, content_type, byte_size, sha256)
     VALUES ('medicamentos-equipamentos', $1, $2, 'cert.pdf', 'application/pdf', 1, $3)`,
    [key, randomUUID(), 'a'.repeat(64)]
  );
  return `/api/files/medicamentos-equipamentos/${key}`;
}

const equipment = (overrides = {}) => ({
  name: 'Monitor', category: 'equipamento', quantity: 3, location: 'Inventário da base',
  expiry_date: '', batch: null, certificado_calibracao: 'CERT-1',
  certificado_url: '/api/files/medicamentos-equipamentos/cert.pdf',
  data_calibragem: '2025-01-01', data_proxima_calibracao: '2999-01-01', ...overrides,
});

test('transferencia preserva certificado, registra as duas pontas e nao duplica uma repeticao', async () => {
  const sourceId = await item(equipment());
  const operationId = randomUUID();
  const transfer = { action: 'send', itemId: sourceId, quantity: 2, destination: 'Santos Scout' };
  assert.equal((await request(transfer, operationId)).status, 200);
  assert.equal((await request(transfer, operationId)).body.replayed, true);
  let stock = await rows('emergency_kits');
  assert.equal(stock[0].payload.quantity, 1);
  assert.equal(stock[1].payload.quantity, 2);
  assert.equal(stock[1].payload.certificado_calibracao, 'CERT-1');
  assert.equal(stock[1].payload.certificado_url, equipment().certificado_url);
  const movements = await rows('movements');
  assert.equal(movements.length, 2);
  assert.equal(movements[0].payload.type, 'in');
  assert.equal(movements[0].payload.item_id, Number(stock[1].id));
  assert.equal(movements[1].payload.item_id, sourceId);
  assert.equal(movements[1].payload.certificado_calibracao, 'CERT-1');
  assert.equal((await request(transfer)).status, 400);
  assert.equal((await request({
    action: 'send', itemId: Number(stock[1].id), quantity: 2, destination: 'Inventário da base',
  })).status, 200);
  stock = await rows('emergency_kits');
  assert.equal(stock[0].payload.quantity, 3);
  assert.equal(stock[1].payload.quantity, 0);
});

test('falha no historico desfaz transferencia e cadastro', async () => {
  const sourceId = await item(equipment());
  const transferId = randomUUID();
  failMovement = true;
  assert.equal((await request({ action: 'send', itemId: sourceId, quantity: 2, destination: 'Santos Scout' }, transferId)).status, 500);
  let stock = await rows('emergency_kits');
  assert.equal(stock.length, 1);
  assert.equal(stock[0].payload.quantity, 3);
  assert.equal((await rows('movements')).length, 0);
  assert.equal((await request({ action: 'send', itemId: sourceId, quantity: 2, destination: 'Santos Scout' }, transferId)).status, 200);
  failMovement = true;
  assert.equal((await request({ action: 'add', item: {
    name: 'Medicamento', category: 'medicamento', location: 'Inventário da base',
    quantity: 5, expiry_date: '2999-01-01', batch: 'A',
  } })).status, 500);
  stock = await rows('emergency_kits');
  assert.equal(stock.length, 2);
});

test('calibracao vencida impede envio; renovar e arquivar preserva historico e certificados', async () => {
  const sourceId = await item(equipment({ data_proxima_calibracao: '2000-01-01' }));
  assert.equal((await request({ action: 'send', itemId: sourceId, quantity: 1, destination: 'Santos Scout' })).status, 400);
  const url = await certificate('new.pdf');
  assert.equal((await request({
    action: 'calibrate', itemId: sourceId, certificado_calibracao: 'CERT-2',
    certificado_url: url, data_calibragem: '2025-01-01', data_proxima_calibracao: '2999-01-01',
  })).status, 200);
  assert.equal((await request({ action: 'archive', itemId: sourceId })).status, 200);
  const stock = await rows('emergency_kits');
  assert.equal(stock[0].payload.archived, true);
  const history = await rows('movements');
  assert.equal(history.length, 2);
  assert.equal(history[0].payload.previous_certificado_calibracao, 'CERT-1');
  assert.equal(history[0].payload.previous_certificado_url, equipment().certificado_url);
  assert.equal(history[0].payload.certificado_url, url);
  assert.equal(history[1].payload.type, 'removed');
  assert.equal((await request({ action: 'send', itemId: sourceId, quantity: 1, destination: 'Santos Scout' })).status, 400);
});

test('cadastro de equipamento exige certificado armazenado e registra entrada', async () => {
  const url = await certificate('new.pdf');
  const payload = {
    action: 'add', item: {
      ...equipment(), certificado_url: '/api/files/medicamentos-equipamentos/inexistente.pdf',
    },
  };
  assert.equal((await request(payload)).status, 400);
  assert.equal((await rows('emergency_kits')).length, 0);
  payload.item.certificado_url = url;
  assert.equal((await request(payload)).status, 200);
  const stock = await rows('emergency_kits');
  const history = await rows('movements');
  assert.equal(stock[0].payload.certificado_url, url);
  assert.equal(history[0].payload.type, 'in');
  assert.equal(history[0].payload.certificado_calibracao, 'CERT-1');
});

test('envio mantem lote original e recusa mesma identificacao com validade diferente', async () => {
  const sourceId = await item({
    name: 'Medicamento', category: 'medicamento', quantity: 3, location: 'Inventário da base',
    expiry_date: '2999-01-01', batch: 'LOTE-A',
  });
  assert.equal((await request({
    action: 'send', itemId: sourceId, quantity: 1, destination: 'Santos Scout', batch: 'LOTE-B',
  })).status, 200);
  const stock = await rows('emergency_kits');
  assert.equal(stock[0].payload.batch, 'LOTE-A');
  assert.equal(stock[1].payload.batch, 'LOTE-A');
  assert.equal((await request({ action: 'add', item: {
    name: 'Medicamento', category: 'medicamento', quantity: 1, location: 'Inventário da base',
    expiry_date: '2998-01-01', batch: 'LOTE-A',
  } })).status, 400);
  assert.equal((await rows('emergency_kits'))[0].payload.quantity, 2);
});
