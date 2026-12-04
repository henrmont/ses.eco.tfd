// src/app/tfd/components/patient-request-cost-assistances/patient-request-finish-back/patient-request-finish-back.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestFinishBackComponent,
  PatientRequestFinishBackDialogData,
} from './patient-request-finish-back.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestFinishBackComponent', () => {
  let component: PatientRequestFinishBackComponent;
  let fixture: ComponentFixture<PatientRequestFinishBackComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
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
      id: 33,
      back_to_cost_assistance: 'Retornado para ajuste de diárias.',
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestFinishBackDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestFinishBackComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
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
    broadcastChannelMock = new MockBroadcastChannel();
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return broadcastChannelMock;
      })
    );

    costAssistanceServiceMock = {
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

  it('deve criar o componente, abrir o BroadcastChannel e expor backToCostAssistance', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['backToCostAssistance']).toBe('Retornado para ajuste de diárias.');
  });

  it('deve retornar mensagem padrão em backToCostAssistance quando informação ou dados estiverem ausentes', async () => {
    await createComponent({
      patient_request: { id: 33 } as unknown as PatientRequest,
    });
    expect(component['backToCostAssistance']).toBe('Informação de retorno não disponível.');

    await createComponent(null);
    expect(component['backToCostAssistance']).toBe('Informação de retorno não disponível.');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Finalização do retorno da solicitação (onSubmit)', () => {
    it('deve exibir mensagem e não chamar finishBackPatientRequest quando requestId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(costAssistanceServiceMock.finishBackPatientRequest).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação inválido.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve gerenciar isSubmitting, notificar BroadcastChannel e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.finishBackPatientRequest.mockReturnValue(pending$.asObservable());

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(costAssistanceServiceMock.finishBackPatientRequest).toHaveBeenCalledWith(33);

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(costAssistanceServiceMock.finishBackPatientRequest).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Retorno concluído!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Retorno concluído!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      costAssistanceServiceMock.finishBackPatientRequest.mockReturnValue(of({} as ApiResponse));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Retorno da solicitação finalizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      costAssistanceServiceMock.finishBackPatientRequest.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Pendência ainda não resolvida.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Pendência ainda não resolvida.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      costAssistanceServiceMock.finishBackPatientRequest.mockReturnValueOnce(
        throwError(() => new Error('Erro inesperado'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar finalizar o retorno da solicitação.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});