// src/app/tfd/components/payments/payment-move-from-archive/payment-move-from-archive.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { Payment } from '../../../models/payment.model';
import { PaymentService } from '../../../services/payment.service';
import { PaymentMoveFromArchiveComponent } from './payment-move-from-archive.component';

interface PaymentMoveFromArchiveDialogData {
  payment?: Payment;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PaymentMoveFromArchiveComponent', () => {
  let component: PaymentMoveFromArchiveComponent;
  let fixture: ComponentFixture<PaymentMoveFromArchiveComponent>;

  let channelInstance: MockBroadcastChannel;
  let paymentServiceMock: {
    movePaymentFromArchive: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PaymentMoveFromArchiveDialogData = {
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

  async function createComponent(dialogData: PaymentMoveFromArchiveDialogData | null): Promise<void> {
    channelInstance = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelInstance;
      })
    );

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PaymentMoveFromArchiveComponent],
        providers: [
          { provide: PaymentService, useValue: paymentServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PaymentMoveFromArchiveComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PaymentMoveFromArchiveComponent);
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
      movePaymentFromArchive: vi.fn(),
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
    expect(paymentServiceMock.movePaymentFromArchive).not.toHaveBeenCalled();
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
      await createComponent(dialogData as PaymentMoveFromArchiveDialogData | null);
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
        await createComponent(dialogData as PaymentMoveFromArchiveDialogData | null);

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador do pagamento inválido.'
        );
        expect(paymentServiceMock.movePaymentFromArchive).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(channelInstance.postMessage).not.toHaveBeenCalled();
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      paymentServiceMock.movePaymentFromArchive.mockReturnValueOnce(new Subject<ApiResponse>());

      component['onSubmit']();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(paymentServiceMock.movePaymentFromArchive).toHaveBeenCalledTimes(1);
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
    });

    it('deve marcar submissão durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      paymentServiceMock.movePaymentFromArchive.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(paymentServiceMock.movePaymentFromArchive).toHaveBeenCalledWith(55);
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      response$.next({ message: 'Pagamento retirado do arquivo pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Pagamento retirado do arquivo pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      paymentServiceMock.movePaymentFromArchive.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação retirada do arquivo com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e liberar nova submissão em caso de falha', () => {
      paymentServiceMock.movePaymentFromArchive
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Pagamento não está arquivado.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Pagamento não está arquivado.');
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar retirar a solicitação do arquivo.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar retirar a solicitação do arquivo.'
      );
      expect(paymentServiceMock.movePaymentFromArchive).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});