export interface EquipmentRecord {
  id: string | number;
  name: string;
  category: string;
  location: string;
  quantity: number;
  certificado_calibracao?: string | null;
  certificado_url?: string | null;
  data_calibragem?: string | null;
  data_proxima_calibracao?: string | null;
}

export function equipmentGroupKey(item: EquipmentRecord) {
  const certificate = item.certificado_calibracao?.trim();
  return JSON.stringify([
    certificate || null,
    item.certificado_url || null,
    item.data_calibragem || null,
    item.data_proxima_calibracao || null,
    certificate ? null : item.id,
  ]);
}

export function sameEquipmentCertificate(a: EquipmentRecord, b: EquipmentRecord) {
  return Boolean(a.certificado_calibracao?.trim()) &&
    equipmentGroupKey(a) === equipmentGroupKey(b);
}

export function availableEquipmentCertificates<T extends EquipmentRecord>(
  items: T[],
  selected: T
) {
  return items.filter((item) =>
    item.category === 'equipamento' &&
    item.name === selected.name &&
    item.location === selected.location &&
    (item.quantity > 0 || item.id === selected.id)
  );
}

export function equipmentCertificateDetails(item: EquipmentRecord) {
  return {
    certificado_calibracao: item.certificado_calibracao || null,
    certificado_url: item.certificado_url || null,
    data_calibragem: item.data_calibragem || null,
    data_proxima_calibracao: item.data_proxima_calibracao || null,
  };
}
