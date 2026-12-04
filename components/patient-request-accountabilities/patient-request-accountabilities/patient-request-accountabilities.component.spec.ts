// src/app/tfd/components/patient-request-accountabilities/patient-request-accountabilities/patient-request-accountabilities.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestAccountabilitiesComponent,
  PatientRequestAccountabilitiesDialogData,
} from './patient-request-accountabilities.component';
import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';
import { AccountabilityDailiesComponent } from '../accountability-dailies/accountability-dailies.component';
import { PatientRequestAccountabilityCreateComponent } from '../patient-request-accountability-create/patient-request-accountability-create.component';
import { PatientRequestAccountabilityDeleteComponent } from '../patient-request-accountability-delete/patient-request-accountability-delete.component';
import { PatientRequestAccountabilityDetailComponent } from '../patient-request-accountability-detail/patient-request-accountability-detail.component';
import { PatientRequestAccountabilityRequirementComponent } from '../patient-request-accountability-requirement/patient-request-accountability-requirement.component';
import { PatientRequestAccountabilityUpdateComponent } from '../patient-request-accountability-update/patient-request-accountability-update.component';

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestAccountabilitiesComponent', () => {
  let component: PatientRequestAccountabilitiesComponent;
  let fixture: ComponentFixture<PatientRequestAccountabilitiesComponent>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;

  let broadcastChannelMock: MockBroadcastChannel;
  let accountabilityServiceMock: {
    getAccountabilities: ReturnType<typeof vi.fn>;
    getBalance: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const sampleAccountabilities: PatientRequestAccountability[] = [
    {
      id: 1,
      total_dailies: 300,
      dailies: [{ id: 10 }],
    } as unknown as PatientRequestAccountability,
    {
      id: 2,
      total_dailies: 450,
      dailies: [{ id: 11 }],
    } as unknown as PatientRequestAccountability,
  ];

  const baseDialogData: PatientRequestAccountabilitiesDialogData = {
    patient_request: {
      id: 55,
      report: {
        patient_care: {
          id: 900,
        },
      },
    } as unknown as PatientRequest,
    roles: [
      {
        permissions: [{ name: 'create-accountability' }],
      } as unknown as Role,
    ],
  };

  async function createComponent(
    dialogData: PatientRequestAccountabilitiesDialogData | null = baseDialogData,
    options?: {
      accountabilitiesResponse?:
        | PatientRequestAccountability[]
        | { data?: PatientRequestAccountability[] };
      balanceResponse?: number | { balance?: number | string; total?: number | string; value?: number | string };
      dialogAfterClosedValue?: unknown;
    }
  ): Promise<void> {
    if (options?.accountabilitiesResponse !== undefined) {
      accountabilityServiceMock.getAccountabilities.mockReturnValue(
        of(options.accountabilitiesResponse)
      );
    }
    if (options?.balanceResponse !== undefined) {
      accountabilityServiceMock.getBalance.mockReturnValue(of(options.balanceResponse));
    }

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestAccountabilitiesComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestAccountabilityService, useValue: accountabilityServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestAccountabilitiesComponent, {
        set: { template: '' },
      })
      .compileComponents();

    const afterClosedValue = options?.dialogAfterClosedValue ?? undefined;
    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({
      afterClosed: () => of(afterClosedValue),
    } as unknown as MatDialogRef<unknown>);

    fixture = TestBed.createComponent(PatientRequestAccountabilitiesComponent);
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

    accountabilityServiceMock = {
      getAccountabilities: vi.fn(() => of(sampleAccountabilities)),
      getBalance: vi.fn(() => of(1200)),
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

  it('deve criar o componente, abrir BroadcastChannel, carregar prestações e saldo e atualizar computeds/dataSource', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledWith(55);
    expect(accountabilityServiceMock.getBalance).toHaveBeenCalledWith(900);

    expect(component['isLoading']()).toBe(false);
    expect(component['accountabilitiesList']()).toEqual(sampleAccountabilities);
    expect(component['dataSource'].data).toEqual(sampleAccountabilities);
    expect(component['totalValue']()).toBe(1200);
    expect(component['totalAccountabilities']()).toBe(750);
    expect(component['hasAccountabilityWithoutDailies']()).toBe(false);
    expect(component['footerColumns']()).toEqual([
      'name',
      'created_at',
      'dailies',
      'status',
      'actions',
    ]);
  });

  it('deve aceitar resposta envelopada { data }, tratar lista vazia e detectar prestação sem diárias', async () => {
    await createComponent(baseDialogData, {
      accountabilitiesResponse: {
        data: [
          { id: 10, total_dailies: 0, dailies: [] } as unknown as PatientRequestAccountability,
          { id: 11, total_dailies: 200, dailies: [{ id: 1 }] } as unknown as PatientRequestAccountability,
        ],
      },
    });

    expect(component['hasAccountabilityWithoutDailies']()).toBe(true);
    expect(component['totalAccountabilities']()).toBe(200);

    await createComponent(baseDialogData, {
      accountabilitiesResponse: [],
    });

    expect(component['hasAccountabilityWithoutDailies']()).toBe(false);
    expect(component['footerColumns']()).toEqual([]);
    expect(component['totalAccountabilities']()).toBe(0);
  });

  it('deve interpretar diferentes formatos de saldo em fetchBalance e zerar em caso de erro', async () => {
    await createComponent(baseDialogData, { balanceResponse: { balance: '850.5' } });
    expect(component['totalValue']()).toBe(850.5);

    await createComponent(baseDialogData, { balanceResponse: { total: 500 } });
    expect(component['totalValue']()).toBe(500);

    await createComponent(baseDialogData, { balanceResponse: { value: '320' } });
    expect(component['totalValue']()).toBe(320);

    await createComponent(baseDialogData, { balanceResponse: {} });
    expect(component['totalValue']()).toBe(0);

    accountabilityServiceMock.getBalance.mockReturnValueOnce(
      throwError(() => new Error('Erro de saldo'))
    );
    await createComponent(baseDialogData);
    expect(component['totalValue']()).toBe(0);
  });

  it('não deve chamar getAccountabilities quando requestId estiver ausente e não deve chamar getBalance sem careId', async () => {
    accountabilityServiceMock.getAccountabilities.mockClear();
    accountabilityServiceMock.getBalance.mockClear();

    await createComponent(null);
    expect(accountabilityServiceMock.getAccountabilities).not.toHaveBeenCalled();
    expect(accountabilityServiceMock.getBalance).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);

    await createComponent({
      patient_request: { id: 55 } as unknown as PatientRequest,
    });
    expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledWith(55);
    expect(accountabilityServiceMock.getBalance).not.toHaveBeenCalled();
  });

  it('deve gerenciar isLoading durante carregamento assíncrono', async () => {
    const pending$ = new Subject<PatientRequestAccountability[]>();
    accountabilityServiceMock.getAccountabilities.mockReturnValue(pending$.asObservable());

    await createComponent(baseDialogData);
    expect(component['isLoading']()).toBe(true);

    pending$.next(sampleAccountabilities);
    pending$.complete();
    fixture.detectChanges();

    expect(component['isLoading']()).toBe(false);
    expect(component['accountabilitiesList']()).toEqual(sampleAccountabilities);
  });

  it('deve limpar lista e exibir mensagem de erro ou fallback ao falhar getAccountabilities', async () => {
    accountabilityServiceMock.getAccountabilities.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Falha ao buscar prestações.' } }))
    );

    await createComponent(baseDialogData);
    expect(component['accountabilitiesList']()).toEqual([]);
    expect(component['dataSource'].data).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Falha ao buscar prestações.');

    accountabilityServiceMock.getAccountabilities.mockReturnValueOnce(
      throwError(() => new Error('Erro genérico'))
    );

    await createComponent(baseDialogData);
    expect(component['accountabilitiesList']()).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar as prestações de contas.'
    );
  });

  it('deve avaliar checkPermissions corretamente', async () => {
    expect(component['checkPermissions']('create-accountability')).toBe(false);
    expect(component['checkPermissions']('delete-accountability')).toBe(true);

    await createComponent({
      patient_request: { id: 55 } as unknown as PatientRequest,
    });
    expect(component['checkPermissions']('create-accountability')).toBe(true);
  });

  it('deve atualizar prestações ao receber mensagem "update" no BroadcastChannel e fechar canal ao destruir', () => {
    accountabilityServiceMock.getAccountabilities.mockClear();

    broadcastChannelMock.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(accountabilityServiceMock.getAccountabilities).not.toHaveBeenCalled();

    broadcastChannelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledTimes(1);
    expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledWith(55);

    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Modais da prestação de contas', () => {
    it('deve abrir PatientRequestAccountabilityCreateComponent e atualizar quando fechado com truthy', async () => {
      await createComponent(baseDialogData, {
        accountabilitiesResponse: sampleAccountabilities,
        dialogAfterClosedValue: true,
      });
      accountabilityServiceMock.getAccountabilities.mockClear();

      component['patientRequestAccountabilityCreate']();

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestAccountabilityCreateComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { patient_request: baseDialogData.patient_request },
        })
      );
      expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledWith(55);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir PatientRequestAccountabilityDetailComponent com requiresRefresh = false', async () => {
      await createComponent(baseDialogData, {
        accountabilitiesResponse: sampleAccountabilities,
        dialogAfterClosedValue: true,
      });
      accountabilityServiceMock.getAccountabilities.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      component['patientRequestAccountabilityDetail'](sampleAccountabilities[0]);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestAccountabilityDetailComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { accountability: sampleAccountabilities[0] },
        })
      );
      expect(accountabilityServiceMock.getAccountabilities).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir PatientRequestAccountabilityUpdateComponent e não atualizar quando fechado com falsy', async () => {
      await createComponent(baseDialogData, {
        accountabilitiesResponse: sampleAccountabilities,
        dialogAfterClosedValue: false,
      });
      accountabilityServiceMock.getAccountabilities.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      component['patientRequestAccountabilityUpdate'](sampleAccountabilities[0]);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestAccountabilityUpdateComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { accountability: sampleAccountabilities[0] },
        })
      );
      expect(accountabilityServiceMock.getAccountabilities).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir PatientRequestAccountabilityDeleteComponent com largura 400px e atualizar quando confirmado', async () => {
      await createComponent(baseDialogData, {
        accountabilitiesResponse: sampleAccountabilities,
        dialogAfterClosedValue: true,
      });
      accountabilityServiceMock.getAccountabilities.mockClear();

      component['patientRequestAccountabilityDelete'](sampleAccountabilities[1]);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestAccountabilityDeleteComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { accountability: sampleAccountabilities[1] },
        })
      );
      expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledWith(55);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir AccountabilityDailiesComponent com largura 1000px e repassar roles', async () => {
      await createComponent(baseDialogData, {
        accountabilitiesResponse: sampleAccountabilities,
        dialogAfterClosedValue: true,
      });
      accountabilityServiceMock.getAccountabilities.mockClear();

      component['accountabilityDailies'](sampleAccountabilities[0]);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        AccountabilityDailiesComponent,
        expect.objectContaining({
          width: '1000px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: {
            accountability: sampleAccountabilities[0],
            roles: baseDialogData.roles,
          },
        })
      );
      expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledWith(55);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir PatientRequestAccountabilityRequirementComponent com largura 500px e atualizar quando fechado com truthy', async () => {
      await createComponent(baseDialogData, {
        accountabilitiesResponse: sampleAccountabilities,
        dialogAfterClosedValue: true,
      });
      accountabilityServiceMock.getAccountabilities.mockClear();

      component['patientRequestAccountabilityRequirement'](sampleAccountabilities[0]);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestAccountabilityRequirementComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { accountability: sampleAccountabilities[0] },
        })
      );
      expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledWith(55);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });
  });
});