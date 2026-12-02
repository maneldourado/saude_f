// app/IMC-UI.tsx
'use client';

import React, { useRef, useState, useEffect } from 'react';
import { useIMCModule, Employee, Colaborador } from './IMCModule';
import LoadingIndicator from '../components/LoadingIndicator';

const FontIcon: React.FC<{
  name: string;
  size?: number;
  color?: string;
}> = ({ name, size = 20, color = 'currentColor' }) => (
  <i
    className={`fas ${name}`}
    aria-hidden="true"
    style={{ fontSize: size, color, lineHeight: 1 }}
  />
);

const IconScale = (props: { size?: number; color?: string }) => (
  <FontIcon name="fa-weight-scale" {...props} />
);
const IconUpload = (props: { size?: number; color?: string }) => (
  <FontIcon name="fa-file-arrow-up" {...props} />
);
const IconClipboard = (props: { size?: number; color?: string }) => (
  <FontIcon name="fa-clipboard-list" {...props} />
);
const IconUsers = (props: { size?: number; color?: string }) => (
  <FontIcon name="fa-users" {...props} />
);
const IconChartBar = (props: { size?: number; color?: string }) => (
  <FontIcon name="fa-chart-column" {...props} />
);
const IconCircle = ({ size = 20, fill = 'currentColor' }) => (
  <FontIcon name="fa-circle" size={size} color={fill} />
);
const IconAlertTriangle = (props: { size?: number; color?: string }) => (
  <FontIcon name="fa-triangle-exclamation" {...props} />
);
const IconArrowDown = (props: { size?: number; color?: string }) => (
  <FontIcon name="fa-arrow-down" {...props} />
);
const IconArrowRight = (props: { size?: number; color?: string }) => (
  <FontIcon name="fa-arrow-right" {...props} />
);
const IconArrowUp = (props: { size?: number; color?: string }) => (
  <FontIcon name="fa-arrow-up" {...props} />
);
const IconCheck = (props: { size?: number; color?: string }) => (
  <FontIcon name="fa-circle-check" {...props} />
);
const IconSearch = (props: { size?: number; color?: string }) => (
  <FontIcon name="fa-magnifying-glass" {...props} />
);
const IconUser = (props: { size?: number; color?: string }) => (
  <FontIcon name="fa-user" {...props} />
);

// ─── PALETA ──────────────────────────────────────────────────────────────────
const C = {
  bg: '#f4f6f5',
  surface: '#ffffff',
  surfaceAlt: '#f1f5f3',
  border: '#dfe6e2',
  borderMid: '#d3ddd7',
  primary: '#35433e',
  secondary: '#65736d',
  muted: '#87928d',
  accent: '#7f9d8e',
  accentBg: '#eaf1ed',
  accentHov: '#6f8d7e',
  success: '#779982',
  successBg: '#edf3ee',
  warning: '#aa986c',
  warningBg: '#f5f2e9',
  danger: '#ae7e78',
  dangerBg: '#f5eeec',
  orange: '#ad8d70',
  orangeBg: '#f5f0e9',
  white: '#ffffff',
};

const statusColors: Record<string, { text: string; bg: string; dot: string }> =
  {
    'Abaixo do peso': {
      text: '#8195a5',
      bg: '#eef2f5',
      dot: '#8195a5',
    },
    'Peso normal': { text: C.success, bg: C.successBg, dot: C.success },
    Sobrepeso: { text: C.warning, bg: C.warningBg, dot: C.warning },
    'Obesidade grau I': { text: C.orange, bg: C.orangeBg, dot: C.orange },
    'Obesidade grau II': {
      text: '#aa807b',
      bg: '#f5eeec',
      dot: '#aa807b',
    },
    'Obesidade grau III': {
      text: '#967d8a',
      bg: '#f3eef1',
      dot: '#967d8a',
    },
  };

// ─── GLOBAL STYLES ───────────────────────────────────────────────────────────
const GlobalStyles = () => (
  <style>{`
    *, *::before, *::after { box-sizing: border-box; }
    .imc-root { width: 100%; max-width: 1600px; margin: 0 auto; color: ${C.primary}; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    .imc-root, .imc-root * { border-radius: 0 !important; }
    .imc-root .imc-donut-chart, .imc-root .imc-donut-hole { border-radius: 50% !important; }
    @keyframes imc-spin { to { transform: rotate(360deg); } }
    @keyframes imc-fadeUp {
      from { opacity: 0; transform: translateY(8px); }
      to   { opacity: 1; transform: translateY(0);   }
    }
    @keyframes imc-scaleIn {
      from { opacity: 0; transform: scale(0.97); }
      to   { opacity: 1; transform: scale(1);    }
    }
    @keyframes imc-slideRight {
      from { opacity: 0; transform: translateX(12px); }
      to   { opacity: 1; transform: translateX(0);    }
    }
    .imc-row-hover:hover { background: ${C.surfaceAlt}; }
    .imc-btn-ghost:hover { background: ${C.surfaceAlt}; }
    .imc-month-bar:hover .imc-bar-fill { opacity: 0.78; }
    .imc-root button, .imc-root input, .imc-root select { font: inherit; }
    .imc-root button:focus-visible, .imc-root input:focus-visible, .imc-root select:focus-visible { outline: 3px solid ${C.accent}55; outline-offset: 2px; }
    .imc-root button { border-radius: 10px !important; }
    .imc-root input, .imc-root select { border-radius: 10px !important; }
    .imc-root .imc-header { position: relative; overflow: hidden; padding: 30px 34px !important; border: 1px solid #d5e0da; background: linear-gradient(115deg, #e8f0eb 0%, #eef3ef 60%, #e8efeb 100%); box-shadow: 0 8px 22px rgba(53, 67, 62, .05); }
    .imc-root .imc-header h1 { color: ${C.primary} !important; font-size: clamp(24px, 3vw, 34px) !important; letter-spacing: -.04em; }
    .imc-root .imc-header p { color: ${C.secondary} !important; font-size: 14px !important; }
    .imc-root .imc-header > div:first-child > div:first-child > div { background: #dce8e1 !important; border: 1px solid #d1dfd7; }
    .imc-root .imc-header-actions button { min-height: 42px; padding: 10px 16px !important; font-size: 13px !important; font-weight: 700 !important; }
    .imc-root .imc-header-actions button:first-child { background: #dce9e1 !important; color: #4f7160 !important; border: 1px solid #cbd9d1 !important; box-shadow: none !important; }
    .imc-root .imc-header-actions button:first-child:hover { background: #d2e1d8 !important; }
    .imc-root .imc-header-actions .imc-btn-ghost { border-color: #cbd8d1 !important; background: #f5f8f6 !important; color: ${C.secondary} !important; }
    .imc-root .imc-header-actions .imc-btn-ghost:hover { background: #e9f0ec !important; }
    .imc-root .imc-card { border-color: ${C.border} !important; box-shadow: 0 4px 16px rgba(53, 67, 62, .035) !important; }
    .imc-root .imc-filter-card { box-shadow: 0 4px 16px rgba(53, 67, 62, .04) !important; }
    .imc-root .imc-filter-row { gap: 14px !important; }
    .imc-root .imc-stats-primary .imc-card { background: linear-gradient(135deg, #fff 0%, #f7faf8 100%); }
    .imc-root .imc-stats-primary .imc-card > div:first-child { padding: 22px 24px !important; }
    .imc-root .imc-overview-grid { display: grid; grid-template-columns: minmax(0, .95fr) minmax(0, 1.05fr); gap: 18px; align-items: stretch; margin-bottom: 20px; }
    .imc-root .imc-overview-grid > .imc-card { min-width: 0; margin-bottom: 0 !important; }
    .imc-root .imc-overview-grid.imc-overview-single > .imc-card { grid-column: 1 / -1; }
    .imc-root .imc-overview-grid .imc-card > div:first-child h3 { letter-spacing: -.02em; }
    .imc-root .imc-month-bar { border-radius: 10px; }
    .imc-root button.imc-month-bar { padding: 0; border: 0; background: transparent; color: inherit; }
    .imc-root .imc-table-wrapper { border-radius: 12px; }
    .imc-root .imc-table-wrapper table { border-collapse: separate !important; border-spacing: 0; }
    .imc-root .imc-table-wrapper th { position: sticky; top: 0; z-index: 1; background: #f0f4f1; }
    .imc-root .imc-table-wrapper td, .imc-root .imc-table-wrapper th { border-bottom-color: ${C.border} !important; }
    .imc-root .imc-table-wrapper tbody tr:last-child td { border-bottom: 0 !important; }
    .imc-root .imc-table-wrapper tbody tr:hover { background: #f5f8f6; }
    .imc-root .imc-modal-content { border-radius: 20px !important; }
    .imc-root .imc-toast { max-width: min(420px, calc(100vw - 32px)); }
    @media (max-width: 960px) {
      .imc-root .imc-overview-grid { grid-template-columns: 1fr; }
      .imc-root .imc-overview-grid.imc-overview-single > .imc-card { grid-column: auto; }
    }
    @media (max-width: 768px) {
      .imc-root { padding: 14px !important; }
      .imc-root .imc-header { padding: 22px !important; }
      .imc-root .imc-header-actions { gap: 8px !important; }
      .imc-root .imc-filter-row { align-items: stretch !important; gap: 10px !important; }
      .imc-root .imc-filter-row > div { flex-wrap: wrap; }
      .imc-root .imc-stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
      .imc-root .imc-stats-primary { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
      .imc-root .imc-donut-grid { grid-template-columns: 1fr !important; gap: 16px !important; }
      .imc-root .imc-month-chart { height: 120px !important; gap: 4px !important; }
      .imc-root .imc-line-chart { height: auto !important; }
      .imc-root .imc-line-chart svg { width: 100% !important; height: auto !important; }
      .imc-root .imc-table-wrapper { overflow-x: auto !important; }
      .imc-root .imc-table-wrapper table { min-width: 600px !important; }
      .imc-root .imc-table-wrapper th, .imc-root .imc-table-wrapper td { padding: 8px !important; }
      .imc-root .imc-modal-content { padding: 18px !important; }
      .imc-root .imc-modal-content .imc-form-grid { grid-template-columns: 1fr !important; }
    }
    @media (max-width: 520px) {
      .imc-root { padding: 10px !important; }
      .imc-root .imc-header { padding: 18px !important; }
      .imc-root .imc-header-actions { display: grid !important; grid-template-columns: 1fr 1fr; }
      .imc-root .imc-header-actions button { justify-content: center; padding: 9px 10px !important; font-size: 12px !important; }
      .imc-root .imc-stats-grid, .imc-root .imc-stats-primary { grid-template-columns: 1fr !important; }
      .imc-root .imc-table-wrapper table { min-width: 640px !important; }
    }
  `}</style>
);

// ─── HELPERS ─────────────────────────────────────────────────────────────────
const Badge: React.FC<{ label: string; color: string; bg: string }> = ({
  label,
  color,
  bg,
}) => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 5,
      padding: '3px 10px',
      borderRadius: 20,
      fontSize: 12,
      fontWeight: 600,
      lineHeight: 1,
      color,
      background: bg,
    }}
  >
    <span
      style={{
        width: 6,
        height: 6,
        borderRadius: '50%',
        background: color,
        flexShrink: 0,
      }}
    />
    {label}
  </span>
);

const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = (
  props
) => (
  <input
    {...props}
    style={{
      width: '100%',
      padding: '8px 12px',
      borderRadius: 8,
      border: `1px solid ${C.border}`,
      fontSize: 14,
      color: C.primary,
      background: C.white,
      outline: 'none',
      transition: 'border-color .15s',
      ...props.style,
    }}
    onFocus={(e) => {
      e.currentTarget.style.borderColor = C.accent;
    }}
    onBlur={(e) => {
      e.currentTarget.style.borderColor = C.border;
    }}
  />
);

const FieldLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <label
    style={{
      display: 'block',
      marginBottom: 5,
      fontSize: 12,
      fontWeight: 600,
      color: C.secondary,
      textTransform: 'uppercase',
      letterSpacing: '0.04em',
    }}
  >
    {children}
  </label>
);

// ─── LOADING ─────────────────────────────────────────────────────────────────
const LoadingScreen: React.FC = () => (
  <LoadingIndicator label="Preparando visualização..." />
);

// ─── TOAST ───────────────────────────────────────────────────────────────────
const Toast: React.FC<{ type: 'error' | 'success'; message: string }> = ({
  type,
  message,
}) => {
  const isErr = type === 'error';
  return (
    <div
      className="imc-toast"
      style={{
        position: 'fixed',
        top: 20,
        right: 20,
        zIndex: 2000,
        padding: '12px 18px',
        borderRadius: 10,
        background: isErr ? C.dangerBg : C.successBg,
        color: isErr ? C.danger : C.success,
        fontSize: 14,
        fontWeight: 500,
        boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
        border: `1px solid ${isErr ? '#f0e9ed' : '#e5edf4'}`,
        animation: 'imc-slideRight .25s ease',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <span style={{ fontSize: 16, display: 'flex' }}>
        {isErr ? (
          <IconAlertTriangle size={18} color={C.danger} />
        ) : (
          <IconCheck size={18} color={C.success} />
        )}
      </span>
      {message}
    </div>
  );
};

// ─── MODAL BASE ──────────────────────────────────────────────────────────────
const ModalShell: React.FC<{
  title: string;
  subtitle: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: number;
}> = ({ title, subtitle, onClose, children, maxWidth = 480 }) => (
  <div
    className="imc-donut-chart"
    style={{
      position: 'fixed',
      inset: 0,
      zIndex: 1000,
      background: 'rgba(15,20,30,0.45)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 16,
      backdropFilter: 'blur(2px)',
    }}
    onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      className="imc-modal-content"
      style={{
        background: C.white,
        borderRadius: 14,
        padding: '28px 28px 24px',
        maxWidth,
        width: '100%',
        maxHeight: '90vh',
        overflowY: 'auto',
        boxShadow: '0 20px 60px rgba(0,0,0,0.18)',
        animation: 'imc-scaleIn .2s ease',
      }}
    >
      <div style={{ marginBottom: 22 }}>
        <h2
          style={{ margin: 0, fontSize: 17, fontWeight: 700, color: C.primary }}
        >
          {title}
        </h2>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: C.muted }}>
          {subtitle}
        </p>
      </div>
      {children}
    </div>
  </div>
);

const ModalActions: React.FC<{
  onConfirm: () => void;
  onCancel: () => void;
  saving: boolean;
  confirmLabel?: string;
}> = ({ onConfirm, onCancel, saving, confirmLabel = 'Confirmar' }) => (
  <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
    <button
      onClick={onConfirm}
      disabled={saving}
      style={{
        flex: 1,
        padding: '10px 0',
        borderRadius: 8,
        border: 'none',
        background: saving ? C.muted : C.accent,
        color: C.white,
        fontSize: 14,
        fontWeight: 600,
        cursor: saving ? 'default' : 'pointer',
        transition: 'background .15s',
      }}
      onMouseEnter={(e) => {
        if (!saving) e.currentTarget.style.background = C.accentHov;
      }}
      onMouseLeave={(e) => {
        if (!saving) e.currentTarget.style.background = C.accent;
      }}
    >
      {saving ? 'Salvando...' : confirmLabel}
    </button>
    <button
      onClick={onCancel}
      style={{
        flex: 1,
        padding: '10px 0',
        borderRadius: 8,
        border: `1px solid ${C.border}`,
        background: 'transparent',
        color: C.secondary,
        fontSize: 14,
        fontWeight: 500,
        cursor: 'pointer',
      }}
      className="imc-btn-ghost"
    >
      Cancelar
    </button>
  </div>
);

// ─── MAPPING MODAL ───────────────────────────────────────────────────────────
const MappingModal: React.FC<{
  show: boolean;
  fileData: any;
  columnMapping: any;
  saving: boolean;
  onMappingChange: (m: any) => void;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  show,
  fileData,
  columnMapping,
  saving,
  onMappingChange,
  onConfirm,
  onCancel,
}) => {
  if (!show || !fileData) return null;
  const fields = [
    { key: 'codigo', label: 'Código' },
    { key: 'data', label: 'Data' },
    { key: 'peso', label: 'Peso (kg)' },
    { key: 'altura', label: 'Altura (cm)' },
    { key: 'circunferencia', label: 'Circunferência (cm)' },
    { key: 'empresa', label: 'Empresa' },
  ];
  return (
    <ModalShell
      title="Mapear Colunas"
      subtitle="Associe cada campo à coluna da planilha"
      onClose={onCancel}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {fields.map(({ key, label }) => (
          <div key={key}>
            <FieldLabel>{label}</FieldLabel>
            <select
              value={columnMapping[key]}
              onChange={(e) =>
                onMappingChange({
                  ...columnMapping,
                  [key]: parseInt(e.target.value),
                })
              }
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 8,
                border: `1px solid ${C.border}`,
                fontSize: 14,
                color: C.primary,
                background: C.white,
                cursor: 'pointer',
              }}
            >
              {fileData.headers.map((h: any, i: number) => (
                <option key={i} value={i}>
                  Col. {String.fromCharCode(65 + i)}: {String(h || '')}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      <ModalActions
        onConfirm={onConfirm}
        onCancel={onCancel}
        saving={saving}
        confirmLabel="Confirmar Importação"
      />
    </ModalShell>
  );
};

// ─── MANUAL MODAL ────────────────────────────────────────────────────────────
const ManualModal: React.FC<{
  show: boolean;
  manualRecord: any;
  saving: boolean;
  searchColaborador: string;
  colaboradoresFiltrados: any[];
  onSearchChange: (v: string) => void;
  onColaboradorSelect: (id: string) => void;
  onRecordChange: (r: any) => void;
  onSave: () => void;
  onCancel: () => void;
}> = ({
  show,
  manualRecord,
  saving,
  searchColaborador,
  colaboradoresFiltrados,
  onSearchChange,
  onColaboradorSelect,
  onRecordChange,
  onSave,
  onCancel,
}) => {
  if (!show) return null;
  return (
    <ModalShell
      title="Lançar IMC Manual"
      subtitle="Selecione um colaborador e preencha os dados"
      onClose={onCancel}
      maxWidth={540}
    >
      {/* Busca */}
      <div style={{ marginBottom: 20 }}>
        <FieldLabel>Buscar Colaborador</FieldLabel>
        <Input
          type="text"
          placeholder="Nome ou código..."
          value={searchColaborador}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        {colaboradoresFiltrados.length > 0 && (
          <div
            className="imc-donut-hole"
            style={{
              maxHeight: 160,
              overflowY: 'auto',
              marginTop: 4,
              border: `1px solid ${C.border}`,
              borderRadius: 8,
              boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
            }}
          >
            {colaboradoresFiltrados.map((col: any) => (
              <button
                type="button"
                key={col.id}
                onClick={() => onColaboradorSelect(col.id)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  border: 0,
                  cursor: 'pointer',
                  borderBottom: `1px solid ${C.border}`,
                  background:
                    manualRecord.colaboradorId === col.id
                      ? C.accentBg
                      : 'transparent',
                  transition: 'background .1s',
                }}
                className="imc-row-hover"
              >
                <div
                  style={{ fontSize: 14, fontWeight: 500, color: C.primary }}
                >
                  {col.nome}
                </div>
                <div style={{ fontSize: 12, color: C.muted }}>
                  Cód: {col.codigo}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Selecionado */}
      {manualRecord.colaboradorNome && (
        <div
          style={{
            marginBottom: 20,
            padding: '10px 14px',
            background: C.accentBg,
            borderRadius: 8,
            border: `1px solid #d6dfe8`,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span style={{ display: 'flex' }}>
            <IconUser size={20} color={C.accent} />
          </span>
          <div>
            <div
              style={{
                fontSize: 12,
                color: C.accent,
                fontWeight: 600,
                marginBottom: 1,
              }}
            >
              COLABORADOR SELECIONADO
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, color: C.primary }}>
              {manualRecord.colaboradorNome}
            </div>
          </div>
        </div>
      )}

      {/* Data / Frente */}
      <div
        className="imc-form-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 14,
          marginBottom: 14,
        }}
      >
        <div>
          <FieldLabel>Data</FieldLabel>
          <Input
            type="date"
            value={manualRecord.data}
            onChange={(e) =>
              onRecordChange({ ...manualRecord, data: e.target.value })
            }
          />
        </div>
        <div>
          <FieldLabel>Frente de Serviço</FieldLabel>
          <Input
            type="text"
            placeholder="Ex: SM Continental"
            value={manualRecord.frenteServico}
            onChange={(e) =>
              onRecordChange({ ...manualRecord, frenteServico: e.target.value })
            }
          />
        </div>
      </div>

      {/* Métricas */}
      <div
        className="imc-form-grid"
        style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}
      >
        {(['peso', 'altura', 'circunferencia'] as const).map((key) => (
          <div key={key}>
            <FieldLabel>
              {key === 'peso'
                ? 'Peso (kg)'
                : key === 'altura'
                ? 'Altura (cm)'
                : 'Circ. (cm)'}
            </FieldLabel>
            <Input
              type="number"
              step="0.1"
              placeholder={
                key === 'peso' ? '75.5' : key === 'altura' ? '175' : '95.5'
              }
              value={manualRecord[key] || ''}
              onChange={(e) =>
                onRecordChange({ ...manualRecord, [key]: e.target.value })
              }
            />
          </div>
        ))}
      </div>

      <ModalActions
        onConfirm={onSave}
        onCancel={onCancel}
        saving={saving}
        confirmLabel="Salvar Registro"
      />
    </ModalShell>
  );
};

// ─── SECTION CARD ─────────────────────────────────────────────────────────────
const Card: React.FC<{
  children: React.ReactNode;
  style?: React.CSSProperties;
  className?: string;
}> = ({ children, style, className = '' }) => (
  <div
    className={`imc-card ${className}`.trim()}
    style={{
      background: C.surface,
      borderRadius: 12,
      border: `1px solid ${C.border}`,
      boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
      ...style,
    }}
  >
    {children}
  </div>
);

const CardHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}> = ({ title, subtitle, action }) => (
  <div
    style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: action ? 'center' : 'flex-start',
      padding: '20px 22px 0',
      marginBottom: subtitle ? 4 : 16,
    }}
  >
    <div>
      <h3
        style={{ margin: 0, fontSize: 15, fontWeight: 700, color: C.primary }}
      >
        {title}
      </h3>
      {subtitle && (
        <p style={{ margin: '3px 0 0', fontSize: 12, color: C.muted }}>
          {subtitle}
        </p>
      )}
    </div>
    {action}
  </div>
);

// ─── STAT CARD (agora com icon como ReactNode) ─────────────────────────────
const StatCard: React.FC<{
  label: string;
  value: React.ReactNode;
  sub?: string;
  accentColor?: string;
  icon?: React.ReactNode;
}> = ({ label, value, sub, accentColor = C.accent, icon }) => (
  <Card>
    <div style={{ padding: '18px 20px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 10,
        }}
      >
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: C.muted,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
          }}
        >
          {label}
        </span>
        {icon && (
          <span
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              background: `${accentColor}18`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {icon}
          </span>
        )}
      </div>
      <div
        style={{
          fontSize: 32,
          fontWeight: 700,
          color: accentColor,
          lineHeight: 1,
        }}
      >
        {value}
      </div>
      {sub && (
        <div style={{ marginTop: 6, fontSize: 12, color: C.muted }}>{sub}</div>
      )}
    </div>
  </Card>
);

// ─── MAIN COMPONENT ──────────────────────────────────────────────────────────
interface IMCUIProps {
  calculateBMI: (weight: number, height: number) => number;
  getBMIClassification: (bmi: number) => string;
  styles?: any;
}

export default function IMCUI({
  calculateBMI,
  getBMIClassification,
  styles,
}: IMCUIProps = {} as any) {
  const imc = useIMCModule(calculateBMI, getBMIClassification);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  if (imc.loading) return <LoadingScreen />;

  const totalReg = imc.filteredData?.length || 0;
  const totalColab = imc.uniqueByCollaborator?.length || 0;

  // Donut chart
  const statusList = Object.entries(imc.statusCounts);
  let angle = 0;
  const segments = statusList.map(([status, count]) => {
    const pct = totalColab > 0 ? (count as number) / totalColab : 0;
    const deg = pct * 360;
    const seg = { status, count: count as number, pct, startAngle: angle, deg };
    angle += deg;
    return seg;
  });
  const gradParts: string[] = [];
  let cur = 0;
  segments.forEach((s) => {
    const color = statusColors[s.status]?.dot || '#728296';
    const end = cur + s.pct * 100;
    if (s.pct > 0)
      gradParts.push(`${color} ${cur.toFixed(1)}% ${end.toFixed(1)}%`);
    cur = end;
  });
  if (cur < 100) gradParts.push(`${C.border} ${cur.toFixed(1)}% 100%`);
  const donutGrad = gradParts.length
    ? `conic-gradient(${gradParts.join(', ')})`
    : C.border;

  const filterBtnStyle = (active: boolean): React.CSSProperties => ({
    padding: isMobile ? '4px 10px' : '6px 14px',
    borderRadius: 8,
    fontSize: isMobile ? 11 : 13,
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'all .15s',
    border: active ? `1px solid ${C.accent}` : `1px solid ${C.border}`,
    background: active ? C.accent : 'transparent',
    color: active ? C.white : C.secondary,
  });

  return (
    <div
      className="imc-root"
      style={{
        background: C.bg,
        minHeight: '100vh',
        padding: isMobile ? '12px' : '28px 24px',
        animation: 'imc-fadeUp .3s ease',
        ...styles?.imcContainer,
      }}
    >
      <GlobalStyles />

      <MappingModal
        show={imc.showMapping}
        fileData={imc.fileData}
        columnMapping={imc.columnMapping}
        saving={imc.saving}
        onMappingChange={imc.setColumnMapping}
        onConfirm={imc.processImport}
        onCancel={() => imc.setShowMapping(false)}
      />
      <ManualModal
        show={imc.showManualModal}
        manualRecord={imc.manualRecord}
        saving={imc.saving}
        searchColaborador={imc.searchColaborador}
        colaboradoresFiltrados={imc.colaboradoresFiltrados}
        onSearchChange={imc.setSearchColaborador}
        onColaboradorSelect={imc.handleColaboradorSelect}
        onRecordChange={imc.setManualRecord}
        onSave={imc.saveManualRecord}
        onCancel={() => {
          imc.setShowManualModal(false);
          imc.setSearchColaborador('');
        }}
      />

      {imc.error && <Toast type="error" message={imc.error} />}
      {imc.successMessage && (
        <Toast type="success" message={imc.successMessage} />
      )}

      {/* ── HEADER ── */}
      <div
        className="imc-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: isMobile ? 'stretch' : 'flex-start',
          flexDirection: isMobile ? 'column' : 'row',
          gap: isMobile ? 12 : 16,
          marginBottom: isMobile ? 16 : 28,
        }}
      >
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              marginBottom: 4,
            }}
          >
            <div
              style={{
                width: isMobile ? 32 : 36,
                height: isMobile ? 32 : 36,
                borderRadius: 10,
                background: C.accent,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <IconScale size={isMobile ? 18 : 22} color={C.white} />
            </div>
            <h1
              style={{
                margin: 0,
                fontSize: isMobile ? 18 : 22,
                fontWeight: 800,
                color: C.primary,
              }}
            >
              Controle de IMC
            </h1>
          </div>
          <p style={{ margin: 0, fontSize: isMobile ? 11 : 13, color: C.muted }}>
            Gestão de avaliações e indicadores de saúde corporativa
          </p>
        </div>
        <div
          className="imc-header-actions"
          style={{
            display: 'flex',
            gap: isMobile ? 6 : 10,
            flexWrap: 'wrap',
          }}
        >
          <button
            onClick={() => imc.setShowManualModal(true)}
            style={{
              padding: isMobile ? '6px 14px' : '9px 20px',
              borderRadius: 8,
              border: 'none',
              background: C.accent,
              color: C.white,
              fontSize: isMobile ? 12 : 14,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              boxShadow: `0 2px 8px ${C.accent}40`,
              transition: 'all .15s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = C.accentHov;
              e.currentTarget.style.transform = 'translateY(-1px)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = C.accent;
              e.currentTarget.style.transform = 'translateY(0)';
            }}
          >
            <i className="fas fa-plus" aria-hidden="true" />
            Lançar avaliação
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            style={{
              padding: isMobile ? '6px 14px' : '9px 20px',
              borderRadius: 8,
              border: `1px solid ${C.borderMid}`,
              background: C.white,
              color: C.secondary,
              fontSize: isMobile ? 12 : 14,
              fontWeight: 500,
              cursor: 'pointer',
              transition: 'all .15s',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
            className="imc-btn-ghost"
          >
            {imc.importing ? (
              'Importando...'
            ) : (
              <>
                <IconUpload size={isMobile ? 14 : 16} color={C.secondary} />
                Importar Planilha
              </>
            )}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={imc.handleFileUpload}
            style={{ display: 'none' }}
            disabled={imc.importing}
          />
        </div>
      </div>

      {/* ── FILTROS ── */}
      <Card
        className="imc-filter-card"
        style={{ marginBottom: isMobile ? 16 : 24, padding: isMobile ? '10px 14px' : '14px 18px' }}
      >
        <div
          className="imc-filter-row"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: isMobile ? 6 : 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 4 : 8 }}>
            <span
              style={{
                fontSize: isMobile ? 10 : 12,
                fontWeight: 600,
                color: C.muted,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              Ano
            </span>
            <select
              value={imc.selectedYear}
              onChange={(e) => {
                imc.setSelectedYear(parseInt(e.target.value));
                imc.setSelectedMonth(null);
              }}
              style={{
                padding: isMobile ? '4px 20px 4px 8px' : '6px 28px 6px 12px',
                borderRadius: 8,
                border: `1px solid ${C.border}`,
                fontSize: isMobile ? 11 : 13,
                color: C.primary,
                background: C.white,
                cursor: 'pointer',
              }}
            >
              {Array.from(
                new Set(
                  imc.employees
                    .filter((e: any) => e.ano > 0)
                    .map((e: any) => e.ano)
                )
              )
                .sort((a: any, b: any) => b - a)
                .map((ano: any) => (
                  <option key={ano} value={ano}>
                    {ano}
                  </option>
                ))}
            </select>
          </div>

          <div style={{ width: 1, height: isMobile ? 16 : 24, background: C.border }} />

          <div className="imc-filter-group" style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 4 : 8, flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: isMobile ? 10 : 12,
                fontWeight: 600,
                color: C.muted,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              Período
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 2 : 6 }}>
              <span style={{ fontSize: isMobile ? 10 : 12, color: C.muted }}>De</span>
              <input
                type="date"
                value={imc.dataInicio}
                onChange={(e) => imc.setDataInicio(e.target.value)}
                style={{
                  padding: isMobile ? '4px 6px' : '6px 10px',
                  borderRadius: 8,
                  border: `1px solid ${C.border}`,
                  fontSize: isMobile ? 11 : 13,
                  maxWidth: isMobile ? '110px' : 'auto',
                }}
              />
              <span style={{ fontSize: isMobile ? 10 : 12, color: C.muted }}>Até</span>
              <input
                type="date"
                value={imc.dataFim}
                onChange={(e) => imc.setDataFim(e.target.value)}
                style={{
                  padding: isMobile ? '4px 6px' : '6px 10px',
                  borderRadius: 8,
                  border: `1px solid ${C.border}`,
                  fontSize: isMobile ? 11 : 13,
                  maxWidth: isMobile ? '110px' : 'auto',
                }}
              />
            </div>
            <button
              onClick={() =>
                imc.setPeriodoAtivo(
                  imc.periodoAtivo === 'todos' ? 'personalizado' : 'todos'
                )
              }
              style={{
                padding: isMobile ? '4px 10px' : '6px 14px',
                borderRadius: 8,
                fontSize: isMobile ? 10 : 13,
                fontWeight: 500,
                cursor: 'pointer',
                border: `1px solid ${
                  imc.periodoAtivo === 'personalizado' ? C.accent : C.border
                }`,
                background:
                  imc.periodoAtivo === 'personalizado'
                    ? C.accentBg
                    : 'transparent',
                color:
                  imc.periodoAtivo === 'personalizado' ? C.accent : C.secondary,
                transition: 'all .15s',
              }}
            >
              {imc.periodoAtivo === 'todos' ? 'Aplicar' : 'Limpar'}
            </button>
          </div>

          <span style={{ marginLeft: 'auto', fontSize: isMobile ? 10 : 12, color: C.muted }}>
            <strong style={{ color: C.primary }}>{imc.employees.length}</strong>{' '}
            registros totais
          </span>
        </div>
      </Card>

      {/* ── CARDS PRINCIPAIS ── */}
      <div
        className="imc-stats-grid imc-stats-primary"
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)',
          gap: isMobile ? 10 : 16,
          marginBottom: isMobile ? 10 : 16,
        }}
      >
        <StatCard
          label="Total de Registros"
          value={totalReg}
          sub="Múltiplas medições"
          accentColor={C.accent}
          icon={<IconClipboard size={isMobile ? 14 : 16} color={C.accent} />}
        />
        <StatCard
          label="Colaboradores Únicos"
          value={totalColab}
          sub="Avaliados no período"
          accentColor="#78879b"
          icon={<IconUsers size={isMobile ? 14 : 16} color="#78879b" />}
        />
      </div>

      {/* ── MÉTRICAS INAPTOS ── */}
      <div
        className="imc-stats-grid imc-stats-risk"
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)',
          gap: isMobile ? 8 : 14,
          marginBottom: isMobile ? 10 : 16,
        }}
      >
        {[
          {
            label: 'Total Avaliados',
            value: imc.inaptosData.totalAvaliados,
            color: C.secondary,
            icon: <IconChartBar size={isMobile ? 14 : 16} color={C.secondary} />,
          },
          {
            label: 'IMC ≥ 35 + Circ ≥ 102',
            value: imc.inaptosData.totalInaptosIMC35_Circ,
            color: C.danger,
            icon: <IconCircle size={isMobile ? 14 : 16} fill={C.danger} />,
          },
          {
            label: 'Circ. ≥ 102 cm',
            value: imc.inaptosData.totalInaptosCirc,
            color: C.warning,
            icon: <IconCircle size={isMobile ? 14 : 16} fill={C.warning} />,
          },
          {
            label: 'Total Inaptos',
            value: imc.inaptosData.todosInaptos.length,
            color: C.orange,
            icon: <IconAlertTriangle size={isMobile ? 14 : 16} color={C.orange} />,
          },
        ].map((item, i) => (
          <StatCard
            key={i}
            label={item.label}
            value={item.value}
            accentColor={item.color}
            icon={item.icon}
          />
        ))}
      </div>

      {/* ── MÉDIAS ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)',
          gap: isMobile ? 8 : 14,
          marginBottom: isMobile ? 16 : 24,
        }}
      >
        {[
          {
            label: 'IMC Médio',
            value: imc.mediaPeriodo
              ? imc.mediaPeriodo.mediaImc.toFixed(2)
              : '—',
          },
          {
            label: 'Período',
            value: imc.mediaPeriodo
              ? `${imc.mediaPeriodo.periodoInicio} → ${imc.mediaPeriodo.periodoFim}`
              : '—',
          },
          {
            label: 'Status Predominante',
            value: imc.mediaPeriodo ? imc.mediaPeriodo.statusMaisFreq : '—',
          },
          {
            label: 'Circ. Média',
            value: imc.mediaPeriodo
              ? `${imc.mediaPeriodo.mediaCirc.toFixed(1)} cm`
              : '—',
          },
        ].map((item, i) => (
          <Card key={i}>
            <div style={{ padding: isMobile ? '12px 14px' : '16px 18px' }}>
              <div
                style={{
                  fontSize: isMobile ? 10 : 11,
                  fontWeight: 700,
                  color: C.muted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  marginBottom: isMobile ? 4 : 8,
                }}
              >
                {item.label}
              </div>
              <div style={{ fontSize: isMobile ? 14 : 18, fontWeight: 700, color: C.primary }}>
                {item.value}
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* ── VARIAÇÃO DE PESO ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr 1fr 1fr' : 'repeat(3, 1fr)',
          gap: isMobile ? 8 : 14,
          marginBottom: isMobile ? 16 : 24,
        }}
      >
        {[
          {
            label: 'Diminuiu',
            value: imc.variacaoPeso.diminuiu,
            color: C.success,
            bg: C.successBg,
            icon: <IconArrowDown size={isMobile ? 18 : 24} color={C.success} />,
          },
          {
            label: 'Manteve',
            value: imc.variacaoPeso.manteve,
            color: C.warning,
            bg: C.warningBg,
            icon: <IconArrowRight size={isMobile ? 18 : 24} color={C.warning} />,
          },
          {
            label: 'Aumentou',
            value: imc.variacaoPeso.aumentou,
            color: C.danger,
            bg: C.dangerBg,
            icon: <IconArrowUp size={isMobile ? 18 : 24} color={C.danger} />,
          },
        ].map((item, i) => (
          <Card key={i}>
            <div style={{ padding: isMobile ? '14px 12px' : '18px 20px', textAlign: 'center' }}>
              <div
                style={{
                  width: isMobile ? 36 : 44,
                  height: isMobile ? 36 : 44,
                  borderRadius: '50%',
                  margin: '0 auto 8px',
                  background: item.bg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: item.color,
                }}
              >
                {item.icon}
              </div>
              <div style={{ fontSize: isMobile ? 22 : 28, fontWeight: 800, color: item.color }}>
                {item.value}
              </div>
              <div
                style={{
                  fontSize: isMobile ? 10 : 12,
                  color: C.muted,
                  marginTop: 2,
                  fontWeight: 500,
                }}
              >
                Variação de Peso
              </div>
              <div style={{ fontSize: isMobile ? 12 : 14, fontWeight: 600, color: C.secondary }}>
                {item.label}
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* ── DONUT + LEGENDA ── */}
      <div
        className={`imc-overview-grid ${
          statusList.length === 0 ? 'imc-overview-single' : ''
        }`}
      >
      {statusList.length > 0 && (
        <Card style={{ marginBottom: isMobile ? 16 : 24 }}>
          <CardHeader
            title="Distribuição por Status de IMC"
            subtitle={`Baseado em ${totalColab} colaboradores únicos`}
          />
          <div
            className="imc-donut-grid"
            style={{
              padding: isMobile ? '0 16px 16px' : '0 22px 22px',
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
              gap: isMobile ? 16 : 32,
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <div
                style={{
                  width: isMobile ? 140 : 190,
                  height: isMobile ? 140 : 190,
                  borderRadius: '50%',
                  background: donutGrad,
                  position: 'relative',
                  boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: isMobile ? 80 : 108,
                    height: isMobile ? 80 : 108,
                    borderRadius: '50%',
                    background: C.white,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 0 0 1px rgba(0,0,0,0.04)',
                  }}
                >
                  <div
                    style={{
                      fontSize: isMobile ? 20 : 26,
                      fontWeight: 800,
                      color: C.primary,
                      lineHeight: 1,
                    }}
                  >
                    {totalColab}
                  </div>
                  <div
                    style={{
                      fontSize: isMobile ? 8 : 10,
                      color: C.muted,
                      fontWeight: 600,
                      letterSpacing: '0.05em',
                      marginTop: 2,
                    }}
                  >
                    TOTAL
                  </div>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? 6 : 10 }}>
              {segments.map(({ status, count, pct }) => {
                const sc = statusColors[status] || {
                  text: C.muted,
                  bg: C.surfaceAlt,
                  dot: C.muted,
                };
                const pctInt = Math.round(pct * 100);
                return (
                  <div
                    key={status}
                    style={{
                      padding: isMobile ? '8px 12px' : '10px 14px',
                      borderRadius: 10,
                      background: C.surfaceAlt,
                      border: `1px solid ${C.border}`,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: isMobile ? 6 : 10,
                        marginBottom: isMobile ? 4 : 6,
                      }}
                    >
                      <div
                        style={{
                          width: isMobile ? 8 : 10,
                          height: isMobile ? 8 : 10,
                          borderRadius: 3,
                          background: sc.dot,
                          flexShrink: 0,
                        }}
                      />
                      <span
                        style={{
                          flex: 1,
                          fontSize: isMobile ? 11 : 13,
                          color: C.secondary,
                          fontWeight: 500,
                        }}
                      >
                        {status}
                      </span>
                      <span
                        style={{
                          fontSize: isMobile ? 13 : 15,
                          fontWeight: 700,
                          color: C.primary,
                        }}
                      >
                        {count}
                      </span>
                      <span
                        style={{
                          fontSize: isMobile ? 10 : 12,
                          fontWeight: 600,
                          color: sc.text,
                        }}
                      >
                        {pctInt}%
                      </span>
                    </div>
                    <div
                      style={{
                        height: isMobile ? 3 : 4,
                        background: `${sc.dot}20`,
                        borderRadius: 4,
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${pctInt}%`,
                          background: sc.dot,
                          borderRadius: 4,
                          transition: 'width .6s ease',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      )}

      {/* ── GRÁFICO DE BARRAS MENSAL ── */}
      <Card style={{ marginBottom: isMobile ? 16 : 24 }}>
        <CardHeader
          title={`Registros por Mês — ${imc.selectedYear}`}
          subtitle="Clique em um mês para filtrar"
        />
        <div style={{ padding: isMobile ? '4px 12px 12px' : '8px 22px 20px' }}>
          <div
            className="imc-month-chart"
            style={{
              display: 'flex',
              justifyContent: 'space-around',
              alignItems: 'flex-end',
              height: isMobile ? 100 : 160,
              gap: isMobile ? 2 : 6,
            }}
          >
            {imc.meses.map((mes: string, i: number) => {
              const valor = imc.totalPorMes[i];
              const barH =
                valor > 0 ? Math.max(isMobile ? 6 : 8, (valor / imc.maxTotal) * (isMobile ? 80 : 120)) : isMobile ? 4 : 6;
              const isSelected = imc.selectedMonth === i;
              const hasData = valor > 0;
              return (
                <button
                  type="button"
                  key={i}
                  className="imc-month-bar"
                  onClick={() => imc.handleMonthClick(i)}
                  aria-pressed={isSelected}
                  title={`${mes}: ${valor} registros${isSelected ? ', filtro ativo' : ''}`}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    flex: 1,
                    cursor: 'pointer',
                    transition: 'transform .15s',
                    transform: isSelected ? 'scale(1.06)' : 'scale(1)',
                    border: 0,
                    padding: 0,
                    background: 'transparent',
                  }}
                >
                  <div
                    style={{
                      fontSize: isMobile ? 9 : 11,
                      fontWeight: 700,
                      color: isSelected
                        ? C.accent
                        : hasData
                        ? C.secondary
                        : C.muted,
                      marginBottom: isMobile ? 2 : 4,
                      minHeight: isMobile ? 12 : 16,
                    }}
                  >
                    {hasData ? valor : ''}
                  </div>
                  <div
                    style={{
                      width: '100%',
                      height: isMobile ? 80 : 120,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'flex-end',
                    }}
                  >
                    <div
                      className="imc-bar-fill"
                      style={{
                        height: `${barH}px`,
                        background: isSelected
                          ? C.accent
                          : hasData
                          ? `${C.accent}55`
                          : C.border,
                        borderRadius: isMobile ? '3px 3px 2px 2px' : '5px 5px 3px 3px',
                        transition: 'height .4s ease, background .2s',
                        boxShadow: isSelected
                          ? `0 -2px 8px ${C.accent}40`
                          : 'none',
                      }}
                    />
                  </div>
                  <div
                    style={{
                      marginTop: isMobile ? 4 : 6,
                      fontSize: isMobile ? 8 : 10,
                      fontWeight: isSelected ? 700 : 400,
                      color: isSelected ? C.accent : C.muted,
                    }}
                  >
                    {mes}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </Card>
      </div>

      {/* ── GRÁFICO DE LINHAS ── */}
      <Card style={{ marginBottom: isMobile ? 16 : 24 }}>
        <CardHeader title="Evolução Anual por Status de IMC" />
        <div style={{ padding: isMobile ? '0 12px 12px' : '0 22px 16px' }}>
          <div className="imc-line-chart" style={{ width: '100%', overflow: 'auto' }}>
            <svg
              viewBox={isMobile ? "0 0 700 200" : "0 0 700 240"}
              style={{ width: '100%', height: 'auto', overflow: 'visible' }}
            >
              {/* Grid */}
              {[0, 0.25, 0.5, 0.75, 1].map((pct, i) => {
                const y = isMobile ? 15 + (1 - pct) * 150 : 20 + (1 - pct) * 180;
                return (
                  <g key={i}>
                    <line
                      x1="48"
                      y1={y}
                      x2="680"
                      y2={y}
                      stroke={C.border}
                      strokeWidth="1"
                      strokeDasharray="4 3"
                    />
                    <text
                      x="40"
                      y={y + 4}
                      textAnchor="end"
                      fontSize={isMobile ? 8 : 10}
                      fill={C.muted}
                    >
                      {Math.round(imc.evolucaoPorStatus.maxCount * pct)}
                    </text>
                  </g>
                );
              })}
              {/* Lines */}
              {Object.entries(imc.evolucaoPorStatus.data).map(
                ([status, values]) => {
                  const sc = statusColors[status];
                  const color = sc?.dot || C.muted;
                  const pts = (values as number[])
                    .map((v, i) => {
                      const x = 48 + (i / 11) * 632;
                      const y =
                        imc.evolucaoPorStatus.maxCount > 0
                          ? (isMobile ? 165 : 200) - (v / imc.evolucaoPorStatus.maxCount) * (isMobile ? 150 : 180)
                          : isMobile ? 165 : 200;
                      return `${x},${y}`;
                    })
                    .join(' ');
                  return (
                    <g key={status}>
                      <polyline
                        points={pts}
                        fill="none"
                        stroke={color}
                        strokeWidth={isMobile ? 2 : 2.5}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      {(values as number[]).map((v, i) => {
                        const x = 48 + (i / 11) * 632;
                        const y =
                          imc.evolucaoPorStatus.maxCount > 0
                            ? (isMobile ? 165 : 200) - (v / imc.evolucaoPorStatus.maxCount) * (isMobile ? 150 : 180)
                            : isMobile ? 165 : 200;
                        return (
                          <g key={i}>
                            <circle
                              cx={x}
                              cy={y}
                              r={isMobile ? 3.5 : 4.5}
                              fill={C.white}
                              stroke={color}
                              strokeWidth={isMobile ? 1.5 : 2}
                            />
                            {v > 0 && (
                              <text
                                x={x}
                                y={y - (isMobile ? 7 : 9)}
                                textAnchor="middle"
                                fontSize={isMobile ? 7 : 9}
                                fontWeight="700"
                                fill={color}
                              >
                                {v}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </g>
                  );
                }
              )}
              {/* X axis labels */}
              {imc.meses.map((mes: string, i: number) => (
                <text
                  key={i}
                  x={48 + (i / 11) * 632}
                  y={isMobile ? 180 : 218}
                  textAnchor="middle"
                  fontSize={isMobile ? 8 : 10}
                  fill={C.muted}
                >
                  {mes}
                </text>
              ))}
            </svg>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: isMobile ? 8 : 20,
              marginTop: isMobile ? 4 : 8,
              flexWrap: 'wrap',
            }}
          >
            {Object.entries(statusColors).map(([status, sc]) => (
              <div
                key={status}
                style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 4 : 6 }}
              >
                <div
                  style={{
                    width: isMobile ? 16 : 22,
                    height: isMobile ? 2 : 3,
                    background: sc.dot,
                    borderRadius: 2,
                  }}
                />
                <div
                  style={{
                    width: isMobile ? 5 : 7,
                    height: isMobile ? 5 : 7,
                    borderRadius: '50%',
                    background: sc.dot,
                  }}
                />
                <span style={{ fontSize: isMobile ? 9 : 11, color: C.secondary }}>
                  {status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* ── TABELA INAPTOS ── */}
      <Card style={{ marginBottom: isMobile ? 16 : 24 }}>
        <CardHeader
          title="Inaptos por Período"
          action={
            <div style={{ display: 'flex', gap: isMobile ? 4 : 8, flexWrap: 'wrap' }}>
              <button
                style={filterBtnStyle(imc.periodoFiltro === 'mensal')}
                onClick={() => imc.handleSetPeriodoFiltro('mensal')}
              >
                Mensal
              </button>
              <button
                style={filterBtnStyle(imc.periodoFiltro === 'trimestral')}
                onClick={() => imc.handleSetPeriodoFiltro('trimestral')}
              >
                Trimestral
              </button>
              <button
                onClick={() => imc.setShowInaptosTable(!imc.showInaptosTable)}
                style={{
                  padding: isMobile ? '4px 10px' : '6px 14px',
                  borderRadius: 8,
                  fontSize: isMobile ? 10 : 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                  border: `1px solid ${C.border}`,
                  background: 'transparent',
                  color: C.secondary,
                }}
                className="imc-btn-ghost"
              >
                {imc.showInaptosTable ? 'Ocultar' : 'Ver Detalhes'}
              </button>
            </div>
          }
        />
        <div style={{ padding: isMobile ? '0 12px 12px' : '0 22px 20px' }}>
          <div className="imc-table-wrapper" style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: isMobile ? 11 : 13,
                minWidth: isMobile ? '500px' : 'auto',
              }}
            >
              <thead>
                <tr style={{ borderBottom: `2px solid ${C.border}` }}>
                  {[
                    'Período',
                    'Avaliados',
                    'IMC≥35+Circ≥102',
                    'Circ≥102',
                    '% Inaptos',
                  ].map((col, i) => (
                    <th
                      key={col}
                      style={{
                        padding: isMobile ? '6px 8px' : '10px 12px',
                        fontWeight: 700,
                        textAlign: i === 0 ? 'left' : 'center',
                        color:
                          i === 2
                            ? C.danger
                            : i === 3
                            ? C.warning
                            : C.secondary,
                        fontSize: isMobile ? 9 : 11,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {imc.periodoFiltro === 'mensal'
                  ? imc.meses.map((mes: string, idx: number) => {
                      const data = imc.inaptosData.porMes[mes];
                      if (!data || data.total === 0) return null;
                      const pct = data.percentual;
                      return (
                        <tr
                          key={idx}
                          style={{ borderBottom: `1px solid ${C.border}` }}
                          className="imc-row-hover"
                        >
                          <td
                            style={{
                              padding: isMobile ? '6px 8px' : '10px 12px',
                              fontWeight: 600,
                              color: C.primary,
                            }}
                          >
                            {mes}
                          </td>
                          <td
                            style={{
                              padding: isMobile ? '6px 8px' : '10px 12px',
                              textAlign: 'center',
                              color: C.secondary,
                            }}
                          >
                            {data.total}
                          </td>
                          <td
                            style={{
                              padding: isMobile ? '6px 8px' : '10px 12px',
                              textAlign: 'center',
                            }}
                          >
                            <span
                              style={{
                                fontWeight: 700,
                                color:
                                  data.inaptosIMC35_Circ > 0
                                    ? C.danger
                                    : C.muted,
                              }}
                            >
                              {data.inaptosIMC35_Circ}
                            </span>
                          </td>
                          <td
                            style={{
                              padding: isMobile ? '6px 8px' : '10px 12px',
                              textAlign: 'center',
                            }}
                          >
                            <span
                              style={{
                                fontWeight: 700,
                                color:
                                  data.inaptosCirc > 0 ? C.warning : C.muted,
                              }}
                            >
                              {data.inaptosCirc}
                            </span>
                          </td>
                          <td
                            style={{
                              padding: isMobile ? '6px 8px' : '10px 12px',
                              textAlign: 'center',
                            }}
                          >
                            <span
                              style={{
                                padding: isMobile ? '2px 8px' : '2px 10px',
                                borderRadius: 20,
                                fontSize: isMobile ? 10 : 12,
                                fontWeight: 700,
                                background:
                                  pct > 20
                                    ? C.dangerBg
                                    : pct > 10
                                    ? C.warningBg
                                    : C.successBg,
                                color:
                                  pct > 20
                                    ? C.danger
                                    : pct > 10
                                    ? C.warning
                                    : C.success,
                              }}
                            >
                              {pct}%
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  : ['Q1', 'Q2', 'Q3', 'Q4'].map((trim) => {
                      const data = imc.inaptosData.porTrimestre[trim];
                      if (!data || data.total === 0) return null;
                      const pct = data.percentual;
                      return (
                        <tr
                          key={trim}
                          style={{ borderBottom: `1px solid ${C.border}` }}
                          className="imc-row-hover"
                        >
                          <td
                            style={{
                              padding: isMobile ? '6px 8px' : '10px 12px',
                              fontWeight: 600,
                              color: C.primary,
                            }}
                          >
                            {trim}
                          </td>
                          <td
                            style={{
                              padding: isMobile ? '6px 8px' : '10px 12px',
                              textAlign: 'center',
                              color: C.secondary,
                            }}
                          >
                            {data.total}
                          </td>
                          <td
                            style={{
                              padding: isMobile ? '6px 8px' : '10px 12px',
                              textAlign: 'center',
                            }}
                          >
                            <span
                              style={{
                                fontWeight: 700,
                                color:
                                  data.inaptosIMC35_Circ > 0
                                    ? C.danger
                                    : C.muted,
                              }}
                            >
                              {data.inaptosIMC35_Circ}
                            </span>
                          </td>
                          <td
                            style={{
                              padding: isMobile ? '6px 8px' : '10px 12px',
                              textAlign: 'center',
                            }}
                          >
                            <span
                              style={{
                                fontWeight: 700,
                                color:
                                  data.inaptosCirc > 0 ? C.warning : C.muted,
                              }}
                            >
                              {data.inaptosCirc}
                            </span>
                          </td>
                          <td
                            style={{
                              padding: isMobile ? '6px 8px' : '10px 12px',
                              textAlign: 'center',
                            }}
                          >
                            <span
                              style={{
                                padding: isMobile ? '2px 8px' : '2px 10px',
                                borderRadius: 20,
                                fontSize: isMobile ? 10 : 12,
                                fontWeight: 700,
                                background:
                                  pct > 20
                                    ? C.dangerBg
                                    : pct > 10
                                    ? C.warningBg
                                    : C.successBg,
                                color:
                                  pct > 20
                                    ? C.danger
                                    : pct > 10
                                    ? C.warning
                                    : C.success,
                              }}
                            >
                              {pct}%
                            </span>
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
            {imc.inaptosData.todosInaptos.length === 0 && (
              <div
                style={{ textAlign: 'center', padding: isMobile ? '20px' : '32px', color: C.muted }}
              >
                <div style={{ fontSize: isMobile ? 24 : 32, marginBottom: isMobile ? 4 : 8 }}>
                  <IconCheck size={isMobile ? 24 : 32} color={C.success} />
                </div>
                <div style={{ fontWeight: 600, color: C.secondary, fontSize: isMobile ? 13 : 14 }}>
                  Nenhum inapto neste período
                </div>
              </div>
            )}
          </div>

          {/* Detalhes expandidos */}
          {imc.showInaptosTable && imc.inaptosData.todosInaptos.length > 0 && (
            <div
              style={{
                marginTop: isMobile ? 12 : 20,
                paddingTop: isMobile ? 12 : 20,
                borderTop: `1px solid ${C.border}`,
                animation: 'imc-fadeUp .2s ease',
              }}
            >
              <h4
                style={{
                  margin: '0 0 10px',
                  fontSize: isMobile ? 12 : 13,
                  fontWeight: 700,
                  color: C.primary,
                }}
              >
                Detalhes dos Inaptos
              </h4>
              <div className="imc-table-wrapper" style={{ overflowX: 'auto' }}>
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    fontSize: isMobile ? 11 : 13,
                    minWidth: isMobile ? '550px' : 'auto',
                  }}
                >
                  <thead>
                    <tr style={{ borderBottom: `2px solid ${C.border}` }}>
                      {[
                        'Código',
                        'Data',
                        'IMC',
                        'Circ (cm)',
                        'Circ/Altura',
                        'Motivo',
                        'Empresa',
                      ].map((col, i) => (
                        <th
                          key={col}
                          style={{
                            padding: isMobile ? '4px 6px' : '8px 12px',
                            fontWeight: 700,
                            textAlign: i > 1 && i < 5 ? 'center' : 'left',
                            color: C.secondary,
                            fontSize: isMobile ? 9 : 11,
                            textTransform: 'uppercase',
                            letterSpacing: '0.04em',
                          }}
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {imc.inaptosData.todosInaptos.map(
                      (item: any, idx: number) => (
                        <tr
                          key={idx}
                          style={{ borderBottom: `1px solid ${C.border}` }}
                          className="imc-row-hover"
                        >
                          <td
                            style={{
                              padding: isMobile ? '4px 6px' : '9px 12px',
                              fontWeight: 600,
                              color: C.primary,
                            }}
                          >
                            {item.codigo}
                          </td>
                          <td
                            style={{ padding: isMobile ? '4px 6px' : '9px 12px', color: C.secondary }}
                          >
                            {item.data || '—'}
                          </td>
                          <td
                            style={{ padding: isMobile ? '4px 6px' : '9px 12px', textAlign: 'center' }}
                          >
                            <span
                              style={{
                                fontWeight: 700,
                                color: item.imc >= 30 ? C.danger : C.success,
                              }}
                            >
                              {item.imc.toFixed(1)}
                            </span>
                          </td>
                          <td
                            style={{ padding: isMobile ? '4px 6px' : '9px 12px', textAlign: 'center' }}
                          >
                            <span
                              style={{
                                fontWeight: 700,
                                color:
                                  item.circunferencia >= 102
                                    ? C.danger
                                    : C.success,
                              }}
                            >
                              {item.circunferencia}
                            </span>
                          </td>
                          <td
                            style={{
                              padding: isMobile ? '4px 6px' : '9px 12px',
                              textAlign: 'center',
                              color: C.secondary,
                            }}
                          >
                            {item.relacaoCircAltura?.toFixed(2) || '—'}
                          </td>
                          <td style={{ padding: isMobile ? '4px 6px' : '9px 12px' }}>
                            <Badge
                              label={item.motivo}
                              color={
                                item.motivo === 'IMC ≥ 35 + Circ ≥ 102'
                                  ? C.danger
                                  : C.orange
                              }
                              bg={
                                item.motivo === 'IMC ≥ 35 + Circ ≥ 102'
                                  ? C.dangerBg
                                  : C.orangeBg
                              }
                            />
                          </td>
                          <td
                            style={{ padding: isMobile ? '4px 6px' : '9px 12px', color: C.secondary }}
                          >
                            {item.empresa || '—'}
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* ── TABELA DETALHADA ── */}
      <Card>
        <CardHeader
          title="Detalhamento de Registros"
          action={
            <span
              style={{
                fontSize: isMobile ? 10 : 12,
                color: C.muted,
                background: C.surfaceAlt,
                padding: isMobile ? '2px 10px' : '4px 12px',
                borderRadius: 20,
                border: `1px solid ${C.border}`,
                fontWeight: 600,
              }}
            >
              {imc.filteredData.length} registros
            </span>
          }
        />
        <div className="imc-table-wrapper" style={{ padding: isMobile ? '0 12px 12px' : '0 22px 22px', overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: isMobile ? 11 : 13,
              minWidth: isMobile ? '750px' : 'auto',
            }}
          >
            <thead>
              <tr style={{ borderBottom: `2px solid ${C.border}` }}>
                {[
                  'Código',
                  'Data',
                  'Altura',
                  'Peso',
                  'IMC',
                  'Status',
                  'Circ.',
                  'Variação',
                  'Tendência',
                  'Empresa',
                ].map((col) => (
                  <th
                    key={col}
                    style={{
                      padding: isMobile ? '6px 8px' : '10px 12px',
                      textAlign: 'left',
                      fontWeight: 700,
                      color: C.secondary,
                      fontSize: isMobile ? 9 : 11,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {imc.filteredData.map((emp: any, idx: number) => {
                const bmi = imc.getIMC(emp);
                const status = emp.statusImc || imc.getBMIClassification(bmi);
                const sc = statusColors[status] || {
                  text: C.muted,
                  bg: C.surfaceAlt,
                  dot: C.muted,
                };
                const variacao = emp.variacaoPeso || 0;
                const varLabel =
                  variacao > 0.5
                    ? 'Aumentou'
                    : variacao < -0.5
                    ? 'Diminuiu'
                    : 'Manteve';
                const varColor =
                  variacao > 0.5
                    ? C.danger
                    : variacao < -0.5
                    ? C.success
                    : C.warning;
                const varBg =
                  variacao > 0.5
                    ? C.dangerBg
                    : variacao < -0.5
                    ? C.successBg
                    : C.warningBg;
                return (
                  <tr
                    key={emp.id || idx}
                    style={{ borderBottom: `1px solid ${C.border}` }}
                    className="imc-row-hover"
                  >
                    <td
                      style={{
                        padding: isMobile ? '6px 8px' : '10px 12px',
                        fontWeight: 700,
                        color: C.primary,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {emp.codigo}
                    </td>
                    <td
                      style={{
                        padding: isMobile ? '6px 8px' : '10px 12px',
                        color: C.secondary,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {emp.dataStr || '—'}
                    </td>
                    <td style={{ padding: isMobile ? '6px 8px' : '10px 12px', color: C.secondary }}>
                      {emp.height ? `${emp.height} cm` : '—'}
                    </td>
                    <td
                      style={{
                        padding: isMobile ? '6px 8px' : '10px 12px',
                        fontWeight: 600,
                        color: C.primary,
                      }}
                    >
                      {emp.weight.toFixed(1)} kg
                    </td>
                    <td
                      style={{
                        padding: isMobile ? '6px 8px' : '10px 12px',
                        fontWeight: 700,
                        color: sc.text,
                      }}
                    >
                      {bmi > 0 ? bmi.toFixed(1) : '—'}
                    </td>
                    <td style={{ padding: isMobile ? '6px 8px' : '10px 12px' }}>
                      <Badge label={status} color={sc.text} bg={sc.bg} />
                    </td>
                    <td style={{ padding: isMobile ? '6px 8px' : '10px 12px', color: C.secondary }}>
                      {emp.circunferencia > 0
                        ? `${emp.circunferencia.toFixed(1)} cm`
                        : '—'}
                    </td>
                    <td
                      style={{
                        padding: isMobile ? '6px 8px' : '10px 12px',
                        fontWeight: 700,
                        color: varColor,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {variacao > 0 ? '+' : ''}
                      {variacao.toFixed(2)} kg
                    </td>
                    <td style={{ padding: isMobile ? '6px 8px' : '10px 12px' }}>
                      <Badge label={varLabel} color={varColor} bg={varBg} />
                    </td>
                    <td style={{ padding: isMobile ? '6px 8px' : '10px 12px', color: C.secondary }}>
                      {emp.company || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {imc.filteredData.length === 0 && (
            <div
              style={{ textAlign: 'center', padding: isMobile ? '24px' : '48px', color: C.muted }}
            >
              <div style={{ fontSize: isMobile ? 28 : 36, marginBottom: isMobile ? 6 : 10 }}>
                <IconSearch size={isMobile ? 28 : 36} color={C.muted} />
              </div>
              <div
                style={{ fontWeight: 600, color: C.secondary, fontSize: isMobile ? 13 : 15 }}
              >
                Nenhum registro encontrado
              </div>
              <div style={{ fontSize: isMobile ? 11 : 13, marginTop: isMobile ? 2 : 4 }}>
                Tente ajustar os filtros de período
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
