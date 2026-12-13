// cost-assistance-dailies.component.spec.ts
import { Overlay } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { CostAssistanceDaily } from '../../../models/cost-assistance-daily.model';
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { CostAssistanceDailyCreateComponent } from '../cost-assistance-daily-create/cost-assistance-daily-create.component';
import { CostAssistanceDailyDeleteComponent } from '../cost-assistance-daily-delete/cost-assistance-daily-delete.component';
import { CostAssistanceDailyUpdateComponent } from '../cost-assistance-daily-update/cost-assistance-daily-update.component';
import { CostAssistanceDailiesComponent } from './cost-assistance-dailies.component';

type CostAssistanceDailiesDialogData = {
  cost_assistance?: PatientRequestCostAssistance;
  cost_assistance_daily?: CostAssistanceDaily;
  roles?: Role[];
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('CostAssistanceDailiesComponent', () => {
  let component: CostAssistanceDailiesComponent;
  let fixture: ComponentFixture<CostAssistanceDailiesComponent>;

  let channelInstance: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    getCostAssistanceDailies: ReturnType<typeof vi.fn>;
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

  const mockDailies: CostAssistanceDaily[] = [
    {
      id: 1,
      amount: 2,
      daily_cost: { id: 1, name: 'Diária Completa', value: 150 },
    } as unknown as CostAssistanceDaily,
    {
      id: 2,
      amount: '3',
      daily_cost: { id: 2, name: 'Meia Diária', value: '75.5' },
    } as unknown as CostAssistanceDaily,
  ];

  const expectedMapped = [
    { ...mockDailies[0], partial: 300 },
    { ...mockDailies[1], partial: 226.5 },
  ];

  const baseDialogData: CostAssistanceDailiesDialogData = {
    cost_assistance: { id: 55 } as unknown as PatientRequestCostAssistance,
    roles: [
      {
        id: 1,
        permissions: [{ name: 'cost_assistance_daily.create' }],
      },
      {
        id: 2,
        permissions: [{ name: 'cost_assistance_daily.delete' }],
      },
    ] as unknown as Role[],
  };

  async function createComponent(
    dialogData: CostAssistanceDailiesDialogData | null = null
  ): Promise<void> {
    channelInstance = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelInstance;
      })
    );

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [CostAssistanceDailiesComponent],
        providers: [
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialog, useValue: dialogMock },
          { provide: Overlay, useValue: overlayMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideProvider(MatDialog, { useValue: dialogMock })
      .overrideProvider(Overlay, { useValue: overlayMock })
      .overrideComponent(CostAssistanceDailiesComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(CostAssistanceDailiesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Limpa o histórico de chamadas do mock do serviço (mantém as implementações). */
  function clearServiceCalls(): void {
    costAssistanceServiceMock.getCostAssistanceDailies.mockClear();
  }

  beforeEach(async () => {
    costAssistanceServiceMock = {
      getCostAssistanceDailies: vi.fn().mockReturnValue(of(mockDailies)),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogMock = {
      open: vi.fn().mockReturnValue({
        afterClosed: () => of(false),
      }),
    };

    noopStrategyMock = { type: 'noop-strategy' };
    overlayMock = {
      scrollStrategies: {
        noop: vi.fn(() => noopStrategyMock),
      },
    };

    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e carregar as diárias mapeadas no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledWith(55);
    expect(component['isLoading']()).toBe(false);
    expect(component['costAssistance']()).toEqual(baseDialogData.cost_assistance);
    expect(component['costAssistanceId']()).toBe(55);
    expect(component['dailiesRows']()).toEqual(expectedMapped);
    expect(component['dataSource'].data).toEqual(expectedMapped);
    expect(component['totalValue']()).toBe(526.5);
    expect(component['footerColumns']()).toEqual(component['displayedColumns']);
    expect(component['roles']()).toEqual(baseDialogData.roles);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['cost_assistance sem id', { cost_assistance: {} as PatientRequestCostAssistance }],
    ['dados sem cost_assistance', {}],
    ['MAT_DIALOG_DATA nulo', null],
  ])(
    'não deve chamar getCostAssistanceDailies quando id estiver ausente e deve finalizar loading (%s)',
    async (_label, dialogData) => {
      clearServiceCalls();

      await createComponent(dialogData as CostAssistanceDailiesDialogData | null);

      expect(costAssistanceServiceMock.getCostAssistanceDailies).not.toHaveBeenCalled();
      expect(component['isLoading']()).toBe(false);
      expect(component['costAssistanceId']()).toBeNull();
      expect(component['roles']()).toEqual([]);
      expect(component['dataSource'].data).toEqual([]);
      expect(component['footerColumns']()).toEqual([]);
      expect(component['totalValue']()).toBe(0);
    }
  );

  describe('carregamento das diárias', () => {
    it('deve aceitar resposta embrulhada em { data }', async () => {
      costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValueOnce(
        of({ data: [mockDailies[0]] })
      );
      await createComponent(baseDialogData);

      expect(component['dataSource'].data).toEqual([expectedMapped[0]]);
      expect(component['totalValue']()).toBe(300);
    });

    it.each([
      ['resposta { } sem data', {}],
      ['resposta nula', null],
    ])('deve tratar %s como lista vazia', async (_label, response) => {
      costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValueOnce(of(response));
      await createComponent(baseDialogData);

      expect(component['dataSource'].data).toEqual([]);
      expect(component['footerColumns']()).toEqual([]);
      expect(component['totalValue']()).toBe(0);
    });

    it('deve calcular partial como 0 quando amount ou value forem inválidos ou ausentes', async () => {
      const edgeDailies = [
        { id: 10, amount: 'abc', daily_cost: { value: 100 } },
        { id: 11, amount: 2, daily_cost: { value: 'xyz' } },
        { id: 12, amount: 2, daily_cost: null },
        { id: 13 },
      ] as unknown as CostAssistanceDaily[];
      costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValueOnce(of(edgeDailies));

      await createComponent(baseDialogData);

      expect(component['dataSource'].data.map((item) => item.partial)).toEqual([0, 0, 0, 0]);
      expect(component['totalValue']()).toBe(0);
    });

    it('deve tratar erro do backend, fallback e erro nulo ao carregar as diárias', async () => {
      costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Falha específica ao listar diárias.' } }))
      );
      await createComponent(baseDialogData);
      expect(component['dataSource'].data).toEqual([]);
      expect(component['dailiesRows']()).toEqual([]);
      expect(component['isLoading']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Falha específica ao listar diárias.'
      );

      costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );
      await createComponent(baseDialogData);
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Não foi possível carregar as diárias da ajuda de custo.'
      );

      costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValueOnce(
        throwError(() => null)
      );
      await createComponent(baseDialogData);
      expect(component['dataSource'].data).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Não foi possível carregar as diárias da ajuda de custo.'
      );
    });

    it('deve limpar as diárias já carregadas quando um recarregamento falhar', () => {
      costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      channelInstance.onmessage?.({ data: 'update' } as MessageEvent<string>);

      expect(component['dailiesRows']()).toEqual([]);
      expect(component['dataSource'].data).toEqual([]);
      expect(component['totalValue']()).toBe(0);
    });
  });

  it('deve atualizar diárias quando receber "update" no BroadcastChannel e ignorar outros eventos', () => {
    const updatedList = [
      { id: 99, amount: 4, daily_cost: { value: 50 } } as unknown as CostAssistanceDaily,
    ];
    costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValueOnce(of(updatedList));

    channelInstance.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledTimes(1);

    channelInstance.onmessage?.({ data: 'update' } as MessageEvent<string>);

    expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledTimes(2);
    expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenLastCalledWith(55);
    expect(component['dataSource'].data).toEqual([{ ...updatedList[0], partial: 200 }]);
    expect(component['totalValue']()).toBe(200);
  });

  describe('checkPermissions()', () => {
    it('deve retornar false quando permissão existir nas roles e true quando não existir', () => {
      expect(component['checkPermissions']('cost_assistance_daily.create')).toBe(false);
      expect(component['checkPermissions']('cost_assistance_daily.delete')).toBe(false);
      expect(component['checkPermissions']('cost_assistance_daily.inexistente')).toBe(true);
    });

    it('deve tolerar roles nulas ou sem permissions', async () => {
      await createComponent({
        ...baseDialogData,
        roles: [null, { id: 3 }, { id: 4, permissions: [null] }] as unknown as Role[],
      });

      expect(component['checkPermissions']('cost_assistance_daily.create')).toBe(true);
    });
  });

  describe('Abertura de dialogs e sincronização após fechamento', () => {
    const targetDaily = mockDailies[0];

    it('deve abrir CostAssistanceDailyCreateComponent e atualizar + notificar canal ao fechar com truthy', () => {
      const afterClosed$ = new Subject<unknown>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      const refreshedList = [
        { id: 50, amount: 1, daily_cost: { value: 80 } } as unknown as CostAssistanceDaily,
      ];
      costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValueOnce(of(refreshedList));

      component['costAssistanceDailyCreate']();

      expect(dialogMock.open).toHaveBeenCalledWith(CostAssistanceDailyCreateComponent, {
        width: '500px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { cost_assistance: baseDialogData.cost_assistance },
      });

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledTimes(2);
      expect(component['dataSource'].data).toEqual([{ ...refreshedList[0], partial: 80 }]);
      expect(component['totalValue']()).toBe(80);
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
    });

    it.each([
      ['false', false],
      ['undefined', undefined],
    ])('não deve atualizar nem postar no canal quando dialog fechar com %s', (_label, result) => {
      const afterClosed$ = new Subject<unknown>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      component['costAssistanceDailyUpdate'](targetDaily);

      afterClosed$.next(result);
      afterClosed$.complete();

      expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it.each([
      ['null', null],
      ['objeto', { id: 1 }],
      ['0', 0],
    ])(
      'deve atualizar e postar no canal quando dialog fechar com %s (diferente de false/undefined)',
      (_label, result) => {
        const afterClosed$ = new Subject<unknown>();
        dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

        component['costAssistanceDailyDelete'](targetDaily);

        afterClosed$.next(result);
        afterClosed$.complete();

        expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledTimes(2);
        expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      }
    );

    it('não deve atualizar nem postar no canal quando requiresRefresh=false mesmo com resultado truthy', () => {
      const afterClosed$ = new Subject<unknown>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      component['openDialog'](
        CostAssistanceDailyUpdateComponent,
        { cost_assistance_daily: targetDaily },
        '500px',
        'auto',
        false
      );

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it('deve usar largura, altura e refresh padrão quando openDialog for chamado sem esses parâmetros', () => {
      const afterClosed$ = new Subject<unknown>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      component['openDialog'](CostAssistanceDailyUpdateComponent, {
        cost_assistance_daily: targetDaily,
      });

      expect(dialogMock.open).toHaveBeenLastCalledWith(CostAssistanceDailyUpdateComponent, {
        width: '500px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { cost_assistance_daily: targetDaily },
      });

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledTimes(2);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir o create com cost_assistance undefined quando não houver dados do dialog', async () => {
      await createComponent(null);

      component['costAssistanceDailyCreate']();

      expect(dialogMock.open).toHaveBeenLastCalledWith(
        CostAssistanceDailyCreateComponent,
        expect.objectContaining({ data: { cost_assistance: undefined } })
      );
    });

    it('deve abrir os dialogs de update e delete com seus respectivos componentes, tamanhos e dados', () => {
      component['costAssistanceDailyUpdate'](targetDaily);
      expect(dialogMock.open).toHaveBeenLastCalledWith(CostAssistanceDailyUpdateComponent, {
        width: '500px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { cost_assistance_daily: targetDaily },
      });

      component['costAssistanceDailyDelete'](targetDaily);
      expect(dialogMock.open).toHaveBeenLastCalledWith(CostAssistanceDailyDeleteComponent, {
        width: '400px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { cost_assistance_daily: targetDaily },
      });
    });
  });
});