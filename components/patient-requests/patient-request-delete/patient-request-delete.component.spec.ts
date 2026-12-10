// src/app/tfd/components/patient-requests/patient-request-delete/patient-request-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestService } from '../../../services/patient-request.service';
import { PatientRequestDeleteComponent } from './patient-request-delete.component';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestDeleteComponent', () => {
  let component: PatientRequestDeleteComponent;
  let fixture: ComponentFixture<PatientRequestDeleteComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientRequestServiceMock: {
    deletePatientRequest: ReturnType<typeof vi.fn>;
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
        imports: [PatientRequestDeleteComponent],
        providers: [
          { provide: PatientRequestService, useValue: patientRequestServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestDeleteComponent);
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
      deletePatientRequest: vi.fn(),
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
    expect(component['patientName']()).toBe('Não informado');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patient-requests-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve resolver patientName a partir de data.patient_request ou usar fallback', async () => {
    await createComponent({
      patient_request: {
        id: 42,
        report: {
          patient_care: {
            patient: {
              name: '  Maria Clara  ',
            },
          },
        },
      } as unknown as PatientRequest,
    });

    expect(component['patientName']()).toBe('Maria Clara');

    await createComponent({
      patient_request: {
        id: 42,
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
        'Identificador da solicitação não encontrado.'
      );
      expect(patientRequestServiceMock.deletePatientRequest).not.toHaveBeenCalled();

      await createComponent({ patient_request: {} as PatientRequest });
      component['onSubmit']();
      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(2);
      expect(patientRequestServiceMock.deletePatientRequest).not.toHaveBeenCalled();
    });

    it('deve remover solicitação com mensagem da API, notificar BroadcastChannel e fechar dialog', async () => {
      await createComponent({
        patient_request: { id: 99 } as PatientRequest,
      });
      patientRequestServiceMock.deletePatientRequest.mockReturnValue(
        of({ message: 'Removida com sucesso pela API.' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientRequestServiceMock.deletePatientRequest).toHaveBeenCalledWith(99);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Removida com sucesso pela API.');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', async () => {
      await createComponent({
        patient_request: { id: 100 } as PatientRequest,
      });
      patientRequestServiceMock.deletePatientRequest.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação removida com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou padrão em caso de falha e reverter isSubmitting', async () => {
      await createComponent({
        patient_request: { id: 101 } as PatientRequest,
      });
      patientRequestServiceMock.deletePatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Solicitação não pode ser removida.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação não pode ser removida.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao tentar remover a solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});