// src/app/tfd/components/patient-requests/patient-request-finish-back/patient-request-finish-back.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestService } from '../../../services/patient-request.service';
import { PatientRequestFinishBackComponent } from './patient-request-finish-back.component';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestFinishBackComponent', () => {
  let component: PatientRequestFinishBackComponent;
  let fixture: ComponentFixture<PatientRequestFinishBackComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientRequestServiceMock: {
    finishBackPatientRequest: ReturnType<typeof vi.fn>;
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
        imports: [PatientRequestFinishBackComponent],
        providers: [
          { provide: PatientRequestService, useValue: patientRequestServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestFinishBackComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestFinishBackComponent);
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
      finishBackPatientRequest: vi.fn(),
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
    expect(component['backToOwner']()).toBe('Informação de retorno não disponível.');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patient-requests-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve priorizar patient_request.back_to_owner, depois data.back_to_owner e usar fallback quando vazio', async () => {
    await createComponent({
      patient_request: {
        id: 10,
        back_to_owner: '  Retorno da Solicitação  ',
      } as unknown as PatientRequest,
      back_to_owner: 'Retorno do Dialog',
    });
    expect(component['backToOwner']()).toBe('Retorno da Solicitação');

    await createComponent({
      patient_request: {
        id: 10,
        back_to_owner: '   ',
      } as unknown as PatientRequest,
      back_to_owner: '  Retorno do Dialog  ',
    });
    expect(component['backToOwner']()).toBe('Retorno do Dialog');

    await createComponent({
      patient_request: { id: 10 } as unknown as PatientRequest,
      back_to_owner: '   ',
    });
    expect(component['backToOwner']()).toBe('Informação de retorno não disponível.');
  });

  describe('onSubmit', () => {
    it('deve exibir mensagem de ID inválido quando patient_request.id não existir', async () => {
      component['onSubmit']();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação inválido.'
      );
      expect(patientRequestServiceMock.finishBackPatientRequest).not.toHaveBeenCalled();

      await createComponent({ patient_request: {} as PatientRequest });
      component['onSubmit']();
      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(2);
      expect(patientRequestServiceMock.finishBackPatientRequest).not.toHaveBeenCalled();
    });

    it('deve finalizar retorno com mensagem da API, notificar BroadcastChannel e fechar dialog', async () => {
      await createComponent({
        patient_request: { id: 77 } as PatientRequest,
      });
      patientRequestServiceMock.finishBackPatientRequest.mockReturnValue(
        of({ message: 'Retorno concluído pela API.' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientRequestServiceMock.finishBackPatientRequest).toHaveBeenCalledWith(77);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Retorno concluído pela API.');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', async () => {
      await createComponent({
        patient_request: { id: 78 } as PatientRequest,
      });
      patientRequestServiceMock.finishBackPatientRequest.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Retorno da solicitação finalizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou padrão em caso de falha e reverter isSubmitting', async () => {
      await createComponent({
        patient_request: { id: 79 } as PatientRequest,
      });
      patientRequestServiceMock.finishBackPatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Retorno já finalizado.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Retorno já finalizado.');
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar finalizar o retorno da solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});