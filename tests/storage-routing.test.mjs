import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);

function loadModule(path, mocks = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const exports = {};
  const module = { exports };
  runInNewContext(code, {
    module, exports, Buffer, Response, URL, console,
    process: { env: { SUPABASE_URL: 'https://test.invalid', SUPABASE_ANON_KEY: 'sb_publishable_test', SUPABASE_SERVICE_ROLE_KEY: 'secret' } },
    require: (name) => name in mocks ? mocks[name] : require(name),
  });
  return module.exports;
}

const buckets = loadModule('../app/lib/fileBuckets.ts');
const permissions = loadModule('../app/lib/modulePermissions.ts', { './fileBuckets': buckets });

class NextResponse extends Response {
  static json(data, init) {
    return Response.json(data, init);
  }
}

function createRoutes({ allowed = true } = {}) {
  const calls = [];
  let pending;
  const storage = {
    getBucket: async (name) => {
      calls.push(['getBucket', name]);
      return { data: { public: false, file_size_limit: 20 * 1024 * 1024 }, error: null };
    },
    from: (name) => ({
      createSignedUploadUrl: async (id) => {
        calls.push(['sign', name, id]);
        return { data: { token: 'signed-token' }, error: null };
      },
      download: async (id) => {
        calls.push(['download', name, id]);
        return { data: new Blob(['%PDF-test']), error: null };
      },
    }),
  };
  const connection = {
    query: async (sql, args) => {
      if (sql.includes('SELECT * FROM continental.pending_uploads')) return { rows: [pending] };
      if (sql.includes('SELECT storage_name FROM continental.app_files')) return { rows: [] };
      if (sql.includes('INSERT INTO continental.app_files')) {
        calls.push(['save', args[0], args[2]]);
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const pool = {
    query: async (sql, args) => {
      if (sql.includes('SELECT id FROM continental.app_files')) return { rows: [], rowCount: 0 };
      if (sql.includes('INSERT INTO continental.pending_uploads')) {
        pending = { id: args[0], bucket: args[2], file_key: args[3], original_name: args[4], upsert: args[5] };
      }
      return { rows: [], rowCount: 1 };
    },
    connect: async () => connection,
  };
  const route = loadModule('../app/api/files/route.ts', {
    'next/server': { NextResponse },
    '../../lib/fileBuckets': buckets,
    '../../lib/modulePermissions': permissions,
    '../../lib/server/auth': { getAuthenticatedUser: async () => ({ id: 1, permissions: allowed ? ['medicamentos'] : ['certificados'] }) },
    '../../lib/server/database': { getDatabasePool: () => pool },
    '../../lib/server/storage': { getStorageClient: () => ({ storage }) },
  });
  const post = (body) => route.POST(new Request('https://example.test/api/files', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }));
  return { calls, post };
}

test('equipment certificates are uploaded and finalized in their dedicated private bucket', async () => {
  const { calls, post } = createRoutes();
  const prepared = await post({
    action: 'prepare', bucket: 'medicamentos-equipamentos',
    key: 'equipment-certificates/test.pdf', name: 'test.pdf', size: 9, upsert: false,
  });
  assert.equal(prepared.status, 200);
  const data = await prepared.json();
  assert.equal(data.storageBucket, 'medicamentos-equipamentos');
  const finished = await post({ action: 'finish', id: data.id });
  assert.equal(finished.status, 200);
  assert.ok(calls.some(([operation, bucket]) => operation === 'download' && bucket === 'medicamentos-equipamentos'));
  assert.ok(calls.some(([operation, bucket]) => operation === 'save' && bucket === 'medicamentos-equipamentos'));
});

test('existing medication certificates continue using the original bucket', async () => {
  const { calls, post } = createRoutes();
  const response = await post({
    action: 'prepare', bucket: 'medicamentos',
    key: 'equipment-certificates/old.pdf', name: 'old.pdf', size: 9, upsert: false,
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).storageBucket, 'continental-private');
  assert.ok(calls.some(([operation, bucket]) => operation === 'sign' && bucket === 'continental-private'));
});

test('equipment uploads require medication permissions', async () => {
  const { calls, post } = createRoutes({ allowed: false });
  const response = await post({
    action: 'prepare', bucket: 'medicamentos-equipamentos',
    key: 'equipment-certificates/test.pdf', name: 'test.pdf', size: 9, upsert: false,
  });
  assert.equal(response.status, 403);
  assert.equal(calls.length, 0);
});

test('existing medication certificate links are read from the original bucket', async () => {
  const calls = [];
  const route = loadModule('../app/api/files/[bucket]/[...path]/route.ts', {
    'next/server': { NextResponse },
    '../../../../lib/fileBuckets': buckets,
    '../../../../lib/modulePermissions': permissions,
    '../../../../lib/server/auth': { getAuthenticatedUser: async () => ({ permissions: ['medicamentos'] }) },
    '../../../../lib/server/database': {
      getDatabasePool: () => ({
        query: async () => ({ rows: [{ storage_name: 'old-id', original_name: 'old.pdf', content_type: 'application/pdf' }] }),
      }),
    },
    '../../../../lib/server/storage': {
      getStorageClient: () => ({
        storage: {
          from: (name) => ({
            download: async (id) => {
              calls.push([name, id]);
              return { data: new Blob(['%PDF-test']), error: null };
            },
          }),
        },
      }),
    },
  });
  const response = await route.GET(new Request('https://example.test'), {
    params: Promise.resolve({ bucket: 'medicamentos', path: ['equipment-certificates', 'old.pdf'] }),
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '%PDF-test');
  assert.equal(calls[0][0], 'continental-private');
  assert.equal(calls[0][1], 'old-id');
});
