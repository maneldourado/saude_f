import { EQUIPMENT_FILE_BUCKET } from './fileBuckets';

export const APP_MODULES = [
  { id: 'dashboard', label: 'Início', icon: 'fa-house' },
  { id: 'premer', label: 'Pré-mergulho', icon: 'fa-person-swimming' },
  { id: 'funcionarios', label: 'Colaboradores', icon: 'fa-users' },
  { id: 'imc', label: 'Controle de IMC', icon: 'fa-weight-scale' },
  { id: 'preembarque', label: 'Pré-Embarque', icon: 'fa-briefcase' },
  { id: 'pressao', label: 'Pressão arterial', icon: 'fa-heart-pulse' },
  { id: 'refeicao', label: 'Controle de refeição', icon: 'fa-chalkboard' },
  { id: 'prontuario', label: 'Prontuário', icon: 'fa-folder-open' },
  { id: 'medicamentos', label: 'Controle de medicamentos', icon: 'fa-prescription-bottle' },
  { id: 'toxicologico', label: 'Exames toxicológicos', icon: 'fa-flask' },
  { id: 'certificados', label: 'Certificados', icon: 'fa-certificate' },
  { id: 'atestados', label: 'Atestados', icon: 'fa-file-medical' },
  { id: 'vacinacao', label: 'Vacinação', icon: 'fa-syringe' },
] as const;

export type AppModuleId = (typeof APP_MODULES)[number]['id'];

const ALL_MODULE_IDS = APP_MODULES.map(({ id }) => id);

export const TABLE_MODULES: Record<string, readonly AppModuleId[]> = {
  atestados: ['atestados', 'prontuario'],
  avaliacoes_embarque_mergulho: ['preembarque', 'premer', 'prontuario'],
  certificados: ['certificados', 'prontuario'],
  colaboradores: ALL_MODULE_IDS,
  emergency_kits: ['medicamentos'],
  equipamentos_sobressalentes: ['certificados'],
  exames_toxicologicos: ['toxicologico', 'prontuario', 'dashboard'],
  frentes_servico: ALL_MODULE_IDS,
  imc_records: ['imc', 'preembarque', 'prontuario', 'dashboard'],
  movements: ['medicamentos'],
  pre_embarque: ['preembarque', 'prontuario', 'dashboard'],
  pre_mer_avaliacoes: ['premer', 'prontuario'],
  pressao_arterial: ['pressao', 'prontuario', 'dashboard'],
  refeicao: ['refeicao'],
  registros_refeicoes: ['refeicao'],
  vacinacao: ['vacinacao', 'prontuario', 'dashboard'],
};

export const TABLE_READ_MODULES: Record<string, readonly AppModuleId[]> = {
  ...TABLE_MODULES,
  atestados: [...TABLE_MODULES.atestados, 'dashboard'],
  certificados: [...TABLE_MODULES.certificados, 'dashboard'],
  emergency_kits: [...TABLE_MODULES.emergency_kits, 'dashboard'],
  imc_records: [...TABLE_MODULES.imc_records, 'refeicao'],
  pre_embarque: [...TABLE_MODULES.pre_embarque, 'refeicao'],
  pre_mer_avaliacoes: [...TABLE_MODULES.pre_mer_avaliacoes, 'dashboard'],
  registros_refeicoes: [...TABLE_MODULES.registros_refeicoes, 'dashboard'],
};

export const TABLE_WRITE_MODULES: Record<string, readonly AppModuleId[]> = {
  atestados: ['atestados'],
  avaliacoes_embarque_mergulho: ['preembarque'],
  certificados: ['certificados'],
  colaboradores: ['funcionarios'],
  emergency_kits: ['medicamentos'],
  equipamentos_sobressalentes: ['certificados'],
  exames_toxicologicos: ['toxicologico'],
  frentes_servico: ['certificados'],
  imc_records: ['imc', 'preembarque'],
  movements: ['medicamentos'],
  pre_embarque: ['preembarque'],
  pre_mer_avaliacoes: ['premer'],
  pressao_arterial: ['pressao'],
  refeicao: ['refeicao'],
  registros_refeicoes: ['refeicao'],
  vacinacao: ['vacinacao'],
};

export const FILE_BUCKET_MODULES: Record<string, readonly AppModuleId[]> = {
  atestados: ['atestados', 'prontuario'],
  certificados: ['certificados', 'prontuario'],
  medicamentos: ['medicamentos'],
  [EQUIPMENT_FILE_BUCKET]: ['medicamentos'],
  documentos: ['toxicologico', 'prontuario'],
  'pre-mer-pdfs': ['premer', 'prontuario'],
  refeicoes: ['refeicao'],
};

export const FILE_BUCKET_WRITE_MODULES: Record<
  string,
  readonly AppModuleId[]
> = {
  atestados: ['atestados'],
  certificados: ['certificados'],
  medicamentos: ['medicamentos'],
  [EQUIPMENT_FILE_BUCKET]: ['medicamentos'],
  documentos: ['toxicologico'],
  'pre-mer-pdfs': ['premer'],
  refeicoes: ['refeicao'],
};

export function canAccessModule(
  permissions: readonly string[],
  moduleIds: readonly AppModuleId[]
) {
  return moduleIds.some((moduleId) => permissions.includes(moduleId));
}
