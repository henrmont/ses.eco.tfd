// patient-request-finish-back.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { PatientRequestFinishBackComponent } from './patient-request-finish-back.component';

interface PatientRequestFinishBackDialogData {
  patient_request?: PatientRequest;
  back_to_cost_assistance?: string;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestFinishBackComponent', () => {
  let component: PatientRequestFinishBackComponent;
  let fixture: ComponentFixture<PatientRequestFinishBackComponent>;

  let channelInstance: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    finishBackPatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestFinishBackDialogData = {
    patient_request: {
      id: 77,
      back_to_cost_assistance: 'Retorno previsto para 20/01/2027',
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestFinishBackDialogData | null
  ): Promise<void> {
    channelInstance = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelInstance;
      })
    );

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestFinishBackComponent],
        providers: [
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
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
    costAssistanceServiceMock = {
      finishBackPatientRequest: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e iniciar sem submissão em andamento', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['patientRequestId']()).toBe(77);
    expect(component['backToCostAssistance']()).toBe('Retorno previsto para 20/01/2027');
    expect(costAssistanceServiceMock.finishBackPatientRequest).not.toHaveBeenCalled();
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('backToCostAssistance()', () => {
    it.each([
      ['back_to_cost_assistance nulo', { patient_request: { id: 1, back_to_cost_assistance: null } }],
      ['back_to_cost_assistance ausente', { patient_request: { id: 1 } }],
      ['dados sem patient_request', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve usar o texto padrão quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as unknown as PatientRequestFinishBackDialogData | null);
      expect(component['backToCostAssistance']()).toBe('Informação de retorno não disponível.');
    });

    it('deve manter string vazia, pois o fallback usa ?? (apenas null/undefined)', async () => {
      await createComponent({
        patient_request: { id: 1, back_to_cost_assistance: '' } as unknown as PatientRequest,
      });
      expect(component['backToCostAssistance']()).toBe('');
    });

    it('deve ignorar back_to_cost_assistance enviado na raiz do MAT_DIALOG_DATA', async () => {
      await createComponent({
        patient_request: { id: 1 } as unknown as PatientRequest,
        back_to_cost_assistance: 'Valor na raiz',
      });
      expect(component['backToCostAssistance']()).toBe('Informação de retorno não disponível.');
    });
  });

  describe('onSubmit()', () => {
    it.each([
      ['patient_request sem id', { patient_request: {} as PatientRequest }],
      ['dados sem patient_request', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve exibir mensagem de erro quando patientRequestId estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as PatientRequestFinishBackDialogData | null);

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador da solicitação inválido.'
        );
        expect(costAssistanceServiceMock.finishBackPatientRequest).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(channelInstance.postMessage).not.toHaveBeenCalled();
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.finishBackPatientRequest.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(costAssistanceServiceMock.finishBackPatientRequest).toHaveBeenCalledTimes(1);
    });

    it('deve marcar submissão durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.finishBackPatientRequest.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(costAssistanceServiceMock.finishBackPatientRequest).toHaveBeenCalledWith(77);
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      response$.next({ message: 'Retorno finalizado pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Retorno finalizado pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      costAssistanceServiceMock.finishBackPatientRequest.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Retorno da solicitação finalizado com sucesso!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e liberar nova submissão em caso de falha', () => {
      costAssistanceServiceMock.finishBackPatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Retorno já finalizado.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Retorno já finalizado.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar finalizar o retorno da solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar finalizar o retorno da solicitação.'
      );
      expect(costAssistanceServiceMock.finishBackPatientRequest).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});