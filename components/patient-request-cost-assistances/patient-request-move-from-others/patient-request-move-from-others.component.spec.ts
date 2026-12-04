// src/app/tfd/components/patient-request-cost-assistances/patient-request-move-from-others/patient-request-move-from-others.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestMoveFromOthersComponent,
  PatientRequestMoveFromOthersDialogData,
} from './patient-request-move-from-others.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestMoveFromOthersComponent', () => {
  let component: PatientRequestMoveFromOthersComponent;
  let fixture: ComponentFixture<PatientRequestMoveFromOthersComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    movePatientRequestFromOthers: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestMoveFromOthersDialogData = {
    patient_request: {
      id: 33,
      report: {
        patient_care: {
          patient: {
            name: 'Carlos Pereira',
          },
        },
      },
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestMoveFromOthersDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestMoveFromOthersComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestMoveFromOthersComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestMoveFromOthersComponent);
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
      movePatientRequestFromOthers: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e expor patientName', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['patientName']()).toBe('Carlos Pereira');
  });

  it('deve retornar "Não informado" em patientName quando dados do paciente ou solicitação estiverem ausentes', async () => {
    await createComponent({
      patient_request: { id: 33 } as unknown as PatientRequest,
    });
    expect(component['patientName']()).toBe('Não informado');

    await createComponent(null);
    expect(component['patientName']()).toBe('Não informado');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Movimentação da solicitação de outros setores (onSubmit)', () => {
    it('deve exibir mensagem e não chamar movePatientRequestFromOthers quando patientRequestId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(costAssistanceServiceMock.movePatientRequestFromOthers).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação inválido.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve gerenciar isSubmitting, notificar BroadcastChannel e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.movePatientRequestFromOthers.mockReturnValue(pending$.asObservable());

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(costAssistanceServiceMock.movePatientRequestFromOthers).toHaveBeenCalledWith(33);

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(costAssistanceServiceMock.movePatientRequestFromOthers).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Solicitação movida com sucesso!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação movida com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      costAssistanceServiceMock.movePatientRequestFromOthers.mockReturnValue(
        of({} as ApiResponse)
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação movimentada com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      costAssistanceServiceMock.movePatientRequestFromOthers.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Não foi possível movimentar a solicitação.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível movimentar a solicitação.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      costAssistanceServiceMock.movePatientRequestFromOthers.mockReturnValueOnce(
        throwError(() => new Error('Erro inesperado'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar movimentar a solicitação.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});