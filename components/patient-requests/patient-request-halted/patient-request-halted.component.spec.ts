// src/app/tfd/components/patient-requests/patient-request-halted/patient-request-halted.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestService } from '../../../services/patient-request.service';
import { PatientRequestHaltedComponent } from './patient-request-halted.component';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestHaltedComponent', () => {
  let component: PatientRequestHaltedComponent;
  let fixture: ComponentFixture<PatientRequestHaltedComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientRequestServiceMock: {
    haltedPatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(dialogData: unknown = null): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestHaltedComponent],
        providers: [
          { provide: PatientRequestService, useValue: patientRequestServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestHaltedComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestHaltedComponent);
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
      haltedPatientRequest: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel e inicializar estados padrão', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['isMarkedHalted']()).toBe(false);
    expect(component['patientName']()).toBe('Não informado');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patient-requests-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve computar isMarkedHalted conforme is_owner_bookmark', async () => {
    await createComponent({
      patient_request: {
        id: 15,
        is_owner_bookmark: true,
      } as unknown as PatientRequest,
    });
    expect(component['isMarkedHalted']()).toBe(true);

    await createComponent({
      patient_request: {
        id: 15,
        is_owner_bookmark: false,
      } as unknown as PatientRequest,
    });
    expect(component['isMarkedHalted']()).toBe(false);
  });

  it('deve resolver patientName a partir de data.patient_request ou usar fallback', async () => {
    await createComponent({
      patient_request: {
        id: 20,
        report: {
          patient_care: {
            patient: {
              name: '  João Pedro  ',
            },
          },
        },
      } as unknown as PatientRequest,
    });
    expect(component['patientName']()).toBe('João Pedro');

    await createComponent({
      patient_request: {
        id: 20,
        report: {
          patient_care: {
            patient: {
              name: '   ',
            },
          },
        },
      } as unknown as PatientRequest,
    });
    expect(component['patientName']()).toBe('Não informado');
  });

  describe('onSubmit', () => {
    it('deve exibir mensagem de ID inválido quando patient_request.id não existir', async () => {
      component['onSubmit']();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação inválido.'
      );
      expect(patientRequestServiceMock.haltedPatientRequest).not.toHaveBeenCalled();

      await createComponent({ patient_request: {} as PatientRequest });
      component['onSubmit']();
      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(2);
      expect(patientRequestServiceMock.haltedPatientRequest).not.toHaveBeenCalled();
    });

    it('deve paralisar solicitação com mensagem da API, notificar BroadcastChannel e fechar dialog', async () => {
      await createComponent({
        patient_request: { id: 55 } as PatientRequest,
      });
      patientRequestServiceMock.haltedPatientRequest.mockReturnValue(
        of({ message: 'Solicitação paralisada pela API.' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientRequestServiceMock.haltedPatientRequest).toHaveBeenCalledWith(55);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação paralisada pela API.'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', async () => {
      await createComponent({
        patient_request: { id: 56 } as PatientRequest,
      });
      patientRequestServiceMock.haltedPatientRequest.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação paralisada com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou padrão em caso de falha e reverter isSubmitting', async () => {
      await createComponent({
        patient_request: { id: 57 } as PatientRequest,
      });
      patientRequestServiceMock.haltedPatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Não foi possível paralisar.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Não foi possível paralisar.');
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar paralisar a solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});