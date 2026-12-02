// app/DashboardModule.tsx - VISUAL DA IMAGEM + FUNÇÕES ORIGINAIS
'use client';

import { useState, useEffect } from 'react';
import { localDataStore } from '../lib/localDataStore';
import LoadingIndicator from '../components/LoadingIndicator';

interface DashboardModuleProps {
  employees: any[];
  bloodPressureRecords: any[];
  styles: any;
  onNavigate?: (module: string) => void;
  userNome?: string;
}

export default function DashboardModule({
  employees,
  bloodPressureRecords,
  styles: oldStyles,
  onNavigate,
  userNome = 'Jorge Rodrigues',
}: DashboardModuleProps) {
  // ===== TODOS OS ESTADOS ORIGINAIS =====
  const [examesToxicologicos, setExamesToxicologicos] = useState<any[]>([]);
  const [imcRecords, setImcRecords] = useState<any[]>([]);
  const [allImcRecords, setAllImcRecords] = useState<any[]>([]);
  const [atestadosPendentes, setAtestadosPendentes] = useState<any[]>([]);
  const [atestadosCount, setAtestadosCount] = useState<number>(0);
  const [certificadosCount, setCertificadosCount] = useState<number>(0);
  const [vacinasCount, setVacinasCount] = useState<number>(0);
  const [preEmbarqueCount, setPreEmbarqueCount] = useState<number>(0);
  const [refeicoesCount, setRefeicoesCount] = useState<number>(0);
  const [medicamentosCount, setMedicamentosCount] = useState<number>(0);
  const [preMerCount, setPreMerCount] = useState<number>(0);
  const [frentesTrabalho, setFrentesTrabalho] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  
  const [isMobile, setIsMobile] = useState(false);

  // ===== LÓGICA DE DADOS ORIGINAL =====
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth <= 1024);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const calculateBMI = (weight: number | string, height: number | string): number => {
    const peso = typeof weight === 'string' ? parseFloat(weight) : weight;
    let altura = typeof height === 'string' ? parseFloat(height) : height;
    if (!peso || !altura || peso <= 0 || altura <= 0) return 0;
    if (isNaN(peso) || isNaN(altura)) return 0;
    if (altura > 3) altura = altura / 100;
    return Math.round((peso / (altura * altura)) * 10) / 10;
  };

  const carregarExames = async () => {
    const { data, error } = await localDataStore.from('exames_toxicologicos').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    if (data) setExamesToxicologicos(data);
  };

  const carregarImcRecords = async () => {
    let allData: any[] = [];
    let page = 0;
    let hasMore = true;
    while (hasMore) {
      const { data, error } = await localDataStore.from('imc_records').select('*').range(page * 1000, page * 1000 + 999);
      if (error) throw error;
      if (data && data.length > 0) {
        allData = [...allData, ...data];
        page++;
        hasMore = data.length === 1000;
      } else hasMore = false;
    }
    setAllImcRecords(allData);
    if (!allData.length) { setImcRecords([]); return; }
    const latest = allData.reduce((a, b) => b.ano > a.ano || (b.ano === a.ano && b.mes > a.mes) ? b : a);
    setImcRecords(allData.filter((r) => r.mes === latest.mes && r.ano === latest.ano));
  };

  const carregarContagens = async () => {
    const tabelas = ['atestados', 'certificados', 'vacinacao', 'pre_embarque', 'registros_refeicoes', 'emergency_kits', 'pre_mer_avaliacoes'];
    const setters = [setAtestadosCount, setCertificadosCount, setVacinasCount, setPreEmbarqueCount, setRefeicoesCount, setMedicamentosCount, setPreMerCount];
    await Promise.all(tabelas.map(async (t, i) => {
      if (t === 'emergency_kits') {
        let total = 0;
        let page = 0;
        while (true) {
          const { data, error } = await localDataStore.from(t).select('*').order('id').range(page * 1000, page * 1000 + 999);
          if (error) throw error;
          total += (data || []).filter((item: { archived?: boolean }) => !item.archived).length;
          if (!data || data.length < 1000) break;
          page++;
        }
        setters[i](total);
        return;
      }
      const { count } = await localDataStore.from(t).select('*', { count: 'exact', head: true });
      if (count !== null) setters[i](count);
    }));
    const { data } = await localDataStore.from('atestados').select('*').eq('status', 'pendente').order('created_at', { ascending: false }).limit(5);
    if (data) setAtestadosPendentes(data);
    const { data: frentes, error } = await localDataStore.from('frentes_servico').select('*').order('nome');
    if (error) throw error;
    setFrentesTrabalho(frentes || []);
  };

  useEffect(() => {
    let active = true;
    Promise.all([carregarExames(), carregarImcRecords(), carregarContagens()])
      .catch((error) => {
        console.error('Erro ao carregar dashboard:', error);
        if (active) {
          const reason =
            error instanceof Error
              ? error.message
              : 'Erro inesperado ao consultar o Supabase.';
          setLoadError(`${reason} Corrija a configuração e tente novamente.`);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // ===== CÁLCULOS =====
  const comIMC = imcRecords.filter((r) => r.peso > 0 && r.altura > 0);
  const n1 = comIMC.filter((r) => calculateBMI(r.peso, r.altura) < 25).length;
  const n2 = comIMC.filter((r) => { const i = calculateBMI(r.peso, r.altura); return i >= 25 && i < 30; }).length;
  const n3 = comIMC.filter((r) => { const i = calculateBMI(r.peso, r.altura); return i >= 30 && i < 35; }).length;
  const n4 = comIMC.filter((r) => calculateBMI(r.peso, r.altura) >= 35).length;

  const toxAtivos = examesToxicologicos.filter((e) => e.status === 'ativo').length;
  const toxVencidos = examesToxicologicos.filter((e) => e.status === 'vencido').length;
  const toxProx = examesToxicologicos.filter((e) => e.status === 'proximo_vencer').length;
  const toxConf = examesToxicologicos.length ? Math.round((toxAtivos / examesToxicologicos.length) * 100) : 0;

  const totalEmp = employees.length;
  const pct = (v: number) => (totalEmp ? Math.round((v / totalEmp) * 100) : 0);
  const bmiPercent = comIMC.length
    ? [
        (n1 / comIMC.length) * 100,
        (n2 / comIMC.length) * 100,
        (n3 / comIMC.length) * 100,
        (n4 / comIMC.length) * 100,
      ]
    : [0, 0, 0, 0];
  const bmiStops = bmiPercent.reduce<number[]>(
    (stops, value) => [...stops, (stops[stops.length - 1] ?? 0) + value],
    [0]
  );

  const hora = new Date().getHours();
  const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';

  // Shared pastel palette.
  const c = {
    bg: '#f1f4f7',
    card: '#fbfcfe',
    border: '#d7dfe7',

    text: '#35475b',
    textSec: '#637276',
    textMut: '#788286',

    blue: '#6c839a',
    blueBg: '#e7edf3',

    green: '#56748f',
    greenBg: '#e7edf3',
    
    orange: '#76879b',
    orangeBg: '#eaf0f5',
    
    red: '#8e7780',
    redBg: '#f0e9ed',
    
    purple: '#78879b',
    purpleBg: '#e9eff4',
    
    teal: '#56748f',
    tealBg: '#e7edf3',
    yellow: '#eaf0f5',

    shadow: 'none',
    shadowMd: 'none',
  };

  // ===== ESTILOS (APENAS DO CONTEÚDO) =====
  const s = {
    content: { padding: isMobile ? '14px 0 24px' : '14px 0 30px', display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '1180px', margin: '0 auto', width: '100%' },
    
    // Hero Section
    hero: { 
      minHeight: '132px', background: c.card, border: `1px solid ${c.border}`, padding: isMobile ? '20px' : '24px 28px', color: c.text, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px'
    },
    heroTitle: { fontSize: 'clamp(22px, 3vw, 29px)', fontWeight: 700, margin: '7px 0 4px', letterSpacing: '-0.65px', lineHeight: 1.25 },
    heroSub: { fontSize: '13px', color: c.textMut, margin: 0 },
    heroBadge: { display: 'inline-flex', alignItems: 'center', gap: '7px', color: c.textSec, marginTop: '14px', fontSize: '11px', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase' as const },
    
    // KPI Grid
    kpiGrid: { display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(5, minmax(0, 1fr))', gap: isMobile ? '10px' : '14px' },
    kpiCard: { minHeight: '104px', minWidth: 0, backgroundColor: c.card, padding: isMobile ? '13px 12px' : '16px 15px', border: `1px solid ${c.border}` },
    kpiValue: { fontSize: '24px', fontWeight: 700, color: c.textSec, lineHeight: 1.25 },
    kpiLabel: { fontSize: '11px', color: c.textSec, fontWeight: 600, marginTop: '1px' },
    kpiSub: (cl: string) => ({ fontSize: '10px', color: cl, fontWeight: 500, marginTop: '3px', display: 'flex', alignItems: 'center', gap: '4px' }),

    // Mini Stats (Contagens)
    rowMini: { display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(5, minmax(0, 1fr))', gap: isMobile ? '10px' : '14px' },
    miniCard: (_bg: string) => ({ background: c.card, padding: isMobile ? '12px' : '14px', border: `1px solid ${c.border}`, textAlign: 'left' as const, transition: 'border-color 0.15s ease' }),
    miniNum: { fontSize: '22px', fontWeight: 700, color: c.textSec },
    miniLabel: { fontSize: '11px', fontWeight: 600, color: c.textMut, marginTop: '2px' },
    miniPct: { fontSize: '10px', fontWeight: 500, color: c.textMut, marginTop: '1px' },

    // Middle Section (2 Columns)
    middleGrid: { display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(0, 1.5fr) minmax(280px, 0.85fr)', gap: '16px', alignItems: 'start' },
    leftColumn: { display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 },
    rightColumn: { display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 },
    
    // Cards Genéricos
    card: { backgroundColor: c.card, padding: isMobile ? '17px' : '20px', border: `1px solid ${c.border}` },
    cardTitle: { fontSize: '17px', fontWeight: 700, color: c.textSec, margin: '0 0 15px 0', display: 'flex', alignItems: 'center', gap: '8px', letterSpacing: '-0.25px' },
    
    // Acesso Rápido (Ações)
    quickGrid: { display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '6px' },
    quickBtn: { minHeight: '54px', display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: '12px', padding: '9px', border: '1px solid transparent', backgroundColor: 'transparent', cursor: 'pointer', transition: 'all 0.15s ease', color: c.textSec, textAlign: 'left' as const },
    quickIcon: (cl: string) => ({ width: '20px', fontSize: '15px', color: cl, textAlign: 'center' as const }),
    quickLabel: { fontSize: '12px', fontWeight: 600 },

    // Pirâmide de IMC
    pyramidRow: { display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' },
    pyramidLabel: { width: '120px', fontSize: '12px', fontWeight: 500, color: c.textSec },
    pyramidBarWrapper: { flex: 1, height: '10px', backgroundColor: c.bg, overflow: 'hidden' },
    pyramidBar: (w: number, cl: string) => ({ width: `${Math.min(w, 100)}%`, height: '100%', backgroundColor: cl, transition: 'width 0.5s ease' }),
    pyramidValue: { width: '60px', textAlign: 'right', fontSize: '11px', fontWeight: 600, color: c.textSec },

    // Exames Toxicológicos
    toxGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' },
    toxItem: (_bg: string) => ({ backgroundColor: c.card, padding: '13px', border: `1px solid ${c.border}` }),
    toxLabel: { fontSize: '11px', fontWeight: 600, color: c.textMut, marginBottom: '6px' },
    toxValue: { fontSize: '22px', fontWeight: 700, color: c.textSec },

    // Atividades Recentes (Timeline)
    tlList: { display: 'flex', flexDirection: 'column' as const, gap: '8px' },
    tlItem: { display: 'flex', alignItems: 'center', gap: '10px', padding: '11px 0', background: 'transparent', borderTop: `1px solid ${c.border}`, flexWrap: isMobile ? 'wrap' : 'nowrap' },
    tlIcon: { width: '28px', height: '28px', background: c.redBg, color: c.red, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', flexShrink: 0 },
    tlName: { fontSize: '12px', fontWeight: 600, color: c.textSec },
    tlDesc: { fontSize: '10px', color: c.textMut, marginTop: '1px' },
    tlBadge: { padding: '3px 6px', fontSize: '10px', fontWeight: 700, background: c.redBg, color: c.red, whiteSpace: 'nowrap' },

    // Frentes de Trabalho
    frontList: { display: 'flex', flexDirection: 'column', gap: '12px' },
    frontItem: { display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 0', borderTop: `1px solid ${c.border}`, fontSize: '12px', fontWeight: 500, color: c.textSec },
    
    // Banner Final
    banner: { background: c.card, border: `1px solid ${c.border}`, padding: '18px 20px', color: c.text, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' },
    bannerText: { fontSize: '15px', fontWeight: 700, margin: '0 0 4px 0' },
    bannerSub: { fontSize: '12px', color: c.textMut, margin: 0 },
    
  } as const;

  const handleAction = (mod: string) => onNavigate?.(mod);

  if (loading) {
    return <LoadingIndicator label="Carregando dados..." />;
  }

  if (loadError) {
    return (
      <div
        role="alert"
        style={{
          maxWidth: 720,
          margin: '32px auto',
          padding: 24,
          border: `1px solid ${c.red}`,
          background: c.redBg,
          color: c.text,
        }}
      >
        <h1 style={{ marginTop: 0 }}>Não foi possível carregar o início</h1>
        <p>{loadError}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            padding: '9px 14px',
            border: `1px solid ${c.red}`,
            background: c.card,
            color: c.text,
            cursor: 'pointer',
          }}
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div style={s.content}>
      
      {/* HERO SECTION */}
      <div style={s.hero}>
        <div>
          <div style={{ color: c.textMut, fontSize: '10px', fontWeight: 700, letterSpacing: '1px' }}>
            PAINEL DE SAÚDE OCUPACIONAL
          </div>
          <h1 style={s.heroTitle}>{saudacao}, {userNome}</h1>
          <p style={s.heroSub}>Painel de saúde ocupacional – Continental Saúde</p>
          <div style={s.heroBadge}>
            <i className="fas fa-circle" style={{ fontSize: '8px' }}></i>
            Sistema operacional · HSEQ Brasil
          </div>
        </div>
      </div>

      {/* KPI GRID PRINCIPAL */}
      <div style={s.kpiGrid}>
        {[
          { num: employees.length, label: 'Colaboradores cadastrados', sub: employees.length ? 'Dados cadastrados' : 'Sem registros', subCl: c.textMut },
          { num: imcRecords.length, label: 'Registros IMC', sub: imcRecords.length ? 'Dados carregados' : 'Sem registros', subCl: c.textMut },
          { num: bloodPressureRecords.length, label: 'Pressão arterial', sub: bloodPressureRecords.length ? 'Registros cadastrados' : 'Sem registros', subCl: c.textMut },
          { num: examesToxicologicos.length, label: 'Exames toxicológicos', sub: examesToxicologicos.length ? 'Registros cadastrados' : 'Sem registros', subCl: c.textMut },
          { num: `${toxConf}%`, label: 'Conformidade', sub: 'HSEQ / LGPD', subCl: c.textMut },
        ].map((kpi, idx) => (
          <div key={idx} style={s.kpiCard}>
            <div>
              <div style={s.kpiValue}>{kpi.num}</div>
              <div style={s.kpiLabel}>{kpi.label}</div>
              <div style={s.kpiSub(kpi.subCl)}>
                {kpi.sub}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* MINI STATS (CONTAGENS DO SEU CÓDIGO ORIGINAL) */}
      <div style={s.rowMini}>
        {[
          { n: employees.length, l: 'Colaboradores', bg: c.blueBg },
          { n: preMerCount, l: 'Pré-Mergulho', bg: c.purpleBg },
          { n: imcRecords.length, l: 'IMC', bg: c.greenBg },
          { n: bloodPressureRecords.length, l: 'Pressão', bg: c.redBg },
          { n: medicamentosCount, l: 'Medicamentos', bg: c.orangeBg },
          { n: preEmbarqueCount, l: 'Pré-Embarque', bg: c.tealBg },
          { n: refeicoesCount, l: 'Refeições', bg: c.orangeBg },
          { n: certificadosCount, l: 'Certificados', bg: c.blueBg },
          { n: vacinasCount, l: 'Vacinação', bg: c.greenBg },
          { n: atestadosCount, l: 'Atestados', bg: c.redBg },
        ].map((item, idx) => (
          <div key={idx} style={s.miniCard(item.bg)}>
            <div style={s.miniNum}>{item.n}</div>
            <div style={s.miniLabel}>{item.l}</div>
            <div style={s.miniPct}>{pct(item.n)}%</div>
          </div>
        ))}
      </div>

      {/* MIDDLE SECTION (Grid 2 colunas) */}
      <div style={s.middleGrid}>
        
        {/* COLUNA ESQUERDA (Principal) */}
        <div style={s.leftColumn}>
          
          {/* Ações Rápidas (Do seu código original) */}
          <div style={s.card}>
            <h3 style={s.cardTitle}>Ações Rápidas</h3>
            <div style={s.quickGrid}>
              {[
                { l: 'IMC', icon: 'fa-weight-scale', mod: 'imc', cl: c.green },
                { l: 'Pressão', icon: 'fa-heart-pulse', mod: 'pressao', cl: c.red },
                { l: 'Exames', icon: 'fa-flask', mod: 'toxicologico', cl: c.orange },
                { l: 'Certificados', icon: 'fa-certificate', mod: 'certificados', cl: c.blue },
                { l: 'Atestados', icon: 'fa-file-medical', mod: 'atestados', cl: c.red },
                { l: 'Vacinação', icon: 'fa-syringe', mod: 'vacinacao', cl: c.green },
                { l: 'Pré-Mergulho', icon: 'fa-person-swimming', mod: 'premer', cl: c.purple },
                { l: 'Colaboradores', icon: 'fa-users', mod: 'funcionarios', cl: c.blue },
              ].map((btn, idx) => (
                <div key={idx} className="dashboard-quick-link" style={s.quickBtn} onClick={() => handleAction(btn.mod)}>
                  <i className={`fas ${btn.icon}`} style={s.quickIcon(btn.cl)}></i>
                  <span style={s.quickLabel}>{btn.l}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Pirâmide de IMC */}
          <div style={s.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ ...s.cardTitle, margin: 0 }}><i className="fas fa-chart-simple" style={{ color: c.green }}></i> Pirâmide de IMC</h3>
            </div>
            <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '250px' }}>
                {[
                  { name: 'Saudável (< 25)', n: n1, color: c.green },
                  { name: 'Sobrepeso (25-29,9)', n: n2, color: c.yellow },
                  { name: 'Obesidade I (30-34,9)', n: n3, color: c.orange },
                  { name: 'Obesidade II (≥ 35)', n: n4, color: c.red },
                ].map((lvl, idx) => (
                  <div key={idx} style={s.pyramidRow}>
                    <div style={s.pyramidLabel}>{lvl.name}</div>
                    <div style={s.pyramidBarWrapper}>
                      <div style={s.pyramidBar(comIMC.length ? (lvl.n / comIMC.length) * 100 : 0, lvl.color)}></div>
                    </div>
                    <div style={s.pyramidValue}>{lvl.n} ({comIMC.length ? Math.round((lvl.n / comIMC.length) * 100) : 0}%)</div>
                  </div>
                ))}
              </div>
              {/* Donut Chart */}
              <div style={{ width: '160px', height: '160px', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ width: '100%', height: '100%', borderRadius: '50%', background: comIMC.length ? `conic-gradient(${c.green} 0% ${bmiStops[1]}%, ${c.yellow} ${bmiStops[1]}% ${bmiStops[2]}%, ${c.orange} ${bmiStops[2]}% ${bmiStops[3]}%, ${c.red} ${bmiStops[3]}% ${bmiStops[4]}%)` : c.bg }}></div>
                <div style={{ position: 'absolute', width: '110px', height: '110px', backgroundColor: c.card, borderRadius: '50%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontSize: '24px', fontWeight: 700, color: c.text }}>{comIMC.length}</span>
                  <span style={{ fontSize: '11px', color: c.textMut }}>Total</span>
                </div>
              </div>
            </div>
          </div>

          {/* Exames Toxicológicos */}
          <div style={s.card}>
            <h3 style={s.cardTitle}><i className="fas fa-flask" style={{ color: c.orange }}></i> Exames Toxicológicos</h3>
            <div style={s.toxGrid}>
              <div style={s.toxItem(c.greenBg)}>
                <div style={s.toxLabel}><i className="fas fa-check-circle" style={{ color: c.green, marginRight: '6px' }}></i>Ativos</div>
                <div style={s.toxValue}>{toxAtivos}</div>
              </div>
              <div style={s.toxItem(c.redBg)}>
                <div style={s.toxLabel}><i className="fas fa-exclamation-triangle" style={{ color: c.red, marginRight: '6px' }}></i>Vencidos</div>
                <div style={s.toxValue}>{toxVencidos}</div>
              </div>
              <div style={s.toxItem(c.blueBg)}>
                <div style={s.toxLabel}><i className="fas fa-clock" style={{ color: c.blue, marginRight: '6px' }}></i>Próx. vencer</div>
                <div style={s.toxValue}>{toxProx}</div>
              </div>
              <div style={s.toxItem(c.bg)}>
                <div style={s.toxLabel}>Total</div>
                <div style={s.toxValue}>{examesToxicologicos.length}</div>
              </div>
            </div>
            <div style={{ marginTop: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px', fontWeight: 600 }}>
                <span>Conformidade</span>
                <span style={{ color: c.green }}>{toxConf}%</span>
              </div>
              <div style={{ height: '8px', backgroundColor: c.bg, borderRadius: '4px', overflow: 'hidden' }}>
                <div style={{ width: `${toxConf}%`, height: '100%', backgroundColor: c.green, borderRadius: '4px', transition: 'width 0.5s ease' }}></div>
              </div>
            </div>
          </div>
        </div>

        {/* COLUNA DIREITA (Widgets) */}
        <div style={s.rightColumn}>
          
          {/* Atividades Recentes (Atestados Pendentes do seu código) */}
          <div style={s.card}>
            <h3 style={s.cardTitle}><i className="fas fa-list" style={{ color: c.blue }}></i> Atividades Recentes</h3>
            {atestadosPendentes.length > 0 ? (
              <div style={s.tlList}>
                {atestadosPendentes.map((item, idx) => (
                  <div key={idx} style={s.tlItem}>
                    <div style={s.tlIcon}><i className="fas fa-file-medical"></i></div>
                    <div style={{ flex: 1, minWidth: isMobile ? '80px' : 'auto' }}>
                      <div style={s.tlName}>{item.colaborador_nome}</div>
                      <div style={s.tlDesc}>Atestado pendente</div>
                    </div>
                    <div style={s.tlBadge}>Pendente</div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '20px', color: c.textMut, fontSize: '13px' }}>
                <i className="fas fa-check-circle" style={{ color: c.green, marginRight: '6px' }}></i>
                Nenhuma pendência
              </div>
            )}
          </div>

          {/* Frentes de Trabalho */}
          <div style={s.card}>
            <h3 style={s.cardTitle}><i className="fas fa-ship" style={{ color: c.blue }}></i> Frentes de trabalho</h3>
            <div style={s.frontList}>
              {frentesTrabalho.map((frente) => (
                <div key={frente.id} style={s.frontItem}>
                  <i className="fas fa-map-marker-alt" style={{ color: c.textMut, fontSize: '12px' }}></i>
                  {frente.nome}
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* BANNER FINAL */}
      <div style={s.banner}>
        <div>
          <h4 style={s.bannerText}><i className="fas fa-shield-alt" style={{ marginRight: '10px', color: c.blue }}></i> Saúde ocupacional é segurança</h4>
          <p style={s.bannerSub}>Mantenha os dados sempre atualizados e garanta a conformidade da sua equipe.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div>
            <div style={{ fontSize: '16px', fontWeight: 700 }}>Continental</div>
            <div style={{ fontSize: '12px', color: c.blue, fontWeight: 600 }}>Saúde</div>
          </div>
        </div>
      </div>

    </div>
  );
}
