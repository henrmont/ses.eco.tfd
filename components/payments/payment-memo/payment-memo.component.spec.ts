// src/app/tfd/components/payments/payment-memo/payment-memo.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import moment from 'moment';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { IbgeService } from '../../../../core/services/ibge.service';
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
  let ibgeServiceMock: {
    getMunicipalityByCode: ReturnType<typeof vi.fn>;
    getStateByCode: ReturnType<typeof vi.fn>;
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
      hospital_unity: { city_ibge_code: 3550308, state_code: 35 },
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
    // Cada criação conta as chamadas ao IBGE do zero (o beforeEach já cria um componente).
    ibgeServiceMock.getMunicipalityByCode.mockClear();
    ibgeServiceMock.getStateByCode.mockClear();

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PaymentMemoComponent],
        providers: [
          { provide: PaymentService, useValue: paymentServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: IbgeService, useValue: ibgeServiceMock },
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

    ibgeServiceMock = {
      getMunicipalityByCode: vi.fn(() => of({ nome: 'São Paulo', uf: 'SP' })),
      getStateByCode: vi.fn(() => of({ sigla: 'SP' })),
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
    expect(component['isLocationLoading']()).toBe(false);
    expect(ibgeServiceMock.getMunicipalityByCode).toHaveBeenCalledWith(3550308);
    expect(ibgeServiceMock.getStateByCode).toHaveBeenCalledWith(35);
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
      expect(component['consultationStartDate']()).toBeNull();
      expect(component['consultationEndDate']()).toBeNull();
      expect(ibgeServiceMock.getMunicipalityByCode).not.toHaveBeenCalled();
      expect(ibgeServiceMock.getStateByCode).not.toHaveBeenCalled();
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
    /** Cria o componente com a unidade hospitalar informada. */
    async function createWithHospital(hospital: Record<string, unknown> | null): Promise<void> {
      await createWithPayment({ id: 55, patient_request: { hospital_unity: hospital } });
    }

    it('deve buscar município e UF no IBGE pelos códigos e montar "Cidade - UF"', async () => {
      ibgeServiceMock.getMunicipalityByCode.mockReturnValue(of({ nome: 'Cuiabá', uf: 'MT' }));
      ibgeServiceMock.getStateByCode.mockReturnValue(of({ sigla: 'MT' }));

      await createWithHospital({ city_ibge_code: '5103403', state_code: '51' });

      expect(ibgeServiceMock.getMunicipalityByCode).toHaveBeenCalledWith('5103403');
      expect(ibgeServiceMock.getStateByCode).toHaveBeenCalledWith('51');
      expect(component['hospitalLocation']()).toBe('Cuiabá - MT');
    });

    it('deve priorizar a sigla do state_code sobre a UF do município', async () => {
      ibgeServiceMock.getMunicipalityByCode.mockReturnValue(of({ nome: 'Cuiabá', uf: 'XX' }));
      ibgeServiceMock.getStateByCode.mockReturnValue(of({ sigla: 'MT' }));

      await createWithHospital({ city_ibge_code: 5103403, state_code: 51 });

      expect(component['hospitalLocation']()).toBe('Cuiabá - MT');
    });

    it('deve usar a UF do município quando o estado não for encontrado', async () => {
      ibgeServiceMock.getMunicipalityByCode.mockReturnValue(of({ nome: 'Cuiabá', uf: 'MT' }));
      ibgeServiceMock.getStateByCode.mockReturnValue(of(null));

      await createWithHospital({ city_ibge_code: 5103403 });

      expect(component['hospitalLocation']()).toBe('Cuiabá - MT');
    });

    it.each([
      ['município não encontrado', null, { sigla: 'MT' }, 'Não informada - MT'],
      ['município sem UF e estado não encontrado', { nome: 'Cuiabá' }, null, 'Cuiabá - Não informado'],
      ['município e estado não encontrados', null, null, 'Não informada - Não informado'],
      ['nome do município e sigla vazios', { nome: '', uf: 'MT' }, { sigla: '' }, 'Não informada - Não informado'],
    ])('deve usar os textos padrão quando %s', async (_label, municipality, state, expected) => {
      ibgeServiceMock.getMunicipalityByCode.mockReturnValue(of(municipality));
      ibgeServiceMock.getStateByCode.mockReturnValue(of(state));

      await createWithHospital({ city_ibge_code: 5103403, state_code: 51 });

      expect(component['hospitalLocation']()).toBe(expected);
    });

    it.each([
      ['hospital_unity nulo', null],
      ['códigos ausentes', {}],
      ['códigos nulos', { city_ibge_code: null, state_code: null }],
      ['códigos vazios', { city_ibge_code: '', state_code: '' }],
    ])('não deve consultar o IBGE quando %s', async (_label, hospital) => {
      await createWithHospital(hospital);

      expect(ibgeServiceMock.getMunicipalityByCode).not.toHaveBeenCalled();
      expect(ibgeServiceMock.getStateByCode).not.toHaveBeenCalled();
      expect(component['hospitalLocation']()).toBe('Não informada - Não informado');
      expect(component['isLocationLoading']()).toBe(false);
    });

    it('deve consultar o IBGE quando houver só o código do estado', async () => {
      ibgeServiceMock.getMunicipalityByCode.mockReturnValue(of(null));
      ibgeServiceMock.getStateByCode.mockReturnValue(of({ sigla: 'MT' }));

      await createWithHospital({ state_code: 51 });

      expect(ibgeServiceMock.getMunicipalityByCode).toHaveBeenCalledWith(undefined);
      expect(component['hospitalLocation']()).toBe('Não informada - MT');
    });

    it('deve usar os textos padrão quando a consulta ao IBGE falhar', async () => {
      ibgeServiceMock.getMunicipalityByCode.mockReturnValue(
        throwError(() => new Error('IBGE indisponível'))
      );

      await createWithHospital({ city_ibge_code: 5103403, state_code: 51 });

      expect(component['hospitalLocation']()).toBe('Não informada - Não informado');
      expect(component['isLocationLoading']()).toBe(false);
    });

    it('deve indicar carregamento até o IBGE responder', async () => {
      const municipality$ = new Subject<unknown>();
      const state$ = new Subject<unknown>();
      ibgeServiceMock.getMunicipalityByCode.mockReturnValue(municipality$ as Observable<unknown>);
      ibgeServiceMock.getStateByCode.mockReturnValue(state$ as Observable<unknown>);

      await createWithHospital({ city_ibge_code: 5103403, state_code: 51 });

      expect(component['isLocationLoading']()).toBe(true);
      expect(component['hospitalLocation']()).toBe('carregando...');

      municipality$.next({ nome: 'Cuiabá', uf: 'MT' });
      expect(component['isLocationLoading']()).toBe(true);

      state$.next({ sigla: 'MT' });
      expect(component['isLocationLoading']()).toBe(false);
      expect(component['hospitalLocation']()).toBe('Cuiabá - MT');
    });

    it('deve usar os valores padrão quando patient_request não existir', async () => {
      await createWithPayment({ id: 55 });
      expect(component['hospitalLocation']()).toBe('Não informada - Não informado');
    });
  });

  describe('período da consulta', () => {
    const format = (value: string | Date | null): string | null =>
      value ? moment(value).format('YYYY-MM-DD') : null;

    const overnight = (amount: number | null) => ({ amount, daily_cost: { overnight: true, value: 100 } });
    const half = (amount: number | null) => ({ amount, daily_cost: { overnight: false, value: 50 } });

    it('deve usar a data de ida como início do período', async () => {
      await createWithPayment({ id: 55, travel: { departure_date: '2026-10-15' } });
      expect(component['consultationStartDate']()).toBe('2026-10-15');
    });

    it.each([
      ['travel ausente', {}],
      ['travel nulo', { travel: null }],
      ['data de ida nula', { travel: { departure_date: null } }],
    ])('deve retornar início nulo quando %s', async (_label, payment) => {
      await createWithPayment({ id: 55, ...payment });
      expect(component['consultationStartDate']()).toBeNull();
    });

    it('deve usar a data de volta quando existir, sem calcular pelas diárias', async () => {
      await createWithPayment({
        id: 55,
        travel: { departure_date: '2026-10-15', return_date: '2026-10-18' },
        cost_assistance: { cost_assistance_dailies: [overnight(10)] },
      });

      expect(component['consultationEndDate']()).toBe('2026-10-18');
    });

    it('deve usar a data de volta mesmo sem data de ida', async () => {
      await createWithPayment({ id: 55, travel: { return_date: '2026-10-18' } });
      expect(component['consultationEndDate']()).toBe('2026-10-18');
    });

    it('deve somar à ida a maior diária cheia e a maior meia diária', async () => {
      await createWithPayment({
        id: 55,
        travel: { departure_date: '2026-10-15', return_date: null },
        cost_assistance: {
          cost_assistance_dailies: [overnight(3), overnight(1), half(2), half(1)],
        },
      });

      // 15/10 + 3 (cheias) + 2 (meias) = 20/10
      const end = component['consultationEndDate']();
      expect(end).toBeInstanceOf(Date);
      expect(format(end)).toBe('2026-10-20');
    });

    it.each([
      ['só diárias cheias', [overnight(2), overnight(4)], '2026-10-19'],
      ['só meias diárias', [half(1)], '2026-10-16'],
      ['sem diárias', [], '2026-10-15'],
      ['quantidades nulas ou inválidas', [overnight(null), half(Number.NaN)], '2026-10-15'],
      ['daily_cost ausente (conta como meia diária)', [{ amount: 2 }], '2026-10-17'],
    ])('deve calcular a data final com %s', async (_label, dailies, expected) => {
      await createWithPayment({
        id: 55,
        travel: { departure_date: '2026-10-15' },
        cost_assistance: { cost_assistance_dailies: dailies },
      });

      expect(format(component['consultationEndDate']())).toBe(expected);
    });

    it.each([
      ['travel ausente', {}],
      ['sem data de ida nem de volta', { travel: {} }],
      ['data de ida inválida', { travel: { departure_date: 'data-invalida' } }],
    ])('deve retornar data final nula quando %s', async (_label, payment) => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      await createWithPayment({ id: 55, ...payment });

      expect(component['consultationEndDate']()).toBeNull();
      warnSpy.mockRestore();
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