// src/app/tfd/components/payments/payment-halted/payment-halted.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PaymentHaltedComponent,
  PaymentHaltedDialogData,
} from './payment-halted.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { Payment } from '../../../models/payment.model';
import { PaymentService } from '../../../services/payment.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PaymentHaltedComponent', () => {
  let component: PaymentHaltedComponent;
  let fixture: ComponentFixture<PaymentHaltedComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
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
      id: 33,
    } as unknown as Payment,
  };

  async function createComponent(
    dialogData: PaymentHaltedDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PaymentHaltedComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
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

  beforeEach(async () => {
    broadcastChannelMock = new MockBroadcastChannel();
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return broadcastChannelMock;
      })
    );

    paymentServiceMock = {
      haltedPayment: vi.fn(),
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

  it('deve criar o componente e abrir o BroadcastChannel com isSubmitting falso', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-payments-channel');
    expect(component['isSubmitting']()).toBe(false);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Sobrestamento do pagamento (onSubmit)', () => {
    it('deve exibir mensagem e não chamar haltedPayment quando paymentId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(paymentServiceMock.haltedPayment).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do pagamento inválido.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve gerenciar isSubmitting, evitar duplo envio, notificar BroadcastChannel e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      paymentServiceMock.haltedPayment.mockReturnValue(pending$.asObservable());

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(paymentServiceMock.haltedPayment).toHaveBeenCalledWith(33);

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(paymentServiceMock.haltedPayment).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Pagamento sobrestado com sucesso!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Pagamento sobrestado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      paymentServiceMock.haltedPayment.mockReturnValue(of({} as ApiResponse));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Status de sobrestamento atualizado!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      paymentServiceMock.haltedPayment.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Não é possível sobrestar este pagamento.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não é possível sobrestar este pagamento.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      paymentServiceMock.haltedPayment.mockReturnValueOnce(
        throwError(() => new Error('Erro inesperado'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro operacional ao atualizar o sobrestamento.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});