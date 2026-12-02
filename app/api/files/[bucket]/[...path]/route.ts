import { NextResponse } from 'next/server';
import {
  canAccessModule,
  FILE_BUCKET_MODULES,
} from '../../../../lib/modulePermissions';
import { getAuthenticatedUser } from '../../../../lib/server/auth';
import { getDatabasePool } from '../../../../lib/server/database';
import { getStorageClient, STORAGE_BUCKET } from '../../../../lib/server/storage';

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
    const pool = getDatabasePool();
    const { rows } = await pool.query(
      `SELECT storage_name, original_name, content_type
       FROM continental.app_files WHERE bucket = $1 AND file_key = $2 LIMIT 1`,
      [bucket, key]
    );
    if (!rows.length) {
      return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 });
    }

    const { data: file, error } = await getStorageClient().storage.from(STORAGE_BUCKET).download(String(rows[0].storage_name));
    if (error) throw error;
    const fileName = String(rows[0].original_name).replace(/["\\\r\n]/g, '_');
    const contentType = String(rows[0].content_type);
    const inline = contentType === 'application/pdf' || contentType.startsWith('image/');
    return new NextResponse(file.stream(), {
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(file.size),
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
