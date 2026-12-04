// src/app/tfd/components/payments/payment-memo/payment-memo.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PaymentMemoComponent,
  PaymentMemoDialogData,
} from './payment-memo.component';
import { MessageService } from '../../../../core/services/message.service';
import { Payment } from '../../../models/payment.model';
import { PaymentService } from '../../../services/payment.service';

describe('PaymentMemoComponent', () => {
  let component: PaymentMemoComponent;
  let fixture: ComponentFixture<PaymentMemoComponent>;

  let paymentServiceMock: {
    downloadMemoPdf: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PaymentMemoDialogData = {
    payment: {
      id: 33,
      document_number: '2026-001',
      travel: {
        passengers: [
          { escort_id: 1, escort: { name: 'João Acompanhante' } },
          { escort_id: null, escort: { name: 'Paciente Ignorado' } },
          { escort_id: 2, escort: { name: 'Maria Acompanhante' } },
        ],
      },
    } as unknown as Payment,
  };

  async function createComponent(
    dialogData: PaymentMemoDialogData | null = baseDialogData,
    withMemoContent = false
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PaymentMemoComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PaymentService, useValue: paymentServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PaymentMemoComponent, {
        set: {
          template: withMemoContent
            ? `
              <div #memoContent>
                <p>Cabeçalho do memorando</p>
                <table>
                  <thead>
                    <tr><th>Item</th><th>Valor</th></tr>
                  </thead>
                  <tbody>
                    <tr><td>Diária</td><td>100</td></tr>
                  </tbody>
                </table>
              </div>
            `
            : '',
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PaymentMemoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    paymentServiceMock = {
      downloadMemoPdf: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    await createComponent();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente com isSubmitting falso', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
  });

  describe('Métodos auxiliares (getEscortNames e calcDailyTotal)', () => {
    it('deve retornar nomes dos acompanhantes separados por vírgula ou "Não informado"', () => {
      expect(component['getEscortNames'](baseDialogData)).toBe(
        'João Acompanhante, Maria Acompanhante'
      );

      expect(component['getEscortNames']({ payment: {} } as PaymentMemoDialogData)).toBe(
        'Não informado'
      );

      expect(
        component['getEscortNames']({
          payment: {
            travel: {
              passengers: [{ escort_id: 1, escort: { name: null } }],
            },
          },
        } as unknown as PaymentMemoDialogData)
      ).toBe('Não informado');

      expect(component['getEscortNames'](null)).toBe('Não informado');
    });

    it('deve calcular o total da diária corretamente e tratar valores ausentes como zero', () => {
      expect(
        component['calcDailyTotal']({
          amount: 3,
          daily_cost: { name: 'Pernoite', value: 150.5 },
        })
      ).toBe(451.5);

      expect(component['calcDailyTotal']({ amount: 2, daily_cost: null })).toBe(0);
      expect(component['calcDailyTotal'](undefined)).toBe(0);
    });
  });

  describe('Cópia do memorando (onCopyText)', () => {
    it('deve retornar silenciosamente quando memoContent não estiver disponível', () => {
      component['onCopyText']();
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
    });

    it('deve copiar conteúdo formatado via execCommand quando bem-sucedido', async () => {
      await createComponent(baseDialogData, true);

      const execCommandMock = vi.fn().mockReturnValue(true);
      Object.defineProperty(document, 'execCommand', {
        value: execCommandMock,
        configurable: true,
        writable: true,
      });

      const removeAllRangesMock = vi.fn();
      const addRangeMock = vi.fn();
      vi.spyOn(window, 'getSelection').mockReturnValue({
        removeAllRanges: removeAllRangesMock,
        addRange: addRangeMock,
      } as unknown as Selection);

      component['onCopyText']();

      expect(execCommandMock).toHaveBeenCalledWith('copy');
      expect(removeAllRangesMock).toHaveBeenCalledTimes(2);
      expect(addRangeMock).toHaveBeenCalledTimes(1);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Memorando copiado para a área de transferência!'
      );
    });

    it('deve usar fallback de texto puro quando execCommand falhar ou lançar exceção', async () => {
      await createComponent(baseDialogData, true);

      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: writeTextMock },
        configurable: true,
        writable: true,
      });

      Object.defineProperty(document, 'execCommand', {
        value: vi.fn().mockReturnValue(false),
        configurable: true,
        writable: true,
      });
      vi.spyOn(window, 'getSelection').mockReturnValue(null);

      component['onCopyText']();
      await Promise.resolve();

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Texto do memorando copiado!');

      messageServiceMock.showMessage.mockClear();
      Object.defineProperty(document, 'execCommand', {
        value: vi.fn().mockImplementation(() => {
          throw new Error('execCommand bloqueado');
        }),
        configurable: true,
        writable: true,
      });

      component['onCopyText']();
      await Promise.resolve();

      expect(writeTextMock).toHaveBeenCalledTimes(2);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Texto do memorando copiado!');
    });
  });

  describe('Download do PDF do memorando (downloadMemoPdf)', () => {
    it('deve exibir erro e não chamar downloadMemoPdf quando paymentId estiver ausente', async () => {
      await createComponent(null);

      component['downloadMemoPdf']();

      expect(paymentServiceMock.downloadMemoPdf).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro: Identificador do pagamento não encontrado.'
      );
    });

    it('deve gerenciar isSubmitting, evitar duplo envio e disparar download do PDF no sucesso', () => {
      const pending$ = new Subject<Blob>();
      paymentServiceMock.downloadMemoPdf.mockReturnValue(pending$.asObservable());

      const createObjectURLMock = vi.fn().mockReturnValue('blob:http://localhost/memo-pdf');
      const revokeObjectURLMock = vi.fn();
      vi.stubGlobal('URL', {
        createObjectURL: createObjectURLMock,
        revokeObjectURL: revokeObjectURLMock,
      });

      const clickMock = vi.fn();
      const realCreateElement = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
        const el = realCreateElement(tagName);
        if (tagName === 'a') {
          el.click = clickMock;
        }
        return el;
      }) as typeof document.createElement);

      component['downloadMemoPdf']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(paymentServiceMock.downloadMemoPdf).toHaveBeenCalledWith(33);

      // Evita disparo duplicado enquanto já está baixando
      component['downloadMemoPdf']();
      expect(paymentServiceMock.downloadMemoPdf).toHaveBeenCalledTimes(1);

      pending$.next(new Blob(['pdf-content'], { type: 'application/pdf' }));
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(createObjectURLMock).toHaveBeenCalledTimes(1);
      expect(clickMock).toHaveBeenCalledTimes(1);
      expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:http://localhost/memo-pdf');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Download do PDF iniciado com sucesso!'
      );
    });

    it('deve usar paymentId no nome do arquivo quando document_number não existir', async () => {
      await createComponent({
        payment: { id: 99 } as unknown as Payment,
      });
      paymentServiceMock.downloadMemoPdf.mockReturnValue(
        of(new Blob(['pdf'], { type: 'application/pdf' }))
      );

      const createObjectURLMock = vi.fn().mockReturnValue('blob:http://localhost/99');
      const revokeObjectURLMock = vi.fn();
      vi.stubGlobal('URL', {
        createObjectURL: createObjectURLMock,
        revokeObjectURL: revokeObjectURLMock,
      });

      let downloadAttr = '';
      const clickMock = vi.fn();
      const realCreateElement = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
        const el = realCreateElement(tagName);
        if (tagName === 'a') {
          Object.defineProperty(el, 'download', {
            set: (val: string) => {
              downloadAttr = val;
            },
            get: () => downloadAttr,
            configurable: true,
          });
          el.click = clickMock;
        }
        return el;
      }) as typeof document.createElement);

      component['downloadMemoPdf']();
      fixture.detectChanges();

      expect(downloadAttr).toBe('memorando_99.pdf');
      expect(clickMock).toHaveBeenCalledTimes(1);
    });

    it('deve exibir mensagem de erro da API ou fallback em caso de falha no download', () => {
      paymentServiceMock.downloadMemoPdf.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Memorando indisponível.' } }))
      );

      component['downloadMemoPdf']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Memorando indisponível.');
      expect(component['isSubmitting']()).toBe(false);

      paymentServiceMock.downloadMemoPdf.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      component['downloadMemoPdf']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar realizar o download do memorando.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});