// src/app/tfd/components/payments/payment-halted/payment-halted.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { Payment } from '../../../models/payment.model';
import { PaymentService } from '../../../services/payment.service';
import { PaymentHaltedComponent } from './payment-halted.component';

interface PaymentHaltedDialogData {
  payment?: Payment;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PaymentHaltedComponent', () => {
  let component: PaymentHaltedComponent;
  let fixture: ComponentFixture<PaymentHaltedComponent>;

  let channelInstance: MockBroadcastChannel;
  let paymentServiceMock: {
    haltedPayment: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PaymentHaltedDialogData = {
    payment: {
      id: 55,
      is_payment_bookmark: true,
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

  async function createComponent(dialogData: PaymentHaltedDialogData | null): Promise<void> {
    channelInstance = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelInstance;
      })
    );

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PaymentHaltedComponent],
        providers: [
          { provide: PaymentService, useValue: paymentServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PaymentHaltedComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PaymentHaltedComponent);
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
      haltedPayment: vi.fn(),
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
    expect(component['isBookmark']()).toBe(true);
    expect(paymentServiceMock.haltedPayment).not.toHaveBeenCalled();
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('isBookmark()', () => {
    it.each([
      ['true', true],
      ['1', 1],
      ['"1"', '1'],
    ])('deve retornar true quando is_payment_bookmark for %s', async (_label, value) => {
      await createComponent({ payment: { id: 1, is_payment_bookmark: value } as unknown as Payment });
      expect(component['isBookmark']()).toBe(true);
    });

    it.each([
      ['false', false],
      ['0', 0],
      ['null', null],
      ['ausente', undefined],
    ])('deve retornar false quando is_payment_bookmark for %s', async (_label, value) => {
      await createComponent({ payment: { id: 1, is_payment_bookmark: value } as unknown as Payment });
      expect(component['isBookmark']()).toBe(false);
    });

    it('deve ignorar flags de bookmark de outros contextos (prestação de contas e ajuda de custo)', async () => {
      await createComponent({
        payment: {
          id: 1,
          is_accountability_bookmark: true,
          is_cost_assistance_bookmark: true,
        } as unknown as Payment,
      });
      expect(component['isBookmark']()).toBe(false);
    });

    it.each([
      ['dados sem payment', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve retornar false quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as PaymentHaltedDialogData | null);
      expect(component['isBookmark']()).toBe(false);
    });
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
      await createComponent(dialogData as PaymentHaltedDialogData | null);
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
        await createComponent(dialogData as PaymentHaltedDialogData | null);

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador do pagamento inválido.'
        );
        expect(paymentServiceMock.haltedPayment).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(channelInstance.postMessage).not.toHaveBeenCalled();
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      paymentServiceMock.haltedPayment.mockReturnValueOnce(new Subject<ApiResponse>());

      component['onSubmit']();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(paymentServiceMock.haltedPayment).toHaveBeenCalledTimes(1);
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
    });

    it('deve marcar submissão durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      paymentServiceMock.haltedPayment.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(paymentServiceMock.haltedPayment).toHaveBeenCalledWith(55);
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      response$.next({ message: 'Sobrestamento atualizado pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Sobrestamento atualizado pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      paymentServiceMock.haltedPayment.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Status de sobrestamento atualizado!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e liberar nova submissão em caso de falha', () => {
      paymentServiceMock.haltedPayment
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Pagamento já está arquivado.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Pagamento já está arquivado.');
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro operacional ao atualizar o sobrestamento.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro operacional ao atualizar o sobrestamento.'
      );
      expect(paymentServiceMock.haltedPayment).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});