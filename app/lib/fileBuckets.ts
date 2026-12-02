export const EQUIPMENT_FILE_BUCKET = 'medicamentos-equipamentos';

const FILE_BUCKETS = new Set([
  'atestados',
  'certificados',
  'medicamentos',
  EQUIPMENT_FILE_BUCKET,
  'documentos',
  'pre-mer-pdfs',
  'refeicoes',
]);

export function isFileBucket(bucket: string) {
  return FILE_BUCKETS.has(bucket);
}

export function getStorageBucket(bucket: string) {
  if (!isFileBucket(bucket)) throw new Error('Pasta de arquivos não permitida.');
  return bucket === EQUIPMENT_FILE_BUCKET ? EQUIPMENT_FILE_BUCKET : 'continental-private';
}
