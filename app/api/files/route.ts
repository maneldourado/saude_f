import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2';
import {
  canAccessModule,
  FILE_BUCKET_MODULES,
  FILE_BUCKET_WRITE_MODULES,
} from '../../lib/modulePermissions';
import { getAuthenticatedUser } from '../../lib/server/auth';
import { getMysqlPool } from '../../lib/server/mysql';

export const runtime = 'nodejs';

const ALLOWED_BUCKETS = new Set([
  'atestados',
  'certificados',
  'medicamentos',
  'documentos',
  'pre-mer-pdfs',
  'refeicoes',
]);
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PATH_LENGTH = 500;

function isValidBucket(bucket: string): boolean {
  return ALLOWED_BUCKETS.has(bucket);
}

function isValidKey(key: string): boolean {
  return (
    key.length > 0 &&
    key.length <= MAX_PATH_LENGTH &&
    !key.includes('\\') &&
    !key.includes('\0') &&
    key.split('/').every((part) => part.length > 0 && part !== '.' && part !== '..')
  );
}

function getStorageRoot() {
  return path.resolve(process.cwd(), process.env.FILE_STORAGE_DIR || 'storage/private');
}

function sniffContentType(bytes: Buffer) {
  if (bytes.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return 'image/png';
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (bytes.subarray(0, 3).toString('ascii') === 'GIF') return 'image/gif';
  if (
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return 'application/octet-stream';
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const form = await request.formData();
  const bucket = form.get('bucket');
  const key = form.get('key');
  const upsert = form.get('upsert') === 'true';
  const file = form.get('file');

  if (
    typeof bucket !== 'string' ||
    !isValidBucket(bucket) ||
    typeof key !== 'string' ||
    !isValidKey(key) ||
    !(file instanceof File)
  ) {
    return NextResponse.json({ error: 'Dados do arquivo inválidos.' }, { status: 400 });
  }
  const requiredModules = FILE_BUCKET_WRITE_MODULES[bucket];
  if (!requiredModules || !canAccessModule(user.permissions, requiredModules)) {
    return NextResponse.json({ error: 'Sem permissão para acessar este módulo.' }, { status: 403 });
  }
  if (file.size === 0 || file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: 'O arquivo deve ter entre 1 byte e 20 MB.' }, { status: 413 });
  }

  try {
    const pool = getMysqlPool();
    const [existing] = await pool.query<RowDataPacket[]>(
      'SELECT id, storage_name FROM app_files WHERE bucket = ? AND file_key = ? LIMIT 1',
      [bucket, key]
    );
    if (existing.length && !upsert) {
      return NextResponse.json({ error: 'Já existe um arquivo com esse caminho.' }, { status: 409 });
    }

    const storageName = randomUUID();
    const root = getStorageRoot();
    const finalPath = path.join(root, storageName);
    const temporaryPath = `${finalPath}.upload`;
    const bytes = Buffer.from(await file.arrayBuffer());
    const contentType = sniffContentType(bytes);
    if (
      bucket === 'medicamentos' &&
      !['application/pdf', 'image/jpeg', 'image/png'].includes(contentType)
    ) {
      return NextResponse.json(
        { error: 'O certificado deve ser um arquivo PDF, JPG ou PNG válido.' },
        { status: 415 }
      );
    }

    await mkdir(root, { recursive: true, mode: 0o700 });
    await writeFile(temporaryPath, bytes, { flag: 'wx', mode: 0o600 });
    await rename(temporaryPath, finalPath);

    const sha256 = createHash('sha256').update(bytes).digest('hex');

    try {
      if (existing.length) {
        await pool.query(
          `UPDATE app_files
           SET storage_name = ?, original_name = ?, content_type = ?, byte_size = ?, sha256 = ?
           WHERE id = ?`,
          [
            storageName,
            path.basename(file.name).slice(0, 255) || 'arquivo',
            contentType.slice(0, 127),
            bytes.length,
            sha256,
            existing[0].id,
          ]
        );
        await rm(path.join(root, String(existing[0].storage_name)), { force: true });
      } else {
        await pool.query(
          `INSERT INTO app_files
             (bucket, file_key, storage_name, original_name, content_type, byte_size, sha256)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            bucket,
            key,
            storageName,
            path.basename(file.name).slice(0, 255) || 'arquivo',
            contentType.slice(0, 127),
            bytes.length,
            sha256,
          ]
        );
      }
    } catch (error) {
      await rm(finalPath, { force: true });
      throw error;
    }

    return NextResponse.json({
      data: { path: key, fullPath: `${bucket}/${key}` },
      error: null,
    });
  } catch (error) {
    console.error('Erro ao armazenar arquivo privado:', error);
    return NextResponse.json({ error: 'Não foi possível armazenar o arquivo.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  let body: { bucket?: unknown; paths?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Corpo da solicitação inválido.' }, { status: 400 });
  }

  if (
    typeof body.bucket !== 'string' ||
    !isValidBucket(body.bucket) ||
    !Array.isArray(body.paths) ||
    body.paths.length > 100 ||
    body.paths.some((key) => typeof key !== 'string' || !isValidKey(key))
  ) {
    return NextResponse.json({ error: 'Caminhos inválidos.' }, { status: 400 });
  }
  const requiredModules = FILE_BUCKET_WRITE_MODULES[body.bucket];
  if (!requiredModules || !canAccessModule(user.permissions, requiredModules)) {
    return NextResponse.json({ error: 'Sem permissão para acessar este módulo.' }, { status: 403 });
  }

  try {
    const pool = getMysqlPool();
    const root = getStorageRoot();
    const removed: { name: string }[] = [];

    for (const key of body.paths as string[]) {
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT id, storage_name FROM app_files WHERE bucket = ? AND file_key = ?',
        [body.bucket, key]
      );
      if (!rows.length) continue;

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        await connection.query('DELETE FROM app_files WHERE id = ?', [rows[0].id]);
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }

      await rm(path.join(root, String(rows[0].storage_name)), { force: true });
      removed.push({ name: key });
    }

    return NextResponse.json({ data: removed, error: null });
  } catch (error) {
    console.error('Erro ao remover arquivo privado:', error);
    return NextResponse.json({ error: 'Não foi possível remover o arquivo.' }, { status: 500 });
  }
}
