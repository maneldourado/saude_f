// Shared client shell for the app modules.
'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import dynamic from 'next/dynamic';
import LoadingIndicator from './LoadingIndicator';
import { styles } from '../styles/theme';
import { BloodPressureRecord, PreEmbarqueRecord } from '../types';
import Sidebar from './Sidebar';
import { AppDataProvider, useAppData } from '../lib/AppDataContext';
import { localDataStore } from '../lib/localDataStore';
import { useModulosPermitidos } from '../hooks/useModulosPermitidos';
import { APP_MODULES } from '../lib/modulePermissions';
import AdminUsersPanel from './AdminUsersPanel';

function ModuleLoading() {
  return <LoadingIndicator label="Carregando módulo..." />;
}

const AtestadosModule = dynamic(() => import('../modules/AtestadosModule'), { ssr: false, loading: ModuleLoading });
const CertificadosModule = dynamic(() => import('../modules/CertificadosModule'), { ssr: false, loading: ModuleLoading });
const DashboardModule = dynamic(() => import('../modules/DashboardModule'), { ssr: false, loading: ModuleLoading });
const MedicationControlModule = dynamic(() => import('../modules/EmergencyKitModule'), { ssr: false, loading: ModuleLoading });
const IMCUI = dynamic(() => import('../modules/IMC-UI'), { ssr: false, loading: ModuleLoading });
const PreEmbarqueModule = dynamic(() => import('../modules/PreEmbarqueModule'), { ssr: false, loading: ModuleLoading });
const PressaoModule = dynamic(() => import('../modules/PressaoModule'), { ssr: false, loading: ModuleLoading });
const ColaboradoresModule = dynamic(() => import('../modules/ColaboradoresModule'), { ssr: false, loading: ModuleLoading });
const RefeicaoModule = dynamic(() => import('../modules/RefeicaoModule'), { ssr: false, loading: ModuleLoading });
const PreMERModule = dynamic(() => import('../modules/PreMERModule'), { ssr: false, loading: ModuleLoading });
const ProntuarioModule = dynamic(() => import('../modules/ProntuarioModule'), { ssr: false, loading: ModuleLoading });
const ToxicologicoModule = dynamic(() => import('../modules/ToxicologicoModule'), { ssr: false, loading: ModuleLoading });
const VacinacaoModule = dynamic(() => import('../modules/VacinacaoModule'), { ssr: false, loading: ModuleLoading });

// ============================================================
// COMPONENTE PRINCIPAL
// ============================================================
function DashboardContent() {
  const { employees, refreshEmployees } = useAppData();

  // ── ESTADOS GERAIS ──
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeModule, setActiveModule] = useState('dashboard');
  const [isMobile, setIsMobile] = useState(false);
  const [showAdminUsers, setShowAdminUsers] = useState(false);

  // DETECTAR MOBILE
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // ── PRÉ-EMBARQUE ──
  const [preEmbarqueRecords, setPreEmbarqueRecords] = useState<PreEmbarqueRecord[]>([]);
  const [preEmbarqueError, setPreEmbarqueError] = useState<string | null>(null);

  // ── PRESSÃO ARTERIAL ──
  const [bloodPressureRecords, setBloodPressureRecords] = useState<BloodPressureRecord[]>([]);
  const [bloodPressureError, setBloodPressureError] = useState<string | null>(null);
  const [prontuarioRefreshKey, setProntuarioRefreshKey] = useState(0);

  // ============================================================
  // PERMISSÕES
  // ============================================================
  const {
    temModulo,
    user,
    loading: permissionsLoading,
    error: permissionsError,
  } = useModulosPermitidos();

  const finalMenuItems = useMemo(() => {
    return APP_MODULES.filter((item) => temModulo(item.id));
  }, [temModulo]);
  const isRestricted = finalMenuItems.length === 1 && finalMenuItems[0].id === 'refeicao';

  useEffect(() => {
    if (permissionsLoading) return;
    if (finalMenuItems.length > 0) {
      const moduloPermitido = finalMenuItems.some((item) => item.id === activeModule);
      if (!moduloPermitido) {
        setActiveModule(finalMenuItems[0].id);
      }
    } else {
      setActiveModule('');
    }
  }, [finalMenuItems, activeModule, permissionsLoading]);

  // ============================================================
  // FUNÇÕES AUXILIARES
  // ============================================================
  const calculateBMI = useCallback((weight: number | string, height: number | string): number => {
    const peso = typeof weight === 'string' ? parseFloat(weight) : weight;
    let altura = typeof height === 'string' ? parseFloat(height) : height;
    if (!peso || !altura || peso <= 0 || altura <= 0) return 0;
    if (isNaN(peso) || isNaN(altura)) return 0;
    if (altura > 3) altura = altura / 100;
    return Math.round((peso / (altura * altura)) * 10) / 10;
  }, []);

  const getBMIClassification = useCallback((bmi: number): string => {
    if (bmi === 0) return 'Não informado';
    if (bmi < 18.5) return 'Abaixo do peso';
    if (bmi < 25) return 'Peso normal';
    if (bmi < 30) return 'Sobrepeso';
    if (bmi < 35) return 'Obesidade grau I';
    if (bmi < 40) return 'Obesidade grau II';
    return 'Obesidade grau III';
  }, []);

  // ============================================================
  // FUNÇÕES PRÉ-EMBARQUE
  // ============================================================
  const loadPreEmbarqueRecords = async () => {
    setPreEmbarqueError(null);
    try {
      const { data, error } = await localDataStore.from('pre_embarque').select('*').order('data_exame', { ascending: false });
      if (error) throw error;
      if (!data) return;

      const formatted = data.map((record: any) => ({
          id: String(record.id),
          codigo: record.colaborador_codigo,
          nome: record.colaborador_nome,
          cargo: record.cargo,
          dataExame: record.data_exame,
          mesReferencia: record.mes_referencia,
          peso: record.peso,
          altura: record.altura,
          circunferencia: record.circunferencia,
          frenteServico: record.frente_servico,
          status: record.status,
        }));
      setPreEmbarqueRecords(formatted);
    } catch (error) {
      console.error('Erro ao carregar avaliações Pré-Embarque:', error);
      setPreEmbarqueError(
        error instanceof Error ? error.message : 'Erro ao carregar os dados Pré-Embarque.'
      );
    }
  };

  // ============================================================
  // FUNÇÕES PRESSÃO ARTERIAL
  // ============================================================
  const loadBloodPressureRecords = async () => {
    setBloodPressureError(null);
    try {
      const { data, error } = await localDataStore.from('pressao_arterial').select('*').order('data', { ascending: false });
      if (error) throw error;
      if (!data) return;

      const formatted = data.map((record: any) => ({
        id: String(record.id),
        date: record.data ?? record.date,
        workFront: record.frente_servico ?? record.workFront,
        employeeId: String(record.colaborador_id ?? record.employeeId ?? ''),
        employeeName: record.colaborador_nome ?? record.employeeName ?? '',
        temperature: record.temperatura ?? record.temperature,
        systolic: record.sistolica ?? record.systolic,
        diastolic: record.diastolica ?? record.diastolic,
        heartRate: record.batimentos ?? record.heartRate,
      }));
      setBloodPressureRecords(formatted);
    } catch (error) {
      console.error('Erro ao carregar medições de pressão arterial:', error);
      setBloodPressureError(
        error instanceof Error ? error.message : 'Erro ao carregar a pressão arterial.'
      );
    }
  };

  // ============================================================
  // CARREGAR DADOS
  // ============================================================
  useEffect(() => {
    if (permissionsLoading) return;
    const requests: Promise<void>[] = [];
    if (temModulo('preembarque')) requests.push(loadPreEmbarqueRecords());
    if (temModulo('pressao') || temModulo('dashboard')) {
      requests.push(loadBloodPressureRecords());
    }
    void Promise.all([
      ...requests,
    ]);
  }, [employees, permissionsLoading, temModulo]);

  // ============================================================
  // RENDER
  // ============================================================
  const nomeUsuario = user?.displayName || user?.username || 'Usuário';
  const cargoUsuario = user?.role === 'admin' ? 'Administrador' : 'Usuário';
  const primeiraLetra = nomeUsuario.charAt(0).toUpperCase();
  const sair = async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    window.location.assign('/login');
  };

  const moduleViews: Record<string, React.ReactNode> = {
    dashboard: (
      <DashboardModule
        employees={employees}
        bloodPressureRecords={bloodPressureRecords}
        styles={styles}
        onNavigate={setActiveModule}
        userNome={nomeUsuario}
      />
    ),
    imc: (
      <IMCUI
        calculateBMI={calculateBMI}
        getBMIClassification={getBMIClassification}
        styles={styles}
      />
    ),
    preembarque: (
      <PreEmbarqueModule
        styles={styles}
        onSave={() => setProntuarioRefreshKey((key) => key + 1)}
      />
    ),
    funcionarios: (
      <ColaboradoresModule onEmployeesChange={refreshEmployees} />
    ),
    refeicao: <RefeicaoModule styles={styles} isRestricted={false} />,
    premer: <PreMERModule employees={employees} />,
    prontuario: (
      <ProntuarioModule
        employees={employees}
        styles={styles}
        preEmbarqueRecords={preEmbarqueRecords}
        bloodPressureRecords={bloodPressureRecords}
        refreshKey={prontuarioRefreshKey}
      />
    ),
    pressao: (
      <PressaoModule
        bloodPressureRecords={bloodPressureRecords}
        employees={employees}
        styles={styles}
        onRecordsUpdate={setBloodPressureRecords}
      />
    ),
    medicamentos: <MedicationControlModule styles={styles} isAdmin={user?.role === 'admin'} />,
    toxicologico: <ToxicologicoModule employees={employees} styles={styles} />,
    certificados: <CertificadosModule />,
    atestados: <AtestadosModule styles={styles} />,
    vacinacao: <VacinacaoModule employees={employees} styles={styles} />,
  };

  if (permissionsLoading) {
    return <LoadingIndicator label="Verificando permissões..." />;
  }

  if (!user) {
    return (
      <div className="app-theme" style={{ minHeight: '100vh', padding: 32 }}>
        <div role="alert">
          <p>{permissionsError || 'Sua sessão expirou. Entre novamente.'}</p>
          <button type="button" onClick={() => window.location.assign('/login')}>
            Ir para o login
          </button>
        </div>
      </div>
    );
  }

  if (!finalMenuItems.length) {
    return (
      <div className="app-theme" style={{ minHeight: '100vh', padding: 32 }}>
        <p>Seu usuário ainda não possui módulos liberados. Solicite acesso ao ADM.</p>
        <button type="button" onClick={sair}>Sair</button>
      </div>
    );
  }

  if (!finalMenuItems.some((item) => item.id === activeModule)) {
    return <LoadingIndicator label="Carregando seus módulos..." />;
  }

  // ── MODO RESTRITO ──
  if (isRestricted) {
    return (
      <div className="app-theme" style={{ minHeight: '100vh', background: '#f3f5f8' }}>
        <main style={{ padding: '24px', maxWidth: '1200px', margin: '0 auto' }}>
          <RefeicaoModule
            styles={styles}
            isRestricted={true}
            colaboradorCodigo={user.employeeCode ?? ''}
            colaboradorNome={nomeUsuario}
            colaboradorCargo={cargoUsuario}
          />
        </main>
      </div>
    );
  }

  // ── MODO NORMAL ──
  const sidebarWidth = isMobile ? 0 : (sidebarCollapsed ? 72 : 240);

  return (
    <div className="app-theme" style={{ display: 'flex', minHeight: '100vh', background: '#f3f5f8' }}>
      {/* SIDEBAR */}
      <Sidebar
        collapsed={sidebarCollapsed}
        setCollapsed={setSidebarCollapsed}
        menuItems={finalMenuItems}
        activeModule={activeModule}
        setActiveModule={setActiveModule}
      />

      {/* CONTEÚDO PRINCIPAL */}
      <main
        style={{
          flex: 1,
          marginLeft: sidebarWidth,
          padding: '24px',
          transition: 'margin-left 160ms ease, width 160ms ease',
          minHeight: '100vh',
          background: '#f3f5f8',
          width: isMobile ? '100%' : `calc(100% - ${sidebarWidth}px)`,
          position: 'relative',
          zIndex: 1,
        }}
      >
        {(preEmbarqueError || bloodPressureError) && (
          <div
            role="alert"
            style={{
              marginBottom: 16,
              padding: 14,
              border: '1px solid #d8c0c3',
              background: '#f0e9ed',
              color: '#6b5157',
            }}
          >
            <strong>Falha ao carregar dados do Supabase.</strong>
            <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
              {preEmbarqueError && <li>Pré-Embarque: {preEmbarqueError}</li>}
              {bloodPressureError && <li>Pressão arterial: {bloodPressureError}</li>}
            </ul>
            <button
              type="button"
              onClick={() => void Promise.all([
                loadPreEmbarqueRecords(),
                loadBloodPressureRecords(),
              ])}
              style={{
                marginTop: 10,
                padding: '7px 12px',
                border: '1px solid #8e7780',
                background: '#fff',
                color: '#6b5157',
                cursor: 'pointer',
              }}
            >
              Tentar novamente
            </button>
          </div>
        )}
        {/* TOP BAR */}
        <div
          className="page-topbar"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '24px',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <h2 style={{ fontSize: '22px', fontWeight: 700, color: '#35475b', margin: 0 }}>
              {finalMenuItems.find((m) => m.id === activeModule)?.label || 'Início'}
            </h2>
            <p style={{ fontSize: '13px', color: '#728296', margin: '4px 0 0' }}>
              CONTINENTAL · SAÚDE OCUPACIONAL
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <i className="fas fa-bell" style={{ fontSize: '18px', color: '#728296', cursor: 'pointer' }}></i>
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => setShowAdminUsers(true)}
                style={{
                  padding: '8px 12px',
                  border: '1px solid #d1dbe6',
                  background: '#fff',
                  color: '#56748f',
                  cursor: 'pointer',
                }}
              >
                <i className="fas fa-user-shield" aria-hidden="true" style={{ marginRight: 7 }} />
                Usuários
              </button>
            )}
            <div
              className="page-avatar"
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '4px',
                background: '#e5edf4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: '16px',
                color: '#56748f',
              }}
            >
              {primeiraLetra}
            </div>
            <div>
              <div style={{ fontSize: '14px', fontWeight: 600, color: '#35475b' }}>
                {nomeUsuario}
              </div>
              <div style={{ fontSize: '11px', color: '#728296' }}>
                {cargoUsuario}
              </div>
            </div>
            <button
              type="button"
              onClick={sair}
              style={{
                padding: '8px 12px',
                border: '1px solid #d1dbe6',
                borderRadius: 3,
                background: '#fff',
                color: '#56748f',
                cursor: 'pointer',
              }}
            >
              Sair
            </button>
          </div>
        </div>

        {/* ── MÓDULOS ── */}
        <div style={{ width: '100%' }}>
          {moduleViews[activeModule]}
        </div>
      </main>
      {showAdminUsers && user.role === 'admin' && (
        <AdminUsersPanel
          onClose={() => setShowAdminUsers(false)}
          employees={employees
            .filter((employee) => employee.codigo)
            .map((employee) => ({
              codigo: String(employee.codigo),
              name: String(employee.name || employee.codigo),
            }))}
        />
      )}
    </div>
  );
}

// ============================================================
// EXPORT
// ============================================================
export default function Dashboard() {
  return (
    <AppDataProvider>
      <DashboardContent />
    </AppDataProvider>
  );
}
