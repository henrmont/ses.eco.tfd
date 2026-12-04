// src/app/tfd/components/cost-assistance-dailies/cost-assistance-dailies.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CostAssistanceDailiesComponent,
  CostAssistanceDailiesDialogData,
} from './cost-assistance-dailies.component';
import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { CostAssistanceDaily } from '../../../models/cost-assistance-daily.model';
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { CostAssistanceDailyCreateComponent } from '../cost-assistance-daily-create/cost-assistance-daily-create.component';
import { CostAssistanceDailyDeleteComponent } from '../cost-assistance-daily-delete/cost-assistance-daily-delete.component';
import { CostAssistanceDailyUpdateComponent } from '../cost-assistance-daily-update/cost-assistance-daily-update.component';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
}

describe('CostAssistanceDailiesComponent', () => {
  let component: CostAssistanceDailiesComponent;
  let fixture: ComponentFixture<CostAssistanceDailiesComponent>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;

  let broadcastChannelMock: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    getCostAssistanceDailies: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const sampleDaily: CostAssistanceDaily = {
    id: 10,
    amount: 3,
    daily_cost: {
      id: 2,
      name: 'Diária Completa',
      value: 150,
    },
  } as unknown as CostAssistanceDaily;

  const sampleSecondDaily: CostAssistanceDaily = {
    id: 11,
    amount: 2,
    daily_cost: {
      id: 3,
      name: 'Meia Diária',
      value: 75,
    },
  } as unknown as CostAssistanceDaily;

  const baseDialogData: CostAssistanceDailiesDialogData = {
    cost_assistance: {
      id: 45,
    } as unknown as PatientRequestCostAssistance,
    roles: [
      {
        permissions: [
          { name: 'cost-assistance-dailies.create' },
          { name: 'cost-assistance-dailies.update' },
        ],
      } as unknown as Role,
    ],
  };

  async function createComponent(
    dialogData: CostAssistanceDailiesDialogData | null = baseDialogData,
    options?: {
      autoFetchDailies?: CostAssistanceDaily[] | { data?: CostAssistanceDaily[] };
      dialogAfterClosedValue?: unknown;
    }
  ): Promise<void> {
    if (options?.autoFetchDailies !== undefined) {
      costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValue(
        of(options.autoFetchDailies)
      );
    }

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [CostAssistanceDailiesComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(CostAssistanceDailiesComponent, {
        set: { template: '' },
      })
      .compileComponents();

    const afterClosedValue = options?.dialogAfterClosedValue ?? undefined;
    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({
      afterClosed: () => of(afterClosedValue),
    } as unknown as MatDialogRef<unknown>);

    fixture = TestBed.createComponent(CostAssistanceDailiesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    broadcastChannelMock = new MockBroadcastChannel();
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return broadcastChannelMock;
      })
    );

    costAssistanceServiceMock = {
      getCostAssistanceDailies: vi.fn(() => of([sampleDaily])),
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

  it('deve criar o componente, abrir BroadcastChannel, buscar diárias e preencher estado e dataSource', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledTimes(1);
    expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledWith(45);
    expect(component['isLoading']()).toBe(false);
    expect(component['dailiesList']()).toEqual([sampleDaily]);
    expect(component['dataSource'].data).toEqual([{ ...sampleDaily, partial: 450 }]);
    expect(component['totalValue']()).toBe(450);
    expect(component['footerColumns']()).toEqual(component['displayedColumns']);
  });

  it('deve aceitar resposta paginada/encapsulada em { data } ao buscar diárias', async () => {
    await createComponent(baseDialogData, {
      autoFetchDailies: { data: [sampleDaily, sampleSecondDaily] },
    });

    expect(component['dailiesList']()).toEqual([sampleDaily, sampleSecondDaily]);
    expect(component['mappedDailies']()).toEqual([
      { ...sampleDaily, partial: 450 },
      { ...sampleSecondDaily, partial: 150 },
    ]);
    expect(component['totalValue']()).toBe(600);
  });

  it('deve calcular partial e totalValue com segurança quando amount ou daily_cost.value forem inválidos/ausentes', async () => {
    const invalidDaily = {
      id: 12,
      amount: null,
      daily_cost: undefined,
    } as unknown as CostAssistanceDaily;

    await createComponent(baseDialogData, {
      autoFetchDailies: [invalidDaily],
    });

    expect(component['mappedDailies']()).toEqual([{ ...invalidDaily, partial: 0 }]);
    expect(component['totalValue']()).toBe(0);
  });

  it('deve esconder footerColumns quando dailiesList estiver vazia', async () => {
    await createComponent(baseDialogData, {
      autoFetchDailies: [],
    });

    expect(component['dailiesList']()).toEqual([]);
    expect(component['footerColumns']()).toEqual([]);
    expect(component['totalValue']()).toBe(0);
  });

  it('deve definir isLoading como false e não chamar getCostAssistanceDailies quando costAssistanceId estiver ausente', async () => {
    costAssistanceServiceMock.getCostAssistanceDailies.mockClear();

    await createComponent(null);

    expect(costAssistanceServiceMock.getCostAssistanceDailies).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
    expect(component['dailiesList']()).toEqual([]);
    expect(component['dataSource'].data).toEqual([]);
  });

  it('deve gerenciar isLoading durante carregamento assíncrono de diárias', async () => {
    const pending$ = new Subject<CostAssistanceDaily[]>();
    costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValue(pending$.asObservable());

    await createComponent(baseDialogData);
    expect(component['isLoading']()).toBe(true);

    pending$.next([sampleDaily]);
    pending$.complete();
    fixture.detectChanges();

    expect(component['isLoading']()).toBe(false);
    expect(component['dailiesList']()).toEqual([sampleDaily]);
  });

  it('deve limpar dailiesList/dataSource e exibir mensagem de erro ou fallback ao falhar getCostAssistanceDailies', async () => {
    costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Sem permissão para listar diárias.' } }))
    );

    await createComponent(baseDialogData);
    expect(component['dailiesList']()).toEqual([]);
    expect(component['dataSource'].data).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Sem permissão para listar diárias.'
    );

    costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValueOnce(
      throwError(() => new Error('Falha de rede'))
    );

    await createComponent(baseDialogData);
    expect(component['dailiesList']()).toEqual([]);
    expect(component['dataSource'].data).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar as diárias da ajuda de custo.'
    );
  });

  it('deve atualizar diárias ao receber mensagem "update" no BroadcastChannel e fechar canal ao destruir', () => {
    costAssistanceServiceMock.getCostAssistanceDailies.mockClear();
    costAssistanceServiceMock.getCostAssistanceDailies.mockReturnValue(of([sampleDaily]));

    broadcastChannelMock.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(costAssistanceServiceMock.getCostAssistanceDailies).not.toHaveBeenCalled();

    broadcastChannelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledTimes(1);
    expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledWith(45);

    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('checkPermissions', () => {
    it('deve retornar false quando a permissão existir e true quando não existir', () => {
      expect(component['checkPermissions']('cost-assistance-dailies.create')).toBe(false);
      expect(component['checkPermissions']('cost-assistance-dailies.delete')).toBe(true);
    });

    it('deve retornar true quando roles estiver vazio ou ausente', async () => {
      await createComponent({
        cost_assistance: { id: 45 } as unknown as PatientRequestCostAssistance,
      });

      expect(component['checkPermissions']('cost-assistance-dailies.create')).toBe(true);
    });
  });

  describe('Abertura de dialogs e atualização após fechamento', () => {
    it('deve abrir CostAssistanceDailyCreateComponent e atualizar/notificar canal quando retornar truthy', async () => {
      await createComponent(baseDialogData, {
        autoFetchDailies: [sampleDaily],
        dialogAfterClosedValue: true,
      });
      costAssistanceServiceMock.getCostAssistanceDailies.mockClear();

      component['costAssistanceDailyCreate']();

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        CostAssistanceDailyCreateComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { cost_assistance: baseDialogData.cost_assistance },
        })
      );
      expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledWith(45);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar ou notificar canal quando dialog fechar sem resultado truthy', async () => {
      await createComponent(baseDialogData, {
        autoFetchDailies: [sampleDaily],
        dialogAfterClosedValue: false,
      });
      costAssistanceServiceMock.getCostAssistanceDailies.mockClear();

      component['costAssistanceDailyUpdate'](sampleDaily);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        CostAssistanceDailyUpdateComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { cost_assistance_daily: sampleDaily },
        })
      );
      expect(costAssistanceServiceMock.getCostAssistanceDailies).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir CostAssistanceDailyDeleteComponent com largura 400px e atualizar/notificar canal quando confirmado', async () => {
      await createComponent(baseDialogData, {
        autoFetchDailies: [sampleDaily],
        dialogAfterClosedValue: true,
      });
      costAssistanceServiceMock.getCostAssistanceDailies.mockClear();

      component['costAssistanceDailyDelete'](sampleDaily);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        CostAssistanceDailyDeleteComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { cost_assistance_daily: sampleDaily },
        })
      );
      expect(costAssistanceServiceMock.getCostAssistanceDailies).toHaveBeenCalledWith(45);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });
  });
});