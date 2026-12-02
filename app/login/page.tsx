'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from './page.module.css';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ username, password }),
      });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error || 'Não foi possível entrar.');
        return;
      }

      router.replace('/');
      router.refresh();
    } catch {
      setError('Não foi possível conectar ao servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.screen}>
      <form className={styles.card} onSubmit={handleSubmit}>
        <p className={styles.eyebrow}>Acesso ao sistema</p>
        <h1 className={styles.title}>Continental Saúde</h1>
        <p className={styles.description}>
          Entre com seu usuário e senha de acesso.
        </p>

        <label className={styles.label} htmlFor="access-username">
          Usuário
        </label>
        <div className={`${styles.passwordField} ${styles.usernameField}`}>
          <i className={`fas fa-user ${styles.lockIcon}`} aria-hidden="true" />
          <input
            id="access-username"
            className={styles.passwordInput}
            type="text"
            autoComplete="username"
            placeholder="Digite seu usuário"
            required
            value={username}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'login-error' : undefined}
            onChange={(event) => setUsername(event.target.value)}
          />
        </div>

        <label className={styles.label} htmlFor="access-password">
          Senha
        </label>
        <div className={styles.passwordField}>
          <i className={`fas fa-lock ${styles.lockIcon}`} aria-hidden="true" />
          <input
            id="access-password"
            className={styles.passwordInput}
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Digite sua senha"
            required
            value={password}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'login-error' : undefined}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            className={styles.visibilityToggle}
            type="button"
            aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((visible) => !visible)}
          >
            <i
              className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}
              aria-hidden="true"
            />
          </button>
        </div>

        {error && (
          <p className={styles.error} id="login-error" role="alert">
            {error}
          </p>
        )}

        <button
          className={styles.submitButton}
          type="submit"
          disabled={loading}
        >
          <span>{loading ? 'Verificando...' : 'Entrar'}</span>
          {!loading && (
            <i className="fas fa-arrow-right" aria-hidden="true" />
          )}
        </button>

        <div className={styles.securityNote}>
          <i className="fas fa-lock" aria-hidden="true" />
          <span>Ambiente seguro • Acesso restrito</span>
        </div>
      </form>
    </main>
  );
}
