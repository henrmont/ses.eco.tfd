// src/app/tfd/components/.../accountability-dailies/accountability-dailies.component.spec.ts
import { Overlay } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { AccountabilityDaily } from '../../../models/accountability-daily.model';
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';
import { AccountabilityDailyCreateComponent } from '../accountability-daily-create/accountability-daily-create.component';
import { AccountabilityDailyDeleteComponent } from '../accountability-daily-delete/accountability-daily-delete.component';
import { AccountabilityDailyUpdateComponent } from '../accountability-daily-update/accountability-daily-update.component';
import { AccountabilityDailiesComponent } from './accountability-dailies.component';

type AccountabilityDailiesDialogData = {
  accountability?: PatientRequestAccountability;
  accountability_daily?: AccountabilityDaily;
  roles?: Role[];
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('AccountabilityDailiesComponent', () => {
  let component: AccountabilityDailiesComponent;
  let fixture: ComponentFixture<AccountabilityDailiesComponent>;

  let channelInstance: MockBroadcastChannel;
  let accountabilityServiceMock: {
    getAccountabilityDailies: ReturnType<typeof vi.fn>;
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

  const mockDailies: AccountabilityDaily[] = [
    {
      id: 1,
      amount: 3,
      daily_cost: { value: 120 },
    } as unknown as AccountabilityDaily,
    {
      id: 2,
      amount: 2,
      daily_cost: { value: 85.5 },
    } as unknown as AccountabilityDaily,
  ];

  const baseDialogData: AccountabilityDailiesDialogData = {
    accountability: { id: 42 } as unknown as PatientRequestAccountability,
    roles: [
      {
        id: 1,
        permissions: [{ name: 'accountability-daily.create' }, { name: 'accountability-daily.update' }],
      },
      {
        id: 2,
        permissions: [{ name: 'accountability-daily.delete' }],
      },
    ] as unknown as Role[],
  };

  async function createComponent(
    dialogData: AccountabilityDailiesDialogData | null = null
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
        imports: [AccountabilityDailiesComponent],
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
      .overrideComponent(AccountabilityDailiesComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(AccountabilityDailiesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    accountabilityServiceMock = {
      getAccountabilityDailies: vi.fn().mockReturnValue(of(mockDailies)),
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

  it('deve criar o componente, abrir o BroadcastChannel e carregar as diárias no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(accountabilityServiceMock.getAccountabilityDailies).toHaveBeenCalledWith(42);
    expect(component['isLoading']()).toBe(false);
    expect(component['dailiesList']()).toEqual(mockDailies);
    expect(component['dataSource'].data).toEqual([
      { ...mockDailies[0], partial: 360 },
      { ...mockDailies[1], partial: 171 },
    ]);
    expect(component['totalValue']()).toBe(531);
    expect(component['footerColumns']()).toEqual(component['displayedColumns']);
    expect(component['accountabilityId']()).toBe(42);
    expect(component['roles']()).toEqual(baseDialogData.roles);
  });

  it('não deve chamar getAccountabilityDailies quando accountabilityId estiver ausente e deve finalizar loading', async () => {
    accountabilityServiceMock.getAccountabilityDailies = vi.fn().mockReturnValue(of([]));

    await createComponent({});
    expect(accountabilityServiceMock.getAccountabilityDailies).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
    expect(component['accountabilityId']()).toBeNull();
    expect(component['roles']()).toEqual([]);
    expect(component['footerColumns']()).toEqual([]);
    expect(component['totalValue']()).toBe(0);

    await createComponent(null);
    expect(accountabilityServiceMock.getAccountabilityDailies).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
  });

  it('deve aceitar resposta embrulhada em { data }, tratar valores inválidos no cálculo e tratar erro ou fallback', async () => {
    const wrappedResponse = {
      data: [
        { id: 3, amount: undefined, daily_cost: { value: 100 } },
        { id: 4, amount: 2, daily_cost: undefined },
      ] as unknown as AccountabilityDaily[],
    };
    accountabilityServiceMock.getAccountabilityDailies.mockReturnValueOnce(of(wrappedResponse));
    await createComponent(baseDialogData);
    expect(component['dataSource'].data).toEqual([
      { ...wrappedResponse.data[0], partial: 0 },
      { ...wrappedResponse.data[1], partial: 0 },
    ]);
    expect(component['totalValue']()).toBe(0);

    accountabilityServiceMock.getAccountabilityDailies.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Falha ao buscar diárias.' } }))
    );
    await createComponent(baseDialogData);
    expect(component['dailiesList']()).toEqual([]);
    expect(component['dataSource'].data).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Falha ao buscar diárias.');

    accountabilityServiceMock.getAccountabilityDailies.mockReturnValueOnce(
      throwError(() => new Error('Erro de rede'))
    );
    await createComponent(baseDialogData);
    expect(component['dailiesList']()).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar as diárias da prestação de contas.'
    );
  });

  it('deve atualizar diárias quando receber "update" no BroadcastChannel, ignorar outros eventos e fechar no destroy', () => {
    const updatedDailies = [
      { id: 99, amount: 1, daily_cost: { value: 200 } } as unknown as AccountabilityDaily,
    ];
    accountabilityServiceMock.getAccountabilityDailies.mockReturnValueOnce(of(updatedDailies));

    channelInstance.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(accountabilityServiceMock.getAccountabilityDailies).toHaveBeenCalledTimes(1);

    channelInstance.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(accountabilityServiceMock.getAccountabilityDailies).toHaveBeenCalledTimes(2);
    expect(accountabilityServiceMock.getAccountabilityDailies).toHaveBeenLastCalledWith(42);
    expect(component['totalValue']()).toBe(200);

    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('checkPermissions()', () => {
    it('deve retornar false quando permissão existir nas roles e true quando não existir', () => {
      expect(component['checkPermissions']('accountability-daily.create')).toBe(false);
      expect(component['checkPermissions']('accountability-daily.delete')).toBe(false);
      expect(component['checkPermissions']('accountability-daily.inexistente')).toBe(true);
    });
  });

  describe('Abertura de dialogs e sincronização após fechamento', () => {
    const targetDaily = mockDailies[0];

    it('deve abrir AccountabilityDailyCreateComponent e atualizar + notificar canal ao fechar com truthy', () => {
      const afterClosed$ = new Subject<boolean>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      const refreshedDailies = [
        { id: 50, amount: 4, daily_cost: { value: 150 } } as unknown as AccountabilityDaily,
      ];
      accountabilityServiceMock.getAccountabilityDailies.mockReturnValueOnce(of(refreshedDailies));

      component['accountabilityDailyCreate']();

      expect(dialogMock.open).toHaveBeenCalledWith(AccountabilityDailyCreateComponent, {
        width: '500px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { accountability: baseDialogData.accountability },
      });

      afterClosed$.next(false);
      expect(accountabilityServiceMock.getAccountabilityDailies).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(accountabilityServiceMock.getAccountabilityDailies).toHaveBeenCalledTimes(2);
      expect(component['totalValue']()).toBe(600);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir AccountabilityDailyUpdateComponent e AccountabilityDailyDeleteComponent com seus respectivos parâmetros', () => {
      component['accountabilityDailyUpdate'](targetDaily);
      expect(dialogMock.open).toHaveBeenLastCalledWith(AccountabilityDailyUpdateComponent, {
        width: '500px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { accountability_daily: targetDaily },
      });

      component['accountabilityDailyDelete'](targetDaily);
      expect(dialogMock.open).toHaveBeenLastCalledWith(AccountabilityDailyDeleteComponent, {
        width: '400px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { accountability_daily: targetDaily },
      });
    });
  });
});