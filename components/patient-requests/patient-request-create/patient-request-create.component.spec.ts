// src/app/tfd/components/patient-requests/patient-request-create/patient-request-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import moment from 'moment';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { HospitalUnity } from '../../../models/hospital-unity.model';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientReport } from '../../../models/patient-report.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestService } from '../../../services/patient-request.service';
import { PatientRequestCreateComponent } from './patient-request-create.component';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestCreateComponent', () => {
  let component: PatientRequestCreateComponent;
  let fixture: ComponentFixture<PatientRequestCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientRequestServiceMock: {
    getPatients: ReturnType<typeof vi.fn>;
    getReports: ReturnType<typeof vi.fn>;
    getHospitalUnities: ReturnType<typeof vi.fn>;
    createPatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const mockPatients = [
    { id: 1, name: 'Ana Silva', status: true, is_valid: true },
    { id: 2, patient: { name: 'Bruno Souza' }, status: true, is_valid: true },
    { id: 3, name: 'Inativo Status', status: false, is_valid: true },
    { id: 4, name: 'Invalido Flag', status: true, is_valid: false },
    { id: 5, name: 'Sem Flags' },
  ] as unknown as PatientCare[];

  const mockReports = [
    {
      id: 10,
      code: 'C50',
      name: 'Neoplasia maligna da mama',
      lawsuit: false,
      has_entrance_or_lawsuit: false,
      has_entrance_or_lawsuit_finished: false,
    },
    {
      id: 11,
      code: 'I10',
      name: 'Hipertensao essencial',
      lawsuit: true,
      has_entrance_or_lawsuit: false,
      has_entrance_or_lawsuit_finished: false,
    },
    {
      id: 12,
      code: 'J45',
      name: 'Asma',
      lawsuit: false,
      has_entrance_or_lawsuit: true,
      has_entrance_or_lawsuit_finished: true,
    },
    {
      id: 13,
      code: 'E11',
      name: 'Diabetes mellitus tipo 2',
      lawsuit: false,
      has_entrance_or_lawsuit: true,
      has_entrance_or_lawsuit_finished: false,
    },
  ] as unknown as PatientReport[];

  const mockHospitals: HospitalUnity[] = [
    { id: 301, name: 'Hospital Regional' } as HospitalUnity,
    { id: 302, name: 'Hospital Universitário' } as HospitalUnity,
  ];

  async function createComponent(dialogData: unknown = null): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestCreateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestService, useValue: patientRequestServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestCreateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function fillValidSchedulingRequest(): void {
    const patient = { id: 1, name: 'Ana Silva' };
    const report = {
      id: 12,
      code: 'J45',
      name: 'Asma',
      lawsuit: false,
      has_entrance_or_lawsuit: true,
      has_entrance_or_lawsuit_finished: true,
    };
    const hospital = { id: 301, name: 'Hospital Regional' };

    component['patientRequestForm'].get('patient_search')?.setValue(patient);
    component['setPatient'](patient as never);
    component['patientRequestForm'].get('cid_search')?.setValue(report);
    component['setCid'](report as never);
    component['patientRequestForm'].get('hospital_search')?.setValue(hospital);
    component['setHospitalUnity'](hospital as never);
    component['patientRequestForm']
      .get('consultation_date')
      ?.setValue(moment('20/12/2026', 'DD/MM/YYYY', true));
    component['patientRequestForm'].get('observation')?.setValue('Observação de teste');
  }

  beforeEach(async () => {
    broadcastChannelMock = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return broadcastChannelMock;
      })
    );

    patientRequestServiceMock = {
      getPatients: vi.fn().mockReturnValue(of(mockPatients)),
      getReports: vi.fn().mockReturnValue(of(mockReports)),
      getHospitalUnities: vi.fn().mockReturnValue(of(mockHospitals)),
      createPatientRequest: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel, carregar opções e inicializar estados', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['selectedRequestType']()).toBeNull();
    expect(component['isScheduling']()).toBe(false);
    expect(component['isFormInvalidOrPending']()).toBe(true);
    expect(component['patientOptions']()).toHaveLength(3);
    expect(component['filteredPatientOptions']().map((p) => p.name)).toEqual([
      'Ana Silva',
      'Bruno Souza',
      'Sem Flags',
    ]);
    expect(component['filteredHospitalOptions']()).toEqual(mockHospitals);
    expect(patientRequestServiceMock.getPatients).toHaveBeenCalledTimes(1);
    expect(patientRequestServiceMock.getHospitalUnities).toHaveBeenCalledTimes(1);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patient-requests-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Funções display e filtros de autocomplete', () => {
    it('deve formatar exibição de paciente, CID e unidade hospitalar', () => {
      expect(component['displayPatient']({ id: 1, name: 'Ana Silva' } as never)).toBe('Ana Silva');
      expect(component['displayPatient'](null)).toBe('');

      expect(component['displayCid']({ code: 'C50', name: 'Mama' })).toBe('C50 - Mama');
      expect(component['displayCid']({ code: 'C50' })).toBe('');
      expect(component['displayCid'](null)).toBe('');

      expect(component['displayHospitalUnity']({ id: 1, name: 'Hosp A' } as HospitalUnity)).toBe(
        'Hosp A'
      );
      expect(component['displayHospitalUnity'](null)).toBe('');
    });

    it('deve filtrar pacientes, CIDs e hospitais por termo ou retornar até o limite quando vazio', () => {
      component['patientRequestForm'].get('patient_search')?.setValue('bruno');
      expect(component['filteredPatientOptions']().map((p) => p.name)).toEqual(['Bruno Souza']);

      component['patientRequestForm'].get('patient_search')?.setValue('');
      expect(component['filteredPatientOptions']()).toHaveLength(3);

      expect(Array.isArray(component['filterCid'](''))).toBe(true);
      expect(Array.isArray(component['filteredCidOptions']())).toBe(true);

      component['patientRequestForm'].get('hospital_search')?.setValue('universitário');
      expect(component['filteredHospitalOptions']().map((h) => h.id)).toEqual([302]);

      component['patientRequestForm'].get('hospital_search')?.setValue('');
      expect(component['filteredHospitalOptions']()).toHaveLength(2);
    });
  });

  describe('Carregamento de dados e erros de serviço', () => {
    it('deve lidar com respostas nulas e exibir mensagens de erro ao falhar buscas', async () => {
      patientRequestServiceMock.getPatients.mockReturnValueOnce(of(null as unknown as PatientCare[]));
      patientRequestServiceMock.getHospitalUnities.mockReturnValueOnce(
        of(null as unknown as HospitalUnity[])
      );
      await createComponent();
      expect(component['patientOptions']()).toEqual([]);
      expect(component['hospitalOptions']()).toEqual([]);

      patientRequestServiceMock.getPatients.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Falha pacientes API' } }))
      );
      patientRequestServiceMock.getHospitalUnities.mockReturnValueOnce(
        throwError(() => new Error('Erro rede hospitais'))
      );
      await createComponent();
      expect(component['patientReadOnly']()).toBe(true);
      expect(component['hospitalReadOnly']()).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Falha pacientes API');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível carregar as unidades hospitalares.'
      );

      patientRequestServiceMock.getPatients.mockReturnValueOnce(
        throwError(() => new Error('Erro rede pacientes'))
      );
      await createComponent();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível carregar os pacientes.'
      );

      patientRequestServiceMock.getReports.mockReturnValueOnce(
        of(null as unknown as PatientReport[])
      );
      component['setPatient']({ id: 1, name: 'Ana Silva' } as never);
      expect(component['cidOptions']()).toEqual([]);

      patientRequestServiceMock.getReports.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Sem laudos para paciente' } }))
      );
      component['setPatient']({ id: 1, name: 'Ana Silva' } as never);
      expect(component['cidReadOnly']()).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Sem laudos para paciente');

      patientRequestServiceMock.getReports.mockReturnValueOnce(
        throwError(() => new Error('Falha CIDs'))
      );
      component['setPatient']({ id: 1, name: 'Ana Silva' } as never);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível carregar os CIDs/Laudos do paciente.'
      );
    });
  });

  describe('Seleção de paciente, CID, tipo e hospital', () => {
    it('deve ignorar setPatient ou setHospitalUnity sem id e definir hospital_unity_id quando válido', () => {
      component['setPatient']({} as never);
      expect(patientRequestServiceMock.getReports).not.toHaveBeenCalled();

      component['setHospitalUnity']({} as HospitalUnity);
      expect(component['patientRequestForm'].get('hospital_unity_id')?.value).toBeNull();

      component['setHospitalUnity']({ id: 302, name: 'Hospital Universitário' } as HospitalUnity);
      expect(component['patientRequestForm'].get('hospital_unity_id')?.value).toBe(302);
      expect(component['patientRequestForm'].get('hospital_unity_id')?.dirty).toBe(true);
    });

    it('deve ignorar setCid sem id e calcular tipo automaticamente conforme flags do laudo', () => {
      component['setCid']({} as never);
      expect(component['patientRequestForm'].get('report_id')?.value).toBeNull();

      // Sem entrada/ação e sem lawsuit -> Entrada (não agenda)
      component['setCid']({
        id: 10,
        lawsuit: false,
        has_entrance_or_lawsuit: false,
        has_entrance_or_lawsuit_finished: false,
      } as never);
      expect(component['patientRequestForm'].get('report_id')?.value).toBe(10);
      expect(component['selectedRequestType']()).toBe('Entrada');
      expect(component['isScheduling']()).toBe(false);
      expect(component['patientRequestForm'].get('consultation_date')?.disabled).toBe(true);

      // Com lawsuit e sem entrada/ação -> Ação Judicial (agenda)
      component['setCid']({
        id: 11,
        lawsuit: true,
        has_entrance_or_lawsuit: false,
        has_entrance_or_lawsuit_finished: false,
      } as never);
      expect(component['selectedRequestType']()).toBe('Ação Judicial');
      expect(component['isScheduling']()).toBe(true);
      expect(component['patientRequestForm'].get('consultation_date')?.enabled).toBe(true);

      // Com entrada/ação concluída -> Agendamento (agenda)
      component['setCid']({
        id: 12,
        lawsuit: false,
        has_entrance_or_lawsuit: true,
        has_entrance_or_lawsuit_finished: true,
      } as never);
      expect(component['selectedRequestType']()).toBe('Agendamento');
      expect(component['isScheduling']()).toBe(true);

      // Com entrada/ação em andamento (não finalizada) -> autoValue null -> reseta seleção
      component['setCid']({
        id: 13,
        lawsuit: true,
        has_entrance_or_lawsuit: true,
        has_entrance_or_lawsuit_finished: false,
      } as never);
      expect(component['selectedRequestType']()).toBeNull();
      expect(component['patientRequestForm'].get('type')?.value).toBeNull();
      expect(component['patientRequestForm'].get('consultation_date')?.disabled).toBe(true);
    });

    it('deve limpar campos dependentes quando patient_search, cid_search ou hospital_search deixarem de ser objeto', () => {
      component['setPatient']({ id: 1, name: 'Ana Silva' } as never);
      component['setCid']({
        id: 12,
        lawsuit: false,
        has_entrance_or_lawsuit: true,
        has_entrance_or_lawsuit_finished: true,
      } as never);
      component['setHospitalUnity']({ id: 301, name: 'Hospital Regional' } as HospitalUnity);

      component['patientRequestForm'].get('hospital_search')?.setValue('');
      expect(component['patientRequestForm'].get('hospital_unity_id')?.value).toBeNull();

      component['patientRequestForm'].get('cid_search')?.setValue('');
      expect(component['patientRequestForm'].get('report_id')?.value).toBeNull();
      expect(component['selectedRequestType']()).toBeNull();

      component['patientRequestForm'].get('patient_search')?.setValue('');
      expect(component['patientRequestForm'].get('cid_search')?.value).toBe('');
      expect(component['patientRequestForm'].get('cid_search')?.disabled).toBe(true);
      expect(component['cidOptions']()).toEqual([]);
    });

    it('deve desabilitar consultation_date quando setType for chamado durante isSubmitting', () => {
      component['setType']('Agendamento');
      expect(component['patientRequestForm'].get('consultation_date')?.enabled).toBe(true);

      component['isSubmitting'].set(true);
      component['setType']('Agendamento');
      expect(component['patientRequestForm'].get('consultation_date')?.disabled).toBe(true);
      component['isSubmitting'].set(false);
    });
  });

  describe('Data do agendamento e validação de teclado', () => {
    it('deve bloquear caracteres inválidos e permitir números e barras em onlyNumbersAndSlashes', () => {
      const preventDefaultMock = vi.fn();

      const invalidResult = component['onlyNumbersAndSlashes']({
        key: 'a',
        preventDefault: preventDefaultMock,
      } as unknown as KeyboardEvent);
      expect(invalidResult).toBe(false);
      expect(preventDefaultMock).toHaveBeenCalledTimes(1);

      expect(
        component['onlyNumbersAndSlashes']({
          key: '5',
          preventDefault: vi.fn(),
        } as unknown as KeyboardEvent)
      ).toBe(true);
      expect(
        component['onlyNumbersAndSlashes']({
          key: '/',
          preventDefault: vi.fn(),
        } as unknown as KeyboardEvent)
      ).toBe(true);
    });

    it('deve definir a data mínima do agendamento como 01/01/1900', () => {
      expect(component['minConsultationDate'].format('YYYY-MM-DD')).toBe('1900-01-01');
    });

    it('deve exigir a data do agendamento apenas para tipos de agendamento', () => {
      const control = component['patientRequestForm'].get('consultation_date')!;

      component['setType']('Agendamento');
      expect(control.enabled).toBe(true);
      expect(control.hasError('required')).toBe(true);

      control.setValue(moment('15/06/2026', 'DD/MM/YYYY', true));
      expect(control.hasError('required')).toBe(false);

      component['setType']('Entrada');
      expect(control.disabled).toBe(true);
      expect(control.value).toBeNull();
    });
  });

  describe('Mensagens de erro (getErrorMessage)', () => {
    it('deve retornar null quando o controle não existir ou não tiver erros', () => {
      expect(component['getErrorMessage'](null, 'observation')).toBeNull();

      const control = component['patientRequestForm'].get('observation')!;
      control.setValue('Ok');
      expect(component['getErrorMessage'](control, 'observation')).toBeNull();
    });

    it('deve priorizar data inválida digitada sobre required', () => {
      const control = component['patientRequestForm'].get('consultation_date')!;
      control.setErrors({ required: true, matDatepickerParse: { text: '99/99/9999' } });

      expect(component['getErrorMessage'](control, 'consultation_date')).toBe(
        'Digite uma data válida (DD/MM/AAAA).'
      );
    });

    it('deve retornar a mensagem de obrigatoriedade da data quando só houver required', () => {
      const control = component['patientRequestForm'].get('consultation_date')!;
      control.setErrors({ required: true });

      expect(component['getErrorMessage'](control, 'consultation_date')).toBe(
        'A data do agendamento é obrigatória.'
      );
    });

    it('deve retornar a mensagem de data mínima para matDatepickerMin', () => {
      const control = component['patientRequestForm'].get('consultation_date')!;
      control.setErrors({ matDatepickerMin: { min: component['minConsultationDate'] } });

      expect(component['getErrorMessage'](control, 'consultation_date')).toBe(
        'A data do agendamento deve ser a partir de 01/01/1900.'
      );
    });

    it('deve retornar as mensagens de obrigatoriedade dos demais campos', () => {
      const form = component['patientRequestForm'];

      form.get('observation')!.setErrors({ required: true });
      expect(component['getErrorMessage'](form.get('observation'), 'observation')).toBe(
        'Insira uma observação para a solicitação.'
      );

      form.get('patient_search')!.setErrors({ required: true });
      expect(component['getErrorMessage'](form.get('patient_search'), 'patient_search')).toBe(
        'A seleção do paciente é obrigatória.'
      );
    });

    it('deve retornar null para erro sem mensagem mapeada ou campo desconhecido', () => {
      const control = component['patientRequestForm'].get('observation')!;
      control.setErrors({ erroDesconhecido: true });

      expect(component['getErrorMessage'](control, 'observation')).toBeNull();
      expect(component['getErrorMessage'](control, 'campo_inexistente')).toBeNull();
    });
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('não deve enviar quando formulário estiver inválido', () => {
      component['onSubmit']();

      expect(patientRequestServiceMock.createPatientRequest).not.toHaveBeenCalled();
      expect(component['patientRequestForm'].touched).toBe(true);
    });

    it('deve criar solicitação com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      fillValidSchedulingRequest();
      patientRequestServiceMock.createPatientRequest.mockReturnValue(
        of({ message: 'Solicitação registrada!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientRequestServiceMock.createPatientRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          report_id: 12,
          type: 'Agendamento',
          hospital_unity_id: 301,
          observation: 'Observação de teste',
        }) as unknown as PatientRequest
      );
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação registrada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso e restaurar estado de campos não-agendamento após submit', () => {
      const patient = { id: 1, name: 'Ana Silva' };
      const report = {
        id: 10,
        code: 'C50',
        name: 'Neoplasia maligna da mama',
        lawsuit: false,
        has_entrance_or_lawsuit: false,
        has_entrance_or_lawsuit_finished: false,
      };
      const hospital = { id: 301, name: 'Hospital Regional' };

      component['patientRequestForm'].get('patient_search')?.setValue(patient);
      component['setPatient'](patient as never);
      component['patientRequestForm'].get('cid_search')?.setValue(report);
      component['setCid'](report as never);
      component['patientRequestForm'].get('hospital_search')?.setValue(hospital);
      component['setHospitalUnity'](hospital as never);
      component['patientRequestForm'].get('observation')?.setValue('Entrada inicial');

      patientRequestServiceMock.createPatientRequest.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação criada com sucesso!'
      );
      expect(component['patientRequestForm'].get('consultation_date')?.disabled).toBe(true);
      expect(component['patientRequestForm'].get('type')?.disabled).toBe(true);
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar criação e reverter isSubmitting', () => {
      fillValidSchedulingRequest();
      patientRequestServiceMock.createPatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Conflito de agendamento.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Falha de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Conflito de agendamento.');
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Houve um erro operacional ao criar a solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});