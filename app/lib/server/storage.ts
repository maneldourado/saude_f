import 'server-only';

import { createClient } from '@supabase/supabase-js';

export const STORAGE_BUCKET = 'continental-private';

export function getStorageClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.');
  }
  let projectUrl: URL;
  try {
    projectUrl = new URL(url);
  } catch {
    throw new Error('SUPABASE_URL não é uma URL válida.');
  }
  if (projectUrl.protocol !== 'https:') {
    throw new Error('SUPABASE_URL deve usar HTTPS.');
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
