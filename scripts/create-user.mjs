import { randomBytes, scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import nextEnv from '@next/env';
import mysql from 'mysql2/promise';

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

  const { MYSQL_HOST, MYSQL_DATABASE, MYSQL_USER, MYSQL_PASSWORD } = process.env;
  if (!MYSQL_HOST || !MYSQL_DATABASE || !MYSQL_USER || !MYSQL_PASSWORD) {
    throw new Error(
      'Configure MYSQL_HOST, MYSQL_DATABASE, MYSQL_USER e MYSQL_PASSWORD antes de criar a conta.'
    );
  }

  const port = Number(process.env.MYSQL_PORT || '3306');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('MYSQL_PORT deve ser uma porta TCP válida.');
  }

  const ssl =
    process.env.MYSQL_SSL === 'true'
      ? {
          rejectUnauthorized: true,
          ...(process.env.MYSQL_SSL_CA
            ? {
                ca: readFileSync(
                  path.resolve(process.cwd(), process.env.MYSQL_SSL_CA),
                  'utf8'
                ),
              }
            : {}),
        }
      : undefined;

  const pool = mysql.createPool({
    host: MYSQL_HOST,
    port,
    database: MYSQL_DATABASE,
    user: MYSQL_USER,
    password: MYSQL_PASSWORD,
    waitForConnections: true,
    connectionLimit: 2,
    ...(ssl ? { ssl } : {}),
  });

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS app_users (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        username VARCHAR(64) NOT NULL,
        display_name VARCHAR(120) NOT NULL,
        employee_code VARCHAR(64) NULL,
        password_hash VARCHAR(255) NOT NULL,
        role ENUM('admin', 'user') NOT NULL DEFAULT 'user',
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (id),
        UNIQUE KEY uq_app_users_username (username),
        UNIQUE KEY uq_app_users_employee_code (employee_code),
        KEY idx_app_users_role_active (role, is_active)
      ) ENGINE=InnoDB
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS app_user_module_permissions (
        user_id BIGINT UNSIGNED NOT NULL,
        module_id VARCHAR(32) NOT NULL,
        created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (user_id, module_id),
        CONSTRAINT fk_user_module_permissions_user
          FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    const [admins] = await pool.query(
      "SELECT id FROM app_users WHERE role = 'admin' LIMIT 1"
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

    await pool.execute(
      `INSERT INTO app_users (username, display_name, password_hash, role)
       VALUES (?, ?, ?, 'admin')`,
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
