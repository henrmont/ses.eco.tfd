// src/app/tfd/components/patient-request-accountabilities/patient-request-accountabilities/patient-request-accountabilities.component.spec.ts
import { Overlay } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
import { PatientRequestAccountabilitiesComponent } from './patient-request-accountabilities.component';

type PatientRequestAccountabilitiesDialogData = {
  patient_request?: PatientRequest;
  accountability?: PatientRequestAccountability;
  roles?: Role[];
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestAccountabilitiesComponent', () => {
  let component: PatientRequestAccountabilitiesComponent;
  let fixture: ComponentFixture<PatientRequestAccountabilitiesComponent>;

  let channelInstance: MockBroadcastChannel;
  let accountabilityServiceMock: {
    getAccountabilities: ReturnType<typeof vi.fn>;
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

  const mockAccountabilities: PatientRequestAccountability[] = [
    {
      id: 10,
      total_dailies: 300,
      dailies: [{ id: 1 }],
    } as unknown as PatientRequestAccountability,
    {
      id: 11,
      total_dailies: 150.5,
      dailies: [{ id: 2 }],
    } as unknown as PatientRequestAccountability,
  ];

  const baseDialogData: PatientRequestAccountabilitiesDialogData = {
    patient_request: {
      id: 77,
      report: {
        patient_care: { id: 303 },
      },
    } as unknown as PatientRequest,
    roles: [
      {
        id: 1,
        permissions: [{ name: 'accountability.create' }, { name: 'accountability.update' }],
      },
      {
        id: 2,
        permissions: [{ name: 'accountability.delete' }],
      },
    ] as unknown as Role[],
  };

  async function createComponent(
    dialogData: PatientRequestAccountabilitiesDialogData | null = null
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
        imports: [PatientRequestAccountabilitiesComponent],
        providers: [
          { provide: PatientRequestAccountabilityService, useValue: accountabilityServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialog, useValue: dialogMock },
          { provide: Overlay, useValue: overlayMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideProvider(MatDialog, { useValue: dialogMock })
      .overrideProvider(Overlay, { useValue: overlayMock })
      .overrideComponent(PatientRequestAccountabilitiesComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestAccountabilitiesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Limpa o histórico de chamadas dos mocks do serviço (mantém as implementações). */
  function clearServiceCalls(): void {
    accountabilityServiceMock.getAccountabilities.mockClear();
    accountabilityServiceMock.getBalance.mockClear();
  }

  beforeEach(async () => {
    accountabilityServiceMock = {
      getAccountabilities: vi.fn().mockReturnValue(of(mockAccountabilities)),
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

  it('deve criar o componente, abrir o BroadcastChannel e carregar prestações e saldo no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledWith(77);
    expect(accountabilityServiceMock.getBalance).toHaveBeenCalledWith(303);
    expect(component['isLoading']()).toBe(false);
    expect(component['dataSource'].data).toEqual(mockAccountabilities);
    expect(component['totalAccountabilities']()).toBe(450.5);
    expect(component['totalValue']()).toBe(1250);
    expect(component['hasAccountabilityWithoutDailies']()).toBe(false);
    expect(component['footerColumns']()).toEqual(component['displayedColumns']);
    expect(component['roles']()).toEqual(baseDialogData.roles);
  });

  it('não deve chamar getAccountabilities ou getBalance quando id estiver ausente e deve finalizar loading', async () => {
    // O beforeEach já criou o componente com id 77; zera o histórico antes de recriar.
    clearServiceCalls();

    await createComponent({});
    expect(accountabilityServiceMock.getAccountabilities).not.toHaveBeenCalled();
    expect(accountabilityServiceMock.getBalance).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
    expect(component['roles']()).toEqual([]);
    expect(component['footerColumns']()).toEqual([]);
    expect(component['totalAccountabilities']()).toBe(0);
    expect(component['hasAccountabilityWithoutDailies']()).toBe(false);

    await createComponent(null);
    expect(accountabilityServiceMock.getAccountabilities).not.toHaveBeenCalled();
    expect(accountabilityServiceMock.getBalance).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
  });

  it('deve carregar prestações mas não buscar saldo quando patient_care estiver ausente', async () => {
    clearServiceCalls();

    await createComponent({
      patient_request: { id: 88, report: {} } as unknown as PatientRequest,
    });

    expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledWith(88);
    expect(accountabilityServiceMock.getBalance).not.toHaveBeenCalled();
    expect(component['totalValue']()).toBe(0);
  });

  it('deve aceitar resposta embrulhada em { data } e detectar prestação sem diárias', async () => {
    const wrappedWithEmpty = {
      data: [
        { id: 20, total_dailies: 0, dailies: [] },
        { id: 21, total_dailies: 100, dailies: [{ id: 5 }] },
      ] as unknown as PatientRequestAccountability[],
    };
    accountabilityServiceMock.getAccountabilities.mockReturnValueOnce(of(wrappedWithEmpty));

    await createComponent(baseDialogData);

    expect(component['dataSource'].data).toEqual(wrappedWithEmpty.data);
    expect(component['totalAccountabilities']()).toBe(100);
    expect(component['hasAccountabilityWithoutDailies']()).toBe(true);
  });

  it('deve tratar resposta { data } vazia/ausente, total_dailies inválido e dailies que não é array', async () => {
    accountabilityServiceMock.getAccountabilities.mockReturnValueOnce(of({}));
    await createComponent(baseDialogData);
    expect(component['dataSource'].data).toEqual([]);
    expect(component['footerColumns']()).toEqual([]);

    const edgeList = [
      { id: 30, total_dailies: 'abc', dailies: null },
      { id: 31 },
    ] as unknown as PatientRequestAccountability[];
    accountabilityServiceMock.getAccountabilities.mockReturnValueOnce(of(edgeList));
    await createComponent(baseDialogData);

    expect(component['dataSource'].data).toEqual(edgeList);
    expect(component['totalAccountabilities']()).toBe(0);
    expect(component['hasAccountabilityWithoutDailies']()).toBe(true);
  });

  it('deve tratar diferentes formatos de saldo e erro em getBalance', async () => {
    accountabilityServiceMock.getBalance.mockReturnValueOnce(of({ balance: '410.5' }));
    await createComponent(baseDialogData);
    expect(component['totalValue']()).toBe(410.5);

    accountabilityServiceMock.getBalance.mockReturnValueOnce(of({ total: 890 }));
    await createComponent(baseDialogData);
    expect(component['totalValue']()).toBe(890);

    accountabilityServiceMock.getBalance.mockReturnValueOnce(of({ value: '320' }));
    await createComponent(baseDialogData);
    expect(component['totalValue']()).toBe(320);

    accountabilityServiceMock.getBalance.mockReturnValueOnce(of({}));
    await createComponent(baseDialogData);
    expect(component['totalValue']()).toBe(0);

    accountabilityServiceMock.getBalance.mockReturnValueOnce(of({ balance: 'nao-numerico' }));
    await createComponent(baseDialogData);
    expect(component['totalValue']()).toBe(0);

    accountabilityServiceMock.getBalance.mockReturnValueOnce(
      throwError(() => new Error('Erro de saldo'))
    );
    await createComponent(baseDialogData);
    expect(component['totalValue']()).toBe(0);
  });

  it('deve tratar erro do backend ou fallback ao carregar prestações de contas', async () => {
    accountabilityServiceMock.getAccountabilities.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Falha específica ao listar prestações.' } }))
    );
    await createComponent(baseDialogData);
    expect(component['dataSource'].data).toEqual([]);
    expect(component['isLoading']()).toBe(false);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Falha específica ao listar prestações.'
    );

    accountabilityServiceMock.getAccountabilities.mockReturnValueOnce(
      throwError(() => new Error('Erro de rede'))
    );
    await createComponent(baseDialogData);
    expect(component['dataSource'].data).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar as prestações de contas.'
    );
  });

  it('deve atualizar prestações quando receber "update" no BroadcastChannel, ignorar outros eventos e fechar no destroy', () => {
    const updatedList = [
      { id: 99, total_dailies: 500, dailies: [{ id: 9 }] } as unknown as PatientRequestAccountability,
    ];
    accountabilityServiceMock.getAccountabilities.mockReturnValueOnce(of(updatedList));
    accountabilityServiceMock.getBalance.mockReturnValueOnce(of(2000));

    channelInstance.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledTimes(1);

    channelInstance.onmessage?.({ data: 'update' } as MessageEvent<string>);
    // O dataSource é sincronizado via effect(), que só roda na detecção de mudanças.
    fixture.detectChanges();

    expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledTimes(2);
    expect(accountabilityServiceMock.getAccountabilities).toHaveBeenLastCalledWith(77);
    expect(component['accountabilitiesList']()).toEqual(updatedList);
    expect(component['dataSource'].data).toEqual(updatedList);
    expect(component['totalValue']()).toBe(2000);
    expect(component['totalAccountabilities']()).toBe(500);

    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('checkPermissions()', () => {
    it('deve retornar false quando permissão existir nas roles e true quando não existir', () => {
      expect(component['checkPermissions']('accountability.create')).toBe(false);
      expect(component['checkPermissions']('accountability.delete')).toBe(false);
      expect(component['checkPermissions']('accountability.inexistente')).toBe(true);
    });

    it('deve tolerar roles nulas ou sem permissions', async () => {
      await createComponent({
        ...baseDialogData,
        roles: [null, { id: 3 }, { id: 4, permissions: [null] }] as unknown as Role[],
      });

      expect(component['checkPermissions']('accountability.create')).toBe(true);
    });
  });

  describe('Abertura de dialogs e sincronização após fechamento', () => {
    const targetAccountability = mockAccountabilities[0];

    it('deve abrir PatientRequestAccountabilityCreateComponent e atualizar + notificar canal ao fechar com truthy', () => {
      const afterClosed$ = new Subject<boolean>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      const refreshedList = [
        { id: 50, total_dailies: 250, dailies: [{ id: 7 }] } as unknown as PatientRequestAccountability,
      ];
      accountabilityServiceMock.getAccountabilities.mockReturnValueOnce(of(refreshedList));
      accountabilityServiceMock.getBalance.mockReturnValueOnce(of(1500));

      component['patientRequestAccountabilityCreate']();

      expect(dialogMock.open).toHaveBeenCalledWith(PatientRequestAccountabilityCreateComponent, {
        width: '500px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { patient_request: baseDialogData.patient_request },
      });

      afterClosed$.next(false);
      expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();

      afterClosed$.next(true);
      afterClosed$.complete();
      // O dataSource é sincronizado via effect(), que só roda na detecção de mudanças.
      fixture.detectChanges();

      expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledTimes(2);
      expect(component['dataSource'].data).toEqual(refreshedList);
      expect(component['totalValue']()).toBe(1500);
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir o create com patient_request undefined quando não houver dados do dialog', async () => {
      await createComponent(null);

      component['patientRequestAccountabilityCreate']();

      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PatientRequestAccountabilityCreateComponent,
        expect.objectContaining({ data: { patient_request: undefined } })
      );
    });

    it('não deve atualizar nem postar no canal quando dialog fechar com requiresRefresh=false mesmo com resultado truthy', () => {
      const afterClosed$ = new Subject<boolean>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      component['patientRequestAccountabilityDetail'](targetAccountability);

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(accountabilityServiceMock.getAccountabilities).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir os demais dialogs com seus respectivos componentes, tamanhos e dados', () => {
      component['patientRequestAccountabilityDetail'](targetAccountability);
      expect(dialogMock.open).toHaveBeenLastCalledWith(PatientRequestAccountabilityDetailComponent, {
        width: '800px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { accountability: targetAccountability },
      });

      component['patientRequestAccountabilityUpdate'](targetAccountability);
      expect(dialogMock.open).toHaveBeenLastCalledWith(PatientRequestAccountabilityUpdateComponent, {
        width: '500px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { accountability: targetAccountability },
      });

      component['patientRequestAccountabilityDelete'](targetAccountability);
      expect(dialogMock.open).toHaveBeenLastCalledWith(PatientRequestAccountabilityDeleteComponent, {
        width: '400px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { accountability: targetAccountability },
      });

      component['accountabilityDailies'](targetAccountability);
      expect(dialogMock.open).toHaveBeenLastCalledWith(AccountabilityDailiesComponent, {
        width: '1000px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { accountability: targetAccountability, roles: baseDialogData.roles },
      });

      component['patientRequestAccountabilityRequirement'](targetAccountability);
      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PatientRequestAccountabilityRequirementComponent,
        {
          width: '500px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: noopStrategyMock,
          data: { accountability: targetAccountability },
        }
      );
    });
  });
});