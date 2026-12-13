// src/app/tfd/components/payments/payment-update/payment-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { Payment } from '../../../models/payment.model';
import { PaymentService } from '../../../services/payment.service';
import { PaymentUpdateComponent } from './payment-update.component';

interface PaymentUpdateDialogData {
  payment?: Payment;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PaymentUpdateComponent', () => {
  let component: PaymentUpdateComponent;
  let fixture: ComponentFixture<PaymentUpdateComponent>;

  let channelInstance: MockBroadcastChannel;
  let paymentServiceMock: {
    updatePayment: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const initialValues = {
    sigadoc: 'SIGA-2027/001',
    creditor: 'CRED-123',
    document_number: 'DOC-456',
  };

  const baseDialogData: PaymentUpdateDialogData = {
    payment: { id: 55, ...initialValues } as unknown as Payment,
  };

  const EMPTY_FORM = { sigadoc: '', creditor: '', document_number: '' };

  async function createComponent(dialogData: PaymentUpdateDialogData | null): Promise<void> {
    channelInstance = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelInstance;
      })
    );

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PaymentUpdateComponent],
        providers: [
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
    paymentServiceMock = {
      updatePayment: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e iniciar o formulário preenchido e válido', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-payments-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['updatePaymentForm'].getRawValue()).toEqual(initialValues);
    expect(component['updatePaymentForm'].valid).toBe(true);
    expect(component['updatePaymentForm'].enabled).toBe(true);
  });

  it('deve expor o mapeamento de mensagens de erro', () => {
    expect(component['errorMessages']).toEqual({
      sigadoc: [{ type: 'required', message: 'O número do SIGADOC é obrigatório.' }],
      creditor: [{ type: 'required', message: 'O código do credor é obrigatório.' }],
      document_number: [{ type: 'required', message: 'O número do documento é obrigatório.' }],
    });
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('estado inicial do formulário', () => {
    it.each([
      ['campos ausentes no pagamento', { payment: { id: 55 } }],
      ['campos nulos no pagamento', { payment: { id: 55, sigadoc: null, creditor: null, document_number: null } }],
      ['dados sem payment', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve iniciar com strings vazias e inválido quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as PaymentUpdateDialogData | null);

      expect(component['updatePaymentForm'].getRawValue()).toEqual(EMPTY_FORM);
      expect(component['updatePaymentForm'].invalid).toBe(true);
    });

    it('deve preencher apenas os campos informados', async () => {
      await createComponent({
        payment: { id: 55, sigadoc: 'SIGA-1' } as unknown as Payment,
      });

      expect(component['updatePaymentForm'].getRawValue()).toEqual({
        sigadoc: 'SIGA-1',
        creditor: '',
        document_number: '',
      });
    });
  });

  it.each([['sigadoc'], ['creditor'], ['document_number']])(
    'deve exigir o campo %s',
    (field) => {
      const form = component['updatePaymentForm'];
      const control = form.get(field)!;

      control.setValue('');
      expect(control.hasError('required')).toBe(true);
      expect(form.invalid).toBe(true);

      control.setValue('VALOR');
      expect(control.hasError('required')).toBe(false);
      expect(form.valid).toBe(true);
    }
  );

  it('deve desabilitar o formulário durante a submissão e reabilitar ao final (effect)', () => {
    component['isSubmitting'].set(true);
    fixture.detectChanges();
    expect(component['updatePaymentForm'].disabled).toBe(true);

    component['isSubmitting'].set(false);
    fixture.detectChanges();
    expect(component['updatePaymentForm'].enabled).toBe(true);
  });

  describe('onSubmit()', () => {
    it('não deve submeter e deve marcar campos como touched quando formulário for inválido', () => {
      component['updatePaymentForm'].patchValue({ creditor: '' });
      const markAllAsTouchedSpy = vi.spyOn(component['updatePaymentForm'], 'markAllAsTouched');

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(component['updatePaymentForm'].controls.creditor.touched).toBe(true);
      expect(paymentServiceMock.updatePayment).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve validar o formulário antes do id: sem id e com form inválido apenas marca como touched', async () => {
      await createComponent({});
      const markAllAsTouchedSpy = vi.spyOn(component['updatePaymentForm'], 'markAllAsTouched');

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
    });

    it.each([
      ['payment sem id', { payment: { ...initialValues } }],
      ['dados sem payment', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve exibir mensagem de erro quando o id do pagamento estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as PaymentUpdateDialogData | null);
        component['updatePaymentForm'].patchValue(initialValues);

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador do pagamento inválido.'
        );
        expect(paymentServiceMock.updatePayment).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo (checagem antes da validação)', () => {
      paymentServiceMock.updatePayment.mockReturnValueOnce(new Subject<ApiResponse>());

      component['onSubmit']();
      expect(component['isSubmitting']()).toBe(true);

      const markAllAsTouchedSpy = vi.spyOn(component['updatePaymentForm'], 'markAllAsTouched');
      component['updatePaymentForm'].patchValue({ sigadoc: '' });
      component['onSubmit']();

      expect(markAllAsTouchedSpy).not.toHaveBeenCalled();
      expect(paymentServiceMock.updatePayment).toHaveBeenCalledTimes(1);
    });

    it('deve desabilitar form durante envio, enviar os valores editados, notificar canal e fechar dialog no sucesso', () => {
      component['updatePaymentForm'].patchValue({ document_number: 'DOC-999' });
      const response$ = new Subject<ApiResponse>();
      paymentServiceMock.updatePayment.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['updatePaymentForm'].disabled).toBe(true);
      expect(paymentServiceMock.updatePayment).toHaveBeenCalledWith(55, {
        ...initialValues,
        document_number: 'DOC-999',
      });

      response$.next({ message: 'Pagamento atualizado pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['updatePaymentForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Pagamento atualizado pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      paymentServiceMock.updatePayment.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(paymentServiceMock.updatePayment).toHaveBeenCalledWith(55, initialValues);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Pagamento atualizado com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      paymentServiceMock.updatePayment
        .mockReturnValueOnce(throwError(() => ({ error: { message: 'Credor não encontrado no FIPLAN.' } })))
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Credor não encontrado no FIPLAN.');
      expect(component['isSubmitting']()).toBe(false);
      expect(component['updatePaymentForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao atualizar o pagamento.'
      );

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao atualizar o pagamento.'
      );
      expect(paymentServiceMock.updatePayment).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});