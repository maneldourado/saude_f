// app/MedicationControlModule.tsx
'use client';

import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { localDataStore } from '../lib/localDataStore';
import { EQUIPMENT_FILE_BUCKET } from '../lib/fileBuckets';
import LoadingIndicator from '../components/LoadingIndicator';

// Paleta de cores consistente com o restante do sistema
const colors = {
  primary: '#56748f', // slate-800
  primaryDark: '#35475b', // slate-900
  primaryLight: '#56748f', // slate-700
  accent: '#7795b1', // blue-500
  accentHover: '#7795b1', // blue-600
  accentSoft: '#e5edf4', // blue-50
  bgPage: '#f3f5f8', // slate-100
  bgCard: '#ffffff',
  border: '#d6dfe8',
  borderStrong: '#d6dfe8',
  textPrimary: '#35475b',
  textSecondary: '#728296',
  textMuted: '#728296',
  success: '#56748f',
  successSoft: '#e5edf4',
  warning: '#76879b',
  warningSoft: '#eaf0f5',
  danger: '#8e7780',
  dangerSoft: '#f0e9ed',
  orange: '#76879b',
  orangeSoft: '#eaf0f5',
  indigo: '#78879b',
  indigoSoft: '#e9eff4',
  white: '#ffffff',
};

// Interfaces
interface MedicationItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  expiryDate: string;
  location: string;
  lastInspection: string;
  status: 'ok' | 'warning' | 'expired';
  batch?: string;
  notes?: string;
  certificado_calibracao?: string;
  certificado_url?: string;
  data_calibragem?: string;
  data_proxima_calibracao?: string;
}

interface Movement {
  id: string;
  item_id: string;
  type: 'in' | 'out' | 'discard';
  quantity: number;
  destination?: string;
  batch?: string;
  notes?: string;
  created_at: string;
  item_name?: string;
}

interface MedicationControlModuleProps {
  styles: any;
}

// Constantes
const CATEGORIES = [
  { value: 'medicamento', label: 'Medicamento' },
  { value: 'equipamento', label: 'Equipamento' },
  { value: 'consumivel', label: 'Consumível' },
  { value: 'outro', label: 'Outro' },
];

const SERVICE_FRONTS = [
  'Santos Scout',
  'Saquarema',
  'PCP-1',
  'MV-33',
  'MV-31',
  'ANNA NERY',
  'ANCHIETA',
  'FSPO ALMIRANTE TAMANDARÉ',
  'FSPO ALEXANDRE GUSMÃO',
  'MARICÁ',
  'BACALHAU',
  'Outro',
];

const BASE_INVENTORY_LOCATION = 'Inventário da base';
const BASE_EMERGENCY_KIT_LOCATION = 'Kit de emergência da base';
const EXPIRY_WARNING_DAYS = 60;
const EXPIRY_WARNING_MESSAGE =
  'Medicamentos para vencer, providencie o descarte.';
const MEDICATION_CATALOG = [
  'Álcool 70% 100 ml',
  'Aspirina infantil 100 mg',
  'Azitromicina 500 mg',
  'Benegrip',
  'Buscopan composto comprimidos',
  'Cefalexina 500 mg',
  'Cetoconazol creme 20 mg',
  'Citoneurin 5000 drágeas (B1/B6/B12)',
  'Cronobê 5000 injetável (Citoneurin 5000)',
  'Colírio Decadron',
  'Colírio Maxitrol',
  'Decadron comprimidos 4 mg (dexametasona)',
  'Diclofenaco potássico 50 mg',
  'Dipirona 1 g (20 comprimidos)',
  'Repoflor cápsulas',
  'Neopirdrin colutório spray',
  'Simeticona 125 mg',
  'Naldecon Dia',
  'Nebacetin pomada',
  'Otosporin 10 mg',
  'Solução antisséptica',
  'Sulfadiazina de prata 10 g',
  'Soro fisiológico 0,9% 500 ml',
] as const;

type InventorySection = 'inventory' | 'fronts' | 'kit';

const normalizeLocation = (location: string | null | undefined) =>
  (location || '').trim().toLocaleLowerCase('pt-BR');

const isServiceFront = (location: string, serviceFronts: string[]) =>
  serviceFronts.some(
    (front) => normalizeLocation(front) === normalizeLocation(location)
  );

const getInventorySection = (
  location: string,
  serviceFronts: string[] = SERVICE_FRONTS
): InventorySection => {
  if (normalizeLocation(location) === normalizeLocation(BASE_EMERGENCY_KIT_LOCATION)) {
    return 'kit';
  }
  if (isServiceFront(location, serviceFronts)) return 'fronts';
  return 'inventory';
};

const getDaysUntilExpiry = (expiryDate: string) => {
  if (!expiryDate) return Number.POSITIVE_INFINITY;
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(expiryDate);
  const expiryDay = dateMatch
    ? Date.UTC(
        Number(dateMatch[1]),
        Number(dateMatch[2]) - 1,
        Number(dateMatch[3])
      )
    : new Date(expiryDate).setHours(0, 0, 0, 0);
  if (!Number.isFinite(expiryDay)) return Number.POSITIVE_INFINITY;

  const today = new Date();
  const todayDay = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  return Math.round((expiryDay - todayDay) / 86400000);
};

const isExpiryRestricted = (expiryDate: string) =>
  getDaysUntilExpiry(expiryDate) <= EXPIRY_WARNING_DAYS;

const isValidCertificateFile = (file: File | null) => {
  if (!file || file.size <= 0 || file.size > 20 * 1024 * 1024) return false;
  const extension = file.name.split('.').pop()?.toLowerCase();
  return ['pdf', 'jpg', 'jpeg', 'png'].includes(extension || '');
};

const STATUS_CONFIG = {
  ok: { background: colors.successSoft, color: colors.success, label: 'OK' },
  warning: {
    background: colors.warningSoft,
    color: colors.warning,
    label: 'Próximo ao Venc.',
  },
  expired: {
    background: colors.dangerSoft,
    color: colors.danger,
    label: 'Vencido',
  },
};

// Agrupa itens por nome
interface GroupedItem {
  name: string;
  category: string;
  location: string;
  batches: {
    batch: string;
    items: MedicationItem[];
    totalQuantity: number;
    expiryDate: string;
    status: 'ok' | 'warning' | 'expired';
  }[];
  totalQuantity: number;
  status: 'ok' | 'warning' | 'expired';
}

export default function MedicationControlModule({
  styles,
}: MedicationControlModuleProps) {
  // Estados principais
  const [items, setItems] = useState<MedicationItem[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [serviceFronts, setServiceFronts] = useState<string[]>(SERVICE_FRONTS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Estados de UI
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<
    'all' | 'ok' | 'warning' | 'expired'
  >('all');
  const [activeSection, setActiveSection] =
    useState<InventorySection>('inventory');
  const [selectedFrontFilter, setSelectedFrontFilter] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showOutputModal, setShowOutputModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showGeneralHistoryModal, setShowGeneralHistoryModal] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Filtros do histórico geral
  const [historyFilterType, setHistoryFilterType] = useState<
    'all' | 'in' | 'out' | 'discard'
  >('all');
  const [historyFilterDestination, setHistoryFilterDestination] =
    useState('all');
  const [historyStartDate, setHistoryStartDate] = useState('');
  const [historyEndDate, setHistoryEndDate] = useState('');
  const [historySearchTerm, setHistorySearchTerm] = useState('');

  // Refs
  const inputRef = useRef<HTMLInputElement>(null);

  // Estados do formulário - ADD
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('medicamento');
  const [formQuantity, setFormQuantity] = useState(1);
  const [formExpiryDate, setFormExpiryDate] = useState('');
  const [formLocation, setFormLocation] = useState(BASE_INVENTORY_LOCATION);
  const [formBatch, setFormBatch] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formEquipmentCertificate, setFormEquipmentCertificate] = useState('');
  const [formEquipmentCertificateFile, setFormEquipmentCertificateFile] =
    useState<File | null>(null);
  const [formEquipmentCalibrationDate, setFormEquipmentCalibrationDate] =
    useState(new Date().toISOString().split('T')[0]);
  const [formEquipmentNextCalibrationDate, setFormEquipmentNextCalibrationDate] =
    useState('');
  const [isExistingMedication, setIsExistingMedication] = useState(false);

  // Estado para saída
  const [outputAction, setOutputAction] = useState<'send' | 'discard'>('send');
  const [outputQuantity, setOutputQuantity] = useState(1);
  const [outputDestination, setOutputDestination] = useState('');
  const [outputBatch, setOutputBatch] = useState('');
  const [outputNotes, setOutputNotes] = useState('');

  // ==================== FUNÇÕES AUXILIARES ====================
  const calculateStatus = useCallback(
    (expiryDate: string): 'ok' | 'warning' | 'expired' => {
      if (!expiryDate) return 'ok';
      const daysUntilExpiry = getDaysUntilExpiry(expiryDate);
      if (daysUntilExpiry < 0) return 'expired';
      if (daysUntilExpiry <= EXPIRY_WARNING_DAYS) return 'warning';
      return 'ok';
    },
    []
  );

  const formatDate = (date: string) => {
    if (!date) return '-';
    const dateOnly = /^(\d{4}-\d{2}-\d{2})/.exec(date)?.[1];
    return new Date(dateOnly ? `${dateOnly}T00:00:00` : date).toLocaleDateString(
      'pt-BR'
    );
  };

  const formatDateTime = (date: string) => {
    if (!date) return '-';
    return new Date(date).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const sectionItems = useMemo(
    () =>
      items.filter(
        (item) =>
          getInventorySection(item.location, serviceFronts) === activeSection &&
          (activeSection !== 'fronts' ||
            selectedFrontFilter === 'all' ||
            normalizeLocation(item.location) ===
              normalizeLocation(selectedFrontFilter))
      ),
    [items, activeSection, selectedFrontFilter, serviceFronts]
  );

  // ==================== AGRUPAR ITENS POR NOME ====================
  const groupedItems = useMemo(() => {
    const groups: { [key: string]: GroupedItem } = {};

    sectionItems.forEach((item) => {
      const groupKey = JSON.stringify([item.name, item.location]);
      if (!groups[groupKey]) {
        groups[groupKey] = {
          name: item.name,
          category: item.category,
          location: item.location,
          batches: [],
          totalQuantity: 0,
          status: 'ok' as 'ok' | 'warning' | 'expired',
        };
      }

      const group = groups[groupKey];
      const batchKey = item.batch || 'sem_lote';
      const existingBatch = group.batches.find((b) => b.batch === batchKey);

      if (existingBatch) {
        existingBatch.items.push(item);
        existingBatch.totalQuantity += item.quantity;
      } else {
        group.batches.push({
          batch: batchKey,
          items: [item],
          totalQuantity: item.quantity,
          expiryDate: item.expiryDate,
          status: item.status,
        });
      }

      group.totalQuantity += item.quantity;
    });

    // Calcular status geral do grupo (pior status)
    Object.values(groups).forEach((group) => {
      const hasExpired = group.batches.some((b) => b.status === 'expired');
      const hasWarning = group.batches.some((b) => b.status === 'warning');
      const hasOk = group.batches.some((b) => b.status === 'ok');

      if (hasExpired) {
        group.status = 'expired';
      } else if (hasWarning) {
        group.status = 'warning';
      } else if (hasOk) {
        group.status = 'ok';
      }
    });

    return Object.values(groups);
  }, [sectionItems]);

  const handleMedicationSelect = (name: string) => {
    setFormName(name);
    setIsExistingMedication(
      items.some(
        (item) =>
          item.name === name &&
          getInventorySection(item.location, serviceFronts) ===
          getInventorySection(formLocation, serviceFronts)
      )
    );
  };

  // ==================== CARREGAR DADOS ====================
  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: dataError } = await localDataStore
        .from('emergency_kits')
        .select('*')
        .order('created_at', { ascending: false });

      if (dataError) throw dataError;

      if (data) {
        const formattedItems = data.map((item: any) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          quantity: item.quantity,
          expiryDate: item.expiry_date,
          location: item.location,
          lastInspection: item.last_inspection,
          status: calculateStatus(item.expiry_date),
          batch: item.batch,
          notes: item.notes,
          certificado_calibracao: item.certificado_calibracao,
          certificado_url: item.certificado_url,
          data_calibragem: item.data_calibragem,
          data_proxima_calibracao: item.data_proxima_calibracao,
        }));
        setItems(formattedItems);
      }
    } catch (error) {
      console.error('Erro ao carregar medicamentos:', error);
      setError('Não foi possível carregar os medicamentos.');
    } finally {
      setLoading(false);
    }
  }, [calculateStatus]);

  const loadMovements = useCallback(async () => {
    try {
      const { data, error: dataError } = await localDataStore
        .from('movements')
        .select(
          `
          *,
          emergency_kits (name)
        `
        )
        .order('created_at', { ascending: false });

      if (dataError) throw dataError;

      if (data) {
        const formattedMovements = data.map((mov: any) => ({
          id: mov.id,
          item_id: mov.item_id,
          type: mov.type,
          quantity: mov.quantity,
          destination: mov.destination,
          batch: mov.batch,
          notes: mov.notes,
          created_at: mov.created_at,
          item_name: mov.emergency_kits?.name || 'Item removido',
        }));
        setMovements(formattedMovements);
      }
    } catch (error) {
      console.error('Erro ao carregar movimentações:', error);
    }
  }, []);

  const loadServiceFronts = useCallback(async () => {
    try {
      const { data, error: dataError } = await localDataStore
        .from('frentes_servico')
        .select('*')
        .order('nome');

      if (dataError) throw dataError;

      const registeredFronts = (data || [])
        .map((front: { nome?: string }) => front.nome?.trim() || '')
        .filter(Boolean);
      setServiceFronts(
        Array.from(
          new Set([
            ...SERVICE_FRONTS,
            ...registeredFronts,
          ])
        )
      );
    } catch (loadError) {
      console.error('Erro ao carregar frentes de serviço:', loadError);
      setError('Não foi possível carregar a lista de frentes de serviço.');
    }
  }, []);

  useEffect(() => {
    loadItems();
    loadMovements();
    loadServiceFronts();
  }, [loadItems, loadMovements, loadServiceFronts]);

  // ==================== RESET FORM ====================
  const resetForm = useCallback(() => {
    setFormName('');
    setFormCategory('medicamento');
    setFormQuantity(1);
    setFormExpiryDate('');
    setFormLocation(BASE_INVENTORY_LOCATION);
    setFormBatch('');
    setFormNotes('');
    setFormEquipmentCertificate('');
    setFormEquipmentCertificateFile(null);
    setFormEquipmentCalibrationDate(new Date().toISOString().split('T')[0]);
    setFormEquipmentNextCalibrationDate('');
    setIsExistingMedication(false);
    setError(null);
  }, []);

  // ==================== ADICIONAR ITEM ====================
  const handleAddItem = async () => {
    if (!formName.trim()) {
      setError('Por favor, informe o nome do item.');
      return;
    }
    if (
      formCategory === 'medicamento' &&
      !MEDICATION_CATALOG.includes(formName as (typeof MEDICATION_CATALOG)[number])
    ) {
      setError('Selecione um medicamento da lista predefinida.');
      return;
    }
    if (!Number.isInteger(formQuantity) || formQuantity <= 0) {
      setError('A quantidade deve ser um número inteiro maior que zero.');
      return;
    }
    if (
      formCategory === 'equipamento' &&
      (!formEquipmentCertificate.trim() ||
        !formEquipmentCalibrationDate ||
        !formEquipmentNextCalibrationDate)
    ) {
      setError('Preencha o certificado e as datas de calibragem do equipamento.');
      return;
    }
    if (
      formCategory === 'equipamento' &&
      !isValidCertificateFile(formEquipmentCertificateFile)
    ) {
      setError('Anexe o certificado em PDF, JPG ou PNG, com até 20 MB.');
      return;
    }
    if (
      formCategory === 'equipamento' &&
      formEquipmentNextCalibrationDate < formEquipmentCalibrationDate
    ) {
      setError('A próxima calibração não pode ser anterior à data da calibragem.');
      return;
    }
    if (formCategory !== 'equipamento' && !formExpiryDate) {
      setError('Por favor, informe a data de validade.');
      return;
    }
    if (!formLocation.trim()) {
      setError('Por favor, informe a localização.');
      return;
    }
    if (
      formCategory === 'medicamento' &&
      isServiceFront(formLocation, serviceFronts) &&
      isExpiryRestricted(formExpiryDate)
    ) {
      setError(EXPIRY_WARNING_MESSAGE);
      return;
    }

    let uploadedCertificateKey: string | null = null;
    let itemPersisted = false;
    try {
      setSaving(true);
      setError(null);

      let certificateUrl = '';
      if (formCategory === 'equipamento') {
        const certificateFile = formEquipmentCertificateFile;
        if (!certificateFile) {
          throw new Error('Anexe o documento do certificado.');
        }
        const extension = certificateFile.name.split('.').pop()?.toLowerCase();
        const fileKey = `equipment-certificates/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2)}.${extension}`;
        const { error: uploadError } = await localDataStore.storage
          .from(EQUIPMENT_FILE_BUCKET)
          .upload(fileKey, certificateFile);
        if (uploadError) throw uploadError;
        uploadedCertificateKey = fileKey;
        certificateUrl = localDataStore.storage
          .from(EQUIPMENT_FILE_BUCKET)
          .getPublicUrl(fileKey).data.publicUrl;
      }

      const equipmentDetails =
        formCategory === 'equipamento'
          ? {
              certificado_calibracao: formEquipmentCertificate.trim(),
              certificado_url: certificateUrl,
              data_calibragem: formEquipmentCalibrationDate,
              data_proxima_calibracao: formEquipmentNextCalibrationDate,
            }
          : {};
      const expiryDate = formCategory === 'equipamento' ? '' : formExpiryDate;

      if (isExistingMedication) {
        const existingItem = items.find(
          (i) =>
            i.name === formName.trim() &&
            i.location === formLocation.trim() &&
            (i.batch || null) === (formBatch.trim() || null)
        );

        if (existingItem) {
          const newQuantity = existingItem.quantity + formQuantity;
          const { error: updateError } = await localDataStore
            .from('emergency_kits')
            .update({
              quantity: newQuantity,
              expiry_date: expiryDate,
              ...equipmentDetails,
            })
            .eq('id', existingItem.id);

          if (updateError) throw updateError;
          itemPersisted = true;

          const { error: movError } = await localDataStore.from('movements').insert([
            {
              item_id: existingItem.id,
              type: 'in',
              quantity: formQuantity,
              batch: formBatch.trim() || null,
              notes: `Adição de lote - ${formBatch.trim() || 'Sem lote'}`,
            },
          ]);

          if (movError) throw movError;

          setSuccessMessage(`Lote adicionado com sucesso a "${formName}"!`);
        } else {
          const { data: itemData, error: insertError } = await localDataStore
            .from('emergency_kits')
            .insert([
              {
                name: formName.trim(),
                category: formCategory,
                quantity: formQuantity,
                expiry_date: expiryDate,
                location: formLocation.trim(),
                last_inspection: new Date().toISOString().split('T')[0],
                batch: formBatch.trim() || null,
                ...equipmentDetails,
                notes:
                  formNotes.trim() ||
                  `Lote adicionado - ${formBatch.trim() || 'Sem lote'}`,
              },
            ])
            .select()
            .single();

          if (insertError) throw insertError;
          itemPersisted = true;

          if (itemData) {
            const { error: movError } = await localDataStore
              .from('movements')
              .insert([
                {
                  item_id: itemData.id,
                  type: 'in',
                  quantity: formQuantity,
                  batch: formBatch.trim() || null,
                  notes: `Novo lote para ${formName} - ${
                    formBatch.trim() || 'Sem lote'
                  }`,
                },
              ]);

            if (movError) throw movError;
          }

          setSuccessMessage(`Novo lote adicionado a "${formName}"!`);
        }
      } else {
        const { data: itemData, error: insertError } = await localDataStore
          .from('emergency_kits')
          .insert([
            {
              name: formName.trim(),
              category: formCategory,
              quantity: formQuantity,
              expiry_date: expiryDate,
              location: formLocation.trim(),
              last_inspection: new Date().toISOString().split('T')[0],
              batch: formBatch.trim() || null,
              ...equipmentDetails,
              notes: formNotes.trim() || null,
            },
          ])
          .select()
          .single();

        if (insertError) throw insertError;
        itemPersisted = true;

        if (itemData) {
          const { error: movError } = await localDataStore.from('movements').insert([
            {
              item_id: itemData.id,
              type: 'in',
              quantity: formQuantity,
              batch: formBatch.trim() || null,
              notes: 'Entrada inicial',
            },
          ]);

          if (movError) throw movError;
        }

        setSuccessMessage(
          formCategory === 'equipamento'
            ? `Equipamento "${formName}" adicionado com sucesso!`
            : `Medicamento "${formName}" adicionado com sucesso!`
        );
      }

      setTimeout(() => setSuccessMessage(null), 3000);

      resetForm();
      setShowAddModal(false);
      await loadItems();
      await loadMovements();
    } catch (error) {
      console.error('Erro ao salvar:', error);
      if (uploadedCertificateKey && !itemPersisted) {
        try {
          const { error: cleanupError } = await localDataStore.storage
            .from(EQUIPMENT_FILE_BUCKET)
            .remove([uploadedCertificateKey]);
          if (cleanupError) {
            console.error(
              'Erro ao remover certificado sem item associado:',
              cleanupError
            );
          }
        } catch (cleanupError) {
          console.error(
            'Erro ao remover certificado sem item associado:',
            cleanupError
          );
        }
      }
      setError(
        error instanceof Error ? error.message : 'Erro ao salvar. Tente novamente.'
      );
    } finally {
      setSaving(false);
    }
  };

  // ==================== REGISTRAR SAÍDA ====================
  const handleOutput = async () => {
    if (!selectedItemId) return;

    const item = items.find((i) => i.id === selectedItemId);
    if (!item) return;
    const restricted = isExpiryRestricted(item.expiryDate);

    if (outputAction === 'send' && restricted) {
      setError(EXPIRY_WARNING_MESSAGE);
      return;
    }
    if (outputAction === 'discard' && !restricted) {
      setError('O descarte só é permitido para medicamentos vencidos ou a vencer em até 60 dias.');
      return;
    }
    if (
      outputAction === 'send' &&
      isServiceFront(item.location, serviceFronts)
    ) {
      setError('O envio para frentes deve ser feito a partir de um estoque da base.');
      return;
    }

    if (outputQuantity <= 0) {
      setError('A quantidade deve ser maior que zero.');
      return;
    }
    if (outputQuantity > item.quantity) {
      setError(
        `Quantidade insuficiente em estoque. Disponível: ${item.quantity}`
      );
      return;
    }
    if (outputAction === 'send' && !outputDestination) {
      setError('Por favor, selecione a frente de serviço de destino.');
      return;
    }
    if (outputAction === 'send' && outputDestination === item.location) {
      setError('O destino deve ser diferente do estoque de origem.');
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const newQuantity = item.quantity - outputQuantity;
      const batch = outputBatch.trim() || item.batch || null;
      const { error: updateError } = await localDataStore
        .from('emergency_kits')
        .update({
          quantity: newQuantity,
          batch,
        })
        .eq('id', selectedItemId);

      if (updateError) throw updateError;

      if (outputAction === 'send') {
        const destinationItem = items.find(
          (existing) =>
            existing.id !== item.id &&
            existing.name === item.name &&
            existing.location === outputDestination &&
            existing.batch === batch &&
            existing.expiryDate === item.expiryDate
        );

        if (destinationItem) {
          const { error: destinationError } = await localDataStore
            .from('emergency_kits')
            .update({ quantity: destinationItem.quantity + outputQuantity })
            .eq('id', destinationItem.id);
          if (destinationError) throw destinationError;
        } else {
          const { error: destinationError } = await localDataStore
            .from('emergency_kits')
            .insert([
              {
                name: item.name,
                category: item.category,
                quantity: outputQuantity,
                expiry_date: item.expiryDate,
                location: outputDestination,
                last_inspection: new Date().toISOString().split('T')[0],
                batch,
                notes: item.notes || null,
              },
            ]);
          if (destinationError) throw destinationError;
        }
      }

      const { error: movError } = await localDataStore.from('movements').insert([
        {
          item_id: selectedItemId,
          type: outputAction === 'discard' ? 'discard' : 'out',
          quantity: outputQuantity,
          destination: outputAction === 'discard' ? 'Descarte' : outputDestination,
          batch,
          notes:
            outputNotes.trim() ||
            (outputAction === 'discard'
              ? 'Descarte por vencimento'
              : `Transferência para ${outputDestination}`),
        },
      ]);

      if (movError) throw movError;

      setSuccessMessage(
        outputAction === 'discard'
          ? 'Descarte registrado com sucesso.'
          : `Medicamento enviado para ${outputDestination}.`
      );
      setTimeout(() => setSuccessMessage(null), 3000);

      setOutputQuantity(1);
      setOutputDestination('');
      setOutputBatch('');
      setOutputNotes('');
      setOutputAction('send');
      setShowOutputModal(false);
      setSelectedItemId(null);
      setSelectedBatch(null);
      await loadItems();
      await loadMovements();
    } catch (error) {
      console.error('Erro ao registrar saída:', error);
      setError('Erro ao registrar saída. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== DELETAR ITEM ====================
  const handleDeleteItem = async (id: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este medicamento?'))
      return;

    try {
      setError(null);

      const { error: movError } = await localDataStore
        .from('movements')
        .delete()
        .eq('item_id', id);

      if (movError) throw movError;

      const { error: deleteError } = await localDataStore
        .from('emergency_kits')
        .delete()
        .eq('id', id);

      if (deleteError) throw deleteError;

      setSuccessMessage('Medicamento excluído com sucesso!');
      setTimeout(() => setSuccessMessage(null), 3000);

      await loadItems();
      await loadMovements();
    } catch (error) {
      console.error('Erro ao deletar:', error);
      setError('Erro ao deletar o medicamento. Tente novamente.');
    }
  };

  // ==================== ESTATÍSTICAS ====================
  const statsBySection = useMemo(() => {
    const result: Record<
      InventorySection,
      { total: number; ok: number; warning: number; expired: number; lots: number }
    > = {
      inventory: { total: 0, ok: 0, warning: 0, expired: 0, lots: 0 },
      fronts: { total: 0, ok: 0, warning: 0, expired: 0, lots: 0 },
      kit: { total: 0, ok: 0, warning: 0, expired: 0, lots: 0 },
    };

    items.forEach((item) => {
      const section = result[getInventorySection(item.location, serviceFronts)];
      section.total += item.quantity;
      section[item.status] += item.quantity;
      section.lots += 1;
    });

    return result;
  }, [items, serviceFronts]);
  const stats = useMemo(
    () =>
      sectionItems.reduce(
        (result, item) => {
          result.total += item.quantity;
          result[item.status] += item.quantity;
          return result;
        },
        { total: 0, ok: 0, warning: 0, expired: 0 }
      ),
    [sectionItems]
  );

  // ==================== FILTROS ====================
  const filteredGroups = useMemo(() => {
    return groupedItems.filter((group) => {
      const matchesSearch =
        group.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        group.location.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus =
        filterStatus === 'all' || group.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [groupedItems, searchTerm, filterStatus]);

  // ==================== MOVIMENTAÇÕES FILTRADAS ====================
  const filteredMovements = useMemo(() => {
    return movements.filter((mov) => {
      if (historyFilterType !== 'all' && mov.type !== historyFilterType)
        return false;

      if (historyFilterDestination !== 'all') {
        if (mov.type === 'out') {
          if (mov.destination !== historyFilterDestination) return false;
        } else {
          return false;
        }
      }

      if (historyStartDate) {
        const movDate = new Date(mov.created_at).toISOString().split('T')[0];
        if (movDate < historyStartDate) return false;
      }

      if (historyEndDate) {
        const movDate = new Date(mov.created_at).toISOString().split('T')[0];
        if (movDate > historyEndDate) return false;
      }

      if (historySearchTerm) {
        const searchLower = historySearchTerm.toLowerCase();
        const itemName = (mov.item_name || '').toLowerCase();
        const dest = (mov.destination || '').toLowerCase();
        const batch = (mov.batch || '').toLowerCase();
        if (
          !itemName.includes(searchLower) &&
          !dest.includes(searchLower) &&
          !batch.includes(searchLower)
        )
          return false;
      }

      return true;
    });
  }, [
    movements,
    historyFilterType,
    historyFilterDestination,
    historyStartDate,
    historyEndDate,
    historySearchTerm,
  ]);

  // ==================== ESTATÍSTICAS DO HISTÓRICO ====================
  const historyStats = useMemo(() => {
    const total = movements.length;
    const entries = movements.filter((m) => m.type === 'in').length;
    const exits = movements.filter((m) => m.type === 'out').length;
    const discards = movements.filter((m) => m.type === 'discard').length;

    const itemCount: { [key: string]: number } = {};
    movements.forEach((m) => {
      const key = m.item_id;
      itemCount[key] = (itemCount[key] || 0) + m.quantity;
    });

    const topItems = Object.entries(itemCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, count]) => {
        const item = items.find((i) => i.id === id);
        return { name: item?.name || 'Item removido', count };
      });

    const destCount: { [key: string]: number } = {};
    movements
      .filter((m) => m.type === 'out' && m.destination)
      .forEach((m) => {
        const dest = m.destination!;
        destCount[dest] = (destCount[dest] || 0) + m.quantity;
      });

    const topDestinations = Object.entries(destCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([dest, count]) => ({ dest, count }));

    return { total, entries, exits, discards, topItems, topDestinations };
  }, [movements, items]);

  // ==================== MOVIMENTAÇÕES DO ITEM ====================
  const itemMovements = useMemo(() => {
    if (!selectedItemId) return [];
    return movements.filter((m) => m.item_id === selectedItemId);
  }, [movements, selectedItemId]);

  // ==================== STAT CARD ====================
  const StatCard = ({ icon, value, label, color }: any) => (
    <div
      style={{
        background: colors.bgCard,
        borderRadius: '8px',
        padding: '18px',
        border: `1px solid ${colors.border}`,
        borderLeft: `3px solid ${color}`,
        boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
        display: 'flex',
        alignItems: 'center',
        gap: '14px',
        transition: 'all 0.2s ease',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.08)';
        e.currentTarget.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = '0 1px 2px rgba(0,0,0,0.04)';
        e.currentTarget.style.transform = 'translateY(0)';
      }}
    >
      <div
        style={{
          background: color + '15',
          borderRadius: '8px',
          padding: '10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '20px',
          minWidth: '40px',
          minHeight: '40px',
          color: color,
        }}
      >
        {icon}
      </div>
      <div>
        <div
          style={{
            fontSize: '24px',
            fontWeight: 700,
            color: colors.textPrimary,
          }}
        >
          {value}
        </div>
        <div
          style={{
            fontSize: '11px',
            color: colors.textSecondary,
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
          }}
        >
          {label}
        </div>
      </div>
    </div>
  );

  const canSaveEquipment =
    formName.trim().length > 0 &&
    formEquipmentCertificate.trim().length > 0 &&
    Boolean(formEquipmentCalibrationDate) &&
    Boolean(formEquipmentNextCalibrationDate) &&
    formEquipmentNextCalibrationDate >= formEquipmentCalibrationDate &&
    isValidCertificateFile(formEquipmentCertificateFile) &&
    Number.isInteger(formQuantity) &&
    formQuantity > 0 &&
    Boolean(formLocation.trim());
  const addFormDisabled =
    saving || (formCategory === 'equipamento' && !canSaveEquipment);

  if (loading) {
    return <LoadingIndicator label="Carregando dados..." />;
  }

  // ==================== RENDERIZAÇÃO ====================
  return (
    <div
      style={{
        ...styles.imcContainer,
        background: colors.bgPage,
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        padding: '24px',
        minHeight: '100vh',
      }}
    >
      {/* Mensagens de feedback */}
      {error && (
        <div
          style={{
            background: colors.dangerSoft,
            color: colors.danger,
            padding: '12px 16px',
            borderRadius: '6px',
            marginBottom: '16px',
            border: `1px solid ${colors.danger}33`,
            fontSize: '14px',
          }}
        >
          <i
            className="fas fa-exclamation-circle"
            style={{ marginRight: '8px' }}
          ></i>
          {error}
        </div>
      )}
      {successMessage && (
        <div
          style={{
            background: colors.successSoft,
            color: colors.success,
            padding: '12px 16px',
            borderRadius: '6px',
            marginBottom: '16px',
            border: `1px solid ${colors.success}33`,
            fontSize: '14px',
          }}
        >
          <i className="fas fa-check-circle" style={{ marginRight: '8px' }}></i>
          {successMessage}
        </div>
      )}

      {/* ===== HEADER ===== */}
      <div
        style={{
          background: colors.bgCard,
          borderRadius: '8px',
          padding: '24px 28px',
          marginBottom: '28px',
          border: `1px solid ${colors.border}`,
          boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px',
            marginBottom: '20px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '8px',
                background: colors.primary,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: colors.white,
                fontSize: '18px',
              }}
            >
              <i className="fas fa-prescription-bottle"></i>
            </div>
            <div>
              <h1
                style={{
                  fontSize: '20px',
                  fontWeight: 700,
                  color: colors.textPrimary,
                  margin: 0,
                  letterSpacing: '-0.02em',
                }}
              >
                Controle de Medicamentos
              </h1>
              <p
                style={{
                  fontSize: '13px',
                  color: colors.textSecondary,
                  margin: '2px 0 0 0',
                }}
              >
                Gestão de estoque, validade e movimentações por lote
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              onClick={() => setShowGeneralHistoryModal(true)}
              style={{
                padding: '9px 18px',
                borderRadius: '6px',
                border: `1px solid ${colors.border}`,
                background: colors.white,
                color: colors.textPrimary,
                fontSize: '13px',
                fontWeight: 500,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = colors.bgPage;
                e.currentTarget.style.borderColor = colors.accent;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = colors.white;
                e.currentTarget.style.borderColor = colors.border;
              }}
            >
              <i className="fas fa-history"></i> Histórico Geral
            </button>

            <button
              onClick={() => {
                resetForm();
                setShowAddModal(true);
              }}
              style={{
                padding: '9px 18px',
                borderRadius: '6px',
                border: 'none',
                background: colors.primary,
                color: colors.white,
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'background 0.2s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = colors.primaryDark;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = colors.primary;
              }}
            >
              <i className="fas fa-plus"></i> Adicionar
            </button>
          </div>
        </div>
      </div>

      {/* ===== CARDS DE ESTATÍSTICAS ===== */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <StatCard
          icon={<i className="fas fa-boxes"></i>}
          value={stats.total}
          label="Total de Itens"
          color={colors.accent}
        />
        <StatCard
          icon={<i className="fas fa-check-circle"></i>}
          value={stats.ok}
          label="Válidos"
          color={colors.success}
        />
        <StatCard
          icon={<i className="fas fa-clock"></i>}
          value={stats.warning}
          label="Próximos ao Venc."
          color={colors.warning}
        />
        <StatCard
          icon={<i className="fas fa-times-circle"></i>}
          value={stats.expired}
          label="Vencidos"
          color={colors.danger}
        />
      </div>

      <div
        role="tablist"
        aria-label="Seções do controle de medicamentos"
        style={{
          display: 'flex',
          gap: '8px',
          flexWrap: 'wrap',
          marginBottom: '16px',
        }}
      >
        {([
          {
            id: 'inventory',
            label: 'Inventário da base',
            total: statsBySection.inventory.total,
          },
          {
            id: 'fronts',
            label: 'Frentes de serviço',
            total: statsBySection.fronts.total,
          },
          {
            id: 'kit',
            label: 'Kit de emergência da base',
            total: statsBySection.kit.total,
          },
        ] as const).map((section) => (
          <button
            key={section.id}
            role="tab"
            aria-selected={activeSection === section.id}
            onClick={() => setActiveSection(section.id)}
            style={{
              padding: '10px 14px',
              border: `1px solid ${
                activeSection === section.id ? colors.primary : colors.border
              }`,
              background:
                activeSection === section.id ? colors.accentSoft : colors.white,
              color: colors.textPrimary,
              fontSize: '13px',
              fontWeight: activeSection === section.id ? 700 : 500,
              cursor: 'pointer',
            }}
          >
            {section.label} ({section.total})
          </button>
        ))}
      </div>

      {activeSection === 'fronts' && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            marginBottom: '16px',
            padding: '12px 16px',
            background: colors.bgCard,
            border: `1px solid ${colors.border}`,
          }}
        >
          <label
            htmlFor="service-front-filter"
            style={{ color: colors.textPrimary, fontSize: '13px', fontWeight: 600 }}
          >
            Filtrar frente:
          </label>
          <select
            id="service-front-filter"
            value={selectedFrontFilter}
            onChange={(e) => setSelectedFrontFilter(e.target.value)}
            style={{
              flex: 1,
              maxWidth: '360px',
              padding: '9px 12px',
              border: `1px solid ${colors.border}`,
              background: colors.white,
              color: colors.textPrimary,
              fontSize: '14px',
            }}
          >
            <option value="all">Todas as frentes</option>
            {serviceFronts
              .filter((front) => front !== 'Outro')
              .map((front) => (
                <option key={front} value={front}>
                  {front}
                </option>
              ))}
          </select>
        </div>
      )}

      {sectionItems.some(
        (item) =>
          item.category === 'medicamento' &&
          item.quantity > 0 &&
          isExpiryRestricted(item.expiryDate)
      ) && (
        <div
          role="alert"
          style={{
            background: colors.warningSoft,
            color: colors.textPrimary,
            padding: '12px 16px',
            marginBottom: '16px',
            border: `1px solid ${colors.warning}`,
            fontSize: '14px',
          }}
        >
          <i
            className="fas fa-triangle-exclamation"
            aria-hidden="true"
            style={{ marginRight: '8px' }}
          />
          {EXPIRY_WARNING_MESSAGE}
        </div>
      )}

      {/* ===== FILTROS E BUSCA ===== */}
      <div
        style={{
          display: 'flex',
          gap: '12px',
          marginBottom: '20px',
          flexWrap: 'wrap',
          alignItems: 'center',
          background: colors.bgCard,
          padding: '16px 20px',
          borderRadius: '8px',
          border: `1px solid ${colors.border}`,
        }}
      >
        <input
          ref={inputRef}
          type="text"
          placeholder="Buscar por nome, lote ou localização..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{
            flex: 1,
            minWidth: '180px',
            padding: '10px 14px',
            borderRadius: '6px',
            border: `1px solid ${colors.border}`,
            fontSize: '14px',
            outline: 'none',
            transition: 'border-color 0.2s ease',
            background: colors.white,
          }}
          onFocus={(e) => {
            e.currentTarget.style.borderColor = colors.accent;
          }}
          onBlur={(e) => {
            e.currentTarget.style.borderColor = colors.border;
          }}
        />
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as any)}
          style={{
            padding: '10px 14px',
            borderRadius: '6px',
            border: `1px solid ${colors.border}`,
            fontSize: '14px',
            background: colors.white,
            cursor: 'pointer',
            outline: 'none',
            color: colors.textPrimary,
          }}
        >
          <option value="all">Todos os Status</option>
          <option value="ok">OK</option>
          <option value="warning">Próximo ao Venc.</option>
          <option value="expired">Vencido</option>
        </select>
      </div>

      {/* ===== LISTA DE MEDICAMENTOS ===== */}
      <div
        style={{
          background: colors.bgCard,
          borderRadius: '8px',
          padding: '20px',
          border: `1px solid ${colors.border}`,
          boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
        }}
      >
        <h3
          style={{
            fontSize: '15px',
            fontWeight: 700,
            color: colors.textPrimary,
            margin: '0 0 16px 0',
          }}
        >
          <i
            className="fas fa-list"
            style={{ color: colors.accent, marginRight: '8px' }}
          ></i>
          Lista de Medicamentos
          <span
            style={{
              fontSize: '12px',
              color: colors.textSecondary,
              fontWeight: 400,
              marginLeft: '8px',
            }}
          >
            (agrupados por nome + lote)
          </span>
        </h3>

        {filteredGroups.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '40px',
              color: colors.textSecondary,
            }}
          >
            <i
              className="fas fa-inbox"
              style={{
                fontSize: '24px',
                display: 'block',
                marginBottom: '8px',
              }}
            ></i>
            Nenhum medicamento encontrado
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {filteredGroups.map((group) => {
              const statusStyle = STATUS_CONFIG[group.status];
              const isExpired = group.status === 'expired';

              return (
                <div
                  key={group.name}
                  style={{
                    background: colors.bgPage,
                    borderRadius: '8px',
                    padding: '16px',
                    border: isExpired
                      ? `1px solid ${colors.danger}33`
                      : '1px solid transparent',
                    transition: 'all 0.3s ease',
                  }}
                >
                  {/* Cabeçalho do grupo */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '12px',
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span
                          style={{
                            fontSize: '16px',
                            fontWeight: 700,
                            color: colors.textPrimary,
                          }}
                        >
                          {group.name}
                        </span>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 10px',
                            borderRadius: '12px',
                            fontSize: '11px',
                            fontWeight: 600,
                            background: statusStyle.background,
                            color: statusStyle.color,
                          }}
                        >
                          {statusStyle.label}
                        </span>
                        <span
                          style={{
                            fontSize: '13px',
                            color: colors.textSecondary,
                          }}
                        >
                          <i
                            className="fas fa-map-marker-alt"
                            style={{ marginRight: '4px' }}
                          ></i>
                          {group.location}
                        </span>
                        <span
                          style={{
                            fontSize: '13px',
                            fontWeight: 600,
                            color: colors.textPrimary,
                          }}
                        >
                          Total: {group.totalQuantity}
                        </span>
                        <span
                          style={{
                            fontSize: '11px',
                            color: colors.textSecondary,
                            background: colors.border,
                            padding: '2px 8px',
                            borderRadius: '4px',
                          }}
                        >
                          {group.batches.length} lote(s)
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Lista de Lotes */}
                  <div
                    style={{ display: 'grid', gap: '8px', paddingLeft: '16px' }}
                  >
                    {group.batches.map((batch) => {
                      const batchStatus = STATUS_CONFIG[batch.status];
                      const daysLeft = getDaysUntilExpiry(batch.expiryDate);
                      const isBatchExpired = batch.status === 'expired';

                      return (
                        <div
                          key={batch.batch}
                          style={{
                            background: isBatchExpired
                              ? colors.dangerSoft
                              : colors.bgCard,
                            borderRadius: '6px',
                            padding: '12px 16px',
                            border: `1px solid ${
                              isBatchExpired
                                ? colors.danger + '33'
                                : colors.border
                            }`,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '8px',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '12px',
                              flexWrap: 'wrap',
                            }}
                          >
                            {group.category !== 'equipamento' && (
                            <span
                              style={{
                                fontSize: '12px',
                                fontWeight: 600,
                                color: colors.accent,
                                background: colors.accentSoft,
                                padding: '2px 10px',
                                borderRadius: '4px',
                              }}
                            >
                              <i
                                className="fas fa-tag"
                                style={{ marginRight: '4px' }}
                              ></i>
                              {batch.batch === 'sem_lote'
                                ? 'Sem lote'
                                : batch.batch}
                            </span>
                            )}
                            <span
                              style={{
                                fontSize: '13px',
                                fontWeight: 600,
                                color: colors.textPrimary,
                              }}
                            >
                              Qtd: {batch.totalQuantity}
                            </span>
                            {group.category === 'equipamento' &&
                              batch.items[0] && (
                                <span
                                  style={{
                                    fontSize: '12px',
                                    color: colors.textSecondary,
                                  }}
                                >
                                  Certificado:{' '}
                                  {batch.items[0].certificado_calibracao || '-'}
                                  {' • '}Calibragem:{' '}
                                  {formatDate(batch.items[0].data_calibragem || '')}
                                  {' • '}Próxima:{' '}
                                  {formatDate(
                                    batch.items[0].data_proxima_calibracao || ''
                                  )}
                                  {batch.items[0].certificado_url && (
                                    <>
                                      {' • '}
                                      <a
                                        href={batch.items[0].certificado_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        style={{ color: colors.accent }}
                                      >
                                        Abrir certificado
                                      </a>
                                    </>
                                  )}
                                </span>
                              )}
                            {group.category !== 'equipamento' && (
                            <span
                              style={{
                                fontSize: '12px',
                                color: colors.textSecondary,
                              }}
                            >
                              <i
                                className="fas fa-calendar-alt"
                                style={{ marginRight: '4px' }}
                              ></i>
                              {formatDate(batch.expiryDate)}
                            </span>
                            )}
                            {daysLeft <= EXPIRY_WARNING_DAYS && daysLeft >= 0 && (
                              <span
                                style={{
                                  fontSize: '12px',
                                  color: colors.warning,
                                  background: colors.warningSoft,
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                }}
                              >
                                <i className="fas fa-triangle-exclamation" aria-hidden="true" style={{ marginRight: 4 }} />
                                Vence em {daysLeft} dias
                              </span>
                            )}
                            {daysLeft < 0 && (
                              <span
                                style={{
                                  fontSize: '12px',
                                  color: colors.danger,
                                  background: colors.dangerSoft,
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                }}
                              >
                                <i className="fas fa-circle-xmark" aria-hidden="true" style={{ marginRight: 4 }} />
                                Vencido há {Math.abs(daysLeft)} dias
                              </span>
                            )}
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '2px 10px',
                                borderRadius: '12px',
                                fontSize: '11px',
                                fontWeight: 600,
                                background: batchStatus.background,
                                color: batchStatus.color,
                              }}
                            >
                              {batchStatus.label}
                            </span>
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              gap: '6px',
                              flexWrap: 'wrap',
                            }}
                          >
                            {batch.items.map((item) => (
                              <div
                                key={item.id}
                                style={{ display: 'flex', gap: '4px' }}
                              >
                                <button
                                  onClick={() => {
                                    setSelectedItemId(item.id);
                                    setSelectedBatch(item.batch || null);
                                    setOutputAction(
                                      isExpiryRestricted(item.expiryDate)
                                        ? 'discard'
                                        : 'send'
                                    );
                                    setOutputQuantity(1);
                                    setOutputDestination('');
                                    setOutputBatch(item.batch || '');
                                    setOutputNotes('');
                                    setShowOutputModal(true);
                                  }}
                                  disabled={item.quantity <= 0}
                                  style={{
                                    padding: '4px 12px',
                                    background:
                                      item.quantity > 0
                                        ? colors.orange
                                        : colors.textMuted,
                                    color: colors.white,
                                    border: 'none',
                                    borderRadius: '4px',
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    cursor:
                                      item.quantity > 0
                                        ? 'pointer'
                                        : 'not-allowed',
                                    transition: 'all 0.2s ease',
                                  }}
                                  onMouseEnter={(e) => {
                                    if (item.quantity > 0) {
                                      e.currentTarget.style.background =
                                        colors.orange + 'dd';
                                    }
                                  }}
                                  onMouseLeave={(e) => {
                                    if (item.quantity > 0) {
                                      e.currentTarget.style.background =
                                        colors.orange;
                                    }
                                  }}
                                >
                                  <i className="fas fa-arrow-right"></i>{' '}
                                  {item.quantity}
                                </button>
                                <button
                                  onClick={() => {
                                    setSelectedItemId(item.id);
                                    setShowHistoryModal(true);
                                  }}
                                  style={{
                                    padding: '4px 12px',
                                    background: colors.accent,
                                    color: colors.white,
                                    border: 'none',
                                    borderRadius: '4px',
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    transition: 'all 0.2s ease',
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.background =
                                      colors.accentHover;
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.background =
                                      colors.accent;
                                  }}
                                >
                                  <i className="fas fa-history"></i>
                                </button>
                                <button
                                  onClick={() => handleDeleteItem(item.id)}
                                  style={{
                                    padding: '4px 12px',
                                    background: colors.danger,
                                    color: colors.white,
                                    border: 'none',
                                    borderRadius: '4px',
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    transition: 'all 0.2s ease',
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.background =
                                      colors.danger + 'dd';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.background =
                                      colors.danger;
                                  }}
                                >
                                  <i className="fas fa-trash-alt"></i>
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ==================== MODAIS (mantidos os mesmos) ==================== */}
      {/* Os modais permanecem idênticos ao original, apenas com estilos ajustados */}
      {/* Para evitar repetição excessiva, mantive a estrutura original dos modais */}

      {showAddModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15,23,42,0.5)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backdropFilter: 'blur(4px)',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowAddModal(false);
              setError(null);
              resetForm();
            }
          }}
        >
          <div
            style={{
              background: colors.bgCard,
              borderRadius: '8px',
              padding: '28px',
              maxWidth: '520px',
              width: '90%',
              maxHeight: '85vh',
              overflowY: 'auto',
              boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
              border: `1px solid ${colors.border}`,
            }}
          >
            <h2
              style={{
                marginBottom: '8px',
                fontSize: '22px',
                fontWeight: 700,
                color: colors.textPrimary,
              }}
            >
              <i
                className="fas fa-plus-circle"
                style={{ color: colors.accent, marginRight: '8px' }}
              ></i>
              {formCategory === 'equipamento'
                ? 'Adicionar Equipamento'
                : isExistingMedication
                ? 'Adicionar Novo Lote'
                : 'Adicionar Medicamento'}
            </h2>
            <p
              style={{
                marginBottom: '20px',
                fontSize: '14px',
                color: colors.textSecondary,
              }}
            >
              {formCategory === 'equipamento'
                ? 'Informe os dados de calibração do equipamento:'
                : isExistingMedication
                ? `Adicione um novo lote para "${formName}"`
                : 'Preencha os dados do novo medicamento:'}
            </p>

            {formCategory === 'medicamento' && (
            <div style={{ marginBottom: '16px' }}>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 600,
                  fontSize: '13px',
                  color: colors.textPrimary,
                }}
              >
                Medicamento *
              </label>
              <select
                value={formCategory === 'medicamento' ? formName : ''}
                onChange={(e) => handleMedicationSelect(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '14px',
                  background: colors.white,
                  color: colors.textPrimary,
                }}
              >
                <option value="">Selecione um medicamento cadastrado</option>
                {MEDICATION_CATALOG.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            )}

            {/* Restante do modal mantido igual, apenas com cores ajustadas */}
            {/* Os campos do formulário permanecem idênticos */}

            {isExistingMedication && (
              <div
                style={{
                  marginBottom: '16px',
                  padding: '8px 12px',
                  background: colors.accentSoft,
                  borderRadius: '6px',
                  border: `1px solid ${colors.accent}33`,
                  fontSize: '13px',
                  color: colors.accent,
                }}
              >
                <strong><i className="fas fa-circle-info" aria-hidden="true" style={{ marginRight: 6 }} />Adicionando novo lote:</strong> Preencha os dados
                abaixo para adicionar um novo lote a este medicamento.
              </div>
            )}

            {formCategory !== 'medicamento' && (
              <div style={{ marginBottom: '14px' }}>
                <label
                  style={{
                    display: 'block',
                    marginBottom: '6px',
                    fontWeight: 600,
                    fontSize: '13px',
                    color: colors.textPrimary,
                  }}
                >
                  {formCategory === 'equipamento'
                    ? 'Nome do Equipamento *'
                    : 'Nome do item *'}
                </label>
                <input
                  type="text"
                  placeholder="Nome do equipamento ou consumível"
                  value={formName}
                  onChange={(e) => {
                    setFormName(e.target.value);
                    setIsExistingMedication(
                      formCategory === 'medicamento' &&
                      items.some(
                        (item) =>
                          item.name === e.target.value &&
                          item.location === formLocation
                      )
                    );
                  }}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '6px',
                    border: `1px solid ${colors.border}`,
                    fontSize: '14px',
                    outline: 'none',
                    transition: 'border-color 0.2s ease',
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = colors.accent;
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = colors.border;
                  }}
                />
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '14px',
              }}
            >
              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: '6px',
                    fontWeight: 600,
                    fontSize: '13px',
                    color: colors.textPrimary,
                  }}
                >
                  Categoria
                </label>
                <select
                  value={formCategory}
                  onChange={(e) => {
                    setFormCategory(e.target.value);
                    setFormName('');
                    setFormExpiryDate('');
                    setFormBatch('');
                    setFormEquipmentCertificate('');
                    setFormEquipmentCertificateFile(null);
                    setFormEquipmentCalibrationDate(
                      new Date().toISOString().split('T')[0]
                    );
                    setFormEquipmentNextCalibrationDate('');
                    setIsExistingMedication(false);
                  }}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '6px',
                    border: `1px solid ${colors.border}`,
                    fontSize: '14px',
                    background: colors.white,
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: '6px',
                    fontWeight: 600,
                    fontSize: '13px',
                    color: colors.textPrimary,
                  }}
                >
                  Quantidade *
                </label>
                <input
                  type="number"
                  min="1"
                  value={formQuantity}
                  onChange={(e) =>
                    setFormQuantity(parseInt(e.target.value) || 1)
                  }
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '6px',
                    border: `1px solid ${colors.border}`,
                    fontSize: '14px',
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            {formCategory === 'equipamento' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '14px',
                  marginTop: '14px',
                }}
              >
                <div>
                  <label
                    style={{
                      display: 'block',
                      marginBottom: '6px',
                      fontWeight: 600,
                      fontSize: '13px',
                      color: colors.textPrimary,
                    }}
                  >
                    Certificado *
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Cert-2024-001"
                    value={formEquipmentCertificate}
                    onChange={(e) =>
                      setFormEquipmentCertificate(e.target.value)
                    }
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: `1px solid ${colors.border}`,
                      fontSize: '14px',
                    }}
                  />
                </div>
                <div>
                  <label
                    style={{
                      display: 'block',
                      marginBottom: '6px',
                      fontWeight: 600,
                      fontSize: '13px',
                      color: colors.textPrimary,
                    }}
                  >
                    Anexar documento do certificado *
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    onChange={(e) =>
                      setFormEquipmentCertificateFile(
                        e.currentTarget.files?.[0] || null
                      )
                    }
                    style={{
                      width: '100%',
                      padding: '8px',
                      border: `1px solid ${colors.border}`,
                      fontSize: '13px',
                      background: colors.white,
                    }}
                  />
                  <small
                    style={{
                      display: 'block',
                      marginTop: '4px',
                      color: formEquipmentCertificateFile &&
                        !isValidCertificateFile(formEquipmentCertificateFile)
                        ? colors.danger
                        : colors.textSecondary,
                    }}
                  >
                    {formEquipmentCertificateFile
                      ? isValidCertificateFile(formEquipmentCertificateFile)
                        ? formEquipmentCertificateFile.name
                        : 'Use PDF, JPG ou PNG com até 20 MB.'
                      : 'PDF, JPG ou PNG — até 20 MB.'}
                  </small>
                </div>
                <div>
                  <label
                    style={{
                      display: 'block',
                      marginBottom: '6px',
                      fontWeight: 600,
                      fontSize: '13px',
                      color: colors.textPrimary,
                    }}
                  >
                    Data da Calibragem *
                  </label>
                  <input
                    type="date"
                    value={formEquipmentCalibrationDate}
                    onChange={(e) =>
                      setFormEquipmentCalibrationDate(e.target.value)
                    }
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: `1px solid ${colors.border}`,
                      fontSize: '14px',
                    }}
                  />
                </div>
                <div>
                  <label
                    style={{
                      display: 'block',
                      marginBottom: '6px',
                      fontWeight: 600,
                      fontSize: '13px',
                      color: colors.textPrimary,
                    }}
                  >
                    Próxima Calibração *
                  </label>
                  <input
                    type="date"
                    value={formEquipmentNextCalibrationDate}
                    onChange={(e) =>
                      setFormEquipmentNextCalibrationDate(e.target.value)
                    }
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: `1px solid ${colors.border}`,
                      fontSize: '14px',
                    }}
                  />
                </div>
              </div>
            )}

            {formCategory !== 'equipamento' && (
            <div style={{ marginTop: '14px' }}>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 600,
                  fontSize: '13px',
                  color: colors.textPrimary,
                }}
              >
                Data de Validade *
              </label>
              <input
                type="date"
                value={formExpiryDate}
                onChange={(e) => setFormExpiryDate(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '14px',
                  outline: 'none',
                }}
              />
            </div>
            )}

            {formCategory !== 'equipamento' && (
            <div style={{ marginTop: '14px' }}>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 600,
                  fontSize: '13px',
                  color: colors.textPrimary,
                }}
              >
                Número do Lote
              </label>
              <input
                type="text"
                placeholder="Ex: LOTE-2024-001"
                value={formBatch}
                onChange={(e) => setFormBatch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '14px',
                  outline: 'none',
                }}
              />
              <small
                style={{
                  fontSize: '11px',
                  color: colors.textSecondary,
                  display: 'block',
                  marginTop: '4px',
                }}
              >
                {isExistingMedication
                  ? 'Use um lote diferente dos existentes para este medicamento'
                  : 'Se deixar em branco, será considerado "Sem lote"'}
              </small>
            </div>
            )}

            <div style={{ marginTop: '14px' }}>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 600,
                  fontSize: '13px',
                  color: colors.textPrimary,
                }}
              >
                Localização *
              </label>
              <select
                value={formLocation}
                onChange={(e) => setFormLocation(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '14px',
                  background: colors.white,
                  color: colors.textPrimary,
                }}
              >
                <option value={BASE_INVENTORY_LOCATION}>
                  Inventário da base
                </option>
                <option value={BASE_EMERGENCY_KIT_LOCATION}>
                  Kit de emergência da base
                </option>
                {serviceFronts
                  .filter((front) => front !== 'Outro')
                  .map((front) => (
                    <option key={front} value={front}>
                      {front}
                    </option>
                  ))}
              </select>
            </div>

            <div style={{ marginTop: '14px' }}>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 600,
                  fontSize: '13px',
                  color: colors.textPrimary,
                }}
              >
                Observações
              </label>
              <textarea
                placeholder="Notas adicionais..."
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '14px',
                  minHeight: '60px',
                  fontFamily: 'inherit',
                  outline: 'none',
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '12px', marginTop: '20px' }}>
              <button
                onClick={handleAddItem}
                disabled={addFormDisabled}
                style={{
                  flex: 1,
                  padding: '12px',
                  background: addFormDisabled
                    ? colors.textMuted
                    : isExistingMedication
                    ? colors.accent
                    : colors.primary,
                  color: colors.white,
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: addFormDisabled ? 'not-allowed' : 'pointer',
                  transition: 'background 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  if (!addFormDisabled) {
                    e.currentTarget.style.background = isExistingMedication
                      ? colors.accentHover
                      : colors.primaryDark;
                  }
                }}
                onMouseLeave={(e) => {
                  if (!addFormDisabled) {
                    e.currentTarget.style.background = isExistingMedication
                      ? colors.accent
                      : colors.primary;
                  }
                }}
              >
                {saving
                  ? 'Salvando...'
                  : formCategory === 'equipamento'
                  ? 'Salvar Equipamento'
                  : isExistingMedication
                  ? 'Adicionar Lote'
                  : 'Adicionar'}
              </button>
              <button
                onClick={() => {
                  setShowAddModal(false);
                  setError(null);
                  resetForm();
                }}
                style={{
                  flex: 1,
                  padding: '12px',
                  background: 'transparent',
                  color: colors.danger,
                  border: `1px solid ${colors.danger}`,
                  borderRadius: '6px',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = colors.dangerSoft;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL SAÍDA ===== */}
      {showOutputModal && selectedItemId && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15,23,42,0.5)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backdropFilter: 'blur(4px)',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowOutputModal(false);
              setError(null);
            }
          }}
        >
          <div
            style={{
              background: colors.bgCard,
              borderRadius: '8px',
              padding: '28px',
              maxWidth: '480px',
              width: '90%',
              boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
              border: `1px solid ${colors.border}`,
            }}
          >
            <h2
              style={{
                marginBottom: '8px',
                fontSize: '22px',
                fontWeight: 700,
                color: colors.textPrimary,
              }}
            >
              <i
                className="fas fa-arrow-right"
                style={{ color: colors.orange, marginRight: '8px' }}
              ></i>
              Registrar Saída
            </h2>
            <p
              style={{
                marginBottom: '20px',
                fontSize: '14px',
                color: colors.textSecondary,
              }}
            >
              Informe os dados da saída do medicamento:
            </p>

            {items.find((i) => i.id === selectedItemId) && (
              <div
                style={{
                  background: colors.accentSoft,
                  borderRadius: '6px',
                  padding: '14px',
                  marginBottom: '20px',
                  borderLeft: `3px solid ${colors.accent}`,
                }}
              >
                <div style={{ fontSize: '13px', color: colors.textSecondary }}>
                  <strong style={{ color: colors.textPrimary }}>
                    Medicamento:
                  </strong>{' '}
                  {items.find((i) => i.id === selectedItemId)?.name}
                </div>
                <div
                  style={{
                    fontSize: '13px',
                    color: colors.textSecondary,
                    marginTop: '4px',
                  }}
                >
                  <strong style={{ color: colors.textPrimary }}>Lote:</strong>{' '}
                  {items.find((i) => i.id === selectedItemId)?.batch ||
                    'Sem lote'}
                </div>
                <div
                  style={{
                    fontSize: '13px',
                    color: colors.textSecondary,
                    marginTop: '4px',
                  }}
                >
                  <strong style={{ color: colors.textPrimary }}>
                    Estoque atual:
                  </strong>{' '}
                  {items.find((i) => i.id === selectedItemId)?.quantity}
                </div>
                <div
                  style={{
                    fontSize: '13px',
                    color: colors.textSecondary,
                    marginTop: '4px',
                  }}
                >
                  <strong style={{ color: colors.textPrimary }}>
                    Validade:
                  </strong>{' '}
                  {formatDate(
                    items.find((i) => i.id === selectedItemId)?.expiryDate || ''
                  )}
                </div>
              </div>
            )}

            <div style={{ marginBottom: '14px' }}>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 600,
                  fontSize: '13px',
                  color: colors.textPrimary,
                }}
              >
                Tipo de saída *
              </label>
              <select
                value={outputAction}
                onChange={(e) =>
                  setOutputAction(e.target.value as 'send' | 'discard')
                }
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '14px',
                  background: colors.white,
                  color: colors.textPrimary,
                }}
              >
                <option
                  value="send"
                  disabled={isExpiryRestricted(
                    items.find((i) => i.id === selectedItemId)?.expiryDate || ''
                  )}
                >
                  Enviar para frente de serviço
                </option>
                <option
                  value="discard"
                  disabled={
                    !isExpiryRestricted(
                      items.find((i) => i.id === selectedItemId)?.expiryDate ||
                        ''
                    )
                  }
                >
                  Descarte
                </option>
              </select>
              {isExpiryRestricted(
                items.find((i) => i.id === selectedItemId)?.expiryDate || ''
              ) && (
                <p
                  role="alert"
                  style={{
                    color: colors.danger,
                    fontSize: '13px',
                    margin: '8px 0 0',
                  }}
                >
                  {EXPIRY_WARNING_MESSAGE}
                </p>
              )}
            </div>

            <div style={{ marginBottom: '14px' }}>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 600,
                  fontSize: '13px',
                  color: colors.textPrimary,
                }}
              >
                Quantidade *
              </label>
              <input
                type="number"
                min="1"
                max={items.find((i) => i.id === selectedItemId)?.quantity || 1}
                value={outputQuantity}
                onChange={(e) =>
                  setOutputQuantity(parseInt(e.target.value) || 1)
                }
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '14px',
                  outline: 'none',
                }}
              />
            </div>

            {outputAction === 'send' && (
              <>
                <div style={{ marginBottom: '14px' }}>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 600,
                  fontSize: '13px',
                  color: colors.textPrimary,
                }}
              >
                Número do Lote
              </label>
              <input
                type="text"
                placeholder="Ex: LOTE-2024-001"
                value={outputBatch}
                onChange={(e) => setOutputBatch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '14px',
                  outline: 'none',
                }}
              />
                </div>

                <div style={{ marginBottom: '14px' }}>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 600,
                  fontSize: '13px',
                  color: colors.textPrimary,
                }}
              >
                Frente de Serviço (Destino) *
              </label>
              <select
                value={outputDestination}
                onChange={(e) => setOutputDestination(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '14px',
                  background: colors.white,
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                <option value="">Selecione...</option>
                {serviceFronts
                  .filter((front) => front !== 'Outro')
                  .map((front) => (
                    <option key={front} value={front}>
                      {front}
                    </option>
                  ))}
              </select>
                </div>
              </>
            )}

            <div style={{ marginBottom: '14px' }}>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 600,
                  fontSize: '13px',
                  color: colors.textPrimary,
                }}
              >
                Observações
              </label>
              <textarea
                placeholder="Motivo da saída, observações..."
                value={outputNotes}
                onChange={(e) => setOutputNotes(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '14px',
                  minHeight: '60px',
                  fontFamily: 'inherit',
                  outline: 'none',
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '12px', marginTop: '20px' }}>
              <button
                onClick={handleOutput}
                disabled={saving}
                style={{
                  flex: 1,
                  padding: '12px',
                  background: saving ? colors.textMuted : colors.orange,
                  color: colors.white,
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: saving ? 'not-allowed' : 'pointer',
                  transition: 'background 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  if (!saving)
                    e.currentTarget.style.background = colors.orange + 'dd';
                }}
                onMouseLeave={(e) => {
                  if (!saving) e.currentTarget.style.background = colors.orange;
                }}
              >
                {saving
                  ? 'Salvando...'
                  : outputAction === 'discard'
                  ? 'Confirmar Descarte'
                  : 'Confirmar Envio'}
              </button>
              <button
                onClick={() => {
                  setShowOutputModal(false);
                  setError(null);
                }}
                style={{
                  flex: 1,
                  padding: '12px',
                  background: 'transparent',
                  color: colors.danger,
                  border: `1px solid ${colors.danger}`,
                  borderRadius: '6px',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = colors.dangerSoft;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL HISTÓRICO INDIVIDUAL ===== */}
      {showHistoryModal && selectedItemId && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15,23,42,0.5)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backdropFilter: 'blur(4px)',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowHistoryModal(false);
              setSelectedItemId(null);
            }
          }}
        >
          <div
            style={{
              background: colors.bgCard,
              borderRadius: '8px',
              padding: '28px',
              maxWidth: '650px',
              width: '90%',
              maxHeight: '80vh',
              overflowY: 'auto',
              boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
              border: `1px solid ${colors.border}`,
            }}
          >
            <h2
              style={{
                marginBottom: '8px',
                fontSize: '22px',
                fontWeight: 700,
                color: colors.textPrimary,
              }}
            >
              <i
                className="fas fa-history"
                style={{ color: colors.accent, marginRight: '8px' }}
              ></i>
              Histórico de Movimentações
            </h2>
            {items.find((i) => i.id === selectedItemId) && (
              <p
                style={{
                  marginBottom: '20px',
                  fontSize: '14px',
                  color: colors.textSecondary,
                }}
              >
                Medicamento:{' '}
                <strong style={{ color: colors.textPrimary }}>
                  {items.find((i) => i.id === selectedItemId)?.name}
                </strong>
                {' • '}Lote:{' '}
                <strong style={{ color: colors.textPrimary }}>
                  {items.find((i) => i.id === selectedItemId)?.batch ||
                    'Sem lote'}
                </strong>
                {' • '}Estoque:{' '}
                <strong style={{ color: colors.textPrimary }}>
                  {items.find((i) => i.id === selectedItemId)?.quantity}
                </strong>
              </p>
            )}

            {itemMovements.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '40px',
                  color: colors.textSecondary,
                }}
              >
                <i
                  className="fas fa-inbox"
                  style={{
                    fontSize: '24px',
                    display: 'block',
                    marginBottom: '8px',
                  }}
                ></i>
                Nenhuma movimentação registrada.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '10px' }}>
                {itemMovements.map((mov) => (
                  <div
                    key={mov.id}
                    style={{
                      background:
                        mov.type === 'in'
                          ? colors.successSoft
                          : mov.type === 'discard'
                          ? colors.dangerSoft
                          : colors.orangeSoft,
                      borderRadius: '6px',
                      padding: '14px',
                      borderLeft: `4px solid ${
                        mov.type === 'in'
                          ? colors.success
                          : mov.type === 'discard'
                          ? colors.danger
                          : colors.orange
                      }`,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '8px',
                      }}
                    >
                      <div>
                        <span
                          style={{
                            fontWeight: 600,
                            color: colors.textPrimary,
                          }}
                        >
                          {mov.type === 'in' ? (
                            <>
                              <i
                                className="fas fa-arrow-down"
                                style={{ color: colors.success }}
                              ></i>{' '}
                              Entrada
                            </>
                          ) : mov.type === 'discard' ? (
                            <>
                              <i
                                className="fas fa-trash"
                                style={{ color: colors.danger }}
                              ></i>{' '}
                              Descarte
                            </>
                          ) : (
                            <>
                              <i
                                className="fas fa-arrow-up"
                                style={{ color: colors.orange }}
                              ></i>{' '}
                              Saída
                            </>
                          )}
                        </span>
                        <span
                          style={{
                            marginLeft: '10px',
                            fontSize: '13px',
                            color: colors.textSecondary,
                          }}
                        >
                          {mov.quantity} unidade(s)
                        </span>
                        {mov.destination && (
                          <span
                            style={{
                              marginLeft: '10px',
                              fontSize: '12px',
                              color: colors.orange,
                              background: colors.orangeSoft,
                              padding: '2px 8px',
                              borderRadius: '4px',
                            }}
                          >
                            → {mov.destination}
                          </span>
                        )}
                        {mov.batch && (
                          <span
                            style={{
                              marginLeft: '10px',
                              fontSize: '11px',
                              background: colors.accentSoft,
                              padding: '2px 8px',
                              borderRadius: '4px',
                              color: colors.accent,
                              fontWeight: 600,
                            }}
                          >
                            <i className="fas fa-tag"></i> {mov.batch}
                          </span>
                        )}
                      </div>
                      <span
                        style={{
                          fontSize: '11px',
                          color: colors.textSecondary,
                        }}
                      >
                        {formatDateTime(mov.created_at)}
                      </span>
                    </div>
                    {mov.notes && (
                      <div
                        style={{
                          marginTop: '6px',
                          fontSize: '12px',
                          color: colors.textSecondary,
                        }}
                      >
                        <i className="fas fa-note-sticky" aria-hidden="true" style={{ marginRight: 4 }} />
                        {mov.notes}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div
              style={{
                marginTop: '20px',
                display: 'flex',
                justifyContent: 'flex-end',
              }}
            >
              <button
                onClick={() => {
                  setShowHistoryModal(false);
                  setSelectedItemId(null);
                }}
                style={{
                  padding: '10px 24px',
                  background: colors.primary,
                  color: colors.white,
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'background 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = colors.primaryDark;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = colors.primary;
                }}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL HISTÓRICO GERAL ===== */}
      {showGeneralHistoryModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15,23,42,0.5)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backdropFilter: 'blur(4px)',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowGeneralHistoryModal(false);
              setHistoryFilterType('all');
              setHistoryFilterDestination('all');
              setHistoryStartDate('');
              setHistoryEndDate('');
              setHistorySearchTerm('');
            }
          }}
        >
          <div
            style={{
              background: colors.bgCard,
              borderRadius: '8px',
              padding: '28px',
              maxWidth: '900px',
              width: '95%',
              maxHeight: '90vh',
              overflow: 'auto',
              boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
              border: `1px solid ${colors.border}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '20px',
              }}
            >
              <div>
                <h2
                  style={{
                    margin: 0,
                    fontSize: '22px',
                    fontWeight: 700,
                    color: colors.textPrimary,
                  }}
                >
                  <i
                    className="fas fa-chart-bar"
                    style={{ color: colors.accent, marginRight: '8px' }}
                  ></i>
                  Histórico Geral de Movimentações
                </h2>
                <p
                  style={{
                    margin: '4px 0 0 0',
                    fontSize: '13px',
                    color: colors.textSecondary,
                  }}
                >
                  Total de {historyStats.total} movimentações registradas
                </p>
              </div>
              <button
                onClick={() => {
                  setShowGeneralHistoryModal(false);
                  setHistoryFilterType('all');
                  setHistoryFilterDestination('all');
                  setHistoryStartDate('');
                  setHistoryEndDate('');
                  setHistorySearchTerm('');
                }}
                style={{
                  background: colors.danger,
                  color: colors.white,
                  padding: '8px 16px',
                  borderRadius: '6px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: 600,
                  transition: 'background 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = colors.danger + 'dd';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = colors.danger;
                }}
              >
                Fechar
              </button>
            </div>

            {/* Stats do Histórico */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '12px',
                marginBottom: '20px',
              }}
            >
              <div
                style={{
                  background: colors.successSoft,
                  borderRadius: '6px',
                  padding: '12px',
                  textAlign: 'center',
                  borderLeft: `3px solid ${colors.success}`,
                }}
              >
                <div
                  style={{
                    fontSize: '24px',
                    fontWeight: 700,
                    color: colors.success,
                  }}
                >
                  {historyStats.entries}
                </div>
                <div
                  style={{
                    fontSize: '12px',
                    color: colors.textSecondary,
                    fontWeight: 600,
                  }}
                >
                  <i className="fas fa-arrow-down"></i> Entradas
                </div>
              </div>
              <div
                style={{
                  background: colors.orangeSoft,
                  borderRadius: '6px',
                  padding: '12px',
                  textAlign: 'center',
                  borderLeft: `3px solid ${colors.orange}`,
                }}
              >
                <div
                  style={{
                    fontSize: '24px',
                    fontWeight: 700,
                    color: colors.orange,
                  }}
                >
                  {historyStats.exits}
                </div>
                <div
                  style={{
                    fontSize: '12px',
                    color: colors.textSecondary,
                    fontWeight: 600,
                  }}
                >
                  <i className="fas fa-arrow-up"></i> Saídas
                </div>
              </div>
              <div
                style={{
                  background: colors.accentSoft,
                  borderRadius: '6px',
                  padding: '12px',
                  textAlign: 'center',
                  borderLeft: `3px solid ${colors.accent}`,
                }}
              >
                <div
                  style={{
                    fontSize: '24px',
                    fontWeight: 700,
                    color: colors.accent,
                  }}
                >
                  {historyStats.total}
                </div>
                <div
                  style={{
                    fontSize: '12px',
                    color: colors.textSecondary,
                    fontWeight: 600,
                  }}
                >
                  <i className="fas fa-cubes"></i> Total
                </div>
              </div>
            </div>

            {/* Filtros do Histórico */}
            <div
              style={{
                display: 'flex',
                gap: '12px',
                marginBottom: '16px',
                flexWrap: 'wrap',
                alignItems: 'center',
                background: colors.bgPage,
                padding: '16px',
                borderRadius: '6px',
                border: `1px solid ${colors.border}`,
              }}
            >
              <input
                type="text"
                placeholder="Buscar por item, lote ou destino..."
                value={historySearchTerm}
                onChange={(e) => setHistorySearchTerm(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: '150px',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '13px',
                  outline: 'none',
                  background: colors.white,
                }}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = colors.accent;
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = colors.border;
                }}
              />
              <select
                value={historyFilterType}
                onChange={(e) => setHistoryFilterType(e.target.value as any)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '13px',
                  background: colors.white,
                  cursor: 'pointer',
                  outline: 'none',
                  color: colors.textPrimary,
                }}
              >
                <option value="all">Todos os tipos</option>
                <option value="in">Entradas</option>
                <option value="out">Envios</option>
                <option value="discard">Descartes</option>
              </select>
              <select
                value={historyFilterDestination}
                onChange={(e) => setHistoryFilterDestination(e.target.value)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '13px',
                  background: colors.white,
                  cursor: 'pointer',
                  outline: 'none',
                  color: colors.textPrimary,
                }}
              >
                <option value="all">Todos os destinos</option>
                {serviceFronts.map((front) => (
                  <option key={front} value={front}>
                    {front}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={historyStartDate}
                onChange={(e) => setHistoryStartDate(e.target.value)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '13px',
                  outline: 'none',
                  background: colors.white,
                }}
              />
              <span style={{ fontSize: '13px', color: colors.textSecondary }}>
                até
              </span>
              <input
                type="date"
                value={historyEndDate}
                onChange={(e) => setHistoryEndDate(e.target.value)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${colors.border}`,
                  fontSize: '13px',
                  outline: 'none',
                  background: colors.white,
                }}
              />
              <button
                onClick={() => {
                  setHistoryFilterType('all');
                  setHistoryFilterDestination('all');
                  setHistoryStartDate('');
                  setHistoryEndDate('');
                  setHistorySearchTerm('');
                }}
                style={{
                  padding: '8px 16px',
                  background: colors.danger,
                  color: colors.white,
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'background 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = colors.danger + 'dd';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = colors.danger;
                }}
              >
                Limpar Filtros
              </button>
            </div>

            {/* Lista de Movimentações */}
            <div style={{ maxHeight: '400px', overflow: 'auto' }}>
              {filteredMovements.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '40px',
                    color: colors.textSecondary,
                  }}
                >
                  <i
                    className="fas fa-inbox"
                    style={{
                      fontSize: '24px',
                      display: 'block',
                      marginBottom: '8px',
                    }}
                  ></i>
                  Nenhuma movimentação encontrada com os filtros aplicados.
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '8px' }}>
                  {filteredMovements.map((mov) => (
                    <div
                      key={mov.id}
                      style={{
                        background:
                          mov.type === 'in'
                            ? colors.successSoft
                            : mov.type === 'discard'
                            ? colors.dangerSoft
                            : colors.orangeSoft,
                        borderRadius: '6px',
                        padding: '12px',
                        borderLeft: `4px solid ${
                          mov.type === 'in'
                            ? colors.success
                            : mov.type === 'discard'
                            ? colors.danger
                            : colors.orange
                        }`,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '8px',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: '150px' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <span
                            style={{
                              fontWeight: 600,
                              color: colors.textPrimary,
                            }}
                          >
                            {mov.type === 'in' ? (
                              <>
                                <i
                                  className="fas fa-arrow-down"
                                  style={{ color: colors.success }}
                                ></i>{' '}
                                Entrada
                              </>
                            ) : mov.type === 'discard' ? (
                              <>
                                <i
                                  className="fas fa-trash"
                                  style={{ color: colors.danger }}
                                ></i>{' '}
                                Descarte
                              </>
                            ) : (
                              <>
                                <i
                                  className="fas fa-arrow-up"
                                  style={{ color: colors.orange }}
                                ></i>{' '}
                                Saída
                              </>
                            )}
                          </span>
                          <span
                            style={{
                              fontSize: '13px',
                              color: colors.textSecondary,
                            }}
                          >
                            {mov.quantity} unidade(s)
                          </span>
                          {mov.destination && (
                            <span
                              style={{
                                fontSize: '12px',
                                background: colors.orangeSoft,
                                padding: '2px 8px',
                                borderRadius: '4px',
                                color: colors.orange,
                              }}
                            >
                              → {mov.destination}
                            </span>
                          )}
                          {mov.batch && (
                            <span
                              style={{
                                fontSize: '11px',
                                background: colors.accentSoft,
                                padding: '2px 8px',
                                borderRadius: '4px',
                                color: colors.accent,
                                fontWeight: 600,
                              }}
                            >
                              <i className="fas fa-tag"></i> {mov.batch}
                            </span>
                          )}
                          <span
                            style={{
                              fontSize: '12px',
                              color: colors.textSecondary,
                            }}
                          >
                            {mov.item_name}
                          </span>
                        </div>
                        {mov.notes && (
                          <div
                            style={{
                              fontSize: '12px',
                              color: colors.textSecondary,
                              marginTop: '4px',
                            }}
                          >
                            <i className="fas fa-note-sticky" aria-hidden="true" style={{ marginRight: 4 }} />
                            {mov.notes}
                          </div>
                        )}
                      </div>
                      <span
                        style={{
                          fontSize: '12px',
                          color: colors.textSecondary,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatDateTime(mov.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
