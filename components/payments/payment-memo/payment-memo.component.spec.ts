// src/app/tfd/components/payments/payment-memo/payment-memo.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { Payment } from '../../../models/payment.model';
import { PaymentService } from '../../../services/payment.service';
import { PaymentMemoComponent } from './payment-memo.component';

interface PaymentMemoDialogData {
  payment?: Payment;
}

/** Template mínimo com o elemento #memoContent usado pelo onCopyText(). */
const MEMO_TEMPLATE = `
  <div #memoContent id="memo-original" style="background-color: red;">
    <p>Memorando de pagamento</p>
    <table>
      <tr><th>Diária</th><th>Valor</th></tr>
      <tr><td>Completa</td><td>R$ 150,00</td></tr>
    </table>
  </div>
`;

const TABLE_STYLE =
  'border-collapse: collapse; width: 100%; border: 1px solid #000; background-color: transparent;';
const CELL_STYLE =
  'border: 1px solid #000000; padding: 6px 10px; text-align: center; font-family: Arial, sans-serif; font-size: 11pt; background-color: transparent;';

describe('PaymentMemoComponent', () => {
  let component: PaymentMemoComponent;
  let fixture: ComponentFixture<PaymentMemoComponent>;

  let paymentServiceMock: {
    downloadMemoPdf: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  let execCommandMock: ReturnType<typeof vi.fn>;
  let writeTextMock: ReturnType<typeof vi.fn>;
  let createObjectURLMock: ReturnType<typeof vi.fn>;
  let revokeObjectURLMock: ReturnType<typeof vi.fn>;

  const mockPayment = {
    id: 55,
    document_number: 'MEMO-2027-001',
    patient_request: {
      id: 77,
      report: { patient_care: { patient: { name: '  Maria da Silva  ' } } },
      hospital_unity: { city: '  São Paulo  ', state: ' SP ' },
    },
    travel: {
      passengers: [
        { escort_id: null, escort: null },
        { escort_id: 20, escort: { name: '  João Souza  ' } },
        { escort_id: 21, escort: { name: 'Ana Lima' } },
      ],
    },
    cost_assistance: {
      cost_assistance_dailies: [
        { amount: 2, daily_cost: { name: 'Diária Completa', value: 150 } },
        { amount: 1, daily_cost: { name: 'Meia Diária', value: 75 } },
      ],
    },
  } as unknown as Payment;

  const baseDialogData: PaymentMemoDialogData = { payment: mockPayment };

  async function createComponent(
    dialogData: PaymentMemoDialogData | null,
    template = ''
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PaymentMemoComponent],
        providers: [
          { provide: PaymentService, useValue: paymentServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PaymentMemoComponent, {
        set: { template },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PaymentMemoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Cria o componente com um pagamento formado pelos campos informados. */
  async function createWithPayment(payment: Record<string, unknown>): Promise<void> {
    await createComponent({ payment: payment as unknown as Payment });
  }

  /** Descritores originais das propriedades sobrescritas, para restaurar após cada teste. */
  const originalDescriptors: [object, string, PropertyDescriptor | undefined][] = [];

  /** Define uma propriedade de teste, sobrescrevendo a existente (ou criando, se o jsdom não tiver). */
  function defineProperty(target: object, key: string, value: unknown): void {
    if (!originalDescriptors.some(([t, k]) => t === target && k === key)) {
      originalDescriptors.push([target, key, Object.getOwnPropertyDescriptor(target, key)]);
    }
    Object.defineProperty(target, key, { value, configurable: true, writable: true });
  }

  /** Restaura (ou remove) as propriedades sobrescritas por defineProperty(). */
  function restoreProperties(): void {
    while (originalDescriptors.length) {
      const [target, key, descriptor] = originalDescriptors.pop()!;
      if (descriptor) {
        Object.defineProperty(target, key, descriptor);
      } else {
        delete (target as Record<string, unknown>)[key];
      }
    }
  }

  beforeEach(async () => {
    paymentServiceMock = {
      downloadMemoPdf: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    execCommandMock = vi.fn().mockReturnValue(true);
    writeTextMock = vi.fn().mockResolvedValue(undefined);
    createObjectURLMock = vi.fn(() => 'blob:memo-url');
    revokeObjectURLMock = vi.fn();

    defineProperty(document, 'execCommand', execCommandMock);
    defineProperty(navigator, 'clipboard', { writeText: writeTextMock });
    defineProperty(URL, 'createObjectURL', createObjectURLMock);
    defineProperty(URL, 'revokeObjectURL', revokeObjectURLMock);

    await createComponent(baseDialogData);
  });

  afterEach(() => {
    restoreProperties();

    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente e expor os dados do pagamento', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['payment']()).toEqual(mockPayment);
    expect(component['patientName']()).toBe('Maria da Silva');
    expect(component['hospitalLocation']()).toBe('São Paulo - SP');
    expect(component['escortNames']()).toBe('João Souza, Ana Lima');
    expect(component['dailies']()).toEqual(
      (mockPayment as unknown as { cost_assistance: { cost_assistance_dailies: unknown[] } })
        .cost_assistance.cost_assistance_dailies
    );
  });

  describe('sem dados do pagamento', () => {
    it.each([
      ['dados sem payment', {}],
      ['payment nulo', { payment: null }],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve usar os valores padrão quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as PaymentMemoDialogData | null);

      expect(component['payment']()).toBeNull();
      expect(component['patientName']()).toBe('Não informado');
      expect(component['hospitalLocation']()).toBe('Não informada - Não informado');
      expect(component['escortNames']()).toBe('Não informado');
      expect(component['dailies']()).toEqual([]);
    });
  });

  // ==========================================================================
  // Computeds
  // ==========================================================================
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
      await createWithPayment({ id: 55, patient_request: patientRequest });
      expect(component['patientName']()).toBe('Não informado');
    });
  });

  describe('hospitalLocation()', () => {
    it.each([
      ['cidade e estado preenchidos', { city: 'Cuiabá', state: 'MT' }, 'Cuiabá - MT'],
      ['cidade ausente', { state: 'MT' }, 'Não informada - MT'],
      ['estado ausente', { city: 'Cuiabá' }, 'Cuiabá - Não informado'],
      ['cidade e estado só com espaços', { city: '  ', state: '  ' }, 'Não informada - Não informado'],
      ['hospital_unity nulo', null, 'Não informada - Não informado'],
    ])('deve montar a localização quando %s', async (_label, hospital, expected) => {
      await createWithPayment({ id: 55, patient_request: { hospital_unity: hospital } });
      expect(component['hospitalLocation']()).toBe(expected);
    });

    it('deve usar os valores padrão quando patient_request não existir', async () => {
      await createWithPayment({ id: 55 });
      expect(component['hospitalLocation']()).toBe('Não informada - Não informado');
    });
  });

  describe('escortNames()', () => {
    it.each([
      ['travel ausente', {}],
      ['passengers ausente', { travel: {} }],
      ['passengers nulo', { travel: { passengers: null } }],
      ['passengers que não é array', { travel: { passengers: { id: 1 } } }],
      ['passengers vazio', { travel: { passengers: [] } }],
    ])('deve retornar "Não informado" quando %s', async (_label, payment) => {
      await createWithPayment({ id: 55, ...payment });
      expect(component['escortNames']()).toBe('Não informado');
    });

    it('deve ignorar passageiros sem escort, sem escort_id, nulos ou com nome vazio', async () => {
      await createWithPayment({
        id: 55,
        travel: {
          passengers: [
            null,
            { escort_id: 1, escort: null },
            { escort_id: null, escort: { name: 'Sem id' } },
            { escort_id: 0, escort: { name: 'Id zero' } },
            { escort_id: 2, escort: { name: '   ' } },
            { escort_id: 3, escort: {} },
            { escort_id: 4, escort: { name: ' Válido ' } },
          ],
        },
      });

      expect(component['escortNames']()).toBe('Válido');
    });

    it('deve retornar "Não informado" quando nenhum acompanhante válido existir', async () => {
      await createWithPayment({
        id: 55,
        travel: { passengers: [{ escort_id: null, escort: null }, { escort_id: 2, escort: { name: '' } }] },
      });

      expect(component['escortNames']()).toBe('Não informado');
    });
  });

  describe('dailies()', () => {
    it.each([
      ['cost_assistance ausente', {}],
      ['cost_assistance_dailies ausente', { cost_assistance: {} }],
      ['cost_assistance_dailies nulo', { cost_assistance: { cost_assistance_dailies: null } }],
    ])('deve retornar lista vazia quando %s', async (_label, payment) => {
      await createWithPayment({ id: 55, ...payment });
      expect(component['dailies']()).toEqual([]);
    });
  });

  describe('calcDailyTotal()', () => {
    it.each([
      ['quantidade e valor informados', { amount: 2, daily_cost: { value: 150 } }, 300],
      ['valor decimal', { amount: 3, daily_cost: { value: 75.5 } }, 226.5],
      ['quantidade ausente', { daily_cost: { value: 150 } }, 0],
      ['quantidade nula', { amount: null, daily_cost: { value: 150 } }, 0],
      ['valor ausente', { amount: 2, daily_cost: {} }, 0],
      ['daily_cost nulo', { amount: 2, daily_cost: null }, 0],
      ['diária nula', null, 0],
      ['diária indefinida', undefined, 0],
    ])('deve calcular o total quando %s', (_label, daily, expected) => {
      expect(component['calcDailyTotal'](daily as never)).toBe(expected);
    });
  });

  // ==========================================================================
  // Cópia do memorando
  // ==========================================================================
  describe('onCopyText()', () => {
    it('não deve fazer nada quando o elemento #memoContent não existir na view', () => {
      const appendSpy = vi.spyOn(document.body, 'appendChild');

      component['onCopyText']();

      expect(appendSpy).not.toHaveBeenCalled();
      expect(execCommandMock).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
    });

    describe('com o elemento #memoContent na view', () => {
      beforeEach(async () => {
        await createComponent(baseDialogData, MEMO_TEMPLATE);
      });

      it('deve copiar um clone formatado, exibir mensagem de sucesso e remover o container temporário', () => {
        const appendSpy = vi.spyOn(document.body, 'appendChild');
        const selection = window.getSelection()!;
        const removeAllRangesSpy = vi.spyOn(selection, 'removeAllRanges');
        const addRangeSpy = vi.spyOn(selection, 'addRange');

        component['onCopyText']();

        const container = appendSpy.mock.calls[0][0] as HTMLDivElement;
        const clone = container.firstElementChild as HTMLElement;

        expect(container.style.position).toBe('fixed');
        expect(container.style.left).toBe('-9999px');
        expect(['0', '0px']).toContain(container.style.top);
        expect(clone.id).toBe('memo-original');
        expect(clone.style.backgroundColor).toBe('red');
        expect(clone.querySelector('p')!.style.backgroundColor).toBe('transparent');
        expect(clone.querySelector('table')!.getAttribute('style')).toBe(TABLE_STYLE);
        clone.querySelectorAll('td').forEach((cell) => {
          expect(cell.getAttribute('style')).toBe(CELL_STYLE);
        });
        clone.querySelectorAll('th').forEach((header) => {
          expect((header as HTMLElement).style.fontWeight).toBe('bold');
        });

        expect(addRangeSpy).toHaveBeenCalledTimes(1);
        expect(removeAllRangesSpy).toHaveBeenCalledTimes(2);
        expect(execCommandMock).toHaveBeenCalledWith('copy');
        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Memorando copiado para a área de transferência!'
        );
        expect(document.body.contains(container)).toBe(false);
        expect(writeTextMock).not.toHaveBeenCalled();
      });

      it('não deve alterar o elemento original do memorando', () => {
        component['onCopyText']();

        const original = fixture.nativeElement.querySelector('#memo-original') as HTMLElement;
        expect(original.style.backgroundColor).toBe('red');
        expect(original.querySelector('table')!.getAttribute('style')).toBeNull();
      });

      it('deve usar o fallback de texto puro quando execCommand retornar false', async () => {
        execCommandMock.mockReturnValueOnce(false);
        const original = component['memoContent']()!.nativeElement;

        component['onCopyText']();

        expect(writeTextMock).toHaveBeenCalledWith(original.innerText);
        await vi.waitFor(() => {
          expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Texto do memorando copiado!');
        });
        expect(messageServiceMock.showMessage).not.toHaveBeenCalledWith(
          'Memorando copiado para a área de transferência!'
        );
      });

      it('deve usar o fallback de texto puro e remover o container quando execCommand lançar erro', async () => {
        execCommandMock.mockImplementationOnce(() => {
          throw new Error('execCommand não suportado');
        });
        const appendSpy = vi.spyOn(document.body, 'appendChild');

        component['onCopyText']();

        const container = appendSpy.mock.calls[0][0] as HTMLDivElement;
        expect(document.body.contains(container)).toBe(false);
        expect(writeTextMock).toHaveBeenCalledTimes(1);
        await vi.waitFor(() => {
          expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Texto do memorando copiado!');
        });
      });

      it('não deve quebrar nem exibir mensagem quando a Clipboard API não estiver disponível', async () => {
        execCommandMock.mockReturnValueOnce(false);
        defineProperty(navigator, 'clipboard', undefined);

        expect(() => component['onCopyText']()).not.toThrow();
        await Promise.resolve();

        expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
      });

      it('não deve quebrar quando window.getSelection() retornar null', () => {
        vi.spyOn(window, 'getSelection').mockReturnValue(null);

        expect(() => component['onCopyText']()).not.toThrow();
        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Memorando copiado para a área de transferência!'
        );
      });
    });
  });

  // ==========================================================================
  // Download do PDF
  // ==========================================================================
  describe('downloadMemoPdf()', () => {
    let clickedAnchor: { href: string; download: string } | null;

    beforeEach(() => {
      clickedAnchor = null;
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement
      ) {
        clickedAnchor = { href: this.href, download: this.download };
      });
    });

    it.each([
      ['payment sem id', { payment: { document_number: 'X' } as unknown as Payment }],
      ['dados sem payment', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve baixar e deve exibir mensagem de erro quando o id do pagamento estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as PaymentMemoDialogData | null);

        component['downloadMemoPdf']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador do pagamento inválido.'
        );
        expect(paymentServiceMock.downloadMemoPdf).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
      }
    );

    it('não deve iniciar novo download se já estiver em andamento', () => {
      paymentServiceMock.downloadMemoPdf.mockReturnValueOnce(new Subject<Blob>());

      component['downloadMemoPdf']();
      expect(component['isSubmitting']()).toBe(true);

      component['downloadMemoPdf']();
      expect(paymentServiceMock.downloadMemoPdf).toHaveBeenCalledTimes(1);
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
    });

    it('deve gerar o PDF, disparar o download com o número do documento e exibir mensagem de sucesso', () => {
      const response$ = new Subject<Blob>();
      paymentServiceMock.downloadMemoPdf.mockReturnValueOnce(response$);

      component['downloadMemoPdf']();

      expect(component['isSubmitting']()).toBe(true);
      expect(paymentServiceMock.downloadMemoPdf).toHaveBeenCalledWith(55);

      response$.next(new Blob(['%PDF-1.4']));
      response$.complete();

      const pdfBlob = createObjectURLMock.mock.calls[0][0] as Blob;
      expect(pdfBlob).toBeInstanceOf(Blob);
      expect(pdfBlob.type).toBe('application/pdf');
      expect(clickedAnchor).toEqual({ href: 'blob:memo-url', download: 'memorando_MEMO-2027-001.pdf' });
      expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:memo-url');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Download do PDF iniciado com sucesso!'
      );
      expect(component['isSubmitting']()).toBe(false);
    });

    it.each([
      ['document_number ausente', { id: 55 }],
      ['document_number vazio', { id: 55, document_number: '' }],
    ])('deve usar o id do pagamento no nome do arquivo quando %s', async (_label, payment) => {
      await createWithPayment(payment);
      paymentServiceMock.downloadMemoPdf.mockReturnValueOnce(of(new Blob(['%PDF'])));

      component['downloadMemoPdf']();

      expect(clickedAnchor?.download).toBe('memorando_55.pdf');
    });

    it('deve exibir mensagem de erro do backend, fallback ou erro nulo e liberar novo download', () => {
      paymentServiceMock.downloadMemoPdf
        .mockReturnValueOnce(throwError(() => ({ error: { message: 'Memorando indisponível.' } })))
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['downloadMemoPdf']();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Memorando indisponível.');
      expect(component['isSubmitting']()).toBe(false);

      component['downloadMemoPdf']();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar realizar o download do memorando.'
      );

      component['downloadMemoPdf']();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar realizar o download do memorando.'
      );
      expect(paymentServiceMock.downloadMemoPdf).toHaveBeenCalledTimes(3);
      expect(createObjectURLMock).not.toHaveBeenCalled();
      expect(clickedAnchor).toBeNull();
    });
  });
});