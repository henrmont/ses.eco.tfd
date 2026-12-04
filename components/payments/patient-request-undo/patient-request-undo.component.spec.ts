// src/app/tfd/components/payments/patient-request-undo/patient-request-undo.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestUndoComponent,
  PatientRequestUndoDialogData,
} from './patient-request-undo.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { Professionals } from '../../../enums/professionals';
import { PatientRequest } from '../../../models/patient-request.model';
import { PaymentService } from '../../../services/payment.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestUndoComponent (Payments)', () => {
  let component: PatientRequestUndoComponent;
  let fixture: ComponentFixture<PatientRequestUndoComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let paymentServiceMock: {
    undoPatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestUndoDialogData = {
    patient_request: {
      id: 42,
      report: {
        patient_care: {
          user: {
            professional: { name: 'Ana Cadastro' },
          },
        },
      },
      owner_professional: { name: 'Bruno Admin' },
      social_professional: { name: 'Carla Social' },
      medical_professional: { name: 'Dr. Diego Médico' },
      travel_professional: { name: 'Edu Passagem' },
      cost_assistance_professional: { name: 'Fabi Ajuda de Custo' },
    } as unknown as PatientRequest,
  };

  function fillValidForm(): void {
    component['undoForm'].setValue({
      to: 'cost_assistance',
      reason: 'Ajuste necessário na ajuda de custo',
    });
  }

  async function createComponent(
    dialogData: PatientRequestUndoDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestUndoComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PaymentService, useValue: paymentServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestUndoComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestUndoComponent);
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

    paymentServiceMock = {
      undoPatientRequest: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel, iniciar formulário inválido e montar destinationOptions', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-payments-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['undoForm'].invalid).toBe(true);
    expect(component['destinationOptions']()).toEqual([
      { value: 'user', label: `${Professionals.CADASTRO} (Ana Cadastro)` },
      { value: 'owner', label: `${Professionals.ADMINISTRATIVO} (Bruno Admin)` },
      { value: 'social', label: `${Professionals.ASSISTENTE_SOCIAL} (Carla Social)` },
      { value: 'medical', label: `${Professionals.MEDICO} (Dr. Diego Médico)` },
      { value: 'travel', label: `${Professionals.PASSAGEM} (Edu Passagem)` },
      {
        value: 'cost_assistance',
        label: `${Professionals.AJUDA_DE_CUSTO} (Fabi Ajuda de Custo)`,
      },
    ]);
  });

  it('deve retornar lista vazia em destinationOptions sem patient_request e usar "Não informado" quando profissionais faltarem', async () => {
    await createComponent(null);
    expect(component['destinationOptions']()).toEqual([]);

    await createComponent({
      patient_request: { id: 42 } as unknown as PatientRequest,
    });
    expect(component['destinationOptions']()).toEqual([
      { value: 'user', label: `${Professionals.CADASTRO} (Não informado)` },
      { value: 'owner', label: `${Professionals.ADMINISTRATIVO} (Não informado)` },
      { value: 'social', label: `${Professionals.ASSISTENTE_SOCIAL} (Não informado)` },
      { value: 'medical', label: `${Professionals.MEDICO} (Não informado)` },
      { value: 'travel', label: `${Professionals.PASSAGEM} (Não informado)` },
      { value: 'cost_assistance', label: `${Professionals.AJUDA_DE_CUSTO} (Não informado)` },
    ]);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Devolução da solicitação (onSubmit)', () => {
    it('não deve enviar e deve marcar campos como tocados quando undoForm for inválido', () => {
      component['onSubmit']();

      expect(paymentServiceMock.undoPatientRequest).not.toHaveBeenCalled();
      expect(component['undoForm'].get('to')?.touched).toBe(true);
      expect(component['undoForm'].get('reason')?.touched).toBe(true);
    });

    it('deve exibir mensagem e não chamar undoPatientRequest quando requestId estiver ausente', async () => {
      await createComponent(null);
      fillValidForm();

      component['onSubmit']();

      expect(paymentServiceMock.undoPatientRequest).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação inválido.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve gerenciar isSubmitting e disabled do formulário, notificar BroadcastChannel e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      paymentServiceMock.undoPatientRequest.mockReturnValue(pending$.asObservable());
      fillValidForm();

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['undoForm'].disabled).toBe(true);
      expect(paymentServiceMock.undoPatientRequest).toHaveBeenCalledWith(42, {
        to: 'cost_assistance',
        reason: 'Ajuste necessário na ajuda de custo',
      });

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(paymentServiceMock.undoPatientRequest).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Solicitação devolvida com sucesso!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['undoForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação devolvida com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      paymentServiceMock.undoPatientRequest.mockReturnValue(of({} as ApiResponse));
      fillValidForm();

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação devolvida com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      fillValidForm();
      paymentServiceMock.undoPatientRequest.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Setor de destino indisponível.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Setor de destino indisponível.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      fillValidForm();
      paymentServiceMock.undoPatientRequest.mockReturnValueOnce(
        throwError(() => new Error('Erro inesperado'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar devolver a solicitação.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});