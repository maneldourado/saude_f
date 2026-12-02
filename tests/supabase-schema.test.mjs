import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

let db;
before(async () => {
  db = await PGlite.create();
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated;');
  await db.exec(await readFile(new URL('../database/supabase.sql', import.meta.url), 'utf8'));
});
after(async () => { await db?.close(); });

test('domain records preserve payload and update only matching rows', async () => {
  const inserted = await db.query(
    `INSERT INTO continental."colaboradores" (payload)
     VALUES ($1::jsonb), ($2::jsonb) RETURNING id, payload, created_at, updated_at`,
    [JSON.stringify({ codigo: 'A', nome: 'Ana', ativo: true }), JSON.stringify({ codigo: 'B', nome: 'Bia' })]
  );
  assert.equal(inserted.rows.length, 2);
  const updated = await db.query(
    `UPDATE continental."colaboradores" SET payload = payload || $2::jsonb, updated_at = now()
     WHERE payload ->> 'codigo' = $1 RETURNING id, payload, created_at, updated_at`,
    ['A', JSON.stringify({ nome: 'Nova', nota: null })]
  );
  assert.equal(updated.rows.length, 1);
  assert.deepEqual(updated.rows[0].payload, { codigo: 'A', nome: 'Nova', ativo: true, nota: null });
  const other = await db.query("SELECT payload FROM continental.colaboradores WHERE payload ->> 'codigo' = $1", ['B']);
  assert.equal(other.rows[0].payload.nome, 'Bia');
});

test('anonymous roles cannot access the private application schema', async () => {
  const result = await db.query(
    "SELECT has_schema_privilege('anon', 'continental', 'USAGE') AS anon_access, has_schema_privilege('authenticated', 'continental', 'USAGE') AS authenticated_access"
  );
  assert.deepEqual(result.rows[0], { anon_access: false, authenticated_access: false });
});

test('user names and file keys remain unique', async () => {
  await db.query(
    "INSERT INTO continental.app_users (username, display_name, password_hash) VALUES ($1, $2, $3)",
    ['teste', 'Teste', 'hash']
  );
  await assert.rejects(
    db.query("INSERT INTO continental.app_users (username, display_name, password_hash) VALUES ($1, $2, $3)", ['teste', 'Teste', 'hash']),
    { code: '23505' }
  );
  await db.query(
    `INSERT INTO continental.app_files (bucket, file_key, storage_name, original_name, content_type, byte_size, sha256)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    ['atestados', 'file', 'f5272a80-dcda-4a2d-90f4-0579bb5e79bb', 'file', 'application/pdf', 1, 'a'.repeat(64)]
  );
  await assert.rejects(
    db.query(
      `INSERT INTO continental.app_files (bucket, file_key, storage_name, original_name, content_type, byte_size, sha256)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      ['atestados', 'file', '33a90823-bb82-43dc-8863-9bc5a5956373', 'file', 'application/pdf', 1, 'b'.repeat(64)]
    ),
    { code: '23505' }
  );
});
