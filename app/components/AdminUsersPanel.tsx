'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { APP_MODULES, type AppModuleId } from '../lib/modulePermissions';

interface ManagedUser {
  id: number;
  username: string;
  displayName: string;
  employeeCode: string | null;
  role: 'admin' | 'user';
  active: boolean;
  moduleIds: AppModuleId[];
}

interface AdminUsersPanelProps {
  onClose: () => void;
  employees: Array<{ codigo: string; name: string }>;
}

async function getError(response: Response) {
  const result = await response.json().catch(() => null);
  return typeof result?.error === 'string'
    ? result.error
    : 'A operação não foi concluída.';
}

export default function AdminUsersPanel({
  onClose,
  employees,
}: AdminUsersPanelProps) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [newEmployeeCode, setNewEmployeeCode] = useState('');
  const [password, setPassword] = useState('');
  const [newModuleIds, setNewModuleIds] = useState<AppModuleId[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [savingUserId, setSavingUserId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/users', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(await getError(response));
      const result = (await response.json()) as { users: ManagedUser[] };
      setUsers(result.users);
    } catch (loadError) {
      console.error('Falha ao carregar contas de usuário:', loadError);
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Não foi possível carregar os usuários.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const toggleModule = (
    current: AppModuleId[],
    moduleId: AppModuleId
  ): AppModuleId[] =>
    current.includes(moduleId)
      ? current.filter((id) => id !== moduleId)
      : [...current, moduleId];

  const createUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreating(true);
    setError('');
    setNotice('');

    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          username,
          displayName,
          employeeCode: newEmployeeCode || null,
          password,
          moduleIds: newModuleIds,
        }),
      });
      if (!response.ok) throw new Error(await getError(response));

      setUsername('');
      setDisplayName('');
      setNewEmployeeCode('');
      setPassword('');
      setNewModuleIds([]);
      setNotice('Usuário criado e permissões salvas.');
      await loadUsers();
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : 'Não foi possível criar o usuário.'
      );
    } finally {
      setCreating(false);
    }
  };

  const saveUser = async (managedUser: ManagedUser) => {
    setSavingUserId(managedUser.id);
    setError('');
    setNotice('');

    try {
      const response = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          userId: managedUser.id,
          employeeCode: managedUser.employeeCode,
          moduleIds: managedUser.moduleIds,
          active: managedUser.active,
        }),
      });
      if (!response.ok) throw new Error(await getError(response));
      setNotice(`Permissões de ${managedUser.displayName} atualizadas.`);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Não foi possível atualizar as permissões.'
      );
    } finally {
      setSavingUserId(null);
    }
  };

  const updateUser = (
    userId: number,
    change: Partial<Pick<ManagedUser, 'active' | 'employeeCode' | 'moduleIds'>>
  ) => {
    setUsers((current) =>
      current.map((user) => (user.id === userId ? { ...user, ...change } : user))
    );
  };

  const activeUserCount = users.filter((user) => user.active).length;

  return (
    <div
      className="admin-users-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="admin-users-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-users-title"
      >
        <header className="admin-users-header">
          <div className="admin-users-title-group">
            <span className="admin-users-heading-icon" aria-hidden="true">
              <i className="fas fa-user-shield" />
            </span>
            <div>
              <p className="admin-users-eyebrow">Administração</p>
              <h2 id="admin-users-title">Usuários e permissões</h2>
              <p className="admin-users-intro">
                Gerencie contas, vínculos e acessos aos módulos do sistema.
              </p>
            </div>
          </div>
          <div className="admin-users-header-actions">
            <span className="admin-users-secure-label">
              <i className="fas fa-lock" aria-hidden="true" />
              Acesso restrito
            </span>
            <button type="button" className="admin-users-close" onClick={onClose} aria-label="Fechar">
              <i className="fas fa-xmark" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="admin-users-overview" aria-busy={loading}>
          <article className="admin-users-stat">
            <span className="admin-users-stat-icon" aria-hidden="true">
              <i className="fas fa-users" />
            </span>
            <div>
              <span className="admin-users-stat-label">Contas cadastradas</span>
              <strong>{loading ? '—' : users.length}</strong>
            </div>
          </article>
          <article className="admin-users-stat">
            <span className="admin-users-stat-icon admin-users-stat-icon--active" aria-hidden="true">
              <i className="fas fa-user-check" />
            </span>
            <div>
              <span className="admin-users-stat-label">Contas ativas</span>
              <strong>{loading ? '—' : activeUserCount}</strong>
            </div>
          </article>
          <article className="admin-users-stat">
            <span className="admin-users-stat-icon admin-users-stat-icon--modules" aria-hidden="true">
              <i className="fas fa-table-cells-large" />
            </span>
            <div>
              <span className="admin-users-stat-label">Módulos disponíveis</span>
              <strong>{APP_MODULES.length}</strong>
            </div>
          </article>
        </div>

        {error && <p className="admin-users-message admin-users-message--error" role="alert">{error}</p>}
        {notice && <p className="admin-users-message admin-users-message--success" role="status">{notice}</p>}

        <form className="admin-users-create" onSubmit={createUser}>
          <div className="admin-users-section-heading">
            <span className="admin-users-section-icon" aria-hidden="true">
              <i className="fas fa-user-plus" />
            </span>
            <div>
              <h3>Criar usuário</h3>
              <p>Cadastre uma conta e escolha os módulos que ela poderá acessar.</p>
            </div>
          </div>
          <div className="admin-users-fields">
            <label>
              Nome exibido
              <input
                autoComplete="name"
                maxLength={120}
                required
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </label>
            <label>
              Usuário
              <input
                autoComplete="off"
                maxLength={64}
                minLength={3}
                pattern="[A-Za-z0-9._-]+"
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
            <label>
              Senha inicial (mínimo 12 caracteres)
              <input
                autoComplete="new-password"
                minLength={12}
                required
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label>
              Colaborador vinculado
              <select
                required={newModuleIds.includes('refeicao')}
                value={newEmployeeCode}
                onChange={(event) => setNewEmployeeCode(event.target.value)}
              >
                <option value="">Não vinculado</option>
                {employees.map((employee) => (
                  <option key={employee.codigo} value={employee.codigo}>
                    {employee.codigo} — {employee.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <fieldset className="admin-users-modules">
            <legend>Módulos liberados</legend>
            <div className="admin-users-module-grid">
              {APP_MODULES.map((module) => (
                <label className="admin-users-module-option" key={module.id}>
                  <input
                    type="checkbox"
                    checked={newModuleIds.includes(module.id)}
                    onChange={() =>
                      setNewModuleIds((current) =>
                        toggleModule(current, module.id)
                      )
                    }
                  />
                  <i className={`fas ${module.icon}`} aria-hidden="true" />
                  <span>{module.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button
            type="submit"
            className="admin-users-primary"
            disabled={
              creating ||
              newModuleIds.length === 0 ||
              (newModuleIds.includes('refeicao') && !newEmployeeCode)
            }
          >
            <i className="fas fa-user-plus" aria-hidden="true" />
            {creating ? 'Criando...' : 'Criar usuário'}
          </button>
        </form>

        <section className="admin-users-list" aria-labelledby="admin-user-list-title">
          <div className="admin-users-list-heading">
            <div>
              <h3 id="admin-user-list-title">Contas existentes</h3>
              <p>Revise o status e os acessos de cada usuário.</p>
            </div>
            <span className="admin-users-count">
              {loading ? 'Carregando' : `${users.length} ${users.length === 1 ? 'conta' : 'contas'}`}
            </span>
          </div>
          {loading ? (
            <p className="admin-users-empty">
              <i className="fas fa-circle-notch fa-spin" aria-hidden="true" />
              Carregando usuários...
            </p>
          ) : users.length === 0 ? (
            <p className="admin-users-empty">
              <i className="fas fa-user-slash" aria-hidden="true" />
              Nenhuma conta encontrada.
            </p>
          ) : (
            users.map((managedUser) => (
              <article className="admin-user-card" key={managedUser.id}>
                <div className="admin-user-heading">
                  <div className="admin-user-identity">
                    <span className="admin-user-avatar" aria-hidden="true">
                      {managedUser.displayName.charAt(0).toUpperCase()}
                    </span>
                    <div>
                      <strong>{managedUser.displayName}</strong>
                      <span>@{managedUser.username}</span>
                    </div>
                    <span className={`admin-user-role${managedUser.role === 'admin' ? ' admin-user-role--admin' : ''}`}>
                      {managedUser.role === 'admin' ? 'Administrador' : 'Usuário'}
                    </span>
                  </div>
                  <label className="admin-user-active">
                    <input
                      type="checkbox"
                      checked={managedUser.active}
                      disabled={managedUser.role === 'admin'}
                      onChange={(event) =>
                        updateUser(managedUser.id, { active: event.target.checked })
                      }
                    />
                    <span>Ativo</span>
                  </label>
                </div>

                {managedUser.role === 'admin' ? (
                  <p className="admin-user-admin-note">
                    <i className="fas fa-shield-halved" aria-hidden="true" />
                    O ADM possui acesso a todos os módulos e administra as demais contas.
                  </p>
                ) : (
                  <>
                    <label className="admin-user-employee-link">
                      Colaborador vinculado
                      <select
                        required={managedUser.moduleIds.includes('refeicao')}
                        value={managedUser.employeeCode ?? ''}
                        onChange={(event) =>
                          updateUser(managedUser.id, {
                            employeeCode: event.target.value || null,
                          })
                        }
                      >
                        <option value="">Não vinculado</option>
                        {employees.map((employee) => (
                          <option key={employee.codigo} value={employee.codigo}>
                            {employee.codigo} — {employee.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="admin-users-module-grid">
                      {APP_MODULES.map((module) => (
                        <label className="admin-users-module-option" key={module.id}>
                          <input
                            type="checkbox"
                            checked={managedUser.moduleIds.includes(module.id)}
                            onChange={() =>
                              updateUser(managedUser.id, {
                                moduleIds: toggleModule(
                                  managedUser.moduleIds,
                                  module.id
                                ),
                              })
                            }
                          />
                          <i className={`fas ${module.icon}`} aria-hidden="true" />
                          <span>{module.label}</span>
                        </label>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="admin-users-secondary"
                      disabled={
                        savingUserId === managedUser.id ||
                        (managedUser.moduleIds.includes('refeicao') &&
                          !managedUser.employeeCode)
                      }
                      onClick={() => void saveUser(managedUser)}
                    >
                      {savingUserId === managedUser.id ? 'Salvando...' : 'Salvar acessos'}
                    </button>
                  </>
                )}
              </article>
            ))
          )}
        </section>
      </section>
    </div>
  );
}
