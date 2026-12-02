'use client';

import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { localDataStore } from './localDataStore';

interface AppDataContextType {
  employees: any[];
  loading: boolean;
  refreshEmployees: () => Promise<void>;
  addEmployee: (employee: any) => Promise<void>;
  deleteEmployee: (id: string) => Promise<void>;
  updateEmployee: (id: string, data: any) => Promise<void>;
}

const AppDataContext = createContext<AppDataContextType | undefined>(undefined);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await localDataStore
        .from('colaboradores')
        .select('*')
        .order('codigo', { ascending: true });

      if (error) {
        console.error('Erro ao carregar colaboradores:', error);
        return;
      }

      if (data) {
        const formatted = data.map((emp: any) => ({
          id: emp.id,
          codigo: emp.codigo,
          name: emp.nome,
          cargo: emp.cargo,
          departamento: emp.departamento,
          regime: emp.regime,
          email: emp.email,
          admissao: emp.admissao,
          birthDate: emp.data_nascimento,
          height: emp.altura,
          weight: emp.peso,
          bloodPressureSystolic: emp.pressao_sistolica,
          bloodPressureDiastolic: emp.pressao_diastolica,
        }));
        setEmployees(formatted);
      }
    } catch (error) {
      console.error('Erro ao carregar colaboradores:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const addEmployee = useCallback(async (employee: any) => {
    const { error } = await localDataStore.from('colaboradores').insert([{
      codigo: employee.codigo,
      nome: employee.name,
      cargo: employee.cargo,
      departamento: employee.departamento,
      regime: employee.regime,
      email: employee.email,
      admissao: employee.admissao,
      data_nascimento: employee.birthDate,
      altura: employee.height ? parseFloat(employee.height) : null,
      peso: employee.weight ? parseFloat(employee.weight) : null,
      pressao_sistolica: employee.bloodPressureSystolic ? parseInt(employee.bloodPressureSystolic) : null,
      pressao_diastolica: employee.bloodPressureDiastolic ? parseInt(employee.bloodPressureDiastolic) : null,
    }]);

    if (!error) {
      await refreshEmployees();
    } else {
      console.error('Erro ao adicionar:', error);
      alert('Erro: ' + error.message);
    }
  }, [refreshEmployees]);

  const deleteEmployee = useCallback(async (id: string) => {
    const { error } = await localDataStore.from('colaboradores').delete().eq('id', id);
    if (!error) {
      await refreshEmployees();
    } else {
      console.error('Erro ao deletar:', error);
      alert('Erro: ' + error.message);
    }
  }, [refreshEmployees]);

  const updateEmployee = useCallback(async (id: string, data: any) => {
    const { error } = await localDataStore.from('colaboradores').update(data).eq('id', id);
    if (!error) {
      await refreshEmployees();
    } else {
      console.error('Erro ao atualizar:', error);
      alert('Erro: ' + error.message);
    }
  }, [refreshEmployees]);

  useEffect(() => {
    void refreshEmployees();
  }, [refreshEmployees]);

  return (
    <AppDataContext.Provider value={{
      employees,
      loading,
      refreshEmployees,
      addEmployee,
      deleteEmployee,
      updateEmployee,
    }}>
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const context = useContext(AppDataContext);
  if (!context) {
    throw new Error('useAppData deve ser usado dentro de AppDataProvider');
  }
  return context;
}
