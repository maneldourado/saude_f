import { randomBytes, scryptSync } from 'node:crypto';
import readline from 'node:readline';
import nextEnv from '@next/env';
import pg from 'pg';

const { loadEnvConfig } = nextEnv;
const HASH_N = 16384;
const HASH_R = 8;
const HASH_P = 1;
const HASH_LENGTH = 64;

function prompt(message, { secret = false } = {}) {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    return Promise.reject(
      new Error('Execute npm run create-user em um terminal interativo.')
    );
  }

  readline.emitKeypressEvents(input);
  const wasRaw = input.isRaw;
  input.setRawMode(true);
  input.resume();
  process.stdout.write(message);

  return new Promise((resolve, reject) => {
    let value = '';
    const cleanup = () => {
      input.off('keypress', onKeyPress);
      input.setRawMode(Boolean(wasRaw));
      process.stdout.write('\n');
    };
    const onKeyPress = (character, key = {}) => {
      if (key.ctrl && key.name === 'c') {
        cleanup();
        reject(new Error('Operação cancelada.'));
        return;
      }
      if (key.name === 'return' || key.name === 'enter') {
        cleanup();
        resolve(value);
        return;
      }
      if (key.name === 'backspace') {
        value = Array.from(value).slice(0, -1).join('');
        if (secret) process.stdout.write('\b \b');
        return;
      }
      if (!key.ctrl && !key.meta && character) {
        value += character;
        process.stdout.write(secret ? '*' : character);
      }
    };

    input.on('keypress', onKeyPress);
  });
}

function hashPassword(password) {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, HASH_LENGTH, {
    N: HASH_N,
    r: HASH_R,
    p: HASH_P,
    maxmem: 64 * 1024 * 1024,
  });
  return [
    'scrypt',
    HASH_N,
    HASH_R,
    HASH_P,
    salt.toString('base64url'),
    key.toString('base64url'),
  ].join('$');
}

async function main() {
  if (process.argv.includes('--help')) {
    console.log('Cria a primeira conta ADM. Contas adicionais são criadas pelo painel ADM.');
    console.log('Uso: npm run create-user');
    return;
  }

  loadEnvConfig(process.cwd());

  if (!process.env.SUPABASE_DATABASE_URL) {
    throw new Error('Configure SUPABASE_DATABASE_URL antes de criar a conta.');
  }
  let url;
  try {
    url = new URL(process.env.SUPABASE_DATABASE_URL);
  } catch {
    throw new Error('SUPABASE_DATABASE_URL não é uma URL válida.');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) {
    throw new Error('SUPABASE_DATABASE_URL deve ser uma URL PostgreSQL.');
  }
  if (['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert'].some((key) => url.searchParams.has(key))) {
    throw new Error('Remova os parâmetros SSL da URL e configure SUPABASE_DB_CA quando necessário.');
  }
  const pool = new pg.Pool({
    connectionString: process.env.SUPABASE_DATABASE_URL,
    max: 2,
    ssl: {
      rejectUnauthorized: true,
      ...(process.env.SUPABASE_DB_CA ? { ca: process.env.SUPABASE_DB_CA } : {}),
    },
  });

  try {
    const { rows: admins } = await pool.query(
      "SELECT id FROM continental.app_users WHERE role = 'admin' LIMIT 1"
    );
    if (admins.length) {
      throw new Error(
        'A conta ADM inicial já existe. Use o painel ADM para criar outros usuários.'
      );
    }

    const usernameInput = await prompt('Usuário administrador [admin]: ');
    const username = (usernameInput || 'admin').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,64}$/.test(username)) {
      throw new Error('O usuário deve ter de 3 a 64 caracteres: letras, números, ponto, hífen ou sublinhado.');
    }

    const displayNameInput = await prompt('Nome exibido [Administrador]: ');
    const displayName = (displayNameInput || 'Administrador').trim();
    if (!displayName || displayName.length > 120) {
      throw new Error('O nome exibido deve ter entre 1 e 120 caracteres.');
    }

    const password = await prompt('Senha (mínimo 12 caracteres): ', { secret: true });
    const confirmation = await prompt('Confirme a senha: ', { secret: true });
    if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 256) {
      throw new Error('A senha deve ter entre 12 e 256 bytes.');
    }
    if (password !== confirmation) {
      throw new Error('As senhas não coincidem.');
    }

    await pool.query(
      `INSERT INTO continental.app_users (username, display_name, password_hash, role)
       VALUES ($1, $2, $3, 'admin')`,
      [username, displayName, hashPassword(password)]
    );
    console.log(`Conta ADM "${username}" criada. Entre pelo formulário de login.`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Não foi possível criar o usuário.');
  process.exitCode = 1;
});
