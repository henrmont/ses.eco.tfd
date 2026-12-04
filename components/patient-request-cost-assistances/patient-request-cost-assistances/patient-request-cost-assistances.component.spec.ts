// src/app/tfd/components/patient-request-cost-assistances/patient-request-cost-assistances/patient-request-cost-assistances.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestCostAssistancesComponent,
  PatientRequestCostAssistancesDialogData,
} from './patient-request-cost-assistances.component';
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

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
}

describe('PatientRequestCostAssistancesComponent', () => {
  let component: PatientRequestCostAssistancesComponent;
  let fixture: ComponentFixture<PatientRequestCostAssistancesComponent>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;

  let broadcastChannelMock: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    getCostAssistances: ReturnType<typeof vi.fn>;
    getBalance: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const sampleCostAssistance: PatientRequestCostAssistance = {
    id: 77,
    name: 'Ajuda Inicial',
    type: 'Inicial',
    total_dailies: 450,
    dailies: [{ id: 1 }],
  } as unknown as PatientRequestCostAssistance;

  const sampleSecondCostAssistance: PatientRequestCostAssistance = {
    id: 78,
    name: 'Ajuda Complementar',
    type: 'Complemento',
    total_dailies: 0,
    dailies: [],
  } as unknown as PatientRequestCostAssistance;

  const baseDialogData: PatientRequestCostAssistancesDialogData = {
    patient_request: {
      id: 33,
      report: {
        patient_care: {
          id: 90,
        },
      },
    } as unknown as PatientRequest,
    roles: [
      {
        permissions: [
          { name: 'cost-assistances.create' },
          { name: 'cost-assistances.update' },
        ],
      } as unknown as Role,
    ],
  };

  async function createComponent(
    dialogData: PatientRequestCostAssistancesDialogData | null = baseDialogData,
    options?: {
      autoFetchCostAssistances?:
        | PatientRequestCostAssistance[]
        | { data?: PatientRequestCostAssistance[] };
      dialogAfterClosedValue?: unknown;
    }
  ): Promise<void> {
    if (options?.autoFetchCostAssistances !== undefined) {
      costAssistanceServiceMock.getCostAssistances.mockReturnValue(
        of(options.autoFetchCostAssistances)
      );
    }

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestCostAssistancesComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestCostAssistancesComponent, {
        set: { template: '' },
      })
      .compileComponents();

    const afterClosedValue = options?.dialogAfterClosedValue ?? undefined;
    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({
      afterClosed: () => of(afterClosedValue),
    } as unknown as MatDialogRef<unknown>);

    fixture = TestBed.createComponent(PatientRequestCostAssistancesComponent);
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
      getCostAssistances: vi.fn(() => of([sampleCostAssistance])),
      getBalance: vi.fn(() => of({ balance: 1200 })),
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

  it('deve criar o componente, abrir BroadcastChannel, buscar ajudas e saldo e calcular computeds', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledTimes(1);
    expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledWith(33);
    expect(costAssistanceServiceMock.getBalance).toHaveBeenCalledTimes(1);
    expect(costAssistanceServiceMock.getBalance).toHaveBeenCalledWith(90);
    expect(component['isLoading']()).toBe(false);
    expect(component['costAssistancesList']()).toEqual([sampleCostAssistance]);
    expect(component['dataSource'].data).toEqual([sampleCostAssistance]);
    expect(component['totalCostAssistances']()).toBe(450);
    expect(component['totalValue']()).toBe(1200);
    expect(component['hasInitialCostAssistance']()).toBe(true);
    expect(component['hasCostAssistanceWithoutDailies']()).toBe(false);
    expect(component['footerColumns']()).toEqual(component['displayedColumns']);
  });

  it('deve aceitar resposta { data }, calcular computeds com itens sem diárias e ocultar rodapé quando vazio', async () => {
    await createComponent(baseDialogData, {
      autoFetchCostAssistances: {
        data: [sampleSecondCostAssistance],
      },
    });

    expect(component['costAssistancesList']()).toEqual([sampleSecondCostAssistance]);
    expect(component['totalCostAssistances']()).toBe(0);
    expect(component['hasInitialCostAssistance']()).toBe(false);
    expect(component['hasCostAssistanceWithoutDailies']()).toBe(true);
    expect(component['footerColumns']()).toEqual(component['displayedColumns']);

    await createComponent(baseDialogData, {
      autoFetchCostAssistances: [],
    });

    expect(component['costAssistancesList']()).toEqual([]);
    expect(component['hasCostAssistanceWithoutDailies']()).toBe(false);
    expect(component['footerColumns']()).toEqual([]);
  });

  it('deve interpretar diferentes formatos de saldo em getBalance e zerar em caso de erro', async () => {
    costAssistanceServiceMock.getBalance.mockReturnValueOnce(of(850));
    await createComponent(baseDialogData);
    expect(component['totalValue']()).toBe(850);

    costAssistanceServiceMock.getBalance.mockReturnValueOnce(of({ total: '500.50' }));
    await createComponent(baseDialogData);
    expect(component['totalValue']()).toBe(500.5);

    costAssistanceServiceMock.getBalance.mockReturnValueOnce(of({ value: 300 }));
    await createComponent(baseDialogData);
    expect(component['totalValue']()).toBe(300);

    costAssistanceServiceMock.getBalance.mockReturnValueOnce(of({}));
    await createComponent(baseDialogData);
    expect(component['totalValue']()).toBe(0);

    costAssistanceServiceMock.getBalance.mockReturnValueOnce(
      throwError(() => new Error('Erro ao buscar saldo'))
    );
    await createComponent(baseDialogData);
    expect(component['totalValue']()).toBe(0);
  });

  it('não deve chamar getBalance quando careId estiver ausente', async () => {
    costAssistanceServiceMock.getBalance.mockClear();

    await createComponent({
      patient_request: { id: 33 } as unknown as PatientRequest,
    });

    expect(costAssistanceServiceMock.getBalance).not.toHaveBeenCalled();
  });

  it('deve definir isLoading como false e não chamar getCostAssistances quando requestId estiver ausente', async () => {
    costAssistanceServiceMock.getCostAssistances.mockClear();

    await createComponent(null);

    expect(costAssistanceServiceMock.getCostAssistances).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
    expect(component['requestId']()).toBeNull();
    expect(component['dataSource'].data).toEqual([]);
  });

  it('deve gerenciar isLoading durante carregamento assíncrono de ajudas de custo', async () => {
    const pending$ = new Subject<PatientRequestCostAssistance[]>();
    costAssistanceServiceMock.getCostAssistances.mockReturnValue(pending$.asObservable());

    await createComponent(baseDialogData);
    expect(component['isLoading']()).toBe(true);

    pending$.next([sampleCostAssistance]);
    pending$.complete();
    fixture.detectChanges();

    expect(component['isLoading']()).toBe(false);
    expect(component['costAssistancesList']()).toEqual([sampleCostAssistance]);
  });

  it('deve limpar lista/dataSource e exibir mensagem de erro ou fallback ao falhar getCostAssistances', async () => {
    costAssistanceServiceMock.getCostAssistances.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Sem permissão para listar ajudas.' } }))
    );

    await createComponent(baseDialogData);
    expect(component['costAssistancesList']()).toEqual([]);
    expect(component['dataSource'].data).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Sem permissão para listar ajudas.'
    );

    costAssistanceServiceMock.getCostAssistances.mockReturnValueOnce(
      throwError(() => new Error('Falha de rede'))
    );

    await createComponent(baseDialogData);
    expect(component['costAssistancesList']()).toEqual([]);
    expect(component['dataSource'].data).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar as ajudas de custo.'
    );
  });

  it('deve atualizar ajudas ao receber mensagem "update" no BroadcastChannel e fechar canal ao destruir', () => {
    costAssistanceServiceMock.getCostAssistances.mockClear();
    costAssistanceServiceMock.getCostAssistances.mockReturnValue(of([sampleCostAssistance]));

    broadcastChannelMock.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(costAssistanceServiceMock.getCostAssistances).not.toHaveBeenCalled();

    broadcastChannelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledTimes(1);
    expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledWith(33);

    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('checkPermissions', () => {
    it('deve retornar false quando a permissão existir e true quando não existir ou roles estiver vazio', async () => {
      expect(component['checkPermissions']('cost-assistances.create')).toBe(false);
      expect(component['checkPermissions']('cost-assistances.delete')).toBe(true);

      await createComponent({
        patient_request: { id: 33 } as unknown as PatientRequest,
      });
      expect(component['checkPermissions']('cost-assistances.create')).toBe(true);
    });
  });

  describe('Abertura de dialogs e atualização após fechamento', () => {
    it('deve abrir Create com has_initial_cost_assistance e atualizar/notificar canal quando retornar truthy', async () => {
      await createComponent(baseDialogData, {
        autoFetchCostAssistances: [sampleCostAssistance],
        dialogAfterClosedValue: true,
      });
      costAssistanceServiceMock.getCostAssistances.mockClear();

      component['patientRequestCostAssistanceCreate']();

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestCostAssistanceCreateComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: {
            patient_request: {
              ...baseDialogData.patient_request,
              has_initial_cost_assistance: true,
            },
          },
        })
      );
      expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledWith(33);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir Detail com requiresRefresh=false e não atualizar mesmo se retornar truthy', async () => {
      await createComponent(baseDialogData, {
        autoFetchCostAssistances: [sampleCostAssistance],
        dialogAfterClosedValue: true,
      });
      costAssistanceServiceMock.getCostAssistances.mockClear();

      component['patientRequestCostAssistanceDetail'](sampleCostAssistance);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestCostAssistanceDetailComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          data: { cost_assistance: sampleCostAssistance },
        })
      );
      expect(costAssistanceServiceMock.getCostAssistances).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir Update, Delete, Dailies e Requirement com parâmetros esperados', async () => {
      await createComponent(baseDialogData, {
        autoFetchCostAssistances: [sampleCostAssistance],
        dialogAfterClosedValue: false,
      });
      costAssistanceServiceMock.getCostAssistances.mockClear();

      component['patientRequestCostAssistanceUpdate'](sampleCostAssistance);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        PatientRequestCostAssistanceUpdateComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          data: { cost_assistance: sampleCostAssistance },
        })
      );
      expect(costAssistanceServiceMock.getCostAssistances).not.toHaveBeenCalled();

      await createComponent(baseDialogData, {
        autoFetchCostAssistances: [sampleCostAssistance],
        dialogAfterClosedValue: true,
      });
      costAssistanceServiceMock.getCostAssistances.mockClear();

      component['patientRequestCostAssistanceDelete'](sampleCostAssistance);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        PatientRequestCostAssistanceDeleteComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          data: { cost_assistance: sampleCostAssistance },
        })
      );
      expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledTimes(1);

      component['costAssistanceDailies'](sampleCostAssistance);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        CostAssistanceDailiesComponent,
        expect.objectContaining({
          width: '1000px',
          height: 'auto',
          data: {
            cost_assistance: sampleCostAssistance,
            roles: baseDialogData.roles,
          },
        })
      );
      expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledTimes(2);

      component['patientRequestCostAssistanceRequirement'](sampleCostAssistance);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        PatientRequestCostAssistanceRequirementComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          data: { cost_assistance: sampleCostAssistance },
        })
      );
      expect(costAssistanceServiceMock.getCostAssistances).toHaveBeenCalledTimes(3);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledTimes(3);
    });
  });
});