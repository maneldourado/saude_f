import { createClient } from '@supabase/supabase-js';

type QueryResult = {
  data: any;
  error: Error | null;
  count: number | null;
};

type QueryAction = 'select' | 'insert' | 'update' | 'delete';

class LocalQuery implements PromiseLike<QueryResult> {
  private action: QueryAction = 'select';
  private filters: Array<{ column: string; value: any }> = [];
  private orders: Array<{ column: string; ascending: boolean }> = [];
  private start = 0;
  private end: number | null = null;
  private maxRows: number | null = null;
  private payload: any[] = [];
  private returning = false;
  private headOnly = false;
  private includeCount = false;
  private singleResult = false;

  constructor(private readonly table: string) {}

  select(_columns = '*', options: { count?: string; head?: boolean } = {}) {
    this.returning = true;
    this.headOnly = Boolean(options.head);
    this.includeCount = Boolean(options.count);
    return this;
  }

  insert(values: any | any[]) {
    this.action = 'insert';
    this.payload = Array.isArray(values) ? values : [values];
    return this;
  }

  update(values: Record<string, any>) {
    this.action = 'update';
    this.payload = [values];
    return this;
  }

  delete() {
    this.action = 'delete';
    return this;
  }

  eq(column: string, value: any) {
    this.filters.push({ column, value });
    return this;
  }

  order(column: string, options: { ascending?: boolean } = {}) {
    this.orders.push({ column, ascending: options.ascending !== false });
    return this;
  }

  range(from: number, to: number) {
    this.start = from;
    this.end = to;
    return this;
  }

  limit(count: number) {
    this.maxRows = count;
    return this;
  }

  single() {
    this.singleResult = true;
    return this;
  }

  maybeSingle() {
    this.singleResult = true;
    return this;
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private async execute(): Promise<QueryResult> {
    const offset = this.start;
    const limit =
      this.maxRows !== null
        ? this.maxRows
        : this.end !== null
          ? Math.max(0, this.end - this.start + 1)
          : undefined;
    const response = await fetch(`/api/data/${encodeURIComponent(this.table)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        action: this.action,
        filters: this.filters,
        orders: this.orders,
        payload: this.payload,
        offset,
        limit,
        count: this.includeCount,
        head: this.headOnly,
        returning: this.returning,
        single: this.singleResult,
      }),
    });

    const result = (await response.json()) as QueryResult;
    if (!response.ok) {
      throw new Error((result as any)?.error ?? `Erro de dados (${response.status}).`);
    }
    return result;
  }
}

const FILE_MAX_BYTES = 20 * 1024 * 1024;
const FILE_BUCKETS = new Set([
  'atestados',
  'certificados',
  'medicamentos',
  'documentos',
  'pre-mer-pdfs',
  'refeicoes',
]);

export const localDataStore = {
  from(table: string) {
    return new LocalQuery(table);
  },

  storage: {
    from(bucket: string) {
      return {
        async upload(
          path: string,
          file: Blob,
          options?: { upsert?: boolean; contentType?: string; cacheControl?: string }
        ): Promise<{ data: { path: string; fullPath: string }; error: Error | null }> {
          if (!FILE_BUCKETS.has(bucket)) {
            return { data: { path, fullPath: '' }, error: new Error('Pasta de arquivos não permitida.') };
          }
          if (file.size > FILE_MAX_BYTES) {
            return { data: { path, fullPath: '' }, error: new Error('O arquivo excede o limite de 20 MB.') };
          }

          const response = await fetch('/api/files', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'prepare',
              bucket,
              key: path,
              name: file instanceof File ? file.name : 'arquivo',
              size: file.size,
              upsert: Boolean(options?.upsert),
            }),
          });
          const prepared = await response.json();
          if (!response.ok) {
            return { data: { path, fullPath: '' }, error: new Error(prepared.error ?? 'Falha ao preparar o upload.') };
          }
          const client = createClient(prepared.url, prepared.anonKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const upload = await client.storage.from('continental-private').uploadToSignedUrl(
            prepared.id, prepared.token, file, { contentType: 'application/octet-stream' }
          );
          if (upload.error) {
            return { data: { path, fullPath: '' }, error: new Error(upload.error.message) };
          }
          const finish = await fetch('/api/files', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'finish', id: prepared.id }),
          });
          const result = await finish.json();
          return {
            data: result.data ?? { path, fullPath: '' },
            error: finish.ok ? null : new Error(result.error ?? 'Falha ao armazenar o arquivo.'),
          };
        },

        getPublicUrl(path: string) {
          const segments = path.split('/').filter(Boolean).map(encodeURIComponent).join('/');
          return {
            data: {
              publicUrl: `/api/files/${encodeURIComponent(bucket)}/${segments}`,
            },
          };
        },

        async remove(paths: string[]): Promise<{ data: { name: string }[]; error: Error | null }> {
          const response = await fetch('/api/files', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ bucket, paths }),
          });
          const result = await response.json();
          return {
            data: result.data ?? [],
            error: response.ok ? null : new Error(result.error ?? 'Falha ao remover arquivos.'),
          };
        },
      };
    },
  },
};
