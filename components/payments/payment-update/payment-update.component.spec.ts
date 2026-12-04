// src/app/tfd/components/payments/payment-update/payment-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PaymentUpdateComponent,
  PaymentUpdateDialogData,
} from './payment-update.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { Payment } from '../../../models/payment.model';
import { PaymentService } from '../../../services/payment.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PaymentUpdateComponent', () => {
  let component: PaymentUpdateComponent;
  let fixture: ComponentFixture<PaymentUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let paymentServiceMock: {
    updatePayment: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PaymentUpdateDialogData = {
    payment: {
      id: 33,
      sigadoc: 'SIG-100',
      creditor: 'CRED-200',
      document_number: 'DOC-300',
    } as unknown as Payment,
  };

  function fillValidForm(): void {
    component['updatePaymentForm'].setValue({
      sigadoc: 'SIG-999',
      creditor: 'CRED-888',
      document_number: 'DOC-777',
    });
  }

  async function createComponent(
    dialogData: PaymentUpdateDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PaymentUpdateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PaymentService, useValue: paymentServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PaymentUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PaymentUpdateComponent);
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
      updatePayment: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e preencher o formulário com os dados do pagamento', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-payments-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['updatePaymentForm'].valid).toBe(true);
    expect(component['updatePaymentForm'].value).toEqual({
      sigadoc: 'SIG-100',
      creditor: 'CRED-200',
      document_number: 'DOC-300',
    });
  });

  it('deve iniciar o formulário inválido com campos nulos quando payment ou campos estiverem ausentes', async () => {
    await createComponent(null);
    expect(component['updatePaymentForm'].invalid).toBe(true);
    expect(component['updatePaymentForm'].getRawValue()).toEqual({
      sigadoc: null,
      creditor: null,
      document_number: null,
    });
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Atualização do pagamento (onSubmit)', () => {
    it('deve exibir mensagem e não chamar updatePayment quando paymentId estiver ausente', async () => {
      await createComponent(null);
      fillValidForm();

      component['onSubmit']();

      expect(paymentServiceMock.updatePayment).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do pagamento não encontrado.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve enviar e deve marcar campos como tocados quando updatePaymentForm for inválido', async () => {
      await createComponent({
        payment: { id: 33 } as unknown as Payment,
      });

      component['onSubmit']();

      expect(paymentServiceMock.updatePayment).not.toHaveBeenCalled();
      expect(component['updatePaymentForm'].get('sigadoc')?.touched).toBe(true);
      expect(component['updatePaymentForm'].get('creditor')?.touched).toBe(true);
      expect(component['updatePaymentForm'].get('document_number')?.touched).toBe(true);
    });

    it('deve gerenciar isSubmitting e disabled do formulário, evitar duplo envio, notificar BroadcastChannel e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      paymentServiceMock.updatePayment.mockReturnValue(pending$.asObservable());
      fillValidForm();

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['updatePaymentForm'].disabled).toBe(true);
      expect(paymentServiceMock.updatePayment).toHaveBeenCalledWith(33, {
        sigadoc: 'SIG-999',
        creditor: 'CRED-888',
        document_number: 'DOC-777',
      });

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(paymentServiceMock.updatePayment).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Pagamento salvo com sucesso!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['updatePaymentForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Pagamento salvo com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      paymentServiceMock.updatePayment.mockReturnValue(of({} as ApiResponse));
      fillValidForm();

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Pagamento atualizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      fillValidForm();
      paymentServiceMock.updatePayment.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Número de documento duplicado.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Número de documento duplicado.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      fillValidForm();
      paymentServiceMock.updatePayment.mockReturnValueOnce(
        throwError(() => new Error('Erro inesperado'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao atualizar o pagamento.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});