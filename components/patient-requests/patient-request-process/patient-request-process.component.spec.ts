// src/app/tfd/components/patient-requests/patient-request-process/patient-request-process.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestService } from '../../../services/patient-request.service';
import { PatientRequestProcessComponent } from './patient-request-process.component';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestProcessComponent', () => {
  let component: PatientRequestProcessComponent;
  let fixture: ComponentFixture<PatientRequestProcessComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientRequestServiceMock: {
    getProfessionals: ReturnType<typeof vi.fn>;
    processPatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const mockProfessionalsArray = [
    { id: 1, name: 'Dr. Ana Médica' },
    { id: 2, name: 'Dra. Beatriz Social' },
    { id: 3, name: 'Carlos Passagens' },
    { id: 4, name: 'Diana Ajuda' },
  ];

  async function createComponent(dialogData: unknown = null): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestProcessComponent],
        providers: [
          { provide: PatientRequestService, useValue: patientRequestServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestProcessComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestProcessComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function fillRequiredProfessionalsForNonEntrance(): void {
    component['medicalProfessionalControl'].setValue({ id: 1, name: 'Dr. Ana Médica' });
    component['socialProfessionalControl'].setValue({ id: 2, name: 'Dra. Beatriz Social' });
    component['travelProfessionalControl'].setValue({ id: 3, name: 'Carlos Passagens' });
    component['costAssistanceProfessionalControl'].setValue({ id: 4, name: 'Diana Ajuda' });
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
      getProfessionals: vi.fn().mockReturnValue(of(mockProfessionalsArray)),
      processPatientRequest: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      patient_request: { id: 10, type: 'Agendamento' } as PatientRequest,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel, carregar profissionais e inicializar estados', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['isLoadingProfessionals']()).toBe(false);
    expect(component['isReadOnly']()).toBe(false);
    expect(component['isEntranceType']()).toBe(false);
    expect(component['isFormInvalidOrPending']()).toBe(true);
    expect(component['filteredMedicalOptions']()).toEqual(mockProfessionalsArray);
    expect(patientRequestServiceMock.getProfessionals).toHaveBeenCalledTimes(1);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patient-requests-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Carregamento de profissionais e filtros', () => {
    it('deve suportar resposta agrupada, resposta nula e erro de serviço', async () => {
      patientRequestServiceMock.getProfessionals.mockReturnValueOnce(
        of({
          medical_professionals: [{ id: 10, name: 'Médico 10' }],
          social_professionals: [{ id: 20, name: 'Social 20' }],
          travel_professionals: [{ id: 30, name: 'Viagem 30' }],
          cost_assistance_professionals: [{ id: 40, name: 'Ajuda 40' }],
        })
      );
      await createComponent({ patient_request: { id: 10, type: 'Entrada' } as PatientRequest });
      expect(component['filteredMedicalOptions']()).toEqual([{ id: 10, name: 'Médico 10' }]);
      expect(component['filteredSocialOptions']()).toEqual([{ id: 20, name: 'Social 20' }]);
      expect(component['filteredTravelOptions']()).toEqual([{ id: 30, name: 'Viagem 30' }]);
      expect(component['filteredCostAssistanceOptions']()).toEqual([{ id: 40, name: 'Ajuda 40' }]);

      patientRequestServiceMock.getProfessionals.mockReturnValueOnce(of(null));
      await createComponent({ patient_request: { id: 10, type: 'Entrada' } as PatientRequest });
      expect(component['filteredMedicalOptions']()).toEqual([]);

      patientRequestServiceMock.getProfessionals.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Falha customizada profissionais' } }))
      );
      await createComponent({ patient_request: { id: 10, type: 'Entrada' } as PatientRequest });
      expect(component['isReadOnly']()).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Falha customizada profissionais');

      patientRequestServiceMock.getProfessionals.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );
      await createComponent({ patient_request: { id: 10, type: 'Entrada' } as PatientRequest });
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível carregar os profissionais.'
      );
    });

    it('deve formatar exibição e filtrar opções por termo ou array inválido', () => {
      expect(component['displayProfessionalFn']({ id: 1, name: 'Dr. Ana Médica' })).toBe(
        'Dr. Ana Médica'
      );
      expect(component['displayProfessionalFn']({ id: 1, name: '' })).toBe('');
      expect(component['displayProfessionalFn']('Texto livre')).toBe('Texto livre');
      expect(component['displayProfessionalFn'](null)).toBe('');

      component['medicalProfessionalControl'].setValue('beatriz');
      expect(component['filteredMedicalOptions']().map((p) => p.id)).toEqual([2]);

      component['medicalProfessionalControl'].setValue({ id: 1, name: 'Dr. Ana Médica' });
      expect(component['processForm'].get('medical_professional_id')?.value).toBe(1);

      component['medicalProfessionalControl'].setValue('sem vinculo');
      expect(component['processForm'].get('medical_professional_id')?.value).toBeNull();

      expect(component['filterOptions']('ana', null as never)).toEqual([]);
    });
  });

  describe('Validação por tipo de solicitação', () => {
    it('deve dispensar passagens e ajuda de custo quando tipo for entrada e exigir quando mudar para outro tipo', async () => {
      await createComponent({
        patient_request: { id: 12, type: 'Entrada' } as PatientRequest,
      });
      expect(component['isEntranceType']()).toBe(true);

      component['medicalProfessionalControl'].setValue({ id: 1, name: 'Dr. Ana Médica' });
      component['socialProfessionalControl'].setValue({ id: 2, name: 'Dra. Beatriz Social' });
      expect(component['processForm'].valid).toBe(true);
      expect(component['isFormInvalidOrPending']()).toBe(false);

      component['travelProfessionalControl'].setValue({ id: 3, name: 'Carlos Passagens' });
      component['costAssistanceProfessionalControl'].setValue({ id: 4, name: 'Diana Ajuda' });
      component['processForm'].get('type')?.setValue('Agendamento');
      expect(component['isEntranceType']()).toBe(false);
      expect(component['processForm'].get('travel_professional_id')?.value).toBe(3);

      component['processForm'].get('type')?.setValue('entrada');
      expect(component['isEntranceType']()).toBe(true);
      expect(component['processForm'].get('travel_professional_id')?.value).toBeNull();
      expect(component['processForm'].get('cost_assistance_professional_id')?.value).toBeNull();
      expect(component['travelProfessionalControl'].value).toBe('');
      expect(component['costAssistanceProfessionalControl'].value).toBe('');
      expect(component['processForm'].valid).toBe(true);
    });
  });

  describe('onSubmit', () => {
    it('deve exibir mensagem de ID inválido quando patient_request.id não existir', async () => {
      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação não encontrado.'
      );
      expect(patientRequestServiceMock.processPatientRequest).not.toHaveBeenCalled();
    });

    it('deve marcar controles como tocados e não enviar quando formulário for inválido', () => {
      component['onSubmit']();

      expect(patientRequestServiceMock.processPatientRequest).not.toHaveBeenCalled();
      expect(component['processForm'].touched).toBe(true);
    });

    it('deve processar solicitação com mensagem da API, notificar BroadcastChannel e fechar dialog', () => {
      fillRequiredProfessionalsForNonEntrance();
      patientRequestServiceMock.processPatientRequest.mockReturnValue(
        of({ message: 'Processamento concluído pela API.' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientRequestServiceMock.processPatientRequest).toHaveBeenCalledWith(
        10,
        expect.objectContaining({
          type: 'Agendamento',
          medical_professional_id: 1,
          social_professional_id: 2,
          travel_professional_id: 3,
          cost_assistance_professional_id: 4,
        })
      );
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Processamento concluído pela API.'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      fillRequiredProfessionalsForNonEntrance();
      patientRequestServiceMock.processPatientRequest.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação processada com sucesso!'
      );
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou padrão em caso de falha e reverter isSubmitting', () => {
      fillRequiredProfessionalsForNonEntrance();
      patientRequestServiceMock.processPatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Erro específico do processamento.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Falha de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro específico do processamento.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Houve um erro operacional ao processar a solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});