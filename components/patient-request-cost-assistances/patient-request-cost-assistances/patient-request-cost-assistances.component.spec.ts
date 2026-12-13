// patient-request-cost-assistances.component.spec.ts
import { Overlay } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { CostAssistanceDailiesComponent } from '../cost-assistance-dailies/cost-assistance-dailies.component';
import { PatientRequestCostAssistanceCreateComponent } from '../patient-request-cost-assistance-create/patient-request-cost-assistance-create.component';
import { PatientRequestCostAssistanceDeleteComponent } from '../patient-request-cost-assistance-delete/patient-request-cost-assistance-delete.component';
import { PatientRequestCostAssistanceDetailComponent } from '../patient-request-cost-assistance-detail/patient-request-cost-assistance-detail.component';
import { PatientRequestCostAssistanceRequirementComponent } from '../patient-request-cost-assistance-requirement/patient-request-cost-assistance-requirement.component';
import { PatientRequestCostAssistanceUpdateComponent } from '../patient-request-cost-assistance-update/patient-request-cost-assistance-update.component';
import { PatientRequestCostAssistancesComponent } from './patient-request-cost-assistances.component';

type PatientRequestCostAssistancesDialogData = {
  patient_request?: PatientRequest;
  cost_assistance?: PatientRequestCostAssistance;
  roles?: Role[];
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestCostAssistancesComponent', () => {
  let component: PatientRequestCostAssistancesComponent;
  let fixture: ComponentFixture<PatientRequestCostAssistancesComponent>;

  let channelInstance: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    getCostAssistances: ReturnType<typeof vi.fn>;
    getBalance: ReturnType<typeof vi.fn>;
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

  const mockCostAssistances: PatientRequestCostAssistance[] = [
    {
      id: 10,
      type: 'Inicial',
      total_dailies: 300,
      dailies: [{ id: 1 }],
    } as unknown as PatientRequestCostAssistance,
    {
      id: 11,
      type: 'Complemento',
      total_dailies: 150.5,
      dailies: [{ id: 2 }],
    } as unknown as PatientRequestCostAssistance,
  ];

  const baseDialogData: PatientRequestCostAssistancesDialogData = {
    patient_request: {
      id: 77,
      report: {
        patient_care: { id: 303 },
      },
    } as unknown as PatientRequest,
    roles: [
      {
        id: 1,
        permissions: [{ name: 'cost_assistance.create' }, { name: 'cost_assistance.update' }],
      },
      {
        id: 2,
        permissions: [{ name: 'cost_assistance.delete' }],
      },
    ] as unknown as Role[],
  };

  async function createComponent(
    dialogData: PatientRequestCostAssistancesDialogData | null = null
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
        imports: [PatientRequestCostAssistancesComponent],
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
      .overrideComponent(PatientRequestCostAssistancesComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestCostAssistancesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Limpa o histórico de chamadas dos mocks do serviço (mantém as implementações). */
  function clearServiceCalls(): void {
    costAssistanceServiceMock.getCostAssistances.mockClear();
    costAssistanceServiceMock.getBalance.mockClear();
  }

  beforeEach(async () => {
    costAssistanceServiceMock = {
      getCostAssistances: vi.fn().mockReturnValue(of(mockCostAssistances)),
      getBalance: vi.fn().mockReturnValue(of(1250)),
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

  it('deve criar o componente, abrir o BroadcastChannel e carregar ajudas de custo e saldo no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledWith(77);
    expect(costAssistanceServiceMock.getBalance).toHaveBeenCalledWith(303);
    expect(component['isLoading']()).toBe(false);
    expect(component['patientRequest']()).toEqual(baseDialogData.patient_request);
    expect(component['requestId']()).toBe(77);
    expect(component['careId']()).toBe(303);
    expect(component['costAssistancesList']()).toEqual(mockCostAssistances);
    expect(component['dataSource'].data).toEqual(mockCostAssistances);
    expect(component['totalCostAssistances']()).toBe(450.5);
    expect(component['totalValue']()).toBe(1250);
    expect(component['hasCostAssistanceWithoutDailies']()).toBe(false);
    expect(component['hasInitialCostAssistance']()).toBe(true);
    expect(component['footerColumns']()).toEqual(component['displayedColumns']);
    expect(component['roles']()).toEqual(baseDialogData.roles);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['patient_request sem id', { patient_request: {} as PatientRequest }],
    ['dados sem patient_request', {}],
    ['MAT_DIALOG_DATA nulo', null],
  ])(
    'não deve chamar getCostAssistances ou getBalance quando id estiver ausente e deve finalizar loading (%s)',
    async (_label, dialogData) => {
      clearServiceCalls();

      await createComponent(dialogData as PatientRequestCostAssistancesDialogData | null);

      expect(costAssistanceServiceMock.getCostAssistances).not.toHaveBeenCalled();
      expect(costAssistanceServiceMock.getBalance).not.toHaveBeenCalled();
      expect(component['isLoading']()).toBe(false);
      expect(component['requestId']()).toBeNull();
      expect(component['roles']()).toEqual([]);
      expect(component['footerColumns']()).toEqual([]);
      expect(component['totalCostAssistances']()).toBe(0);
      expect(component['hasCostAssistanceWithoutDailies']()).toBe(false);
      expect(component['hasInitialCostAssistance']()).toBe(false);
    }
  );

  it.each([
    ['report ausente', { id: 88 }],
    ['patient_care ausente', { id: 88, report: {} }],
    ['patient_care sem id', { id: 88, report: { patient_care: {} } }],
  ])(
    'deve carregar ajudas de custo mas não buscar saldo quando careId estiver ausente (%s)',
    async (_label, patientRequest) => {
      clearServiceCalls();

      await createComponent({ patient_request: patientRequest as unknown as PatientRequest });

      expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledWith(88);
      expect(costAssistanceServiceMock.getBalance).not.toHaveBeenCalled();
      expect(component['careId']()).toBeNull();
      expect(component['totalValue']()).toBe(0);
    }
  );

  describe('carregamento das ajudas de custo', () => {
    it('deve aceitar resposta embrulhada em { data } e detectar ajuda de custo sem diárias', async () => {
      const wrappedWithEmpty = {
        data: [
          { id: 20, type: 'Complemento', total_dailies: 0, dailies: [] },
          { id: 21, type: 'Complemento', total_dailies: 100, dailies: [{ id: 5 }] },
        ] as unknown as PatientRequestCostAssistance[],
      };
      costAssistanceServiceMock.getCostAssistances.mockReturnValueOnce(of(wrappedWithEmpty));

      await createComponent(baseDialogData);

      expect(component['dataSource'].data).toEqual(wrappedWithEmpty.data);
      expect(component['totalCostAssistances']()).toBe(100);
      expect(component['hasCostAssistanceWithoutDailies']()).toBe(true);
      expect(component['hasInitialCostAssistance']()).toBe(false);
    });

    it.each([
      ['resposta { } sem data', {}],
      ['resposta nula', null],
    ])('deve tratar %s como lista vazia', async (_label, response) => {
      costAssistanceServiceMock.getCostAssistances.mockReturnValueOnce(of(response));
      await createComponent(baseDialogData);

      expect(component['dataSource'].data).toEqual([]);
      expect(component['footerColumns']()).toEqual([]);
      expect(component['hasCostAssistanceWithoutDailies']()).toBe(false);
    });

    it('deve tratar total_dailies inválido e dailies que não é array', async () => {
      const edgeList = [
        { id: 30, total_dailies: 'abc', dailies: null },
        { id: 31 },
      ] as unknown as PatientRequestCostAssistance[];
      costAssistanceServiceMock.getCostAssistances.mockReturnValueOnce(of(edgeList));

      await createComponent(baseDialogData);

      expect(component['dataSource'].data).toEqual(edgeList);
      expect(component['totalCostAssistances']()).toBe(0);
      expect(component['hasCostAssistanceWithoutDailies']()).toBe(true);
      expect(component['hasInitialCostAssistance']()).toBe(false);
    });

    it('não deve considerar sem diárias quando total_dailies for 0 mas houver itens em dailies', async () => {
      costAssistanceServiceMock.getCostAssistances.mockReturnValueOnce(
        of([{ id: 40, total_dailies: 0, dailies: [{ id: 1 }] }])
      );
      await createComponent(baseDialogData);

      expect(component['hasCostAssistanceWithoutDailies']()).toBe(false);
    });

    it('deve tratar erro do backend, fallback e erro nulo ao carregar ajudas de custo', async () => {
      costAssistanceServiceMock.getCostAssistances.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Falha específica ao listar ajudas de custo.' } }))
      );
      await createComponent(baseDialogData);
      expect(component['dataSource'].data).toEqual([]);
      expect(component['isLoading']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Falha específica ao listar ajudas de custo.'
      );

      costAssistanceServiceMock.getCostAssistances.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );
      await createComponent(baseDialogData);
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Não foi possível carregar as ajudas de custo.'
      );

      costAssistanceServiceMock.getCostAssistances.mockReturnValueOnce(throwError(() => null));
      await createComponent(baseDialogData);
      expect(component['dataSource'].data).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Não foi possível carregar as ajudas de custo.'
      );
    });
  });

  describe('carregamento do saldo', () => {
    it.each([
      ['{ balance: "410.5" }', { balance: '410.5' }, 410.5],
      ['{ total: 890 }', { total: 890 }, 890],
      ['{ value: "320" }', { value: '320' }, 320],
      ['{ } vazio', {}, 0],
      ['resposta nula', null, 0],
      ['resposta undefined', undefined, 0],
      ['balance não numérico', { balance: 'nao-numerico' }, 0],
      ['número direto', 2000, 2000],
    ])('deve tratar saldo no formato %s', async (_label, response, expected) => {
      costAssistanceServiceMock.getBalance.mockReturnValueOnce(of(response));
      await createComponent(baseDialogData);

      expect(component['totalValue']()).toBe(expected);
    });

    it('deve zerar o saldo quando getBalance falhar', async () => {
      costAssistanceServiceMock.getBalance.mockReturnValueOnce(
        throwError(() => new Error('Erro de saldo'))
      );
      await createComponent(baseDialogData);

      expect(component['totalValue']()).toBe(0);
    });
  });

  it('deve atualizar ajudas de custo quando receber "update" no BroadcastChannel e ignorar outros eventos', () => {
    const updatedList = [
      {
        id: 99,
        type: 'Complemento',
        total_dailies: 500,
        dailies: [{ id: 9 }],
      } as unknown as PatientRequestCostAssistance,
    ];
    costAssistanceServiceMock.getCostAssistances.mockReturnValueOnce(of(updatedList));
    costAssistanceServiceMock.getBalance.mockReturnValueOnce(of(2000));

    channelInstance.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledTimes(1);

    channelInstance.onmessage?.({ data: 'update' } as MessageEvent<string>);
    // O dataSource é sincronizado via effect(), que só roda na detecção de mudanças.
    fixture.detectChanges();

    expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledTimes(2);
    expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenLastCalledWith(77);
    expect(component['costAssistancesList']()).toEqual(updatedList);
    expect(component['dataSource'].data).toEqual(updatedList);
    expect(component['totalValue']()).toBe(2000);
    expect(component['totalCostAssistances']()).toBe(500);
    expect(component['hasInitialCostAssistance']()).toBe(false);
  });

  describe('checkPermissions()', () => {
    it('deve retornar false quando permissão existir nas roles e true quando não existir', () => {
      expect(component['checkPermissions']('cost_assistance.create')).toBe(false);
      expect(component['checkPermissions']('cost_assistance.delete')).toBe(false);
      expect(component['checkPermissions']('cost_assistance.inexistente')).toBe(true);
    });

    it('deve tolerar roles nulas ou sem permissions', async () => {
      await createComponent({
        ...baseDialogData,
        roles: [null, { id: 3 }, { id: 4, permissions: [null] }] as unknown as Role[],
      });

      expect(component['checkPermissions']('cost_assistance.create')).toBe(true);
    });
  });

  describe('Abertura de dialogs e sincronização após fechamento', () => {
    const targetCostAssistance = mockCostAssistances[0];

    it('deve abrir PatientRequestCostAssistanceCreateComponent com has_initial_cost_assistance e atualizar + notificar canal ao fechar com truthy', () => {
      const afterClosed$ = new Subject<boolean>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      const refreshedList = [
        {
          id: 50,
          type: 'Inicial',
          total_dailies: 250,
          dailies: [{ id: 7 }],
        } as unknown as PatientRequestCostAssistance,
      ];
      costAssistanceServiceMock.getCostAssistances.mockReturnValueOnce(of(refreshedList));
      costAssistanceServiceMock.getBalance.mockReturnValueOnce(of(1500));

      component['patientRequestCostAssistanceCreate']();

      expect(dialogMock.open).toHaveBeenCalledWith(PatientRequestCostAssistanceCreateComponent, {
        width: '800px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: {
          patient_request: {
            ...baseDialogData.patient_request,
            has_initial_cost_assistance: true,
          },
        },
      });

      afterClosed$.next(false);
      expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();

      afterClosed$.next(true);
      afterClosed$.complete();
      // O dataSource é sincronizado via effect(), que só roda na detecção de mudanças.
      fixture.detectChanges();

      expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledTimes(2);
      expect(component['dataSource'].data).toEqual(refreshedList);
      expect(component['totalValue']()).toBe(1500);
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve enviar has_initial_cost_assistance false quando não houver ajuda de custo do tipo Inicial', async () => {
      costAssistanceServiceMock.getCostAssistances.mockReturnValueOnce(
        of([{ id: 1, type: 'Complemento' }])
      );
      await createComponent(baseDialogData);

      component['patientRequestCostAssistanceCreate']();

      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PatientRequestCostAssistanceCreateComponent,
        expect.objectContaining({
          data: {
            patient_request: {
              ...baseDialogData.patient_request,
              has_initial_cost_assistance: false,
            },
          },
        })
      );
    });

    it('deve abrir o create apenas com has_initial_cost_assistance quando não houver patient_request', async () => {
      await createComponent(null);

      component['patientRequestCostAssistanceCreate']();

      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PatientRequestCostAssistanceCreateComponent,
        expect.objectContaining({
          data: { patient_request: { has_initial_cost_assistance: false } },
        })
      );
    });

    it.each([
      ['false', false],
      ['undefined', undefined],
      ['null', null],
      ['0', 0],
      ['string vazia', ''],
    ])('não deve atualizar nem postar no canal quando dialog fechar com %s', (_label, result) => {
      const afterClosed$ = new Subject<unknown>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      component['patientRequestCostAssistanceUpdate'](targetCostAssistance);

      afterClosed$.next(result);
      afterClosed$.complete();

      expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it('não deve atualizar nem postar no canal quando dialog fechar com requiresRefresh=false mesmo com resultado truthy', () => {
      const afterClosed$ = new Subject<boolean>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      component['patientRequestCostAssistanceDetail'](targetCostAssistance);

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it('deve usar largura, altura e refresh padrão quando openDialog for chamado sem esses parâmetros', () => {
      const afterClosed$ = new Subject<boolean>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      component['openDialog'](PatientRequestCostAssistanceUpdateComponent, {
        cost_assistance: targetCostAssistance,
      });

      expect(dialogMock.open).toHaveBeenLastCalledWith(PatientRequestCostAssistanceUpdateComponent, {
        width: '800px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { cost_assistance: targetCostAssistance },
      });

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledTimes(2);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir os demais dialogs com seus respectivos componentes, tamanhos e dados', () => {
      const baseConfig = {
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
      };

      component['patientRequestCostAssistanceDetail'](targetCostAssistance);
      expect(dialogMock.open).toHaveBeenLastCalledWith(PatientRequestCostAssistanceDetailComponent, {
        ...baseConfig,
        width: '800px',
        data: { cost_assistance: targetCostAssistance },
      });

      component['patientRequestCostAssistanceUpdate'](targetCostAssistance);
      expect(dialogMock.open).toHaveBeenLastCalledWith(PatientRequestCostAssistanceUpdateComponent, {
        ...baseConfig,
        width: '800px',
        data: { cost_assistance: targetCostAssistance },
      });

      component['patientRequestCostAssistanceDelete'](targetCostAssistance);
      expect(dialogMock.open).toHaveBeenLastCalledWith(PatientRequestCostAssistanceDeleteComponent, {
        ...baseConfig,
        width: '400px',
        data: { cost_assistance: targetCostAssistance },
      });

      component['costAssistanceDailies'](targetCostAssistance);
      expect(dialogMock.open).toHaveBeenLastCalledWith(CostAssistanceDailiesComponent, {
        ...baseConfig,
        width: '1000px',
        data: { cost_assistance: targetCostAssistance, roles: baseDialogData.roles },
      });

      component['patientRequestCostAssistanceRequirement'](targetCostAssistance);
      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PatientRequestCostAssistanceRequirementComponent,
        {
          ...baseConfig,
          width: '500px',
          data: { cost_assistance: targetCostAssistance },
        }
      );
    });

    it.each([
      ['delete', 'patientRequestCostAssistanceDelete'],
      ['diárias', 'costAssistanceDailies'],
      ['requisitos', 'patientRequestCostAssistanceRequirement'],
    ])(
      'deve atualizar e notificar o canal ao fechar o dialog de %s com resultado truthy',
      (_label, method) => {
        const afterClosed$ = new Subject<boolean>();
        dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

        (component as unknown as Record<string, (c: PatientRequestCostAssistance) => void>)[method](
          targetCostAssistance
        );

        afterClosed$.next(true);
        afterClosed$.complete();

        expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledTimes(2);
        expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      }
    );
  });
});