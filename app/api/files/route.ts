import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { EQUIPMENT_FILE_BUCKET, getStorageBucket, isFileBucket } from '../../lib/fileBuckets';
import { canAccessModule, FILE_BUCKET_WRITE_MODULES } from '../../lib/modulePermissions';
import { getAuthenticatedUser } from '../../lib/server/auth';
import { getDatabasePool } from '../../lib/server/database';
import { getStorageClient } from '../../lib/server/storage';

export const runtime = 'nodejs';

const MAX_FILE_BYTES = 20 * 1024 * 1024;

function validKey(key: string) {
  return key.length > 0 && key.length <= 500 && !key.includes('\\') &&
    !key.includes('\0') && key.split('/').every((part) => part && part !== '.' && part !== '..');
}

function contentType(bytes: Buffer) {
  if (bytes.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 3).toString('ascii') === 'GIF') return 'image/gif';
  if (bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return 'application/octet-stream';
}

function getPublicKey() {
  const key = process.env.SUPABASE_ANON_KEY;
  if (!key || key === process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_ANON_KEY deve ser uma chave publicável, não a chave secreta.');
  }
  if (key.startsWith('sb_publishable_')) return key;
  try {
    const parts = key.split('.');
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (parts.length === 3 && payload.role === 'anon') return key;
  } catch {
    throw new Error('SUPABASE_ANON_KEY não é uma chave publicável válida.');
  }
  throw new Error('SUPABASE_ANON_KEY não é uma chave publicável válida.');
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Corpo da solicitação inválido.' }, { status: 400 });
  }
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
  }

  try {
    const pool = getDatabasePool();
    if (body.action === 'prepare') {
      const { bucket, key, name, size, upsert } = body;
      if (typeof bucket !== 'string' || !isFileBucket(bucket) ||
          typeof key !== 'string' || !validKey(key) ||
          typeof name !== 'string' || name.length > 255 ||
          typeof size !== 'number' || !Number.isSafeInteger(size) || size <= 0 ||
          size > MAX_FILE_BYTES || typeof upsert !== 'boolean') {
        return NextResponse.json({ error: 'Dados do arquivo inválidos.' }, { status: 400 });
      }
      if (!canAccessModule(user.permissions, FILE_BUCKET_WRITE_MODULES[bucket] ?? [])) {
        return NextResponse.json({ error: 'Sem permissão para acessar este módulo.' }, { status: 403 });
      }
      const existing = await pool.query('SELECT id FROM continental.app_files WHERE bucket = $1 AND file_key = $2', [bucket, key]);
      if (existing.rowCount && !upsert) return NextResponse.json({ error: 'Já existe um arquivo com esse caminho.' }, { status: 409 });
      const url = process.env.SUPABASE_URL;
      const anonKey = getPublicKey();
      if (!url) throw new Error('Configure SUPABASE_URL.');
      const storageBucket = getStorageBucket(bucket);
      const storageClient = getStorageClient();
      const bucketInfo = await storageClient.storage.getBucket(storageBucket);
      if (bucketInfo.error) throw bucketInfo.error;
      const sizeLimit = Number(bucketInfo.data.file_size_limit);
      if (bucketInfo.data.public || !Number.isSafeInteger(sizeLimit) ||
          sizeLimit <= 0 || sizeLimit > MAX_FILE_BYTES) {
        throw new Error('O bucket deve ser privado e ter limite de arquivo de até 20 MB.');
      }
      const id = randomUUID();
      const storage = storageClient.storage.from(storageBucket);
      const { data, error } = await storage.createSignedUploadUrl(id);
      if (error) throw error;
      await pool.query(
        `INSERT INTO continental.pending_uploads (id, user_id, bucket, file_key, original_name, upsert, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, now() + interval '30 minutes')`,
        [id, user.id, bucket, key, path.basename(name).slice(0, 255) || 'arquivo', upsert]
      );
      return NextResponse.json({ id, token: data.token, url, anonKey, storageBucket });
    }

    if (body.action === 'finish' && typeof body.id === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.id)) {
      const connection = await pool.connect();
      let oldStorageName: string | null = null;
      try {
        await connection.query('BEGIN');
        const { rows } = await connection.query(
          `SELECT * FROM continental.pending_uploads
           WHERE id = $1 AND user_id = $2 AND expires_at > now() FOR UPDATE`,
          [body.id, user.id]
        );
        if (!rows.length) {
          await connection.query('ROLLBACK');
          return NextResponse.json({ error: 'Upload inválido ou expirado.' }, { status: 400 });
        }
        const pending = rows[0];
        if (!canAccessModule(user.permissions, FILE_BUCKET_WRITE_MODULES[pending.bucket] ?? [])) {
          await connection.query('ROLLBACK');
          return NextResponse.json({ error: 'Sem permissão para acessar este módulo.' }, { status: 403 });
        }
        const storage = getStorageClient().storage.from(getStorageBucket(pending.bucket));
        const { data, error } = await storage.download(body.id);
        if (error) throw error;
        if (data.size === 0 || data.size > MAX_FILE_BYTES) {
          await connection.query('ROLLBACK');
          return NextResponse.json({ error: 'O arquivo deve ter entre 1 byte e 20 MB.' }, { status: 413 });
        }
        const bytes = Buffer.from(await data.arrayBuffer());
        const type = contentType(bytes);
        if ((pending.bucket === 'medicamentos' || pending.bucket === EQUIPMENT_FILE_BUCKET) &&
            !['application/pdf', 'image/jpeg', 'image/png'].includes(type)) {
          await connection.query('ROLLBACK');
          return NextResponse.json({ error: 'O certificado deve ser um arquivo PDF, JPG ou PNG válido.' }, { status: 415 });
        }
        const previous = await connection.query(
          'SELECT storage_name FROM continental.app_files WHERE bucket = $1 AND file_key = $2 FOR UPDATE',
          [pending.bucket, pending.file_key]
        );
        if (previous.rows.length && !pending.upsert) {
          await connection.query('ROLLBACK');
          return NextResponse.json({ error: 'Já existe um arquivo com esse caminho.' }, { status: 409 });
        }
        oldStorageName = previous.rows[0]?.storage_name ?? null;
        const saved = await connection.query(
          `INSERT INTO continental.app_files (bucket, file_key, storage_name, original_name, content_type, byte_size, sha256)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (bucket, file_key) DO UPDATE SET storage_name = EXCLUDED.storage_name,
             original_name = EXCLUDED.original_name, content_type = EXCLUDED.content_type,
             byte_size = EXCLUDED.byte_size, sha256 = EXCLUDED.sha256
           WHERE $8 = true`,
          [pending.bucket, pending.file_key, body.id, pending.original_name, type, bytes.length,
            createHash('sha256').update(bytes).digest('hex'), pending.upsert]
        );
        if (!saved.rowCount) {
          await connection.query('ROLLBACK');
          return NextResponse.json({ error: 'Já existe um arquivo com esse caminho.' }, { status: 409 });
        }
        await connection.query('DELETE FROM continental.pending_uploads WHERE id = $1', [body.id]);
        await connection.query('COMMIT');
        if (oldStorageName) {
          const removed = await storage.remove([oldStorageName]);
          if (removed.error) console.error('Falha ao remover versão anterior do arquivo:', removed.error);
        }
        return NextResponse.json({ data: { path: pending.file_key, fullPath: `${pending.bucket}/${pending.file_key}` }, error: null });
      } catch (error) {
        await connection.query('ROLLBACK');
        throw error;
      } finally {
        connection.release();
      }
    }
    return NextResponse.json({ error: 'Operação inválida.' }, { status: 400 });
  } catch (error) {
    console.error('Erro ao armazenar arquivo privado:', error);
    return NextResponse.json({ error: 'Não foi possível armazenar o arquivo.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  let body: { bucket?: unknown; paths?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Corpo da solicitação inválido.' }, { status: 400 });
  }
  if (!body || typeof body.bucket !== 'string' || !isFileBucket(body.bucket) ||
      !Array.isArray(body.paths) || body.paths.length > 100 ||
      body.paths.some((key) => typeof key !== 'string' || !validKey(key))) {
    return NextResponse.json({ error: 'Caminhos inválidos.' }, { status: 400 });
  }
  if (!canAccessModule(user.permissions, FILE_BUCKET_WRITE_MODULES[body.bucket] ?? [])) {
    return NextResponse.json({ error: 'Sem permissão para acessar este módulo.' }, { status: 403 });
  }
  try {
    const pool = getDatabasePool();
    const storage = getStorageClient().storage.from(getStorageBucket(body.bucket));
    const removed: { name: string }[] = [];
    for (const key of body.paths as string[]) {
      const { rows } = await pool.query(
        'SELECT id, storage_name FROM continental.app_files WHERE bucket = $1 AND file_key = $2',
        [body.bucket, key]
      );
      if (!rows.length) continue;
      const { error } = await storage.remove([rows[0].storage_name]);
      if (error) throw error;
      await pool.query('DELETE FROM continental.app_files WHERE id = $1 AND storage_name = $2', [rows[0].id, rows[0].storage_name]);
      removed.push({ name: key });
    }
    return NextResponse.json({ data: removed, error: null });
  } catch (error) {
    console.error('Erro ao remover arquivo privado:', error);
    return NextResponse.json({ error: 'Não foi possível remover o arquivo.' }, { status: 500 });
  }
}
