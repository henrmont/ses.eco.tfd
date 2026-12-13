// src/app/tfd/pages/patient-request-cost-assistances-page/patient-request-cost-assistances.page.spec.ts
import { Overlay } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LoadingComponent } from '../../../core/components/loading-component/loading-component';
import { Role } from '../../../core/models/role.model';
import { MessageService } from '../../../core/services/message.service';
import { PatientRequest } from '../../models/patient-request.model';
import { AuthService } from '../../services/auth.service';
import { PatientRequestCostAssistanceService } from '../../services/patient-request-cost-assistance.service';
import { PatientRequestArchiveComponent } from '../../components/patient-request-cost-assistances/patient-request-archive/patient-request-archive.component';
import { PatientRequestCostAssistancesComponent } from '../../components/patient-request-cost-assistances/patient-request-cost-assistances/patient-request-cost-assistances.component';
import { PatientRequestFinishBackComponent } from '../../components/patient-request-cost-assistances/patient-request-finish-back/patient-request-finish-back.component';
import { PatientRequestHaltedComponent } from '../../components/patient-request-cost-assistances/patient-request-halted/patient-request-halted.component';
import { PatientRequestHistoryComponent } from '../../components/patient-request-cost-assistances/patient-request-history/patient-request-history.component';
import { PatientRequestMoveFromOthersComponent } from '../../components/patient-request-cost-assistances/patient-request-move-from-others/patient-request-move-from-others.component';
import { PatientRequestProcessComponent } from '../../components/patient-request-cost-assistances/patient-request-process/patient-request-process.component';
import { PatientRequestRequirementComponent } from '../../components/patient-request-cost-assistances/patient-request-requirement/patient-request-requirement.component';
import { PatientRequestUndoComponent } from '../../components/patient-request-cost-assistances/patient-request-undo/patient-request-undo.component';
import { PatientRequestAttachmentsComponent } from '../../components/patient-requests/patient-request-attachments/patient-request-attachments.component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequestCostAssistancesPage } from './patient-request-cost-assistances.page';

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

describe('PatientRequestCostAssistancesPage', () => {
  let component: PatientRequestCostAssistancesPage;
  let fixture: ComponentFixture<PatientRequestCostAssistancesPage>;

  let channelInstance: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    getPatientRequests: ReturnType<typeof vi.fn>;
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

  const ownerRequest = {
    id: 1,
    cost_assistance: true,
    type: 'Consulta',
    consultation_date: '2027-01-10',
    medical_status: true,
    social_status: true,
    report: { patient_care: { patient: { name: '  Maria da Silva  ', cns: '123456789012345' } } },
  } as unknown as PatientRequest;

  const othersRequest = {
    id: 2,
    cost_assistance: false,
    type: 'Retorno',
    consultation_date: '2027-02-15',
    report: { patient_care: { patient: { name: LONG_NAME, cns: '987654321098765' } } },
    owner_professional: { name: '  João Pedro   Souza  ' },
  } as unknown as PatientRequest;

  const othersRequestWithoutData = {
    id: 3,
    cost_assistance: null,
  } as unknown as PatientRequest;

  const mockRequests = [ownerRequest, othersRequest, othersRequestWithoutData];

  const mockUser = {
    id: 10,
    roles: [
      {
        id: 1,
        permissions: [
          { name: '  TFD/Cost_Assistance.Create  ' },
          { name: 'cost_assistance.update' },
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
        imports: [PatientRequestCostAssistancesPage],
        providers: [
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: AuthService, useValue: authServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialog, useValue: dialogMock },
          { provide: Overlay, useValue: overlayMock },
        ],
      })
      .overrideProvider(MatDialog, { useValue: dialogMock })
      .overrideProvider(Overlay, { useValue: overlayMock })
      .overrideComponent(PatientRequestCostAssistancesPage, {
        set: { template: options.template ?? '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestCostAssistancesPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Limpa o histórico de chamadas do serviço e do dialog (mantém as implementações). */
  function clearCalls(): void {
    costAssistanceServiceMock.getPatientRequests.mockClear();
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
    costAssistanceServiceMock = {
      getPatientRequests: vi.fn().mockReturnValue(of(mockRequests)),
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
  it('deve criar a página, abrir o BroadcastChannel, exibir loading e carregar as solicitações no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(dialogMock.open).toHaveBeenCalledWith(LoadingComponent, {
      height: '200px',
      disableClose: true,
      autoFocus: false,
    });
    expect(costAssistanceServiceMock.getPatientRequests).toHaveBeenCalledTimes(1);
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
      'status',
      'actions',
    ]);
  });

  it('deve fechar o BroadcastChannel ao destruir a página', () => {
    fixture.destroy();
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
      expect(component['checkPermissions']('cost_assistance.update')).toBe(true);
    });
  });

  describe('checkPermissions()', () => {
    it('deve normalizar os nomes das permissões (trim e minúsculas) e ignorar nomes vazios', () => {
      expect(component['userPermissions']()).toEqual(
        new Set(['tfd/cost_assistance.create', 'cost_assistance.update'])
      );
    });

    it.each([
      ['permissão direta', 'cost_assistance.update'],
      ['permissão direta com espaços e maiúsculas', '  Cost_Assistance.UPDATE  '],
      ['permissão com prefixo tfd/', 'cost_assistance.create'],
      ['permissão já com prefixo', 'TFD/cost_assistance.create'],
    ])('deve retornar false (habilitado) para %s', (_label, permission) => {
      expect(component['checkPermissions'](permission)).toBe(false);
    });

    it('deve retornar true (desabilitado) quando a permissão não existir', () => {
      expect(component['checkPermissions']('cost_assistance.delete')).toBe(true);
    });

    it.each([
      ['usuário nulo', null],
      ['usuário sem roles', { id: 1 }],
      ['roles sem permissões', { id: 1, roles: [{ id: 1 }] }],
    ])('deve retornar true (desabilitado) para qualquer permissão quando %s', async (_label, user) => {
      await createComponent({ user });

      expect(component['userPermissions']().size).toBe(0);
      expect(component['checkPermissions']('cost_assistance.update')).toBe(true);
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
  // Carregamento das solicitações
  // ==========================================================================
  describe('carregamento das solicitações', () => {
    it('deve separar as solicitações em "minhas" (com cost_assistance) e "outras" (sem cost_assistance)', () => {
      expect(component['ownerDataSource'].data).toEqual([
        { ...ownerRequest, name: 'Maria da Silva', cns: '123456789012345' },
      ]);
      expect(component['othersDataSource'].data).toEqual([
        {
          ...othersRequest,
          name: TRUNCATED_LONG_NAME,
          cns: '987654321098765',
          responsible: 'João Souza',
        },
        { ...othersRequestWithoutData, name: '-', cns: '-', responsible: '-' },
      ]);
    });

    it('deve usar "-" para nome e CNS quando a solicitação própria não tiver dados do paciente', async () => {
      costAssistanceServiceMock.getPatientRequests.mockReturnValueOnce(
        of([{ id: 4, cost_assistance: true, report: { patient_care: { patient: { name: '   ' } } } }])
      );
      await createComponent();

      expect(component['ownerDataSource'].data).toEqual([
        {
          id: 4,
          cost_assistance: true,
          report: { patient_care: { patient: { name: '   ' } } },
          name: '-',
          cns: '-',
        },
      ]);
    });

    it('deve tratar resposta nula como listas vazias', async () => {
      costAssistanceServiceMock.getPatientRequests.mockReturnValueOnce(of(null));
      await createComponent();

      expect(component['ownerDataSource'].data).toEqual([]);
      expect(component['othersDataSource'].data).toEqual([]);
      expect(loadingRefMock.close).toHaveBeenCalled();
    });

    it('deve manter o loading aberto enquanto a requisição não terminar', async () => {
      const requests$ = new Subject<PatientRequest[]>();
      costAssistanceServiceMock.getPatientRequests.mockReturnValueOnce(requests$);
      loadingRefMock.close.mockClear();

      await createComponent();
      expect(loadingRefMock.close).not.toHaveBeenCalled();

      requests$.next(mockRequests);
      requests$.complete();

      expect(loadingRefMock.close).toHaveBeenCalledTimes(1);
      expect(component['ownerDataSource'].data).toHaveLength(1);
    });

    it('não deve quebrar ao finalizar quando o dialog de loading não for criado', async () => {
      dialogMock.open.mockImplementationOnce(() => undefined);

      await expect(createComponent()).resolves.toBeUndefined();
      expect(component['ownerDataSource'].data).toHaveLength(1);
    });

    it('deve limpar as tabelas e exibir mensagem do backend, fallback ou erro nulo em caso de falha', async () => {
      costAssistanceServiceMock.getPatientRequests.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Falha específica ao listar.' } }))
      );
      await createComponent();
      expect(component['ownerDataSource'].data).toEqual([]);
      expect(component['othersDataSource'].data).toEqual([]);
      expect(loadingRefMock.close).toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Falha específica ao listar.');

      costAssistanceServiceMock.getPatientRequests.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );
      await createComponent();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao carregar solicitações de ajuda de custo.'
      );

      costAssistanceServiceMock.getPatientRequests.mockReturnValueOnce(throwError(() => null));
      await createComponent();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao carregar solicitações de ajuda de custo.'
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

    it('deve aplicar o filtro das minhas solicitações em minúsculas e sem espaços', () => {
      component['applyOwnerFilter'](inputEvent('  MARIA  '));

      expect(component['ownerDataSource'].filter).toBe('maria');
    });

    it('deve aplicar o filtro das outras solicitações em minúsculas e sem espaços', () => {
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
  // BroadcastChannel
  // ==========================================================================
  it('deve recarregar sem loading ao receber "update" no BroadcastChannel e ignorar outros eventos', () => {
    clearCalls();
    costAssistanceServiceMock.getPatientRequests.mockReturnValueOnce(of([ownerRequest]));

    channelInstance.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(costAssistanceServiceMock.getPatientRequests).not.toHaveBeenCalled();

    channelInstance.onmessage?.({ data: 'update' } as MessageEvent<string>);

    expect(costAssistanceServiceMock.getPatientRequests).toHaveBeenCalledTimes(1);
    expect(dialogMock.open).not.toHaveBeenCalled();
    expect(loadingRefMock.close).not.toHaveBeenCalled();
    expect(component['ownerDataSource'].data).toHaveLength(1);
    expect(component['othersDataSource'].data).toEqual([]);
  });

  // ==========================================================================
  // Dialogs
  // ==========================================================================
  describe('Abertura de dialogs e sincronização após fechamento', () => {
    const REFRESH_METHODS: [string, unknown, string][] = [
      ['patientRequestHalted', PatientRequestHaltedComponent, '400px'],
      ['patientRequestUndo', PatientRequestUndoComponent, '500px'],
      ['patientRequestMoveFromOthers', PatientRequestMoveFromOthersComponent, '400px'],
      ['patientRequestFinishBack', PatientRequestFinishBackComponent, '400px'],
      ['patientRequestProcessToPayment', PatientRequestProcessComponent, '800px'],
      ['patientRequestArchive', PatientRequestArchiveComponent, '400px'],
      ['patientRequestRequirement', PatientRequestRequirementComponent, '500px'],
    ];

    const NO_REFRESH_METHODS: [string, unknown, string][] = [
      ['patientRequestAttachments', PatientRequestAttachmentsComponent, '600px'],
      ['patientRequestHistory', PatientRequestHistoryComponent, '1000px'],
      ['patientRequestDetail', PatientRequestDetailComponent, '1000px'],
    ];

    it.each([...REFRESH_METHODS, ...NO_REFRESH_METHODS])(
      '%s deve abrir o dialog com componente, tamanho e dados corretos',
      (method, dialogComponent, width) => {
        (component as unknown as Record<string, (r: PatientRequest) => void>)[method](ownerRequest);

        expect(dialogMock.open).toHaveBeenLastCalledWith(
          dialogComponent,
          dialogConfig(width, { patient_request: ownerRequest })
        );
      }
    );

    it('patientRequestCostAssistances deve abrir o dialog (1200px) enviando as roles do usuário atual', () => {
      component['patientRequestCostAssistances'](ownerRequest);

      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PatientRequestCostAssistancesComponent,
        dialogConfig('1200px', { patient_request: ownerRequest, roles: mockUser.roles })
      );
    });

    it('patientRequestCostAssistances deve enviar roles undefined quando não houver usuário', async () => {
      await createComponent({ user: null });

      component['patientRequestCostAssistances'](ownerRequest);

      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PatientRequestCostAssistancesComponent,
        dialogConfig('1200px', { patient_request: ownerRequest, roles: undefined })
      );
    });

    it.each([...REFRESH_METHODS.map(([method]) => [method]), ['patientRequestCostAssistances']])(
      '%s deve recarregar sem loading e notificar o canal ao fechar com resultado truthy',
      (method) => {
        const afterClosed$ = new Subject<unknown>();
        afterClosedSource = afterClosed$.asObservable();
        clearCalls();

        (component as unknown as Record<string, (r: PatientRequest) => void>)[method](ownerRequest);

        afterClosed$.next(true);
        afterClosed$.complete();

        expect(costAssistanceServiceMock.getPatientRequests).toHaveBeenCalledTimes(1);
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

      component['patientRequestArchive'](ownerRequest);

      afterClosed$.next(result);
      afterClosed$.complete();

      expect(costAssistanceServiceMock.getPatientRequests).not.toHaveBeenCalled();
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it.each(NO_REFRESH_METHODS.map(([method]) => [method]))(
      '%s não deve recarregar nem notificar o canal mesmo com resultado truthy (requiresRefresh=false)',
      (method) => {
        const afterClosed$ = new Subject<unknown>();
        afterClosedSource = afterClosed$.asObservable();
        clearCalls();

        (component as unknown as Record<string, (r: PatientRequest) => void>)[method](ownerRequest);

        afterClosed$.next(true);
        afterClosed$.complete();

        expect(costAssistanceServiceMock.getPatientRequests).not.toHaveBeenCalled();
        expect(channelInstance.postMessage).not.toHaveBeenCalled();
      }
    );

    it('openDialog deve usar largura (1200px) e altura padrão quando não forem informadas', () => {
      component['openDialog'](PatientRequestDetailComponent, { patient_request: ownerRequest });

      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PatientRequestDetailComponent,
        dialogConfig('1200px', { patient_request: ownerRequest })
      );
    });
  });
});