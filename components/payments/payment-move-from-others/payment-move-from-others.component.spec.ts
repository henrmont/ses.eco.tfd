// src/app/tfd/components/payments/payment-move-from-others/payment-move-from-others.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { Payment } from '../../../models/payment.model';
import { PaymentService } from '../../../services/payment.service';
import { PaymentMoveFromOthersComponent } from './payment-move-from-others.component';

interface PaymentMoveFromOthersDialogData {
  payment?: Payment;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PaymentMoveFromOthersComponent', () => {
  let component: PaymentMoveFromOthersComponent;
  let fixture: ComponentFixture<PaymentMoveFromOthersComponent>;

  let channelInstance: MockBroadcastChannel;
  let paymentServiceMock: {
    movePaymentFromOthers: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PaymentMoveFromOthersDialogData = {
    payment: {
      id: 55,
      patient_request: {
        id: 77,
        report: {
          patient_care: {
            patient: { name: '  Maria da Silva  ' },
          },
        },
      },
    } as unknown as Payment,
  };

  async function createComponent(dialogData: PaymentMoveFromOthersDialogData | null): Promise<void> {
    channelInstance = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelInstance;
      })
    );

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PaymentMoveFromOthersComponent],
        providers: [
          { provide: PaymentService, useValue: paymentServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PaymentMoveFromOthersComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PaymentMoveFromOthersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Cria o componente com um pagamento cujo patient_request é o informado. */
  async function createWithPatientRequest(patientRequest: unknown): Promise<void> {
    await createComponent({
      payment: { id: 55, patient_request: patientRequest } as unknown as Payment,
    });
  }

  beforeEach(async () => {
    paymentServiceMock = {
      movePaymentFromOthers: vi.fn(),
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
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-payments-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['patientName']()).toBe('Maria da Silva');
    expect(paymentServiceMock.movePaymentFromOthers).not.toHaveBeenCalled();
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('patientName()', () => {
    it.each([
      ['nome vazio', { report: { patient_care: { patient: { name: '' } } } }],
      ['nome só com espaços', { report: { patient_care: { patient: { name: '   ' } } } }],
      ['nome ausente', { report: { patient_care: { patient: {} } } }],
      ['patient ausente', { report: { patient_care: {} } }],
      ['patient_care ausente', { report: {} }],
      ['report ausente', {}],
      ['patient_request nulo', null],
    ])('deve usar o nome padrão quando %s', async (_label, patientRequest) => {
      await createWithPatientRequest(patientRequest);
      expect(component['patientName']()).toBe('Não informado');
    });

    it.each([
      ['dados sem payment', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve usar o nome padrão quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as PaymentMoveFromOthersDialogData | null);
      expect(component['patientName']()).toBe('Não informado');
    });
  });

  describe('onSubmit()', () => {
    it.each([
      ['payment sem id', { payment: { patient_request: {} } as unknown as Payment }],
      ['dados sem payment', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve exibir mensagem de erro quando o id do pagamento estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as PaymentMoveFromOthersDialogData | null);

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador do pagamento inválido.'
        );
        expect(paymentServiceMock.movePaymentFromOthers).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(channelInstance.postMessage).not.toHaveBeenCalled();
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      paymentServiceMock.movePaymentFromOthers.mockReturnValueOnce(new Subject<ApiResponse>());

      component['onSubmit']();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(paymentServiceMock.movePaymentFromOthers).toHaveBeenCalledTimes(1);
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
    });

    it('deve marcar submissão durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      paymentServiceMock.movePaymentFromOthers.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(paymentServiceMock.movePaymentFromOthers).toHaveBeenCalledWith(55);
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      response$.next({ message: 'Pagamento movimentado pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Pagamento movimentado pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      paymentServiceMock.movePaymentFromOthers.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação movimentada com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e liberar nova submissão em caso de falha', () => {
      paymentServiceMock.movePaymentFromOthers
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Pagamento não pode ser movimentado.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Pagamento não pode ser movimentado.');
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar movimentar a solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar movimentar a solicitação.'
      );
      expect(paymentServiceMock.movePaymentFromOthers).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});