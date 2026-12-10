// src/app/tfd/components/patient-request-opinions/patient-request-finish-back/patient-request-finish-back.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import {
  OpinionAreaType,
  PatientRequestOpinionService,
} from '../../../services/patient-request-opinion.service';
import { PatientRequestFinishBackComponent } from './patient-request-finish-back.component';

type PatientRequestFinishBackDialogData = {
  patient_request?: PatientRequest;
  type?: OpinionAreaType;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestFinishBackComponent', () => {
  let component: PatientRequestFinishBackComponent;
  let fixture: ComponentFixture<PatientRequestFinishBackComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let opinionServiceMock: {
    finishBackPatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientRequestFinishBackDialogData | null = null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestFinishBackComponent],
        providers: [
          { provide: PatientRequestOpinionService, useValue: opinionServiceMock },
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

    opinionServiceMock = {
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
    expect(component['backMessage']()).toBe('Informação de retorno não disponível.');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-opinions-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Computed backMessage', () => {
    it('deve usar back_to_medical quando type for "medical" e back_to_social caso contrário, com fallback quando vazio', async () => {
      await createComponent({
        type: 'medical',
        patient_request: {
          id: 10,
          back_to_medical: '  Retorno médico informado  ',
          back_to_social: 'Retorno social informado',
        } as unknown as PatientRequest,
      });
      expect(component['backMessage']()).toBe('Retorno médico informado');

      await createComponent({
        type: 'medical',
        patient_request: {
          id: 10,
          back_to_medical: '   ',
          back_to_social: 'Retorno social informado',
        } as unknown as PatientRequest,
      });
      expect(component['backMessage']()).toBe('Informação de retorno não disponível.');

      await createComponent({
        type: 'social',
        patient_request: {
          id: 10,
          back_to_medical: 'Retorno médico informado',
          back_to_social: '  Retorno social informado  ',
        } as unknown as PatientRequest,
      });
      expect(component['backMessage']()).toBe('Retorno social informado');

      await createComponent({
        type: 'social',
        patient_request: {
          id: 10,
          back_to_social: '   ',
        } as unknown as PatientRequest,
      });
      expect(component['backMessage']()).toBe('Informação de retorno não disponível.');
    });
  });

  describe('onSubmit', () => {
    it('deve exibir mensagem de erro quando patient_request.id ou type estiverem ausentes', async () => {
      component['onSubmit']();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação ou perfil inválido.'
      );
      expect(opinionServiceMock.finishBackPatientRequest).not.toHaveBeenCalled();

      await createComponent({
        type: 'medical',
        patient_request: {} as PatientRequest,
      });
      component['onSubmit']();

      await createComponent({
        patient_request: { id: 77 } as PatientRequest,
      });
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(3);
      expect(opinionServiceMock.finishBackPatientRequest).not.toHaveBeenCalled();
    });

    it('deve finalizar retorno com mensagem da API, notificar BroadcastChannel e fechar dialog', async () => {
      await createComponent({
        type: 'medical',
        patient_request: { id: 77 } as PatientRequest,
      });
      opinionServiceMock.finishBackPatientRequest.mockReturnValue(
        of({ message: 'Retorno concluído pela API.' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.finishBackPatientRequest).toHaveBeenCalledWith('medical', 77);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Retorno concluído pela API.');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', async () => {
      await createComponent({
        type: 'social',
        patient_request: { id: 78 } as PatientRequest,
      });
      opinionServiceMock.finishBackPatientRequest.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.finishBackPatientRequest).toHaveBeenCalledWith('social', 78);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Retorno da solicitação finalizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou padrão em caso de falha e reverter isSubmitting', async () => {
      await createComponent({
        type: 'medical',
        patient_request: { id: 79 } as PatientRequest,
      });
      opinionServiceMock.finishBackPatientRequest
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