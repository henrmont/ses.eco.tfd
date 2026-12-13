// src/app/tfd/pages/archive-payments-page/archive-payments.page.spec.ts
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
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';
import { PaymentMoveFromArchiveComponent } from '../../components/payments/payment-move-from-archive/payment-move-from-archive.component';
import { ArchivePaymentsPage } from './archive-payments.page';

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

/** Template mínimo com as referências usadas pelos viewChild (sort e paginator). */
const VIEW_CHILDREN_TEMPLATE = `
  <div matSort #archiveSort="matSort"></div>
  <mat-paginator #archivePaginator [pageSize]="8"></mat-paginator>
`;

interface CreateOptions {
  template?: string;
  user?: unknown;
  useGetCurrentUserFallback?: boolean;
}

describe('ArchivePaymentsPage', () => {
  let component: ArchivePaymentsPage;
  let fixture: ComponentFixture<ArchivePaymentsPage>;

  let channelInstance: MockBroadcastChannel;
  let paymentServiceMock: {
    getArchivePayments: ReturnType<typeof vi.fn>;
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

  const archivedPayment = {
    id: 11,
    budget_allocation: itemBudget,
    payment_professional: { name: '  João Pedro   Souza  ' },
    patient_request: {
      id: 1,
      type: 'Consulta',
      report: { patient_care: { patient: { name: '  Maria da Silva  ', cns: '123456789012345' } } },
    },
  };

  const archivedLongNamePayment = {
    id: 12,
    payment_professional: { name: 'Carla' },
    patient_request: {
      id: 2,
      type: 'Retorno',
      report: { patient_care: { patient: { name: LONG_NAME, cns: '987654321098765' } } },
    },
  };

  const archivedPaymentWithoutData = { id: 13 };

  const mockPayments = [archivedPayment, archivedLongNamePayment, archivedPaymentWithoutData];
  const mockResponse = { payments: mockPayments, budget_allocation: responseBudget };

  const mockUser = {
    id: 10,
    roles: [
      {
        id: 1,
        permissions: [
          { name: '  TFD/Payment.Move  ' },
          { name: 'payment.detail' },
          { name: null },
          { name: '   ' },
        ],
      },
      { id: 2 },
    ],
  };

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
        imports: [ArchivePaymentsPage],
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
      .overrideComponent(ArchivePaymentsPage, {
        set: { template: options.template ?? '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ArchivePaymentsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Limpa o histórico de chamadas do serviço e do dialog (mantém as implementações). */
  function clearCalls(): void {
    paymentServiceMock.getArchivePayments.mockClear();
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
      getArchivePayments: vi.fn().mockReturnValue(of(mockResponse)),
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
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  // ==========================================================================
  // Inicialização
  // ==========================================================================
  it('deve criar a página, abrir o BroadcastChannel, exibir loading e carregar os pagamentos arquivados no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-payments-channel');
    expect(dialogMock.open).toHaveBeenCalledWith(LoadingComponent, {
      height: '200px',
      disableClose: true,
      autoFocus: false,
    });
    expect(paymentServiceMock.getArchivePayments).toHaveBeenCalledTimes(1);
    expect(loadingRefMock.close).toHaveBeenCalledTimes(1);
    expect(component['pageSize']).toBe(8);
    expect(component['displayedColumns']).toEqual(['name', 'cns', 'type', 'responsible', 'actions']);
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
      expect(component['checkPermissions']('payment.detail')).toBe(true);
    });
  });

  describe('checkPermissions()', () => {
    it('deve normalizar os nomes das permissões (trim e minúsculas) e ignorar nomes vazios', () => {
      expect(component['userPermissions']()).toEqual(new Set(['tfd/payment.move', 'payment.detail']));
    });

    it.each([
      ['permissão direta', 'payment.detail'],
      ['permissão direta com espaços e maiúsculas', '  Payment.DETAIL  '],
      ['permissão com prefixo tfd/', 'payment.move'],
      ['permissão já com prefixo', 'TFD/payment.move'],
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
      expect(component['checkPermissions']('payment.detail')).toBe(true);
    });
  });

  // ==========================================================================
  // Carregamento dos pagamentos arquivados
  // ==========================================================================
  describe('carregamento dos pagamentos arquivados', () => {
    it('deve mapear todos os pagamentos com nome, CNS, tipo, responsável e dotação da resposta', () => {
      expect(component['archivedDataSource'].data).toEqual([
        {
          ...archivedPayment,
          name: 'Maria da Silva',
          cns: '123456789012345',
          type: 'Consulta',
          responsible: 'João Souza',
          budget_allocation: responseBudget,
        },
        {
          ...archivedLongNamePayment,
          name: TRUNCATED_LONG_NAME,
          cns: '987654321098765',
          type: 'Retorno',
          responsible: 'Carla',
          budget_allocation: responseBudget,
        },
        {
          ...archivedPaymentWithoutData,
          name: '-',
          cns: '-',
          type: '-',
          responsible: '-',
          budget_allocation: responseBudget,
        },
      ]);
    });

    it.each([
      ['dotação nula na resposta', null],
      ['dotação ausente na resposta', undefined],
    ])('deve manter a dotação do próprio item quando %s', async (_label, budget) => {
      paymentServiceMock.getArchivePayments.mockReturnValueOnce(
        of({ payments: [archivedPayment, archivedPaymentWithoutData], budget_allocation: budget })
      );
      await createComponent();

      expect(component['archivedDataSource'].data[0].budget_allocation).toEqual(itemBudget);
      expect(component['archivedDataSource'].data[1].budget_allocation).toBeUndefined();
    });

    it('deve usar "-" para nome, tipo vazio e responsável quando vierem vazios ou só com espaços', async () => {
      paymentServiceMock.getArchivePayments.mockReturnValueOnce(
        of({
          payments: [
            {
              id: 20,
              payment_professional: { name: '   ' },
              patient_request: { type: '', report: { patient_care: { patient: { name: '   ' } } } },
            },
          ],
        })
      );
      await createComponent();

      expect(component['archivedDataSource'].data[0]).toEqual(
        expect.objectContaining({ name: '-', cns: '-', type: '-', responsible: '-' })
      );
    });

    it('deve manter o tipo só com espaços, pois o fallback do tipo usa || sem trim', async () => {
      paymentServiceMock.getArchivePayments.mockReturnValueOnce(
        of({ payments: [{ id: 21, patient_request: { type: '   ' } }] })
      );
      await createComponent();

      expect(component['archivedDataSource'].data[0].type).toBe('   ');
    });

    it.each([
      ['resposta nula', null],
      ['resposta sem payments', {}],
      ['payments nulo', { payments: null }],
    ])('deve tratar %s como lista vazia', async (_label, response) => {
      paymentServiceMock.getArchivePayments.mockReturnValueOnce(of(response));
      await createComponent();

      expect(component['archivedDataSource'].data).toEqual([]);
      expect(loadingRefMock.close).toHaveBeenCalled();
    });

    it('deve manter o loading aberto enquanto a requisição não terminar', async () => {
      const payments$ = new Subject<unknown>();
      paymentServiceMock.getArchivePayments.mockReturnValueOnce(payments$);

      await createComponent();
      // O resetTestingModule destrói a instância anterior, cujo ngOnDestroy também chama
      // loadingDialog.close() no mesmo mock; limpa só depois da nova instância ser criada.
      loadingRefMock.close.mockClear();
      expect(loadingRefMock.close).not.toHaveBeenCalled();

      payments$.next(mockResponse);
      payments$.complete();

      expect(loadingRefMock.close).toHaveBeenCalledTimes(1);
      expect(component['archivedDataSource'].data).toHaveLength(3);
    });

    it('não deve quebrar ao finalizar quando o dialog de loading não for criado', async () => {
      dialogMock.open.mockImplementationOnce(() => undefined);

      await expect(createComponent()).resolves.toBeUndefined();
      expect(component['archivedDataSource'].data).toHaveLength(3);
    });

    it('deve limpar a tabela e exibir mensagem do backend, fallback ou erro nulo em caso de falha', async () => {
      paymentServiceMock.getArchivePayments.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Falha específica ao listar arquivados.' } }))
      );
      await createComponent();
      expect(component['archivedDataSource'].data).toEqual([]);
      expect(loadingRefMock.close).toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Falha específica ao listar arquivados.'
      );

      paymentServiceMock.getArchivePayments.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );
      await createComponent();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao carregar pagamentos arquivados.'
      );

      paymentServiceMock.getArchivePayments.mockReturnValueOnce(throwError(() => null));
      await createComponent();
      expect(component['archivedDataSource'].data).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao carregar pagamentos arquivados.'
      );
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
    const row = { name: 'Maria', cns: '123', type: 'Consulta', responsible: 'João Souza' };

    it.each([
      ['patient', 'Maria'],
      ['name', 'Maria'],
      ['cns', '123'],
      ['type', 'Consulta'],
      ['responsible', 'João Souza'],
      ['actions', ''],
    ])('deve retornar o valor correto para a coluna %s', (property, expected) => {
      expect(component['archivedDataSource'].sortingDataAccessor(row as never, property)).toBe(
        expected
      );
    });
  });

  // ==========================================================================
  // Sort, paginator e filtro
  // ==========================================================================
  describe('sort, paginator e filtro', () => {
    it('não deve associar sort nem paginator quando eles não existirem na view', () => {
      expect(component['archivedDataSource'].sort).toBeFalsy();
      expect(component['archivedDataSource'].paginator).toBeFalsy();
    });

    it('deve associar sort e paginator à tabela quando existirem na view', async () => {
      await createComponent({ template: VIEW_CHILDREN_TEMPLATE });
      fixture.detectChanges();

      expect(component['archivedDataSource'].sort).toBeInstanceOf(MatSort);
      expect(component['archivedDataSource'].paginator).toBeInstanceOf(MatPaginator);
    });

    it('deve aplicar o filtro em minúsculas e sem espaços', () => {
      component['applyFilter'](inputEvent('  MARIA  '));

      expect(component['archivedDataSource'].filter).toBe('maria');
    });

    it('deve voltar para a primeira página ao filtrar quando houver paginator', async () => {
      await createComponent({ template: VIEW_CHILDREN_TEMPLATE });
      fixture.detectChanges();

      const firstPageSpy = vi.spyOn(component['archivedDataSource'].paginator!, 'firstPage');

      component['applyFilter'](inputEvent('maria'));

      expect(firstPageSpy).toHaveBeenCalledTimes(1);
    });
  });

  // ==========================================================================
  // BroadcastChannel
  // ==========================================================================
  it('deve recarregar sem loading ao receber "update" no BroadcastChannel e ignorar outros eventos', () => {
    clearCalls();
    paymentServiceMock.getArchivePayments.mockReturnValueOnce(of({ payments: [archivedPayment] }));

    channelInstance.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(paymentServiceMock.getArchivePayments).not.toHaveBeenCalled();

    channelInstance.onmessage?.({ data: 'update' } as MessageEvent<string>);

    expect(paymentServiceMock.getArchivePayments).toHaveBeenCalledTimes(1);
    expect(dialogMock.open).not.toHaveBeenCalled();
    expect(loadingRefMock.close).not.toHaveBeenCalled();
    expect(component['archivedDataSource'].data).toHaveLength(1);
  });

  // ==========================================================================
  // Dialogs
  // ==========================================================================
  describe('Abertura de dialogs e sincronização após fechamento', () => {
    const targetPayment = archivedPayment as unknown as Payment;
    const targetRequest = archivedPayment.patient_request as unknown as PatientRequest;

    it('showPatientRequest deve abrir PatientRequestDetailComponent (1000px) com o patient_request', () => {
      component['showPatientRequest'](targetRequest);

      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PatientRequestDetailComponent,
        dialogConfig('1000px', { patient_request: targetRequest })
      );
    });

    it('movePaymentFromArchive deve abrir PaymentMoveFromArchiveComponent (400px) com o payment', () => {
      component['movePaymentFromArchive'](targetPayment);

      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PaymentMoveFromArchiveComponent,
        dialogConfig('400px', { payment: targetPayment })
      );
    });

    it('movePaymentFromArchive deve recarregar sem loading e notificar o canal ao fechar com resultado truthy', () => {
      const afterClosed$ = new Subject<unknown>();
      afterClosedSource = afterClosed$.asObservable();
      clearCalls();

      component['movePaymentFromArchive'](targetPayment);

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(paymentServiceMock.getArchivePayments).toHaveBeenCalledTimes(1);
      expect(dialogMock.open).toHaveBeenCalledTimes(1);
      expect(loadingRefMock.close).not.toHaveBeenCalled();
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
    });

    it.each([
      ['false', false],
      ['undefined', undefined],
      ['null', null],
      ['string vazia', ''],
    ])('não deve recarregar nem notificar o canal quando o dialog fechar com %s', (_label, result) => {
      const afterClosed$ = new Subject<unknown>();
      afterClosedSource = afterClosed$.asObservable();
      clearCalls();

      component['movePaymentFromArchive'](targetPayment);

      afterClosed$.next(result);
      afterClosed$.complete();

      expect(paymentServiceMock.getArchivePayments).not.toHaveBeenCalled();
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it('showPatientRequest não deve recarregar nem notificar o canal mesmo com resultado truthy (requiresRefresh=false)', () => {
      const afterClosed$ = new Subject<unknown>();
      afterClosedSource = afterClosed$.asObservable();
      clearCalls();

      component['showPatientRequest'](targetRequest);

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(paymentServiceMock.getArchivePayments).not.toHaveBeenCalled();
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