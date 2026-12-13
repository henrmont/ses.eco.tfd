// src/app/tfd/pages/archive-patient-request-cost-assistances-page/archive-patient-request-cost-assistances.page.spec.ts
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
import { AuthService } from '../../services/auth.service';
import { PatientRequestCostAssistanceService } from '../../services/patient-request-cost-assistance.service';
import { PatientRequestMoveFromArchiveComponent } from '../../components/patient-request-cost-assistances/patient-request-move-from-archive/patient-request-move-from-archive.component';
import { PatientRequestRequirementComponent } from '../../components/patient-request-cost-assistances/patient-request-requirement/patient-request-requirement.component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';
import { ArchivePatientRequestCostAssistancesPage } from './archive-patient-request-cost-assistances.page';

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

describe('ArchivePatientRequestCostAssistancesPage', () => {
  let component: ArchivePatientRequestCostAssistancesPage;
  let fixture: ComponentFixture<ArchivePatientRequestCostAssistancesPage>;

  let channelInstance: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    getArchivePatientRequests: ReturnType<typeof vi.fn>;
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

  const archivedRequest = {
    id: 1,
    type: '  Consulta  ',
    report: { patient_care: { patient: { name: '  Maria da Silva  ', cns: '123456789012345' } } },
    cost_assistance_professional: { name: '  João Pedro   Souza  ' },
  } as unknown as PatientRequest;

  const archivedLongNameRequest = {
    id: 2,
    type: 'Retorno',
    report: { patient_care: { patient: { name: LONG_NAME, cns: '987654321098765' } } },
    cost_assistance_professional: { name: 'Carla' },
  } as unknown as PatientRequest;

  const archivedRequestWithoutData = {
    id: 3,
  } as unknown as PatientRequest;

  const mockRequests = [archivedRequest, archivedLongNameRequest, archivedRequestWithoutData];

  const mockUser = {
    id: 10,
    roles: [
      {
        id: 1,
        permissions: [
          { name: '  TFD/Cost_Assistance.Move  ' },
          { name: 'cost_assistance.detail' },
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
        imports: [ArchivePatientRequestCostAssistancesPage],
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
      .overrideComponent(ArchivePatientRequestCostAssistancesPage, {
        set: { template: options.template ?? '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ArchivePatientRequestCostAssistancesPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Limpa o histórico de chamadas do serviço e do dialog (mantém as implementações). */
  function clearCalls(): void {
    costAssistanceServiceMock.getArchivePatientRequests.mockClear();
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
      getArchivePatientRequests: vi.fn().mockReturnValue(of(mockRequests)),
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
  it('deve criar a página, abrir o BroadcastChannel, exibir loading e carregar as solicitações arquivadas no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(dialogMock.open).toHaveBeenCalledWith(LoadingComponent, {
      height: '200px',
      disableClose: true,
      autoFocus: false,
    });
    expect(costAssistanceServiceMock.getArchivePatientRequests).toHaveBeenCalledTimes(1);
    expect(loadingRefMock.close).toHaveBeenCalledTimes(1);
    expect(component['pageSize']).toBe(8);
    expect(component['displayedColumns']).toEqual(['name', 'cns', 'type', 'responsible', 'status', 'actions']);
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
      expect(component['checkPermissions']('cost_assistance.detail')).toBe(true);
    });
  });

  describe('checkPermissions()', () => {
    it('deve normalizar os nomes das permissões (trim e minúsculas) e ignorar nomes vazios', () => {
      expect(component['userPermissions']()).toEqual(
        new Set(['tfd/cost_assistance.move', 'cost_assistance.detail'])
      );
    });

    it.each([
      ['permissão direta', 'cost_assistance.detail'],
      ['permissão direta com espaços e maiúsculas', '  Cost_Assistance.DETAIL  '],
      ['permissão com prefixo tfd/', 'cost_assistance.move'],
      ['permissão já com prefixo', 'TFD/cost_assistance.move'],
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
      expect(component['checkPermissions']('cost_assistance.detail')).toBe(true);
    });
  });

  // ==========================================================================
  // Carregamento das solicitações arquivadas
  // ==========================================================================
  describe('carregamento das solicitações arquivadas', () => {
    it('deve mapear todas as solicitações com nome, CNS, tipo e responsável formatados', () => {
      expect(component['archivedDataSource'].data).toEqual([
        {
          ...archivedRequest,
          name: 'Maria da Silva',
          cns: '123456789012345',
          type: 'Consulta',
          responsible: 'João Souza',
        },
        {
          ...archivedLongNameRequest,
          name: TRUNCATED_LONG_NAME,
          cns: '987654321098765',
          type: 'Retorno',
          responsible: 'Carla',
        },
        { ...archivedRequestWithoutData, name: '-', cns: '-', type: '-', responsible: '-' },
      ]);
    });

    it('deve usar "-" quando nome, tipo e responsável vierem apenas com espaços', async () => {
      const blankRequest = {
        id: 4,
        type: '   ',
        report: { patient_care: { patient: { name: '   ' } } },
        cost_assistance_professional: { name: '   ' },
      };
      costAssistanceServiceMock.getArchivePatientRequests.mockReturnValueOnce(of([blankRequest]));
      await createComponent();

      expect(component['archivedDataSource'].data).toEqual([
        { ...blankRequest, name: '-', cns: '-', type: '-', responsible: '-' },
      ]);
    });

    it('deve tratar resposta nula como lista vazia', async () => {
      costAssistanceServiceMock.getArchivePatientRequests.mockReturnValueOnce(of(null));
      await createComponent();

      expect(component['archivedDataSource'].data).toEqual([]);
      expect(loadingRefMock.close).toHaveBeenCalled();
    });

    it('deve manter o loading aberto enquanto a requisição não terminar', async () => {
      const requests$ = new Subject<PatientRequest[]>();
      costAssistanceServiceMock.getArchivePatientRequests.mockReturnValueOnce(requests$);
      loadingRefMock.close.mockClear();

      await createComponent();
      expect(loadingRefMock.close).not.toHaveBeenCalled();

      requests$.next(mockRequests);
      requests$.complete();

      expect(loadingRefMock.close).toHaveBeenCalledTimes(1);
      expect(component['archivedDataSource'].data).toHaveLength(3);
    });

    it('não deve quebrar ao finalizar quando o dialog de loading não for criado', async () => {
      dialogMock.open.mockImplementationOnce(() => undefined);

      await expect(createComponent()).resolves.toBeUndefined();
      expect(component['archivedDataSource'].data).toHaveLength(3);
    });

    it('deve limpar a tabela e exibir mensagem do backend, fallback ou erro nulo em caso de falha', async () => {
      costAssistanceServiceMock.getArchivePatientRequests.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Falha específica ao listar arquivadas.' } }))
      );
      await createComponent();
      expect(component['archivedDataSource'].data).toEqual([]);
      expect(loadingRefMock.close).toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Falha específica ao listar arquivadas.'
      );

      costAssistanceServiceMock.getArchivePatientRequests.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );
      await createComponent();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao carregar solicitações arquivadas de ajuda de custo.'
      );

      costAssistanceServiceMock.getArchivePatientRequests.mockReturnValueOnce(
        throwError(() => null)
      );
      await createComponent();
      expect(component['archivedDataSource'].data).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao carregar solicitações arquivadas de ajuda de custo.'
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
      ['name', 'Maria'],
      ['cns', '123'],
      ['type', 'Consulta'],
      ['responsible', 'João Souza'],
      ['status', ''],
      ['actions', ''],
      ['patient', ''],
    ])('deve retornar o valor correto para a coluna %s', (property, expected) => {
      expect(component['archivedDataSource'].sortingDataAccessor(row as never, property)).toBe(
        expected
      );
    });

    it('deve retornar string vazia quando type estiver ausente', () => {
      const rowWithoutType = { name: 'Maria', cns: '123', responsible: 'João' };

      expect(
        component['archivedDataSource'].sortingDataAccessor(rowWithoutType as never, 'type')
      ).toBe('');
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
    costAssistanceServiceMock.getArchivePatientRequests.mockReturnValueOnce(of([archivedRequest]));

    channelInstance.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(costAssistanceServiceMock.getArchivePatientRequests).not.toHaveBeenCalled();

    channelInstance.onmessage?.({ data: 'update' } as MessageEvent<string>);

    expect(costAssistanceServiceMock.getArchivePatientRequests).toHaveBeenCalledTimes(1);
    expect(dialogMock.open).not.toHaveBeenCalled();
    expect(loadingRefMock.close).not.toHaveBeenCalled();
    expect(component['archivedDataSource'].data).toHaveLength(1);
  });

  // ==========================================================================
  // Dialogs
  // ==========================================================================
  describe('Abertura de dialogs e sincronização após fechamento', () => {
    it.each([
      ['patientRequestDetail', PatientRequestDetailComponent, '1000px'],
      ['patientRequestMoveFromArchive', PatientRequestMoveFromArchiveComponent, '400px'],
      ['patientRequestRequirement', PatientRequestRequirementComponent, '500px'],
    ])('%s deve abrir o dialog com componente, tamanho e dados corretos', (method, dialogComponent, width) => {
      (component as unknown as Record<string, (r: PatientRequest) => void>)[method](archivedRequest);

      expect(dialogMock.open).toHaveBeenLastCalledWith(
        dialogComponent,
        dialogConfig(width, { patient_request: archivedRequest })
      );
    });

    it.each([['patientRequestMoveFromArchive'], ['patientRequestRequirement']])(
      '%s deve recarregar sem loading e notificar o canal ao fechar com resultado truthy',
      (method) => {
        const afterClosed$ = new Subject<unknown>();
        afterClosedSource = afterClosed$.asObservable();
        clearCalls();

        (component as unknown as Record<string, (r: PatientRequest) => void>)[method](
          archivedRequest
        );

        afterClosed$.next(true);
        afterClosed$.complete();

        expect(costAssistanceServiceMock.getArchivePatientRequests).toHaveBeenCalledTimes(1);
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

      component['patientRequestMoveFromArchive'](archivedRequest);

      afterClosed$.next(result);
      afterClosed$.complete();

      expect(costAssistanceServiceMock.getArchivePatientRequests).not.toHaveBeenCalled();
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it('patientRequestDetail não deve recarregar nem notificar o canal mesmo com resultado truthy (requiresRefresh=false)', () => {
      const afterClosed$ = new Subject<unknown>();
      afterClosedSource = afterClosed$.asObservable();
      clearCalls();

      component['patientRequestDetail'](archivedRequest);

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(costAssistanceServiceMock.getArchivePatientRequests).not.toHaveBeenCalled();
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it('openDialog deve usar largura (1000px) e altura padrão quando não forem informadas', () => {
      component['openDialog'](PatientRequestDetailComponent, { patient_request: archivedRequest });

      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PatientRequestDetailComponent,
        dialogConfig('1000px', { patient_request: archivedRequest })
      );
    });
  });
});