'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { APP_MODULES, type AppModuleId } from '../lib/modulePermissions';

export interface SessionUser {
  id: number;
  username: string;
  displayName: string;
  employeeCode: string | null;
  role: 'admin' | 'user';
  permissions: AppModuleId[];
}

interface SessionResponse {
  authenticated: boolean;
  user: SessionUser | null;
  error?: string;
}

export function useModulosPermitidos() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const loadSession = async () => {
      try {
        const response = await fetch('/api/auth/session', {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        const result = (await response.json()) as SessionResponse;
        if (!response.ok || !result.authenticated || !result.user) {
          throw new Error(result.error || 'Sua sessão expirou. Entre novamente.');
        }
        if (active) setUser(result.user);
      } catch (sessionError) {
        console.error('Falha ao carregar permissões do usuário:', sessionError);
        if (active) {
          setError(
            sessionError instanceof Error
              ? sessionError.message
              : 'Não foi possível carregar as permissões.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadSession();
    return () => {
      active = false;
    };
  }, []);

  const modulos = useMemo(
    () =>
      user?.role === 'admin'
        ? APP_MODULES.map(({ id }) => id)
        : user?.permissions ?? [],
    [user]
  );
  const temModulo = useCallback(
    (moduleId: string) => modulos.includes(moduleId as AppModuleId),
    [modulos]
  );

  return { modulos, temModulo, user, loading, error };
}
