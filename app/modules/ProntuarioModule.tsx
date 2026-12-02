// app/ProntuarioModule.tsx
'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { localDataStore } from '../lib/localDataStore';
import LoadingIndicator from '../components/LoadingIndicator';

interface ProntuarioModuleProps {
  employees?: any[];
  styles?: any;
  preEmbarqueRecords?: any[];
  bloodPressureRecords?: any[];
  vacinasRecords?: any[];
  refreshKey?: number;
}

type VaccinationData = Partial<{
  covid: { dose1: boolean; dose2: boolean; reforco: boolean };
  febreAmarela: { dose: boolean };
  hepatiteB: { dose1: boolean; dose2: boolean; dose3: boolean };
  tetano: { ultimaDose: string; status: string };
  influenza: { ano: string; status: boolean };
}>;

function StatusText({
  kind,
  label,
}: {
  kind: 'success' | 'danger' | 'pending' | 'warning';
  label: string;
}) {
  const icon = {
    success: 'fa-circle-check',
    danger: 'fa-circle-xmark',
    pending: 'fa-clock',
    warning: 'fa-triangle-exclamation',
  }[kind];

  return (
    <>
      <i className={`fas ${icon}`} aria-hidden="true" style={{ marginRight: 4 }} />
      {label}
    </>
  );
}

export default function ProntuarioModule({
  employees = [],
  styles = {},
  preEmbarqueRecords = [],
  bloodPressureRecords = [],
  vacinasRecords = [],
  refreshKey = 0,
}: ProntuarioModuleProps) {
  const [selectedEmployee, setSelectedEmployee] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('geral');
  const [embarques, setEmbarques] = useState<any[]>([]);
  const [toxicologicoRecords, setToxicologicoRecords] = useState<any[]>([]);
  const [preMerAvaliacoes, setPreMerAvaliacoes] = useState<any[]>([]);
  const [imcRecords, setImcRecords] = useState<any[]>([]);
  const [vacinasRecordsLocalData, setVacinasRecordsLocalData] = useState<any[]>(
    []
  );
  const [avaliacoesEmbarqueMergulho, setAvaliacoesEmbarqueMergulho] = useState<
    any[]
  >([]);
  const [loading, setLoading] = useState(true);

  const [latestImcMap, setLatestImcMap] = useState<Map<string, any>>(new Map());

  const accentColor = '#56748f';
  const accentGlow = 'rgba(86, 116, 143, 0.12)';
  const bgCard = '#ffffff';
  const cardBorder = 'rgba(0, 0, 0, 0.08)';
  const textPrimary = '#35475b';
  const textSecondary = '#728296';

  // ==================== CARREGAR DADOS ====================
  const carregarExamesToxicologicos = async () => {
    const { data, error } = await localDataStore
      .from('exames_toxicologicos')
      .select('*')
      .order('data_coleta', { ascending: false });

    if (!error && data) {
      setToxicologicoRecords(data);
    }
  };

  const carregarPreMerAvaliacoes = async () => {
    const { data, error } = await localDataStore
      .from('pre_mer_avaliacoes')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setPreMerAvaliacoes(data);
    }
  };

  const carregarTodosImcRecords = async () => {
    try {
      let allData: any[] = [];
      let page = 0;
      const pageSize = 1000;
      let hasMore = true;

      while (hasMore) {
        const from = page * pageSize;
        const to = from + pageSize - 1;

        const { data, error } = await localDataStore
          .from('imc_records')
          .select('*')
          .range(from, to)
          .order('data_raw', { ascending: false });

        if (error) throw error;

        if (data && data.length > 0) {
          allData = [...allData, ...data];
          page++;
          hasMore = data.length === pageSize;
        } else {
          hasMore = false;
        }
      }

      setImcRecords(allData);

      const map = new Map<string, any>();
      allData.forEach((record) => {
        const key =
          record.codigo?.toString() || record.colaborador_codigo?.toString();
        if (key && !map.has(key)) {
          map.set(key, record);
        }
      });
      setLatestImcMap(map);

      return allData;
    } catch (error) {
      console.error('Erro ao carregar IMC records:', error);
      setImcRecords([]);
      return [];
    }
  };

  const carregarVacinasRecords = async () => {
    const { data, error } = await localDataStore
      .from('vacinacao')
      .select('*')
      .order('data_aplicacao', { ascending: false });

    if (!error && data) {
      setVacinasRecordsLocalData(data);
    }
  };

  const carregarAvaliacoesEmbarqueMergulho = async () => {
    const { data, error } = await localDataStore
      .from('avaliacoes_embarque_mergulho')
      .select('*')
      .order('data_avaliacao', { ascending: false });

    if (!error && data) {
      setAvaliacoesEmbarqueMergulho(data);
    } else {
      console.error('Erro ao carregar avaliações:', error);
    }
  };

  useEffect(() => {
    const loadAllData = async () => {
      setLoading(true);
      await Promise.all([
        carregarExamesToxicologicos(),
        carregarPreMerAvaliacoes(),
        carregarTodosImcRecords(),
        carregarVacinasRecords(),
        carregarAvaliacoesEmbarqueMergulho(),
      ]);
      setLoading(false);
    };
    loadAllData();
  }, [refreshKey]);

  useEffect(() => {
    const storedEmbarques = localStorage.getItem('prontuario_embarques');
    if (storedEmbarques) {
      setEmbarques(JSON.parse(storedEmbarques));
    } else {
      const embarquesFromPreEmbarque = preEmbarqueRecords.map(
        (record: any) => ({
          id: record.id,
          dataEmbarque: record.dataExame,
          dataDesembarque: record.dataExame,
          frenteServico: record.frenteServico,
          funcao: record.cargo,
          diasTrabalhados: 1,
          colaboradorId: record.codigo,
          colaboradorNome: record.nome,
        })
      );
      setEmbarques(embarquesFromPreEmbarque);
      localStorage.setItem(
        'prontuario_embarques',
        JSON.stringify(embarquesFromPreEmbarque)
      );
    }
  }, [preEmbarqueRecords]);

  // ==================== FUNÇÕES AUXILIARES ====================
  const calcularIdade = (dataNascimento: string): number => {
    if (!dataNascimento) return 0;
    const nascimento = new Date(dataNascimento);
    const hoje = new Date();
    let idade = hoje.getFullYear() - nascimento.getFullYear();
    const mes = hoje.getMonth() - nascimento.getMonth();
    if (mes < 0 || (mes === 0 && hoje.getDate() < nascimento.getDate())) {
      idade--;
    }
    return idade;
  };

  const calcularIMC = useCallback((peso: number, altura: number): number => {
    if (!peso || !altura) return 0;
    let alturaEmMetros = altura;
    if (alturaEmMetros > 3) {
      alturaEmMetros = alturaEmMetros / 100;
    }
    return peso / (alturaEmMetros * alturaEmMetros);
  }, []);

  const getClassificacaoIMC = (imc: number): string => {
    if (imc === 0) return 'Não informado';
    if (imc < 18.5) return 'Abaixo do peso';
    if (imc < 25) return 'Peso normal';
    if (imc < 30) return 'Sobrepeso';
    if (imc < 35) return 'Obesidade grau I';
    if (imc < 40) return 'Obesidade grau II';
    return 'Obesidade grau III';
  };

  const formatDate = (date: string) => {
    if (!date) return '-';
    return new Date(date).toLocaleDateString('pt-BR');
  };

  const formatDateTime = (date: string) => {
    if (!date) return '-';
    return new Date(date).toLocaleString('pt-BR');
  };

  // ==================== OBTER DADOS DO COLABORADOR COM IMC ====================
  const getEmployeeWithImc = useCallback((employee: any) => {
    if (!employee) return null;

    const codigo = employee.codigo?.toString();
    const latestImc = latestImcMap.get(codigo);

    const weight = latestImc?.peso || employee.weight || employee.peso || null;
    const height =
      latestImc?.altura || employee.height || employee.altura || null;
    const imc = weight && height ? calcularIMC(weight, height) : 0;

    return {
      ...employee,
      weight: weight,
      height: height,
      imc: imc,
      latestImcDate: latestImc?.data_raw || null,
      latestImcCompany: latestImc?.empresa || latestImc?.frente_servico || null,
    };
  }, [calcularIMC, latestImcMap]);

  // ==================== FILTRAGEM ====================
  const filteredEmployees = useMemo(() => {
    return employees
      .map((emp) => getEmployeeWithImc(emp))
      .filter((emp) => emp)
      .filter(
        (emp: any) =>
          emp.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          emp.codigo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          emp.cargo?.toLowerCase().includes(searchTerm.toLowerCase())
      );
  }, [employees, searchTerm, getEmployeeWithImc]);

  const selectedWithImc = useMemo(() => {
    if (!selectedEmployee) return null;
    return getEmployeeWithImc(selectedEmployee);
  }, [selectedEmployee, getEmployeeWithImc]);

  // ===== UNIFICADO: PRÉ-EMBARQUE + AVALIAÇÕES EMBARQUE/MERGULHO =====
  const getPreEmbarqueDoColaborador = () => {
    if (!selectedEmployee) return [];

    const empId = selectedEmployee.id?.toString();
    const empCodigo = selectedEmployee.codigo?.toString();
    const empNome = selectedEmployee.name || selectedEmployee.nome;

    // Registros da tabela pre_embarque (antiga)
    const registrosPreEmbarque = preEmbarqueRecords
      .filter(
        (record: any) => record.nome === empNome || record.codigo === empCodigo
      )
      .map((r: any) => ({
        ...r,
        tipo: 'Pré-Embarque',
        aptidaoMergulho: null,
        aptidaoEmbarque: r.status || 'Pendente',
        planoAcao: [],
        pdf_url: null,
      }));

    // Registros da tabela avaliacoes_embarque_mergulho (nova)
    const registrosAvaliacao = avaliacoesEmbarqueMergulho
      .filter(
        (record: any) =>
          record.colaborador_id?.toString() === empId ||
          record.colaborador_codigo?.toString() === empCodigo ||
          record.colaborador_nome === empNome
      )
      .map((r: any) => ({
        id: r.id,
        dataExame: r.data_avaliacao,
        frenteServico: r.frente_servico,
        cargo: r.funcao,
        peso: r.peso,
        altura: r.altura,
        status: r.aptidao_embarque === 'apto' ? 'Apto' : 'Inapto',
        tipo: 'Avaliação Embarque/Mergulho',
        aptidaoMergulho: r.aptidao_mergulho,
        aptidaoEmbarque: r.aptidao_embarque,
        planoAcao: r.plano_acao || [],
        pdf_url: r.pdf_url,
        nome_avaliador: r.nome_avaliador,
        profissional_saude: r.profissional_saude,
        created_at: r.created_at,
      }));

    // Unificar e ordenar por data (mais recente primeiro)
    const todos = [...registrosPreEmbarque, ...registrosAvaliacao];
    todos.sort((a, b) => {
      const dateA = a.dataExame ? new Date(a.dataExame).getTime() : 0;
      const dateB = b.dataExame ? new Date(b.dataExame).getTime() : 0;
      return dateB - dateA;
    });

    return todos;
  };

  const getPressaoDoColaborador = () => {
    if (!selectedEmployee) return [];
    return bloodPressureRecords.filter(
      (record: any) =>
        record.employeeId === selectedEmployee.id ||
        record.employeeName === selectedEmployee.name
    );
  };

  const getToxicologicoDoColaborador = () => {
    if (!selectedEmployee) return [];
    return toxicologicoRecords.filter(
      (record: any) =>
        record.colaborador_id?.toString() === selectedEmployee.id?.toString() ||
        record.colaborador_nome === selectedEmployee.name
    );
  };

  const getPreMERAvaliacoesDoColaborador = () => {
    if (!selectedEmployee) return [];

    const empId = selectedEmployee.id?.toString();
    const empCodigo = selectedEmployee.codigo?.toString();
    const empNome = selectedEmployee.name || selectedEmployee.nome;

    return preMerAvaliacoes.filter((record: any) => {
      const matchId = record.colaborador_id?.toString() === empId;
      const matchCodigo = record.colaborador_codigo?.toString() === empCodigo;
      const matchNome = record.colaborador_nome === empNome;
      return matchId || matchCodigo || matchNome;
    });
  };

  const getImcRecordsDoColaborador = () => {
    if (!selectedEmployee) return [];
    const codigo = selectedEmployee.codigo?.toString();
    return imcRecords.filter(
      (record) =>
        record.codigo?.toString() === codigo ||
        record.colaborador_codigo?.toString() === codigo
    );
  };

  const getVacinasDoColaborador = (): VaccinationData => {
    if (!selectedEmployee) return {};

    const empId = selectedEmployee.id?.toString();
    const empCodigo = selectedEmployee.codigo?.toString();
    const empNome = selectedEmployee.name || selectedEmployee.nome;

    const registrosDoColaborador = vacinasRecordsLocalData.filter(
      (record: any) =>
        record.colaborador_id === empId ||
        record.colaborador_id === empCodigo ||
        record.colaborador_nome === empNome
    );

    const vacinas = {
      covid: { dose1: false, dose2: false, reforco: false },
      febreAmarela: { dose: false },
      hepatiteB: { dose1: false, dose2: false, dose3: false },
      tetano: { ultimaDose: '', status: 'vencido' },
      influenza: { ano: '', status: false },
    };

    registrosDoColaborador.forEach((reg: any) => {
      switch (reg.vacina) {
        case 'covid':
          if (reg.dose === 'dose1') vacinas.covid.dose1 = true;
          if (reg.dose === 'dose2') vacinas.covid.dose2 = true;
          if (reg.dose === 'reforco') vacinas.covid.reforco = true;
          break;
        case 'febreAmarela':
          vacinas.febreAmarela.dose = true;
          break;
        case 'hepatiteB':
          if (reg.dose === 'dose1') vacinas.hepatiteB.dose1 = true;
          if (reg.dose === 'dose2') vacinas.hepatiteB.dose2 = true;
          if (reg.dose === 'dose3') vacinas.hepatiteB.dose3 = true;
          break;
        case 'tetano':
          vacinas.tetano = {
            ultimaDose: reg.data_aplicacao,
            status: 'valido',
          };
          break;
        case 'influenza':
          vacinas.influenza = {
            ano: new Date(reg.data_aplicacao).getFullYear().toString(),
            status: true,
          };
          break;
      }
    });

    return vacinas;
  };

  const getEmbarquesUnificados = () => {
    if (!selectedEmployee) return [];

    const embarquesPreEmbarque = embarques.filter(
      (record: any) =>
        record.colaboradorNome === selectedEmployee.name ||
        record.colaboradorId === selectedEmployee.codigo
    );

    const imcRecordsDoColaborador = getImcRecordsDoColaborador();
    const embarquesIMC = imcRecordsDoColaborador
      .map((record: any) => ({
        id: `imc_${record.id}`,
        dataEmbarque: record.data_raw || record.data_str,
        frenteServico: record.empresa || record.frente_servico || '',
        funcao: selectedEmployee.cargo || 'Não definida',
        diasTrabalhados: 1,
        origem: 'IMC',
        dataStr:
          record.data_str ||
          (record.data_raw
            ? new Date(record.data_raw).toLocaleDateString('pt-BR')
            : '-'),
      }))
      .filter(
        (emb) =>
          emb.frenteServico &&
          emb.frenteServico !== '-' &&
          emb.frenteServico !== ''
      );

    const todosEmbarques = [...embarquesPreEmbarque, ...embarquesIMC];
    todosEmbarques.sort((a, b) => {
      const dateA = a.dataEmbarque ? new Date(a.dataEmbarque).getTime() : 0;
      const dateB = b.dataEmbarque ? new Date(b.dataEmbarque).getTime() : 0;
      return dateB - dateA;
    });

    return todosEmbarques;
  };

  // ==================== FUNÇÃO PARA BAIXAR PDF ====================
  const downloadPDF = async (pdfUrl: string, filename: string) => {
    try {
      const response = await fetch(pdfUrl);
      const blob = await response.blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
    } catch (error) {
      console.error('Erro ao baixar PDF:', error);
      alert('Erro ao baixar o PDF. Tente novamente.');
    }
  };

  // ==================== ESTILOS ====================
  const badgeStyle = (type: string): React.CSSProperties => {
    let bg = '#e8eef4';
    let color = '#728296';
    if (
      type === 'aprovado' ||
      type === 'ativo' ||
      type === 'negativo' ||
      type === 'Normal' ||
      type === 'Apto' ||
      type === 'apto'
    ) {
      bg = '#e5edf4';
      color = '#56748f';
    } else if (
      type === 'rejeitado' ||
      type === 'vencido' ||
      type === 'positivo' ||
      type === 'Sobrepeso' ||
      type === 'Inapto' ||
      type === 'inapto'
    ) {
      bg = '#f0e9ed';
      color = '#8e7780';
    } else if (
      type === 'pendente' ||
      type === 'proximo_vencer' ||
      type === 'Abaixo do peso' ||
      type === 'Pendente'
    ) {
      bg = '#eaf0f5';
      color = '#76879b';
    }
    return {
      display: 'inline-block',
      padding: '4px 12px',
      borderRadius: '20px',
      fontSize: '12px',
      fontWeight: 500,
      background: bg,
      color: color,
    };
  };

  const getImcBadgeStyle = (imc: number): React.CSSProperties => {
    if (imc === 0) return { background: '#e8eef4', color: '#728296' };
    if (imc < 18.5) return { background: '#eaf0f5', color: '#76879b' };
    if (imc < 25) return { background: '#e5edf4', color: '#56748f' };
    if (imc < 30) return { background: '#eaf0f5', color: '#76879b' };
    return { background: '#f0e9ed', color: '#8e7780' };
  };

  // ==================== ESTILOS DO COMPONENTE ====================
  const containerStyle: React.CSSProperties = {
    padding: '24px',
    background: 'transparent',
    minHeight: '100vh',
  };

  const headerStyle: React.CSSProperties = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '24px',
    flexWrap: 'wrap',
    gap: '16px',
  };

  const titleStyle: React.CSSProperties = {
    fontSize: '24px',
    fontWeight: 800,
    color: textPrimary,
    margin: 0,
    letterSpacing: '-0.5px',
  };

  const subtitleStyle: React.CSSProperties = {
    color: textSecondary,
    fontSize: '14px',
    margin: '4px 0 0 0',
    fontWeight: 500,
  };

  const searchContainerStyle: React.CSSProperties = {
    background: bgCard,
    borderRadius: '24px',
    padding: '20px 28px',
    marginBottom: '24px',
    border: `1px solid ${cardBorder}`,
    boxShadow: '0 4px 15px rgba(0, 0, 0, 0.06)',
  };

  const searchInputStyle: React.CSSProperties = {
    width: '100%',
    padding: '12px 16px',
    borderRadius: '12px',
    border: `1px solid ${cardBorder}`,
    fontSize: '14px',
    outline: 'none',
    transition: 'all 0.3s ease',
    color: textPrimary,
    background: 'rgba(0, 0, 0, 0.02)',
  };

  const prontuarioContainerStyle: React.CSSProperties = {
    background: bgCard,
    borderRadius: '24px',
    padding: '28px',
    marginBottom: '24px',
    border: `1px solid ${cardBorder}`,
    boxShadow: '0 4px 15px rgba(0, 0, 0, 0.06)',
  };

  const colaboradoresGridStyle: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
    gap: '16px',
  };

  const colaboradorCardStyle = (isSelected: boolean): React.CSSProperties => ({
    background: isSelected ? 'rgba(86, 116, 143, 0.08)' : bgCard,
    borderRadius: '16px',
    padding: '16px',
    cursor: 'pointer',
    border: isSelected ? `2px solid ${accentColor}` : `1px solid ${cardBorder}`,
    transition: 'all 0.2s ease',
    boxShadow: isSelected ? `0 4px 15px ${accentGlow}` : 'none',
  });

  const perfilHeaderStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '24px',
    marginBottom: '24px',
    paddingBottom: '24px',
    borderBottom: `2px solid ${cardBorder}`,
    flexWrap: 'wrap',
  };

  const avatarStyle: React.CSSProperties = {
    width: '80px',
    height: '80px',
    borderRadius: '50%',
    background: `linear-gradient(135deg, ${accentColor} 0%, #56748f 100%)`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '32px',
    fontWeight: 700,
    color: 'white',
    boxShadow: `0 4px 12px ${accentGlow}`,
  };

  const infoStyle: React.CSSProperties = {
    flex: 1,
  };

  const tabsStyle: React.CSSProperties = {
    display: 'flex',
    gap: '4px',
    marginBottom: '24px',
    borderBottom: `2px solid ${cardBorder}`,
    flexWrap: 'wrap',
    paddingBottom: '0',
  };

  const tabStyle = (isActive: boolean): React.CSSProperties => ({
    padding: '10px 20px',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: isActive ? 700 : 600,
    color: isActive ? accentColor : textSecondary,
    borderBottom: isActive
      ? `3px solid ${accentColor}`
      : '3px solid transparent',
    marginBottom: '-2px',
    transition: 'all 0.2s ease',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  });

  const tableStyle: React.CSSProperties = {
    width: '100%',
    borderCollapse: 'collapse',
  };

  const thStyle: React.CSSProperties = {
    textAlign: 'left',
    padding: '14px 16px',
    background: 'rgba(0, 0, 0, 0.02)',
    borderBottom: `2px solid ${cardBorder}`,
    fontWeight: 700,
    fontSize: '12px',
    color: textPrimary,
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  };

  const tdStyle: React.CSSProperties = {
    padding: '14px 16px',
    borderBottom: `1px solid ${cardBorder}`,
    fontSize: '14px',
    color: textSecondary,
  };

  const emptyStateStyle: React.CSSProperties = {
    textAlign: 'center',
    padding: '60px 20px',
    color: textSecondary,
  };

  const statCardStyle: React.CSSProperties = {
    background: 'rgba(0, 0, 0, 0.02)',
    borderRadius: '16px',
    padding: '16px',
    textAlign: 'center',
    border: `1px solid ${cardBorder}`,
    transition: 'all 0.2s ease',
  };

  const infoCardStyle: React.CSSProperties = {
    background: 'rgba(0, 0, 0, 0.02)',
    borderRadius: '16px',
    padding: '16px',
    border: `1px solid ${cardBorder}`,
  };

  // ==================== TABS CONFIG ====================
  const tabs = [
    { id: 'geral', icon: 'fas fa-clipboard-list', label: 'Resumo Geral' },
    { id: 'preMer', icon: 'fas fa-stethoscope', label: 'Pré-MER' },
    { id: 'preEmbarque', icon: 'fas fa-ship', label: 'Pré-Embarque' },
    { id: 'pressao', icon: 'fas fa-heartbeat', label: 'Pressão Arterial' },
    { id: 'vacinas', icon: 'fas fa-syringe', label: 'Vacinas' },
    { id: 'toxicologico', icon: 'fas fa-flask', label: 'Toxicológico' },
    { id: 'imc', icon: 'fas fa-chart-line', label: 'Histórico IMC' },
    { id: 'embarques', icon: 'fas fa-anchor', label: 'Embarques' },
    // NÃO TEM MAIS TAB "Avaliações" - os dados vão dentro de Pré-Embarque
  ];

  if (loading) {
    return <LoadingIndicator label="Carregando prontuário..." />;
  }

  return (
    <div style={containerStyle}>
      {/* HEADER */}
      <div style={headerStyle}>
        <div>
          <h1 style={titleStyle}>
            <i
              className="fas fa-folder-open"
              style={{ marginRight: '12px', color: accentColor }}
            ></i>
            Prontuário Médico
          </h1>
          <p style={subtitleStyle}>Histórico completo dos colaboradores</p>
        </div>
        <div
          style={{
            fontSize: '14px',
            color: textSecondary,
            background: bgCard,
            padding: '8px 16px',
            borderRadius: '12px',
            border: `1px solid ${cardBorder}`,
          }}
        >
          <i
            className="fas fa-users"
            style={{ marginRight: '8px', color: accentColor }}
          ></i>
          <span style={{ fontWeight: 700, color: textPrimary }}>
            {employees.length}
          </span>{' '}
          colaboradores
        </div>
      </div>

      {/* SEARCH */}
      <div style={searchContainerStyle}>
        <div className="app-search-field app-search-field--full">
          <i className="fas fa-magnifying-glass" aria-hidden="true" />
          <input
            type="text"
            style={searchInputStyle}
            placeholder="Buscar colaborador por nome, código ou cargo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = accentColor;
              e.currentTarget.style.background = '#ffffff';
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = cardBorder;
              e.currentTarget.style.background = 'rgba(0, 0, 0, 0.02)';
            }}
          />
        </div>
      </div>

      {/* PRONTUÁRIO DO COLABORADOR SELECIONADO */}
      {selectedWithImc && (
        <div style={prontuarioContainerStyle}>
          {/* PERFIL HEADER */}
          <div style={perfilHeaderStyle}>
            <div style={{ width: '100%', marginBottom: '8px' }}>
              <button
                onClick={() => setSelectedEmployee(null)}
                style={{
                  padding: '10px 20px',
                  borderRadius: '12px',
                  border: 'none',
                  background: '#8e7780',
                  color: 'white',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: '13px',
                  transition: 'all 0.3s ease',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#785f6b';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = '#8e7780';
                }}
              >
                <i className="fas fa-arrow-left"></i>
                Fechar prontuário
              </button>
            </div>

            <div style={avatarStyle}>
              {selectedWithImc.name?.charAt(0)?.toUpperCase() || '?'}
            </div>

            <div style={infoStyle}>
              <h2
                style={{
                  fontSize: '22px',
                  fontWeight: 700,
                  marginBottom: '8px',
                  color: textPrimary,
                }}
              >
                {selectedWithImc.name}
              </h2>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '8px',
                  fontSize: '13px',
                  color: textSecondary,
                }}
              >
                <span>
                  <i
                    className="fas fa-id-badge"
                    style={{ width: '16px', color: accentColor }}
                  ></i>
                  <strong style={{ color: textPrimary, marginLeft: '4px' }}>
                    Código:
                  </strong>{' '}
                  {selectedWithImc.codigo}
                </span>
                <span>
                  <i
                    className="fas fa-briefcase"
                    style={{ width: '16px', color: accentColor }}
                  ></i>
                  <strong style={{ color: textPrimary, marginLeft: '4px' }}>
                    Cargo:
                  </strong>{' '}
                  {selectedWithImc.cargo || 'Não definido'}
                </span>
                <span>
                  <i
                    className="fas fa-building"
                    style={{ width: '16px', color: accentColor }}
                  ></i>
                  <strong style={{ color: textPrimary, marginLeft: '4px' }}>
                    Departamento:
                  </strong>{' '}
                  {selectedWithImc.departamento || 'Não definido'}
                </span>
                <span>
                  <i
                    className="fas fa-globe"
                    style={{ width: '16px', color: accentColor }}
                  ></i>
                  <strong style={{ color: textPrimary, marginLeft: '4px' }}>
                    Regime:
                  </strong>{' '}
                  {selectedWithImc.regime === 'offshore'
                    ? 'Offshore'
                    : 'Onshore'}
                </span>
                <span>
                  <i
                    className="fas fa-calendar-alt"
                    style={{ width: '16px', color: accentColor }}
                  ></i>
                  <strong style={{ color: textPrimary, marginLeft: '4px' }}>
                    Idade:
                  </strong>{' '}
                  {calcularIdade(selectedWithImc.birthDate)} anos
                </span>
                <span>
                  <i
                    className="fas fa-calendar-check"
                    style={{ width: '16px', color: accentColor }}
                  ></i>
                  <strong style={{ color: textPrimary, marginLeft: '4px' }}>
                    Admissão:
                  </strong>{' '}
                  {selectedWithImc.admissao
                    ? formatDate(selectedWithImc.admissao)
                    : 'Não informada'}
                </span>
              </div>
            </div>

            <div
              style={{
                textAlign: 'center',
                padding: '16px 24px',
                background: 'rgba(86, 116, 143, 0.08)',
                borderRadius: '16px',
                minWidth: '100px',
                border: `1px solid ${accentColor}`,
              }}
            >
              <div
                style={{
                  fontSize: '28px',
                  fontWeight: 800,
                  color: accentColor,
                }}
              >
                {selectedWithImc.imc ? selectedWithImc.imc.toFixed(1) : '0.0'}
              </div>
              <div style={{ fontSize: '12px', color: textSecondary }}>
                <i className="fas fa-weight"></i> IMC Atual
              </div>
              {selectedWithImc.latestImcDate && (
                <div
                  style={{
                    fontSize: '10px',
                    color: textSecondary,
                    marginTop: '4px',
                  }}
                >
                  {formatDate(selectedWithImc.latestImcDate)} •{' '}
                  {selectedWithImc.latestImcCompany || '-'}
                </div>
              )}
            </div>
          </div>

          {/* TABS */}
          <div style={tabsStyle}>
            {tabs.map((tab) => (
              <button
                key={tab.id}
                style={tabStyle(activeTab === tab.id)}
                onClick={() => setActiveTab(tab.id)}
                onMouseEnter={(e) => {
                  if (activeTab !== tab.id)
                    e.currentTarget.style.color = textPrimary;
                }}
                onMouseLeave={(e) => {
                  if (activeTab !== tab.id)
                    e.currentTarget.style.color = textSecondary;
                }}
              >
                <i className={tab.icon}></i> {tab.label}
              </button>
            ))}
          </div>

          {/* TAB: RESUMO GERAL */}
          {activeTab === 'geral' && (
            <div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: '16px',
                }}
              >
                <div style={infoCardStyle}>
                  <h4
                    style={{
                      marginBottom: '12px',
                      fontWeight: 700,
                      color: textPrimary,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <i
                      className="fas fa-user"
                      style={{ color: accentColor }}
                    ></i>
                    Dados Pessoais
                  </h4>
                  <div style={{ fontSize: '13px', lineHeight: '1.8' }}>
                    <div>
                      <strong>Nome:</strong> {selectedWithImc.name}
                    </div>
                    <div>
                      <strong>CPF:</strong>{' '}
                      {selectedWithImc.cpf || 'Não informado'}
                    </div>
                    <div>
                      <strong>Email:</strong>{' '}
                      {selectedWithImc.email || 'Não informado'}
                    </div>
                    <div>
                      <strong>Nascimento:</strong>{' '}
                      {selectedWithImc.birthDate
                        ? formatDate(selectedWithImc.birthDate)
                        : 'Não informada'}
                    </div>
                  </div>
                </div>

                <div style={infoCardStyle}>
                  <h4
                    style={{
                      marginBottom: '12px',
                      fontWeight: 700,
                      color: textPrimary,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <i
                      className="fas fa-briefcase"
                      style={{ color: accentColor }}
                    ></i>
                    Dados Funcionais
                  </h4>
                  <div style={{ fontSize: '13px', lineHeight: '1.8' }}>
                    <div>
                      <strong>Cargo:</strong>{' '}
                      {selectedWithImc.cargo || 'Não definido'}
                    </div>
                    <div>
                      <strong>Departamento:</strong>{' '}
                      {selectedWithImc.departamento || 'Não definido'}
                    </div>
                    <div>
                      <strong>Regime:</strong>{' '}
                      {selectedWithImc.regime === 'offshore'
                        ? 'Offshore'
                        : 'Onshore'}
                    </div>
                    <div>
                      <strong>Admissão:</strong>{' '}
                      {selectedWithImc.admissao
                        ? formatDate(selectedWithImc.admissao)
                        : 'Não informada'}
                    </div>
                  </div>
                </div>

                <div style={infoCardStyle}>
                  <h4
                    style={{
                      marginBottom: '12px',
                      fontWeight: 700,
                      color: textPrimary,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <i
                      className="fas fa-ruler"
                      style={{ color: accentColor }}
                    ></i>
                    Dados Antropométricos
                  </h4>
                  <div style={{ fontSize: '13px', lineHeight: '1.8' }}>
                    <div>
                      <strong>Altura:</strong>{' '}
                      {selectedWithImc.height
                        ? `${(selectedWithImc.height * 100).toFixed(0)} cm`
                        : 'Não informado'}
                    </div>
                    <div>
                      <strong>Peso:</strong>{' '}
                      {selectedWithImc.weight
                        ? `${selectedWithImc.weight} kg`
                        : 'Não informado'}
                    </div>
                    <div>
                      <strong>IMC:</strong>{' '}
                      {selectedWithImc.imc
                        ? selectedWithImc.imc.toFixed(1)
                        : '0.0'}
                    </div>
                    <div>
                      <strong>Classificação:</strong>{' '}
                      {selectedWithImc.imc
                        ? getClassificacaoIMC(selectedWithImc.imc)
                        : 'Não informado'}
                    </div>
                    {selectedWithImc.latestImcDate && (
                      <div
                        style={{
                          fontSize: '11px',
                          color: textSecondary,
                          marginTop: '4px',
                        }}
                      >
                        <i
                          className="fas fa-calendar-alt"
                          style={{ marginRight: '4px' }}
                        ></i>
                        Última medição:{' '}
                        {formatDate(selectedWithImc.latestImcDate)}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Cards de estatísticas rápidas */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                  gap: '12px',
                  marginTop: '20px',
                }}
              >
                <div
                  style={{
                    ...statCardStyle,
                    background: 'rgba(86, 116, 143, 0.06)',
                    borderColor: accentColor,
                  }}
                >
                  <div
                    style={{
                      fontSize: '24px',
                      fontWeight: 800,
                      color: accentColor,
                    }}
                  >
                    {getPreMERAvaliacoesDoColaborador().length}
                  </div>
                  <div style={{ fontSize: '12px', color: textSecondary }}>
                    <i className="fas fa-stethoscope"></i> Pré-MER
                  </div>
                </div>
                <div
                  style={{
                    ...statCardStyle,
                    background: 'rgba(86, 116, 143, 0.06)',
                    borderColor: accentColor,
                  }}
                >
                  <div
                    style={{
                      fontSize: '24px',
                      fontWeight: 800,
                      color: accentColor,
                    }}
                  >
                    {getPreEmbarqueDoColaborador().length}
                  </div>
                  <div style={{ fontSize: '12px', color: textSecondary }}>
                    <i className="fas fa-ship"></i> Pré-Embarque
                  </div>
                </div>
                <div
                  style={{
                    ...statCardStyle,
                    background: 'rgba(220, 38, 38, 0.06)',
                    borderColor: '#8e7780',
                  }}
                >
                  <div
                    style={{
                      fontSize: '24px',
                      fontWeight: 800,
                      color: '#8e7780',
                    }}
                  >
                    {getPressaoDoColaborador().length}
                  </div>
                  <div style={{ fontSize: '12px', color: textSecondary }}>
                    <i className="fas fa-heartbeat"></i> Pressão
                  </div>
                </div>
                <div
                  style={{
                    ...statCardStyle,
                    background: 'rgba(118, 135, 155, 0.06)',
                    borderColor: '#76879b',
                  }}
                >
                  <div
                    style={{
                      fontSize: '24px',
                      fontWeight: 800,
                      color: '#76879b',
                    }}
                  >
                    {getToxicologicoDoColaborador().length}
                  </div>
                  <div style={{ fontSize: '12px', color: textSecondary }}>
                    <i className="fas fa-flask"></i> Toxicológico
                  </div>
                </div>
                <div
                  style={{
                    ...statCardStyle,
                    background: 'rgba(59, 130, 246, 0.06)',
                    borderColor: '#7795b1',
                  }}
                >
                  <div
                    style={{
                      fontSize: '24px',
                      fontWeight: 800,
                      color: '#7795b1',
                    }}
                  >
                    {getImcRecordsDoColaborador().length}
                  </div>
                  <div style={{ fontSize: '12px', color: textSecondary }}>
                    <i className="fas fa-chart-line"></i> IMC
                  </div>
                </div>
                <div
                  style={{
                    ...statCardStyle,
                    background: 'rgba(139, 92, 246, 0.06)',
                    borderColor: '#78879b',
                  }}
                >
                  <div
                    style={{
                      fontSize: '24px',
                      fontWeight: 800,
                      color: '#78879b',
                    }}
                  >
                    {getEmbarquesUnificados().length}
                  </div>
                  <div style={{ fontSize: '12px', color: textSecondary }}>
                    <i className="fas fa-anchor"></i> Embarques
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: PRÉ-MER */}
          {activeTab === 'preMer' && (
            <div>
              {getPreMERAvaliacoesDoColaborador().length === 0 ? (
                <div style={emptyStateStyle}>
                  <i
                    className="fas fa-stethoscope"
                    style={{
                      fontSize: '48px',
                      marginBottom: '16px',
                      color: cardBorder,
                    }}
                  ></i>
                  <p>Nenhuma avaliação Pré-MER encontrada</p>
                  <p style={{ fontSize: '12px', marginTop: '8px' }}>
                    As avaliações Pré-MER são realizadas no módulo Pré-MER
                  </p>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={tableStyle}>
                    <thead>
                      <tr>
                        <th style={thStyle}>DATA</th>
                        <th style={thStyle}>AVALIADOR</th>
                        <th style={thStyle}>TEMPERATURA</th>
                        <th style={thStyle}>PRESSÃO</th>
                        <th style={thStyle}>FREQUÊNCIA</th>
                        <th style={thStyle}>APTIDÃO</th>
                        <th style={thStyle}>AÇÕES</th>
                      </tr>
                    </thead>
                    <tbody>
                      {getPreMERAvaliacoesDoColaborador().map(
                        (registro: any) => {
                          const hasPdf =
                            registro.pdf_url && registro.pdf_url !== '';
                          return (
                            <tr key={registro.id}>
                              <td style={tdStyle}>
                                <strong>
                                  {formatDate(registro.created_at)}
                                </strong>
                                <br />
                                <span
                                  style={{ fontSize: '11px', color: '#728296' }}
                                >
                                  {new Date(
                                    registro.created_at
                                  ).toLocaleTimeString('pt-BR', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </td>
                              <td style={tdStyle}>
                                <div
                                  style={{
                                    fontWeight: 600,
                                    color: textPrimary,
                                  }}
                                >
                                  {registro.nome_avaliador || 'N/I'}
                                </div>
                                <div
                                  style={{ fontSize: '11px', color: '#728296' }}
                                >
                                  {registro.profissional_saude === 'sim' ? (
                                    <><i className="fas fa-user-doctor" aria-hidden="true" /> Prof. Saúde</>
                                  ) : (
                                    <><i className="fas fa-user-gear" aria-hidden="true" /> Técnico</>
                                  )}
                                </div>
                              </td>
                              <td style={tdStyle}>
                                <span
                                  style={{
                                    fontWeight: 600,
                                    color: textPrimary,
                                  }}
                                >
                                  {registro.temperatura}°C
                                </span>
                              </td>
                              <td style={tdStyle}>
                                <span
                                  style={{
                                    fontWeight: 600,
                                    color: textPrimary,
                                  }}
                                >
                                  {registro.pressao_sistolica}/
                                  {registro.pressao_diastolica} mmHg
                                </span>
                              </td>
                              <td style={tdStyle}>
                                <span
                                  style={{
                                    fontWeight: 600,
                                    color: textPrimary,
                                  }}
                                >
                                  {registro.frequencia_cardíaca} bpm
                                </span>
                              </td>
                              <td style={tdStyle}>
                                <span style={badgeStyle(registro.aptidao)}>
                                  {registro.aptidao === 'apto'
                                    ? <StatusText kind="success" label="APTO" />
                                    : <StatusText kind="danger" label="INAPTO" />}
                                </span>
                              </td>
                              <td style={tdStyle}>
                                {hasPdf ? (
                                  <button
                                    onClick={() =>
                                      downloadPDF(
                                        registro.pdf_url,
                                        registro.pdf_filename ||
                                          `pre-mer_${registro.id}.pdf`
                                      )
                                    }
                                    style={{
                                      padding: '6px 14px',
                                      background: '#5f7893',
                                      color: 'white',
                                      border: 'none',
                                      borderRadius: '6px',
                                      cursor: 'pointer',
                                      fontSize: '12px',
                                      fontWeight: 600,
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      transition: 'all 0.2s',
                                    }}
                                    onMouseEnter={(e) => {
                                      e.currentTarget.style.background =
                                        '#5f7893';
                                    }}
                                    onMouseLeave={(e) => {
                                      e.currentTarget.style.background =
                                        '#5f7893';
                                    }}
                                  >
                                    <i className="fas fa-file-pdf"></i> Baixar
                                    PDF
                                  </button>
                                ) : (
                                  <span
                                    style={{ fontSize: '12px', color: '#728296' }}
                                  >
                                    <i
                                      className="fas fa-file-pdf"
                                      style={{ color: '#8e7780' }}
                                    ></i>{' '}
                                    PDF não disponível
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        }
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB: PRÉ-EMBARQUE (UNIFICADO) */}
          {activeTab === 'preEmbarque' && (
            <div>
              {(() => {
                const registros = getPreEmbarqueDoColaborador();
                return registros.length === 0 ? (
                  <div style={emptyStateStyle}>
                    <i
                      className="fas fa-ship"
                      style={{
                        fontSize: '48px',
                        marginBottom: '16px',
                        color: cardBorder,
                      }}
                    ></i>
                    <p>
                      Nenhum registro de pré-embarque ou avaliação encontrado
                    </p>
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={tableStyle}>
                      <thead>
                        <tr>
                          <th style={thStyle}>Data</th>
                          <th style={thStyle}>Frente</th>
                          <th style={thStyle}>Peso</th>
                          <th style={thStyle}>Altura</th>
                          <th style={thStyle}>IMC</th>
                          <th style={thStyle}>Mergulho</th>
                          <th style={thStyle}>Embarque</th>
                          <th style={thStyle}>Pendências</th>
                          <th style={thStyle}>Tipo</th>
                          <th style={thStyle}>PDF</th>
                        </tr>
                      </thead>
                      <tbody>
                        {registros.map((registro: any) => {
                          const imc = calcularIMC(
                            registro.peso,
                            registro.altura
                          );
                          const temPlano =
                            registro.planoAcao && registro.planoAcao.length > 0;
                          const isAvaliacao =
                            registro.tipo === 'Avaliação Embarque/Mergulho';
                          return (
                            <tr key={registro.id}>
                              <td style={tdStyle}>
                                {formatDate(registro.dataExame)}
                              </td>
                              <td style={tdStyle}>
                                {registro.frenteServico || '-'}
                              </td>
                              <td style={tdStyle}>{registro.peso || '-'} kg</td>
                              <td style={tdStyle}>
                                {registro.altura || '-'} m
                              </td>
                              <td style={tdStyle}>
                                {imc ? imc.toFixed(1) : '-'}
                              </td>
                              <td style={tdStyle}>
                                {isAvaliacao ? (
                                  <span
                                    style={badgeStyle(registro.aptidaoMergulho)}
                                  >
                                    {registro.aptidaoMergulho === 'apto'
                                      ? <StatusText kind="success" label="APTO" />
                                      : registro.aptidaoMergulho === 'inapto'
                                      ? <StatusText kind="danger" label="INAPTO" />
                                      : <StatusText kind="pending" label="Pendente" />}
                                  </span>
                                ) : (
                                  <span
                                    style={{ color: '#728296', fontSize: '12px' }}
                                  >
                                    —
                                  </span>
                                )}
                              </td>
                              <td style={tdStyle}>
                                {isAvaliacao ? (
                                  <span
                                    style={badgeStyle(registro.aptidaoEmbarque)}
                                  >
                                    {registro.aptidaoEmbarque === 'apto'
                                      ? <StatusText kind="success" label="APTO" />
                                      : registro.aptidaoEmbarque === 'inapto'
                                      ? <StatusText kind="danger" label="INAPTO" />
                                      : <StatusText kind="pending" label="Pendente" />}
                                  </span>
                                ) : (
                                  <span style={badgeStyle(registro.status)}>
                                    {registro.status || 'Pendente'}
                                  </span>
                                )}
                              </td>
                              <td style={tdStyle}>
                                {temPlano ? (
                                  <span
                                    style={{
                                      color: '#8e7780',
                                      fontWeight: 600,
                                    }}
                                  >
                                    <StatusText kind="warning" label={String(registro.planoAcao.length)} />
                                  </span>
                                ) : (
                                  <span style={{ color: '#56748f' }}>
                                    <StatusText kind="success" label="" />
                                  </span>
                                )}
                              </td>
                              <td style={tdStyle}>
                                <span
                                  style={{
                                    display: 'inline-block',
                                    padding: '2px 10px',
                                    borderRadius: '12px',
                                    fontSize: '10px',
                                    fontWeight: 600,
                                    background: isAvaliacao
                                      ? 'rgba(86, 116, 143, 0.1)'
                                      : 'rgba(59, 130, 246, 0.1)',
                                    color: isAvaliacao ? '#56748f' : '#7795b1',
                                  }}
                                >
                                  {isAvaliacao ? (
                                    <><i className="fas fa-person-swimming" aria-hidden="true" style={{ marginRight: 4 }} />Mergulho</>
                                  ) : (
                                    <><i className="fas fa-briefcase" aria-hidden="true" style={{ marginRight: 4 }} />Pré-Embarque</>
                                  )}
                                </span>
                              </td>
                              <td style={tdStyle}>
                                {isAvaliacao && registro.pdf_url ? (
                                  <button
                                    onClick={() =>
                                      window.open(registro.pdf_url, '_blank')
                                    }
                                    style={{
                                      padding: '4px 10px',
                                      background: '#5f7893',
                                      color: 'white',
                                      border: 'none',
                                      borderRadius: '4px',
                                      cursor: 'pointer',
                                      fontSize: '11px',
                                      fontWeight: 600,
                                    }}
                                  >
                                    <i className="fas fa-file-pdf"></i> PDF
                                  </button>
                                ) : (
                                  <span
                                    style={{ fontSize: '11px', color: '#728296' }}
                                  >
                                    —
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB: PRESSÃO ARTERIAL */}
          {activeTab === 'pressao' && (
            <div>
              {getPressaoDoColaborador().length === 0 ? (
                <div style={emptyStateStyle}>
                  <i
                    className="fas fa-heartbeat"
                    style={{
                      fontSize: '48px',
                      marginBottom: '16px',
                      color: cardBorder,
                    }}
                  ></i>
                  <p>Nenhum registro de pressão arterial encontrado</p>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={tableStyle}>
                    <thead>
                      <tr>
                        <th style={thStyle}>
                          <i className="fas fa-calendar-alt"></i> Data
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-arrow-up"></i> Sistólica
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-arrow-down"></i> Diastólica
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-thermometer-half"></i>{' '}
                          Temperatura
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-heartbeat"></i> Frequência
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {getPressaoDoColaborador().map((registro: any) => (
                        <tr key={registro.id}>
                          <td style={tdStyle}>{formatDate(registro.date)}</td>
                          <td style={tdStyle}>{registro.systolic} mmHg</td>
                          <td style={tdStyle}>{registro.diastolic} mmHg</td>
                          <td style={tdStyle}>{registro.temperature}°C</td>
                          <td style={tdStyle}>{registro.heartRate} bpm</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB: VACINAS */}
          {activeTab === 'vacinas' && (
            <div>
              {Object.keys(getVacinasDoColaborador()).length === 0 ||
              Object.values(getVacinasDoColaborador()).every(
                (v) =>
                  typeof v === 'object' &&
                  Object.values(v).every(
                    (val) => val === false || val === '' || val === 'vencido'
                  )
              ) ? (
                <div style={emptyStateStyle}>
                  <i
                    className="fas fa-syringe"
                    style={{
                      fontSize: '48px',
                      marginBottom: '16px',
                      color: cardBorder,
                    }}
                  ></i>
                  <p>Nenhum registro de vacina encontrado</p>
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: '16px',
                  }}
                >
                  {/* COVID-19 */}
                  <div style={infoCardStyle}>
                    <h4
                      style={{
                        fontWeight: 700,
                        marginBottom: '12px',
                        color: textPrimary,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <i
                        className="fas fa-virus"
                        style={{ color: accentColor }}
                      ></i>{' '}
                      COVID-19
                    </h4>
                    <div style={{ fontSize: '13px', lineHeight: '2' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>1ª Dose</span>
                        <span
                          style={{
                            color: getVacinasDoColaborador().covid?.dose1
                              ? '#56748f'
                              : '#8e7780',
                          }}
                        >
                          {getVacinasDoColaborador().covid?.dose1
                            ? <StatusText kind="success" label="Vacinado" />
                            : <StatusText kind="danger" label="Pendente" />}
                        </span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>2ª Dose</span>
                        <span
                          style={{
                            color: getVacinasDoColaborador().covid?.dose2
                              ? '#56748f'
                              : '#8e7780',
                          }}
                        >
                          {getVacinasDoColaborador().covid?.dose2
                            ? <StatusText kind="success" label="Vacinado" />
                            : <StatusText kind="danger" label="Pendente" />}
                        </span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>Reforço</span>
                        <span
                          style={{
                            color: getVacinasDoColaborador().covid?.reforco
                              ? '#56748f'
                              : '#8e7780',
                          }}
                        >
                          {getVacinasDoColaborador().covid?.reforco
                            ? <StatusText kind="success" label="Vacinado" />
                            : <StatusText kind="danger" label="Pendente" />}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Febre Amarela */}
                  <div style={infoCardStyle}>
                    <h4
                      style={{
                        fontWeight: 700,
                        marginBottom: '12px',
                        color: textPrimary,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <i
                        className="fas fa-mosquito"
                        style={{ color: accentColor }}
                      ></i>{' '}
                      Febre Amarela
                    </h4>
                    <div style={{ fontSize: '13px', lineHeight: '2' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>Dose Única</span>
                        <span
                          style={{
                            color: getVacinasDoColaborador().febreAmarela?.dose
                              ? '#56748f'
                              : '#8e7780',
                          }}
                        >
                          {getVacinasDoColaborador().febreAmarela?.dose
                            ? <StatusText kind="success" label="Vacinado" />
                            : <StatusText kind="danger" label="Pendente" />}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Hepatite B */}
                  <div style={infoCardStyle}>
                    <h4
                      style={{
                        fontWeight: 700,
                        marginBottom: '12px',
                        color: textPrimary,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <i
                        className="fas fa-liver"
                        style={{ color: accentColor }}
                      ></i>{' '}
                      Hepatite B
                    </h4>
                    <div style={{ fontSize: '13px', lineHeight: '2' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>1ª Dose</span>
                        <span
                          style={{
                            color: getVacinasDoColaborador().hepatiteB?.dose1
                              ? '#56748f'
                              : '#8e7780',
                          }}
                        >
                          {getVacinasDoColaborador().hepatiteB?.dose1
                            ? <StatusText kind="success" label="Vacinado" />
                            : <StatusText kind="danger" label="Pendente" />}
                        </span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>2ª Dose</span>
                        <span
                          style={{
                            color: getVacinasDoColaborador().hepatiteB?.dose2
                              ? '#56748f'
                              : '#8e7780',
                          }}
                        >
                          {getVacinasDoColaborador().hepatiteB?.dose2
                            ? <StatusText kind="success" label="Vacinado" />
                            : <StatusText kind="danger" label="Pendente" />}
                        </span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>3ª Dose</span>
                        <span
                          style={{
                            color: getVacinasDoColaborador().hepatiteB?.dose3
                              ? '#56748f'
                              : '#8e7780',
                          }}
                        >
                          {getVacinasDoColaborador().hepatiteB?.dose3
                            ? <StatusText kind="success" label="Vacinado" />
                            : <StatusText kind="danger" label="Pendente" />}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Tétano */}
                  <div style={infoCardStyle}>
                    <h4
                      style={{
                        fontWeight: 700,
                        marginBottom: '12px',
                        color: textPrimary,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <i
                        className="fas fa-biohazard"
                        style={{ color: accentColor }}
                      ></i>{' '}
                      Tétano
                    </h4>
                    <div style={{ fontSize: '13px', lineHeight: '2' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>Última Dose</span>
                        <span>
                          {getVacinasDoColaborador().tetano?.ultimaDose
                            ? formatDate(
                                getVacinasDoColaborador().tetano?.ultimaDose
                              )
                            : 'Não informada'}
                        </span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>Status</span>
                        <span
                          style={{
                            color:
                              getVacinasDoColaborador().tetano?.status ===
                              'valido'
                                ? '#56748f'
                                : '#8e7780',
                          }}
                        >
                          {getVacinasDoColaborador().tetano?.status === 'valido'
                            ? <StatusText kind="success" label="Válido" />
                            : <StatusText kind="danger" label="Vencido" />}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Influenza */}
                  <div style={infoCardStyle}>
                    <h4
                      style={{
                        fontWeight: 700,
                        marginBottom: '12px',
                        color: textPrimary,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <i
                        className="fas fa-lungs"
                        style={{ color: accentColor }}
                      ></i>{' '}
                      Influenza
                    </h4>
                    <div style={{ fontSize: '13px', lineHeight: '2' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>Ano</span>
                        <span>
                          {getVacinasDoColaborador().influenza?.ano ||
                            'Não informado'}
                        </span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>Status</span>
                        <span
                          style={{
                            color: getVacinasDoColaborador().influenza?.status
                              ? '#56748f'
                              : '#8e7780',
                          }}
                        >
                          {getVacinasDoColaborador().influenza?.status
                            ? <StatusText kind="success" label="Vacinado" />
                            : <StatusText kind="danger" label="Pendente" />}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB: TOXICOLÓGICO */}
          {activeTab === 'toxicologico' && (
            <div>
              {getToxicologicoDoColaborador().length === 0 ? (
                <div style={emptyStateStyle}>
                  <i
                    className="fas fa-flask"
                    style={{
                      fontSize: '48px',
                      marginBottom: '16px',
                      color: cardBorder,
                    }}
                  ></i>
                  <p>Nenhum exame toxicológico encontrado</p>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={tableStyle}>
                    <thead>
                      <tr>
                        <th style={thStyle}>
                          <i className="fas fa-calendar-alt"></i> Data Coleta
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-calendar-check"></i> Validade
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-tag"></i> Tipo
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-check-circle"></i> Resultado
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-flask"></i> Substâncias
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {getToxicologicoDoColaborador().map((registro: any) => (
                        <tr key={registro.id}>
                          <td style={tdStyle}>
                            {formatDate(registro.data_coleta)}
                          </td>
                          <td style={tdStyle}>
                            {formatDate(registro.data_validade)}
                          </td>
                          <td style={tdStyle}>
                            {registro.tipo_exame || 'Periódico'}
                          </td>
                          <td style={tdStyle}>
                            <span style={badgeStyle(registro.resultado)}>
                              {registro.resultado === 'negativo'
                                ? <StatusText kind="success" label="Negativo" />
                                : registro.resultado === 'positivo'
                                ? <StatusText kind="danger" label="Positivo" />
                                : <StatusText kind="warning" label="Inconclusivo" />}
                            </span>
                          </td>
                          <td style={tdStyle}>
                            {registro.substancias?.join(', ') || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB: HISTÓRICO IMC */}
          {activeTab === 'imc' && (
            <div>
              {getImcRecordsDoColaborador().length === 0 ? (
                <div style={emptyStateStyle}>
                  <i
                    className="fas fa-chart-line"
                    style={{
                      fontSize: '48px',
                      marginBottom: '16px',
                      color: cardBorder,
                    }}
                  ></i>
                  <p>Nenhum registro de IMC encontrado</p>
                  <p style={{ fontSize: '12px' }}>
                    Os registros de IMC são importados ou lançados manualmente
                    no Módulo IMC
                  </p>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={tableStyle}>
                    <thead>
                      <tr>
                        <th style={thStyle}>
                          <i className="fas fa-calendar-alt"></i> Data da
                          Medição
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-weight"></i> Peso (kg)
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-ruler-vertical"></i> Altura (cm)
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-chart-line"></i> IMC
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-tag"></i> Classificação
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-building"></i> Empresa / Frente
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {getImcRecordsDoColaborador().map((registro: any) => {
                        const alturaCm = registro.altura;
                        const alturaM =
                          alturaCm > 3 ? alturaCm / 100 : alturaCm;
                        const imc =
                          alturaM > 0 ? registro.peso / (alturaM * alturaM) : 0;
                        return (
                          <tr key={registro.id}>
                            <td style={tdStyle}>
                              {registro.data_str ||
                                (registro.data_raw
                                  ? formatDate(registro.data_raw)
                                  : '-')}
                            </td>
                            <td style={tdStyle}>{registro.peso} kg</td>
                            <td style={tdStyle}>{registro.altura} cm</td>
                            <td style={tdStyle}>
                              <span
                                style={{ fontWeight: 700, color: textPrimary }}
                              >
                                {imc.toFixed(1)}
                              </span>
                            </td>
                            <td style={tdStyle}>
                              <span style={getImcBadgeStyle(imc)}>
                                {getClassificacaoIMC(imc)}
                              </span>
                            </td>
                            <td style={tdStyle}>
                              {registro.empresa ||
                                registro.frente_servico ||
                                '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB: HISTÓRICO DE EMBARQUES */}
          {activeTab === 'embarques' && (
            <div>
              {getEmbarquesUnificados().length === 0 ? (
                <div style={emptyStateStyle}>
                  <i
                    className="fas fa-anchor"
                    style={{
                      fontSize: '48px',
                      marginBottom: '16px',
                      color: cardBorder,
                    }}
                  ></i>
                  <p>Nenhum embarque registrado</p>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={tableStyle}>
                    <thead>
                      <tr>
                        <th style={thStyle}>
                          <i className="fas fa-calendar-alt"></i> Data do
                          Embarque
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-map-marker-alt"></i> Frente de
                          Serviço
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-briefcase"></i> Função
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-clock"></i> Dias
                        </th>
                        <th style={thStyle}>
                          <i className="fas fa-info-circle"></i> Origem
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {getEmbarquesUnificados().map((registro: any) => (
                        <tr key={registro.id}>
                          <td style={tdStyle}>
                            {registro.dataStr ||
                              (registro.dataEmbarque
                                ? formatDate(registro.dataEmbarque)
                                : '-')}
                          </td>
                          <td style={tdStyle}>{registro.frenteServico}</td>
                          <td style={tdStyle}>{registro.funcao}</td>
                          <td style={tdStyle}>
                            {registro.diasTrabalhados} dia(s)
                          </td>
                          <td style={tdStyle}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '4px 12px',
                                borderRadius: '12px',
                                fontSize: '11px',
                                fontWeight: 700,
                                background: 'rgba(86, 116, 143, 0.08)',
                                color: accentColor,
                              }}
                            >
                              {registro.origem === 'IMC' ? (
                                <><i className="fas fa-weight-scale" aria-hidden="true" style={{ marginRight: 4 }} />IMC</>
                              ) : (
                                <><i className="fas fa-briefcase" aria-hidden="true" style={{ marginRight: 4 }} />Pré-Embarque</>
                              )}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* LISTA DE COLABORADORES */}
      <div style={colaboradoresGridStyle}>
        {filteredEmployees.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '40px',
              background: bgCard,
              borderRadius: '16px',
              border: `1px solid ${cardBorder}`,
            }}
          >
            <i
              className="fas fa-users"
              style={{ fontSize: '48px', color: cardBorder }}
            ></i>
            <p style={{ color: textSecondary, marginTop: '16px' }}>
              Nenhum colaborador encontrado
            </p>
          </div>
        ) : (
          filteredEmployees.map((emp: any) => {
            const isSelected = selectedEmployee?.id === emp.id;
            return (
              <div
                key={emp.id}
                style={colaboradorCardStyle(isSelected)}
                onClick={() => setSelectedEmployee(emp)}
                onMouseEnter={(e) => {
                  if (!isSelected)
                    e.currentTarget.style.boxShadow = `0 4px 15px rgba(0, 0, 0, 0.08)`;
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) e.currentTarget.style.boxShadow = 'none';
                }}
              >
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: '12px' }}
                >
                  <div
                    style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '50%',
                      background: isSelected
                        ? `linear-gradient(135deg, ${accentColor}, #56748f)`
                        : 'rgba(86, 116, 143, 0.1)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      color: isSelected ? 'white' : accentColor,
                      fontSize: '20px',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    {emp.name?.charAt(0)?.toUpperCase() || '?'}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, color: textPrimary }}>
                      {emp.name}
                    </div>
                    <div style={{ fontSize: '12px', color: textSecondary }}>
                      {emp.cargo} • Cód: {emp.codigo}
                    </div>
                    {emp.imc > 0 && (
                      <div style={{ fontSize: '11px', color: accentColor }}>
                        IMC: {emp.imc.toFixed(1)} •{' '}
                        {getClassificacaoIMC(emp.imc)}
                      </div>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: '16px',
                      color: isSelected ? accentColor : cardBorder,
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <i
                      className={`fas ${
                        isSelected ? 'fa-chevron-right' : 'fa-chevron-right'
                      }`}
                    ></i>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
