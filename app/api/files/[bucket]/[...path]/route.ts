import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2';
import {
  canAccessModule,
  FILE_BUCKET_MODULES,
} from '../../../../lib/modulePermissions';
import { getAuthenticatedUser } from '../../../../lib/server/auth';
import { getMysqlPool } from '../../../../lib/server/mysql';

export const runtime = 'nodejs';

const ALLOWED_BUCKETS = new Set([
  'atestados',
  'certificados',
  'medicamentos',
  'documentos',
  'pre-mer-pdfs',
  'refeicoes',
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ bucket: string; path: string[] }> }
) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { bucket, path: pathSegments } = await context.params;
  const key = pathSegments.join('/');
  if (!ALLOWED_BUCKETS.has(bucket) || !key || key.includes('\\') || key.split('/').some((part) => part === '.' || part === '..')) {
    return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 });
  }
  const requiredModules = FILE_BUCKET_MODULES[bucket];
  if (!requiredModules || !canAccessModule(user.permissions, requiredModules)) {
    return NextResponse.json({ error: 'Sem permissão para acessar este módulo.' }, { status: 403 });
  }

  try {
    const pool = getMysqlPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT storage_name, original_name, content_type
       FROM app_files WHERE bucket = ? AND file_key = ? LIMIT 1`,
      [bucket, key]
    );
    if (!rows.length) {
      return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 });
    }

    const root = path.resolve(process.cwd(), process.env.FILE_STORAGE_DIR || 'storage/private');
    const filePath = path.resolve(root, String(rows[0].storage_name));
    if (path.dirname(filePath) !== root) {
      return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 });
    }

    const bytes = await readFile(filePath);
    const fileName = String(rows[0].original_name).replace(/["\\\r\n]/g, '_');
    const contentType = String(rows[0].content_type);
    const inline = contentType === 'application/pdf' || contentType.startsWith('image/');
    return new NextResponse(bytes, {
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(bytes.byteLength),
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${fileName}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Erro ao ler arquivo privado:', error);
    return NextResponse.json({ error: 'Não foi possível ler o arquivo.' }, { status: 500 });
  }
}
