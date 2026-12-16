// src/app/tfd/components/patient-requests/patient-request-update/patient-request-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import moment from 'moment';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestService } from '../../../services/patient-request.service';
import { PatientRequestUpdateComponent } from './patient-request-update.component';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestUpdateComponent', () => {
  let component: PatientRequestUpdateComponent;
  let fixture: ComponentFixture<PatientRequestUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientRequestServiceMock: {
    getPatients: ReturnType<typeof vi.fn>;
    getHospitalUnities: ReturnType<typeof vi.fn>;
    getReports: ReturnType<typeof vi.fn>;
    updatePatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const mockPatients = [
    { id: 101, status: true, is_valid: true, patient: { name: 'Ana Maria' } },
    { id: 102, status: true, is_valid: true, name: 'Bruno Costa' },
    { id: 103, status: false, is_valid: true, patient: { name: 'Inativo Status' } },
    { id: 104, status: true, is_valid: false, patient: { name: 'Inválido Flag' } },
    { id: 105, patient: { name: 'Sem Flags' } },
  ];

  const mockHospitals = [
    { id: 201, name: 'Hospital Regional' },
    { id: 202, name: 'Hospital Universitário' },
  ];

  const mockReports = [
    {
      id: 301,
      code: 'A00',
      name: 'Cólera',
      lawsuit: false,
      has_entrance_or_lawsuit: true,
      has_entrance_or_lawsuit_finished: false,
      cid: { code: 'A00', name: 'Cólera' },
    },
    {
      id: 302,
      code: 'B20',
      name: 'HIV',
      lawsuit: true,
      has_entrance_or_lawsuit: false,
      has_entrance_or_lawsuit_finished: false,
      cid: { code: 'B20', name: 'HIV' },
    },
    {
      id: 303,
      code: 'C50',
      name: 'Neoplasia Mama',
      lawsuit: false,
      has_entrance_or_lawsuit: true,
      has_entrance_or_lawsuit_finished: true,
      cid: { code: 'C50', name: 'Neoplasia Mama' },
    },
    {
      id: 304,
      code: 'D10',
      name: 'Lesão Boca',
      lawsuit: false,
      has_entrance_or_lawsuit: true,
      has_entrance_or_lawsuit_finished: false,
      cid: { code: 'D10', name: 'Lesão Boca' },
    },
  ];

  const fullDialogData = {
    patient_request: {
      id: 500,
      type: 'Agendamento',
      report_id: 301,
      hospital_unity_id: 201,
      consultation_date: '2026-05-15',
      observation: 'Observação inicial',
      hospital_unity: { id: 201, name: 'Hospital Regional' },
      report: {
        id: 301,
        lawsuit: false,
        has_entrance_or_lawsuit: true,
        cid: { code: 'A00', name: 'Cólera' },
        patient_care: {
          id: 101,
          patient: { name: 'Ana Maria' },
        },
      },
    } as unknown as PatientRequest,
  };

  async function createComponent(dialogData: unknown = null): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestUpdateComponent],
        providers: [
          { provide: PatientRequestService, useValue: patientRequestServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestUpdateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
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
      getHospitalUnities: vi.fn().mockReturnValue(of(mockHospitals)),
      getReports: vi.fn().mockReturnValue(of(mockReports)),
      updatePatientRequest: vi.fn().mockReturnValue(of({})),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent(fullDialogData);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel, carregar dados iniciais e inicializar estados', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['selectedRequestType']()).toBe('Agendamento');
    expect(component['isScheduling']()).toBe(true);
    expect(component['patientLoading']()).toBe(false);
    expect(component['hospitalLoading']()).toBe(false);
    expect(component['cidLoading']()).toBe(false);
    expect(component['patientReadOnly']()).toBe(false);
    expect(component['hospitalReadOnly']()).toBe(false);
    expect(component['cidReadOnly']()).toBe(false);
    expect(component['filteredPatientOptions']().map((p) => p.id)).toEqual([101]);
    expect(component['filteredHospitalOptions']()).toEqual([mockHospitals[0]]);
    expect(component['filteredCidOptions']()).toEqual([]);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patient-requests-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Carregamento inicial e falhas de rede', () => {
    it('deve lidar com dados sem patient_care ou report sem cid correspondente na lista', async () => {
      patientRequestServiceMock.getReports.mockClear();

      await createComponent({
        patient_request: {
          id: 501,
          type: 'Entrada',
          report: {
            id: 999,
            cid: { code: 'Z99', name: 'Outro CID' },
          },
        } as unknown as PatientRequest,
      });

      expect(component['cidReadOnly']()).toBe(true);
      expect(component['patientRequestForm'].get('cid_search')?.disabled).toBe(true);
      expect(patientRequestServiceMock.getReports).not.toHaveBeenCalled();

      await createComponent({
        patient_request: {
          id: 502,
          type: 'Entrada',
          report: {
            id: 999,
            lawsuit: true,
            has_entrance_or_lawsuit: false,
            cid: { code: 'Z99', name: 'Outro CID' },
            patient_care: { id: 101 },
          },
        } as unknown as PatientRequest,
      });

      expect(component['cidReadOnly']()).toBe(false);
      expect(component['currentReportFlags']()).toEqual({
        lawsuit: true,
        hasEntranceOrLawsuit: false,
      });
    });

    it('deve exibir mensagem de erro customizada ou padrão ao falhar carregamento inicial', async () => {
      patientRequestServiceMock.getPatients.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Erro inicial customizado' } }))
      );
      await createComponent(fullDialogData);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Erro inicial customizado');
      expect(component['patientReadOnly']()).toBe(true);
      expect(component['hospitalReadOnly']()).toBe(true);
      expect(component['cidReadOnly']()).toBe(true);

      patientRequestServiceMock.getPatients.mockReturnValueOnce(
        throwError(() => new Error('Falha de rede'))
      );
      await createComponent(fullDialogData);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao carregar dados cadastrais da solicitação.'
      );
    });
  });

  describe('Formatadores, filtros e limpadores de autocomplete', () => {
    it('deve formatar exibição de paciente, CID e unidade hospitalar', () => {
      expect(component['displayPatient']({ name: 'Paciente Teste' })).toBe('Paciente Teste');
      expect(component['displayPatient']({})).toBe('');
      expect(component['displayPatient'](null)).toBe('');

      expect(component['displayCid']({ code: 'A00', name: 'Cólera' })).toBe('A00 - Cólera');
      expect(component['displayCid']({ code: 'A00' })).toBe('');
      expect(component['displayCid'](null)).toBe('');

      expect(component['displayHospitalUnity']({ name: 'Hospital X' })).toBe('Hospital X');
      expect(component['displayHospitalUnity']({})).toBe('');
      expect(component['displayHospitalUnity'](null)).toBe('');
    });

    it('deve filtrar opções de paciente, CID e hospital por termo e limite', () => {
      component['patientRequestForm'].get('cid_search')?.setValue('hiv');
      expect(component['filteredCidOptions']().map((c) => c.id)).toEqual([302]);
      component['patientRequestForm'].get('cid_search')?.setValue('c50');
      expect(component['filteredCidOptions']().map((c) => c.id)).toEqual([303]);
      component['patientRequestForm'].get('cid_search')?.setValue('');
      expect(component['filteredCidOptions']().length).toBe(4);

      component['patientRequestForm'].get('hospital_search')?.setValue('universitário');
      expect(component['filteredHospitalOptions']().map((h) => h.id)).toEqual([202]);
      component['patientRequestForm'].get('hospital_search')?.setValue('');
      expect(component['filteredHospitalOptions']().length).toBe(2);

      component['patientRequestForm'].get('patient_search')?.setValue('bruno');
      expect(component['filteredPatientOptions']().map((p) => p.id)).toEqual([102]);
      component['patientRequestForm'].get('patient_search')?.setValue('');
      expect(component['filteredPatientOptions']().map((p) => p.id)).toEqual([101, 102, 105]);
    });

    it('deve limpar campos vinculados quando o usuário limpar seleção de paciente, CID ou hospital', () => {
      component['patientRequestForm'].get('patient_search')?.setValue('texto solto');
      expect(component['patientRequestForm'].get('report_id')?.value).toBeNull();
      expect(component['selectedRequestType']()).toBeNull();
      expect(component['cidReadOnly']()).toBe(true);

      component['patientRequestForm'].get('cid_search')?.setValue('texto cid');
      expect(component['patientRequestForm'].get('report_id')?.value).toBeNull();
      expect(component['currentReportFlags']()).toBeNull();

      component['patientRequestForm'].get('hospital_search')?.setValue('texto hospital');
      expect(component['patientRequestForm'].get('hospital_unity_id')?.value).toBeNull();
    });
  });

  describe('Seleção de paciente, CID, hospital e tipo', () => {
    it('deve buscar CIDs ao selecionar paciente e tratar sucesso e erro', () => {
      patientRequestServiceMock.getReports.mockClear();

      component['setPatient']({ id: 102, name: 'Bruno Costa' });
      expect(patientRequestServiceMock.getReports).toHaveBeenCalledWith(102);
      expect(component['cidReadOnly']()).toBe(false);

      patientRequestServiceMock.getReports.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Falha ao buscar CIDs' } }))
      );
      component['setPatient']({ id: 102, name: 'Bruno Costa' });
      expect(component['cidReadOnly']()).toBe(true);
      expect(component['filteredCidOptions']()).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Falha ao buscar CIDs');

      patientRequestServiceMock.getReports.mockReturnValueOnce(
        throwError(() => new Error('Erro genérico'))
      );
      component['setPatient']({ id: 102, name: 'Bruno Costa' });
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível carregar os CIDs/Laudos do paciente.'
      );

      component['setPatient']({});
      expect(patientRequestServiceMock.getReports).toHaveBeenCalledTimes(3);
    });

    it('deve definir tipo automaticamente ao selecionar novo CID conforme flags ou restaurar original', () => {
      component['setCid'](mockReports[2]);
      expect(component['patientRequestForm'].get('report_id')?.value).toBe(303);
      expect(component['selectedRequestType']()).toBe('Agendamento');
      expect(component['isScheduling']()).toBe(true);

      component['setCid'](mockReports[1]);
      expect(component['selectedRequestType']()).toBe('Ação Judicial');

      component['setCid']({
        id: 305,
        lawsuit: false,
        has_entrance_or_lawsuit: false,
        has_entrance_or_lawsuit_finished: false,
      });
      expect(component['selectedRequestType']()).toBe('Entrada');
      expect(component['isScheduling']()).toBe(false);

      component['setCid'](mockReports[3]);
      expect(component['selectedRequestType']()).toBeNull();

      component['setCid'](mockReports[0]);
      expect(component['selectedRequestType']()).toBe('Agendamento');

      component['setCid']({});
      expect(component['patientRequestForm'].get('report_id')?.value).toBe(301);
    });

    it('deve atualizar hospital_unity_id ao selecionar unidade hospitalar', () => {
      component['setHospitalUnity']({ id: 202, name: 'Hospital Universitário' });
      expect(component['patientRequestForm'].get('hospital_unity_id')?.value).toBe(202);
      expect(component['patientRequestForm'].get('hospital_unity_id')?.dirty).toBe(true);

      component['setHospitalUnity']({});
      expect(component['patientRequestForm'].get('hospital_unity_id')?.value).toBe(202);
    });

    it('deve habilitar ou desabilitar consultation_date conforme o tipo selecionado', () => {
      component['setType']('Entrada');
      expect(component['patientRequestForm'].get('consultation_date')?.disabled).toBe(true);
      expect(component['patientRequestForm'].get('consultation_date')?.value).toBeNull();

      component['setType']('Ação Judicial');
      expect(component['patientRequestForm'].get('consultation_date')?.disabled).toBe(false);
    });
  });

  describe('Data do agendamento e validação de teclado', () => {
    it('deve definir a data mínima do agendamento como 01/01/1900', () => {
      expect(component['minConsultationDate'].format('YYYY-MM-DD')).toBe('1900-01-01');
    });

    it('deve carregar a data de agendamento existente e mantê-la habilitada para agendamento', () => {
      const control = component['patientRequestForm'].get('consultation_date')!;

      expect(control.enabled).toBe(true);
      expect(control.value.format('YYYY-MM-DD')).toBe('2026-05-15');
      expect(control.hasError('required')).toBe(false);
    });

    it('deve exigir a data quando o agendamento estiver sem data', () => {
      const control = component['patientRequestForm'].get('consultation_date')!;

      control.setValue(null);

      expect(control.hasError('required')).toBe(true);
      expect(component['isFormInvalidOrPending']()).toBe(true);
    });

    it('deve permitir apenas números e barras em onlyNumbersAndSlashes', () => {
      const preventDefault = vi.fn();
      const validResult = component['onlyNumbersAndSlashes']({
        key: '9',
        preventDefault,
      } as unknown as KeyboardEvent);
      expect(validResult).toBe(true);
      expect(preventDefault).not.toHaveBeenCalled();

      const slashResult = component['onlyNumbersAndSlashes']({
        key: '/',
        preventDefault,
      } as unknown as KeyboardEvent);
      expect(slashResult).toBe(true);

      const invalidResult = component['onlyNumbersAndSlashes']({
        key: 'a',
        preventDefault,
      } as unknown as KeyboardEvent);
      expect(invalidResult).toBe(false);
      expect(preventDefault).toHaveBeenCalledTimes(1);
    });
  });

  describe('Mensagens de erro (getErrorMessage)', () => {
    it('deve retornar null quando o controle não existir ou não tiver erros', () => {
      expect(component['getErrorMessage'](null, 'observation')).toBeNull();
      expect(
        component['getErrorMessage'](component['patientRequestForm'].get('observation'), 'observation')
      ).toBeNull();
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

      form.get('observation')!.setValue('');
      expect(component['getErrorMessage'](form.get('observation'), 'observation')).toBe(
        'Insira uma observação para a solicitação.'
      );

      form.get('hospital_search')!.setErrors({ required: true });
      expect(component['getErrorMessage'](form.get('hospital_search'), 'hospital_search')).toBe(
        'A unidade hospitalar é obrigatória.'
      );
    });

    it('deve retornar null para erro sem mensagem mapeada ou campo desconhecido', () => {
      const control = component['patientRequestForm'].get('observation')!;
      control.setErrors({ erroDesconhecido: true });

      expect(component['getErrorMessage'](control, 'observation')).toBeNull();
      expect(component['getErrorMessage'](control, 'campo_inexistente')).toBeNull();
    });
  });

  describe('onSubmit', () => {
    it('deve exibir mensagem de ID inválido quando patient_request.id não existir', async () => {
      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação não encontrado.'
      );
      expect(patientRequestServiceMock.updatePatientRequest).not.toHaveBeenCalled();
    });

    it('deve marcar controles como tocados e não enviar quando formulário estiver inválido ou sem tipo', () => {
      component['patientRequestForm'].get('observation')?.setValue('');
      component['onSubmit']();

      expect(patientRequestServiceMock.updatePatientRequest).not.toHaveBeenCalled();
      expect(component['patientRequestForm'].touched).toBe(true);

      component['patientRequestForm'].get('observation')?.setValue('Observação válida');
      component['patientRequestForm'].get('consultation_date')?.setValue(moment('2026-06-01'));
      component['patientRequestForm'].get('type')?.enable({ emitEvent: false });
      component['patientRequestForm'].get('type')?.setValue(null);
      component['selectedRequestType'].set(null);
      component['onSubmit']();
      expect(patientRequestServiceMock.updatePatientRequest).not.toHaveBeenCalled();
    });

    it('deve atualizar solicitação com mensagem da API, notificar BroadcastChannel e fechar dialog', () => {
      component['patientRequestForm'].get('consultation_date')?.setValue(moment('2026-06-01'));
      component['patientRequestForm'].get('observation')?.setValue('Atualizada');
      component['patientRequestForm'].markAsDirty();
      patientRequestServiceMock.updatePatientRequest.mockReturnValue(
        of({ message: 'Atualização confirmada pela API.' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientRequestServiceMock.updatePatientRequest).toHaveBeenCalledWith(
        500,
        expect.objectContaining({
          type: 'Agendamento',
          observation: 'Atualizada',
        })
      );
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Atualização confirmada pela API.'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      component['patientRequestForm'].get('consultation_date')?.setValue(moment('2026-06-01'));
      component['patientRequestForm'].markAsDirty();
      patientRequestServiceMock.updatePatientRequest.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação de paciente atualizada com sucesso!'
      );
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou padrão em caso de falha e restaurar estado do formulário', () => {
      component['patientRequestForm'].get('consultation_date')?.setValue(moment('2026-06-01'));
      component['patientRequestForm'].markAsDirty();
      patientRequestServiceMock.updatePatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Erro específico ao atualizar.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Erro específico ao atualizar.');
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
      expect(component['patientRequestForm'].get('type')?.disabled).toBe(true);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Houve um erro operacional ao atualizar a solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});