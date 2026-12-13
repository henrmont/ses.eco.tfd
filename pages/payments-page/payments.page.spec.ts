// src/app/tfd/pages/payments-page/payments.page.spec.ts
import { Overlay } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LoadingComponent } from '../../../core/components/loading-component/loading-component';
import { MessageService } from '../../../core/services/message.service';
import { PatientRequest } from '../../models/patient-request.model';
import { Payment } from '../../models/payment.model';
import { AuthService } from '../../services/auth.service';
import { PaymentService } from '../../services/payment.service';
import { PatientRequestUndoComponent } from '../../components/payments/patient-request-undo/patient-request-undo.component';
import { PaymentArchiveComponent } from '../../components/payments/payment-archive/payment-archive.component';
import { PaymentHaltedComponent } from '../../components/payments/payment-halted/payment-halted.component';
import { PaymentMemoComponent } from '../../components/payments/payment-memo/payment-memo.component';
import { PaymentMoveFromOthersComponent } from '../../components/payments/payment-move-from-others/payment-move-from-others.component';
import { PaymentRequirementComponent } from '../../components/payments/payment-requirement/payment-requirement.component';
import { PaymentUpdateComponent } from '../../components/payments/payment-update/payment-update.component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';
import { PaymentsPage } from './payments.page';

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

/** Template mínimo com as referências usadas pelos viewChild (sort e paginator). */
const VIEW_CHILDREN_TEMPLATE = `
  <div matSort #ownerSort="matSort"></div>
  <div matSort #othersSort="matSort"></div>
  <mat-paginator #ownerPaginator [pageSize]="8"></mat-paginator>
  <mat-paginator #othersPaginator [pageSize]="8"></mat-paginator>
`;

interface CreateOptions {
  template?: string;
  user?: unknown;
  useGetCurrentUserFallback?: boolean;
}

describe('PaymentsPage', () => {
  let component: PaymentsPage;
  let fixture: ComponentFixture<PaymentsPage>;

  let channelInstance: MockBroadcastChannel;
  let paymentServiceMock: {
    getPayments: ReturnType<typeof vi.fn>;
    downloadMergedPdf: ReturnType<typeof vi.fn>;
  };
  let authServiceMock: {
    currentUser?: ReturnType<typeof vi.fn>;
    getCurrentUser?: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogMock: {
    open: ReturnType<typeof vi.fn>;
  };
  let overlayMock: {
    scrollStrategies: {
      noop: ReturnType<typeof vi.fn>;
    };
  };
  let noopStrategyMock: unknown;
  let loadingRefMock: { close: ReturnType<typeof vi.fn> };
  let afterClosedSource: Observable<unknown>;

  const LONG_NAME = 'Ana Beatriz Carolina de Souza Mendes Albuquerque';
  const TRUNCATED_LONG_NAME = `${LONG_NAME.slice(0, 32)} ...${LONG_NAME.slice(-5)}`;

  const responseBudget = { id: 99, name: 'Dotação 2027' };
  const itemBudget = { id: 1, name: 'Dotação do item' };

  const ownerPaymentById = {
    id: 11,
    payment_professional_id: 5,
    budget_allocation: itemBudget,
    patient_request: {
      id: 1,
      type: 'Consulta',
      consultation_date: '2027-01-10',
      report: { patient_care: { patient: { name: '  Maria da Silva  ', cns: '123456789012345' } } },
    },
  };

  const ownerPaymentByObject = {
    id: 12,
    payment_professional: { id: 6, name: 'Dr. Paulo Lima' },
    patient_request: {
      id: 2,
      report: { patient_care: { patient: { name: LONG_NAME } } },
    },
  };

  const othersPayment = {
    id: 13,
    payment_professional_id: null,
    payment_professional: null,
    patient_request: {
      id: 3,
      type: 'Retorno',
      consultation_date: '2027-02-15',
      report: { patient_care: { patient: { name: 'João Pedro', cns: '987654321098765' } } },
    },
  };

  const othersPaymentWithoutData = { id: 14 };

  const mockPayments = [ownerPaymentById, ownerPaymentByObject, othersPayment, othersPaymentWithoutData];

  const mockResponse = { payments: mockPayments, budget_allocation: responseBudget };

  const mockUser = {
    id: 10,
    roles: [
      {
        id: 1,
        permissions: [
          { name: '  TFD/Payment.Update  ' },
          { name: 'payment.archive' },
          { name: null },
          { name: '   ' },
        ],
      },
      { id: 2 },
    ],
  };

  const originalDescriptors: [object, string, PropertyDescriptor | undefined][] = [];

  /** Define uma propriedade de teste, guardando o descritor original para restaurar depois. */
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

  async function createComponent(options: CreateOptions = {}): Promise<void> {
    const user = 'user' in options ? options.user : mockUser;

    authServiceMock = options.useGetCurrentUserFallback
      ? { getCurrentUser: vi.fn(() => user) }
      : { currentUser: vi.fn(() => user), getCurrentUser: vi.fn(() => null) };

    channelInstance = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelInstance;
      })
    );

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PaymentsPage],
        providers: [
          { provide: PaymentService, useValue: paymentServiceMock },
          { provide: AuthService, useValue: authServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialog, useValue: dialogMock },
          { provide: Overlay, useValue: overlayMock },
        ],
      })
      .overrideProvider(MatDialog, { useValue: dialogMock })
      .overrideProvider(Overlay, { useValue: overlayMock })
      .overrideComponent(PaymentsPage, {
        set: { template: options.template ?? '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PaymentsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Limpa o histórico de chamadas do serviço e do dialog (mantém as implementações). */
  function clearCalls(): void {
    paymentServiceMock.getPayments.mockClear();
    paymentServiceMock.downloadMergedPdf.mockClear();
    dialogMock.open.mockClear();
    loadingRefMock.close.mockClear();
  }

  /** Cria um evento de input com o valor informado. */
  function inputEvent(value: string): Event {
    return { target: { value } } as unknown as Event;
  }

  /** Configuração base esperada para os dialogs de ação. */
  function dialogConfig(width: string, data: unknown) {
    return {
      width,
      height: 'auto',
      disableClose: true,
      autoFocus: false,
      scrollStrategy: noopStrategyMock,
      data,
    };
  }

  beforeEach(async () => {
    paymentServiceMock = {
      getPayments: vi.fn().mockReturnValue(of(mockResponse)),
      downloadMergedPdf: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    loadingRefMock = { close: vi.fn() };
    afterClosedSource = of(false);

    dialogMock = {
      open: vi.fn((dialogComponent: unknown) =>
        dialogComponent === LoadingComponent
          ? loadingRefMock
          : { afterClosed: () => afterClosedSource }
      ),
    };

    noopStrategyMock = { type: 'noop-strategy' };
    overlayMock = {
      scrollStrategies: {
        noop: vi.fn(() => noopStrategyMock),
      },
    };

    await createComponent();
  });

  afterEach(() => {
    restoreProperties();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  // ==========================================================================
  // Inicialização
  // ==========================================================================
  it('deve criar a página, abrir o BroadcastChannel, exibir loading e carregar os pagamentos no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-payments-channel');
    expect(dialogMock.open).toHaveBeenCalledWith(LoadingComponent, {
      height: '200px',
      disableClose: true,
      autoFocus: false,
    });
    expect(paymentServiceMock.getPayments).toHaveBeenCalledTimes(1);
    expect(loadingRefMock.close).toHaveBeenCalledTimes(1);
    expect(component['pageSize']).toBe(8);
  });

  it('deve expor as colunas das tabelas', () => {
    expect(component['displayedOwnerColumns']).toEqual([
      'bookmark',
      'patient',
      'cns',
      'type',
      'consultation_date',
      'status',
      'actions',
    ]);
    expect(component['displayedOthersColumns']).toEqual([
      'patient',
      'cns',
      'type',
      'consultation_date',
      'responsible',
      'actions',
    ]);
  });

  it('deve fechar o loading e o BroadcastChannel ao destruir a página', () => {
    loadingRefMock.close.mockClear();

    fixture.destroy();

    expect(loadingRefMock.close).toHaveBeenCalledTimes(1);
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  it('não deve quebrar ao destruir quando o loading não tiver sido criado', async () => {
    dialogMock.open.mockImplementationOnce(() => undefined);
    await createComponent();

    expect(() => fixture.destroy()).not.toThrow();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  // ==========================================================================
  // Usuário atual e permissões
  // ==========================================================================
  describe('usuário atual', () => {
    it('deve usar currentUser() do AuthService quando disponível', () => {
      // computed é lazy: o AuthService só é consultado na primeira leitura
      expect(component['currentUser']()).toEqual(mockUser);
      expect(authServiceMock.currentUser).toHaveBeenCalled();
      expect(authServiceMock.getCurrentUser).not.toHaveBeenCalled();
    });

    it('deve usar getCurrentUser() quando currentUser não existir', async () => {
      await createComponent({ useGetCurrentUserFallback: true });

      expect(component['currentUser']()).toEqual(mockUser);
      expect(authServiceMock.getCurrentUser).toHaveBeenCalled();
    });

    it('deve usar getCurrentUser() quando currentUser() retornar null', async () => {
      await createComponent({ user: null });
      authServiceMock.getCurrentUser!.mockReturnValue(mockUser);

      expect(component['currentUser']()).toEqual(mockUser);
    });

    it('deve retornar vazio quando o AuthService não tiver nenhum dos métodos', async () => {
      await createComponent({ useGetCurrentUserFallback: true, user: undefined });
      delete authServiceMock.getCurrentUser;

      expect(component['currentUser']()).toBeUndefined();
      expect(component['checkPermissions']('payment.archive')).toBe(true);
    });
  });

  describe('checkPermissions()', () => {
    it('deve normalizar os nomes das permissões (trim e minúsculas) e ignorar nomes vazios', () => {
      expect(component['userPermissions']()).toEqual(
        new Set(['tfd/payment.update', 'payment.archive'])
      );
    });

    it.each([
      ['permissão direta', 'payment.archive'],
      ['permissão direta com espaços e maiúsculas', '  Payment.ARCHIVE  '],
      ['permissão com prefixo tfd/', 'payment.update'],
      ['permissão já com prefixo', 'TFD/payment.update'],
    ])('deve retornar false (habilitado) para %s', (_label, permission) => {
      expect(component['checkPermissions'](permission)).toBe(false);
    });

    it('deve retornar true (desabilitado) quando a permissão não existir', () => {
      expect(component['checkPermissions']('payment.delete')).toBe(true);
    });

    it.each([
      ['usuário nulo', null],
      ['usuário sem roles', { id: 1 }],
      ['roles sem permissões', { id: 1, roles: [{ id: 1 }] }],
    ])('deve retornar true (desabilitado) para qualquer permissão quando %s', async (_label, user) => {
      await createComponent({ user });

      expect(component['userPermissions']().size).toBe(0);
      expect(component['checkPermissions']('payment.archive')).toBe(true);
    });
  });

  describe('checkStatus()', () => {
    it.each([
      ['ambos os pareceres favoráveis', { medical_status: true, social_status: true }, true],
      ['apenas parecer médico', { medical_status: true, social_status: false }, false],
      ['apenas parecer social', { medical_status: false, social_status: true }, false],
      ['nenhum parecer', {}, false],
      ['valores numéricos truthy', { medical_status: 1, social_status: 1 }, true],
    ])('deve retornar o valor correto quando %s', (_label, request, expected) => {
      expect(component['checkStatus'](request as unknown as PatientRequest)).toBe(expected);
    });
  });

  // ==========================================================================
  // Carregamento dos pagamentos
  // ==========================================================================
  describe('carregamento dos pagamentos', () => {
    it('deve separar em "meus" (com profissional de pagamento) e "outros" (sem profissional), aplicando a dotação da resposta', () => {
      expect(component['ownerDataSource'].data).toEqual([
        {
          ...ownerPaymentById,
          name: 'Maria da Silva',
          cns: '123456789012345',
          type: 'Consulta',
          consultation_date: '2027-01-10',
          budget_allocation: responseBudget,
        },
        {
          ...ownerPaymentByObject,
          name: TRUNCATED_LONG_NAME,
          cns: '-',
          type: undefined,
          consultation_date: undefined,
          budget_allocation: responseBudget,
        },
      ]);

      expect(component['othersDataSource'].data).toEqual([
        {
          ...othersPayment,
          name: 'João Pedro',
          cns: '987654321098765',
          type: 'Retorno',
          consultation_date: '2027-02-15',
          budget_allocation: responseBudget,
          responsible: '-',
        },
        {
          ...othersPaymentWithoutData,
          name: '-',
          cns: '-',
          type: undefined,
          consultation_date: undefined,
          budget_allocation: responseBudget,
          responsible: '-',
        },
      ]);
    });

    it.each([
      ['dotação nula na resposta', null],
      ['dotação ausente na resposta', undefined],
    ])('deve manter a dotação do próprio item quando %s', async (_label, budget) => {
      paymentServiceMock.getPayments.mockReturnValueOnce(
        of({ payments: [ownerPaymentById, othersPaymentWithoutData], budget_allocation: budget })
      );
      await createComponent();

      expect(component['ownerDataSource'].data[0].budget_allocation).toEqual(itemBudget);
      expect(component['othersDataSource'].data[0].budget_allocation).toBeUndefined();
    });

    it('deve usar "-" para nome e CNS quando o nome do paciente vier só com espaços', async () => {
      paymentServiceMock.getPayments.mockReturnValueOnce(
        of({
          payments: [
            {
              id: 20,
              payment_professional_id: 1,
              patient_request: { report: { patient_care: { patient: { name: '   ' } } } },
            },
          ],
        })
      );
      await createComponent();

      expect(component['ownerDataSource'].data[0]).toEqual(
        expect.objectContaining({ name: '-', cns: '-' })
      );
    });

    it.each([
      ['resposta nula', null],
      ['resposta sem payments', {}],
      ['payments nulo', { payments: null }],
    ])('deve tratar %s como listas vazias', async (_label, response) => {
      paymentServiceMock.getPayments.mockReturnValueOnce(of(response));
      await createComponent();

      expect(component['ownerDataSource'].data).toEqual([]);
      expect(component['othersDataSource'].data).toEqual([]);
      expect(loadingRefMock.close).toHaveBeenCalled();
    });

    it('deve manter o loading aberto enquanto a requisição não terminar', async () => {
      const payments$ = new Subject<unknown>();
      paymentServiceMock.getPayments.mockReturnValueOnce(payments$);

      await createComponent();
      // O resetTestingModule destrói a instância anterior, cujo ngOnDestroy também chama
      // loadingDialog.close() no mesmo mock; limpa só depois da nova instância ser criada.
      loadingRefMock.close.mockClear();
      expect(loadingRefMock.close).not.toHaveBeenCalled();

      payments$.next(mockResponse);
      payments$.complete();

      expect(loadingRefMock.close).toHaveBeenCalledTimes(1);
      expect(component['ownerDataSource'].data).toHaveLength(2);
      expect(component['othersDataSource'].data).toHaveLength(2);
    });

    it('não deve quebrar ao finalizar quando o dialog de loading não for criado', async () => {
      dialogMock.open.mockImplementationOnce(() => undefined);

      await expect(createComponent()).resolves.toBeUndefined();
      expect(component['ownerDataSource'].data).toHaveLength(2);
    });

    it('deve limpar as tabelas e exibir mensagem do backend, fallback ou erro nulo em caso de falha', async () => {
      paymentServiceMock.getPayments.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Falha específica ao listar pagamentos.' } }))
      );
      await createComponent();
      expect(component['ownerDataSource'].data).toEqual([]);
      expect(component['othersDataSource'].data).toEqual([]);
      expect(loadingRefMock.close).toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Falha específica ao listar pagamentos.'
      );

      paymentServiceMock.getPayments.mockReturnValueOnce(throwError(() => new Error('Erro de rede')));
      await createComponent();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith('Erro ao carregar pagamentos.');

      paymentServiceMock.getPayments.mockReturnValueOnce(throwError(() => null));
      await createComponent();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith('Erro ao carregar pagamentos.');
    });
  });

  describe('hasPaymentProfessional()', () => {
    it.each([
      ['payment_professional_id preenchido', { payment_professional_id: 5 }, true],
      ['objeto payment_professional', { payment_professional: { id: 6 } }, true],
      ['ambos preenchidos', { payment_professional_id: 5, payment_professional: { id: 5 } }, true],
      ['payment_professional_id 0', { payment_professional_id: 0 }, false],
      ['ambos nulos', { payment_professional_id: null, payment_professional: null }, false],
      ['nenhum dos campos', {}, false],
    ])('deve retornar o valor correto quando %s', (_label, item, expected) => {
      expect(component['hasPaymentProfessional'](item as never)).toBe(expected);
    });
  });

  describe('mapOthersPaymentRow()', () => {
    it('deve formatar o responsável a partir de payment_professional quando informado', () => {
      const row = component['mapOthersPaymentRow'](
        { id: 1, payment_professional: { name: '  João Pedro   Souza  ' } } as never,
        undefined
      );

      expect(row.responsible).toBe('João Souza');
    });

    it.each([
      ['payment_professional ausente', {}],
      ['nome vazio', { payment_professional: { name: '' } }],
      ['nome só com espaços', { payment_professional: { name: '   ' } }],
    ])('deve usar "-" como responsável quando %s', (_label, partial) => {
      const row = component['mapOthersPaymentRow']({ id: 1, ...partial } as never, undefined);

      expect(row.responsible).toBe('-');
    });
  });

  // ==========================================================================
  // Formatação de nomes
  // ==========================================================================
  describe('formatPatientName()', () => {
    const exactly40 = 'A'.repeat(40);
    const exactly41 = 'B'.repeat(41);

    it.each([
      ['string vazia', '', '-'],
      ['traço', '-', '-'],
      ['nome curto', 'Maria', 'Maria'],
      ['nome com exatamente 40 caracteres', exactly40, exactly40],
      ['nome com 41 caracteres', exactly41, `${exactly41.slice(0, 32)} ...${exactly41.slice(-5)}`],
      ['nome longo', LONG_NAME, TRUNCATED_LONG_NAME],
    ])('deve formatar corretamente quando %s', (_label, name, expected) => {
      expect(component['formatPatientName'](name)).toBe(expected);
    });
  });

  describe('formatResponsibleName()', () => {
    it.each([
      ['string vazia', '', '-'],
      ['traço', '-', '-'],
      ['nome único', 'João', 'João'],
      ['nome e sobrenome', 'João Souza', 'João Souza'],
      ['nome composto', 'João Pedro Henrique Souza', 'João Souza'],
      ['espaços múltiplos entre as partes', 'João    Souza', 'João Souza'],
    ])('deve formatar corretamente quando %s', (_label, name, expected) => {
      expect(component['formatResponsibleName'](name)).toBe(expected);
    });
  });

  // ==========================================================================
  // Ordenação
  // ==========================================================================
  describe('sortingDataAccessor', () => {
    const ownerRow = {
      name: 'Maria',
      cns: '123',
      type: 'Consulta',
      consultation_date: '2027-01-10',
    };
    const othersRow = { ...ownerRow, responsible: 'João Souza' };

    it.each([
      ['patient', 'Maria'],
      ['name', 'Maria'],
      ['cns', '123'],
      ['type', 'Consulta'],
      ['consultation_date', '2027-01-10'],
      ['status', ''],
    ])('ownerDataSource deve retornar o valor correto para a coluna %s', (property, expected) => {
      expect(component['ownerDataSource'].sortingDataAccessor(ownerRow as never, property)).toBe(
        expected
      );
    });

    it.each([
      ['patient', 'Maria'],
      ['name', 'Maria'],
      ['cns', '123'],
      ['type', 'Consulta'],
      ['consultation_date', '2027-01-10'],
      ['responsible', 'João Souza'],
      ['actions', ''],
    ])('othersDataSource deve retornar o valor correto para a coluna %s', (property, expected) => {
      expect(component['othersDataSource'].sortingDataAccessor(othersRow as never, property)).toBe(
        expected
      );
    });

    it.each([['type'], ['consultation_date']])(
      'deve retornar string vazia quando %s estiver ausente',
      (property) => {
        const row = { name: 'Maria', cns: '123', responsible: 'João' };

        expect(component['ownerDataSource'].sortingDataAccessor(row as never, property)).toBe('');
        expect(component['othersDataSource'].sortingDataAccessor(row as never, property)).toBe('');
      }
    );
  });

  // ==========================================================================
  // Sort, paginator e filtros
  // ==========================================================================
  describe('sort, paginator e filtros', () => {
    it('não deve associar sort nem paginator quando eles não existirem na view', () => {
      expect(component['ownerDataSource'].sort).toBeFalsy();
      expect(component['ownerDataSource'].paginator).toBeFalsy();
      expect(component['othersDataSource'].sort).toBeFalsy();
      expect(component['othersDataSource'].paginator).toBeFalsy();
    });

    it('deve associar sort e paginator às tabelas quando existirem na view', async () => {
      await createComponent({ template: VIEW_CHILDREN_TEMPLATE });
      fixture.detectChanges();

      expect(component['ownerDataSource'].sort).toBeInstanceOf(MatSort);
      expect(component['ownerDataSource'].paginator).toBeInstanceOf(MatPaginator);
      expect(component['othersDataSource'].sort).toBeInstanceOf(MatSort);
      expect(component['othersDataSource'].paginator).toBeInstanceOf(MatPaginator);
      expect(component['ownerDataSource'].sort).not.toBe(component['othersDataSource'].sort);
    });

    it('deve aplicar o filtro dos meus pagamentos em minúsculas e sem espaços', () => {
      component['applyOwnerFilter'](inputEvent('  MARIA  '));

      expect(component['ownerDataSource'].filter).toBe('maria');
    });

    it('deve aplicar o filtro dos outros pagamentos em minúsculas e sem espaços', () => {
      component['applyOthersFilter'](inputEvent('  JOÃO  '));

      expect(component['othersDataSource'].filter).toBe('joão');
    });

    it('deve voltar para a primeira página ao filtrar quando houver paginator', async () => {
      await createComponent({ template: VIEW_CHILDREN_TEMPLATE });
      fixture.detectChanges();

      const ownerFirstPage = vi.spyOn(component['ownerDataSource'].paginator!, 'firstPage');
      const othersFirstPage = vi.spyOn(component['othersDataSource'].paginator!, 'firstPage');

      component['applyOwnerFilter'](inputEvent('maria'));
      component['applyOthersFilter'](inputEvent('joão'));

      expect(ownerFirstPage).toHaveBeenCalledTimes(1);
      expect(othersFirstPage).toHaveBeenCalledTimes(1);
    });
  });

  // ==========================================================================
  // Download do processo completo
  // ==========================================================================
  describe('downloadMergedPdf()', () => {
    let createObjectURLMock: ReturnType<typeof vi.fn>;
    let revokeObjectURLMock: ReturnType<typeof vi.fn>;
    let clickedAnchor: { href: string; download: string } | null;

    const targetRequest = { id: 77 } as unknown as PatientRequest;

    beforeEach(() => {
      createObjectURLMock = vi.fn(() => 'blob:processo-url');
      revokeObjectURLMock = vi.fn();
      defineProperty(URL, 'createObjectURL', createObjectURLMock);
      defineProperty(URL, 'revokeObjectURL', revokeObjectURLMock);

      clickedAnchor = null;
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement
      ) {
        clickedAnchor = { href: this.href, download: this.download };
      });

      clearCalls();
    });

    it.each([
      ['id ausente', {}],
      ['id 0', { id: 0 }],
      ['id nulo', { id: null }],
    ])('não deve fazer nada quando %s', (_label, request) => {
      component['downloadMergedPdf'](request as unknown as PatientRequest);

      expect(paymentServiceMock.downloadMergedPdf).not.toHaveBeenCalled();
      expect(dialogMock.open).not.toHaveBeenCalled();
    });

    it('deve exibir loading, baixar o PDF com o nome do processo e fechar o loading no sucesso', () => {
      const pdf$ = new Subject<Blob>();
      paymentServiceMock.downloadMergedPdf.mockReturnValueOnce(pdf$);

      component['downloadMergedPdf'](targetRequest);

      expect(dialogMock.open).toHaveBeenCalledWith(LoadingComponent, {
        height: '200px',
        disableClose: true,
        autoFocus: false,
      });
      expect(paymentServiceMock.downloadMergedPdf).toHaveBeenCalledWith(77);
      expect(loadingRefMock.close).not.toHaveBeenCalled();

      pdf$.next(new Blob(['%PDF-1.4']));
      pdf$.complete();

      const pdfBlob = createObjectURLMock.mock.calls[0][0] as Blob;
      expect(pdfBlob).toBeInstanceOf(Blob);
      expect(pdfBlob.type).toBe('application/pdf');
      expect(clickedAnchor).toEqual({
        href: 'blob:processo-url',
        download: 'processo_77_completo.pdf',
      });
      expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:processo-url');
      expect(loadingRefMock.close).toHaveBeenCalledTimes(1);
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
    });

    it('deve exibir mensagem do backend, fallback ou erro nulo e fechar o loading em caso de falha', () => {
      paymentServiceMock.downloadMergedPdf
        .mockReturnValueOnce(throwError(() => ({ error: { message: 'Documentos incompletos.' } })))
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['downloadMergedPdf'](targetRequest);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Documentos incompletos.');
      expect(loadingRefMock.close).toHaveBeenCalledTimes(1);

      component['downloadMergedPdf'](targetRequest);
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao realizar o download do processo completo.'
      );

      component['downloadMergedPdf'](targetRequest);
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao realizar o download do processo completo.'
      );
      expect(loadingRefMock.close).toHaveBeenCalledTimes(3);
      expect(createObjectURLMock).not.toHaveBeenCalled();
      expect(clickedAnchor).toBeNull();
    });

    it('não deve quebrar ao finalizar quando o dialog de loading não for criado', () => {
      dialogMock.open.mockImplementationOnce(() => undefined);
      paymentServiceMock.downloadMergedPdf.mockReturnValueOnce(of(new Blob(['%PDF'])));

      expect(() => component['downloadMergedPdf'](targetRequest)).not.toThrow();
      expect(clickedAnchor?.download).toBe('processo_77_completo.pdf');
    });
  });

  // ==========================================================================
  // BroadcastChannel
  // ==========================================================================
  it('deve recarregar sem loading ao receber "update" no BroadcastChannel e ignorar outros eventos', () => {
    clearCalls();
    paymentServiceMock.getPayments.mockReturnValueOnce(of({ payments: [ownerPaymentById] }));

    channelInstance.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(paymentServiceMock.getPayments).not.toHaveBeenCalled();

    channelInstance.onmessage?.({ data: 'update' } as MessageEvent<string>);

    expect(paymentServiceMock.getPayments).toHaveBeenCalledTimes(1);
    expect(dialogMock.open).not.toHaveBeenCalled();
    expect(loadingRefMock.close).not.toHaveBeenCalled();
    expect(component['ownerDataSource'].data).toHaveLength(1);
    expect(component['othersDataSource'].data).toEqual([]);
  });

  // ==========================================================================
  // Dialogs
  // ==========================================================================
  describe('Abertura de dialogs e sincronização após fechamento', () => {
    const targetRequest = ownerPaymentById.patient_request as unknown as PatientRequest;
    const targetPayment = ownerPaymentById as unknown as Payment;

    const PATIENT_REQUEST_DIALOGS: [string, unknown, string][] = [
      ['patientRequestDetail', PatientRequestDetailComponent, '1000px'],
      ['patientRequestUndo', PatientRequestUndoComponent, '500px'],
    ];

    const PAYMENT_DIALOGS: [string, unknown, string][] = [
      ['paymentUpdate', PaymentUpdateComponent, '400px'],
      ['paymentMemo', PaymentMemoComponent, '800px'],
      ['paymentArchive', PaymentArchiveComponent, '400px'],
      ['paymentHalted', PaymentHaltedComponent, '400px'],
      ['paymentMoveFromOthers', PaymentMoveFromOthersComponent, '400px'],
      ['paymentRequirement', PaymentRequirementComponent, '500px'],
    ];

    const REFRESH_METHODS: [string, unknown][] = [
      ['patientRequestUndo', targetRequest],
      ...PAYMENT_DIALOGS.map(([method]) => [method, targetPayment] as [string, unknown]),
    ];

    it.each(PATIENT_REQUEST_DIALOGS)(
      '%s deve abrir o dialog com componente, tamanho e dados (patient_request) corretos',
      (method, dialogComponent, width) => {
        (component as unknown as Record<string, (r: unknown) => void>)[method](targetRequest);

        expect(dialogMock.open).toHaveBeenLastCalledWith(
          dialogComponent,
          dialogConfig(width, { patient_request: targetRequest })
        );
      }
    );

    it.each(PAYMENT_DIALOGS)(
      '%s deve abrir o dialog com componente, tamanho e dados (payment) corretos',
      (method, dialogComponent, width) => {
        (component as unknown as Record<string, (p: unknown) => void>)[method](targetPayment);

        expect(dialogMock.open).toHaveBeenLastCalledWith(
          dialogComponent,
          dialogConfig(width, { payment: targetPayment })
        );
      }
    );

    it.each(REFRESH_METHODS)(
      '%s deve recarregar sem loading e notificar o canal ao fechar com resultado truthy',
      (method, argument) => {
        const afterClosed$ = new Subject<unknown>();
        afterClosedSource = afterClosed$.asObservable();
        clearCalls();

        (component as unknown as Record<string, (a: unknown) => void>)[method](argument);

        afterClosed$.next(true);
        afterClosed$.complete();

        expect(paymentServiceMock.getPayments).toHaveBeenCalledTimes(1);
        expect(dialogMock.open).toHaveBeenCalledTimes(1);
        expect(loadingRefMock.close).not.toHaveBeenCalled();
        expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
        expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      }
    );

    it.each([
      ['false', false],
      ['undefined', undefined],
      ['null', null],
      ['string vazia', ''],
    ])('não deve recarregar nem notificar o canal quando o dialog fechar com %s', (_label, result) => {
      const afterClosed$ = new Subject<unknown>();
      afterClosedSource = afterClosed$.asObservable();
      clearCalls();

      component['paymentArchive'](targetPayment);

      afterClosed$.next(result);
      afterClosed$.complete();

      expect(paymentServiceMock.getPayments).not.toHaveBeenCalled();
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it('patientRequestDetail não deve recarregar nem notificar o canal mesmo com resultado truthy (requiresRefresh=false)', () => {
      const afterClosed$ = new Subject<unknown>();
      afterClosedSource = afterClosed$.asObservable();
      clearCalls();

      component['patientRequestDetail'](targetRequest);

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(paymentServiceMock.getPayments).not.toHaveBeenCalled();
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it('openDialog deve usar largura (400px) e altura padrão quando não forem informadas', () => {
      component['openDialog'](PatientRequestDetailComponent, { patient_request: targetRequest });

      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PatientRequestDetailComponent,
        dialogConfig('400px', { patient_request: targetRequest })
      );
    });
  });
});