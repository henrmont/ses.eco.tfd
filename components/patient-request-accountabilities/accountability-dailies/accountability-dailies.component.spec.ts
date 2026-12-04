// src/app/tfd/components/patient-request-accountabilities/accountability-dailies/accountability-dailies.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AccountabilityDailiesComponent,
  AccountabilityDailiesDialogData,
} from './accountability-dailies.component';
import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { AccountabilityDaily } from '../../../models/accountability-daily.model';
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';
import { AccountabilityDailyCreateComponent } from '../accountability-daily-create/accountability-daily-create.component';
import { AccountabilityDailyDeleteComponent } from '../accountability-daily-delete/accountability-daily-delete.component';
import { AccountabilityDailyUpdateComponent } from '../accountability-daily-update/accountability-daily-update.component';

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('AccountabilityDailiesComponent', () => {
  let component: AccountabilityDailiesComponent;
  let fixture: ComponentFixture<AccountabilityDailiesComponent>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;

  let broadcastChannelMock: MockBroadcastChannel;
  let accountabilityServiceMock: {
    getAccountabilityDailies: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const sampleDailies: AccountabilityDaily[] = [
    {
      id: 1,
      amount: 2,
      daily_cost: { value: 150 },
    } as unknown as AccountabilityDaily,
    {
      id: 2,
      amount: 3,
      daily_cost: { value: 100 },
    } as unknown as AccountabilityDaily,
  ];

  const baseDialogData: AccountabilityDailiesDialogData = {
    accountability: { id: 77 } as unknown as PatientRequestAccountability,
    roles: [
      {
        permissions: [{ name: 'create-accountability-daily' }],
      } as unknown as Role,
    ],
  };

  async function createComponent(
    dialogData: AccountabilityDailiesDialogData | null = baseDialogData,
    options?: {
      autoFetchDailies?: AccountabilityDaily[] | { data?: AccountabilityDaily[] };
      dialogAfterClosedValue?: unknown;
    }
  ): Promise<void> {
    if (options?.autoFetchDailies !== undefined) {
      accountabilityServiceMock.getAccountabilityDailies.mockReturnValue(
        of(options.autoFetchDailies)
      );
    }

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [AccountabilityDailiesComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestAccountabilityService, useValue: accountabilityServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(AccountabilityDailiesComponent, {
        set: { template: '' },
      })
      .compileComponents();

    const afterClosedValue = options?.dialogAfterClosedValue ?? undefined;
    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({
      afterClosed: () => of(afterClosedValue),
    } as unknown as MatDialogRef<unknown>);

    fixture = TestBed.createComponent(AccountabilityDailiesComponent);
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
      getAccountabilityDailies: vi.fn(() => of(sampleDailies)),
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

  it('deve criar o componente, abrir BroadcastChannel, carregar diárias e calcular parciais, totais e dataSource', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(accountabilityServiceMock.getAccountabilityDailies).toHaveBeenCalledWith(77);
    expect(component['isLoading']()).toBe(false);
    expect(component['dailiesList']()).toEqual(sampleDailies);

    expect(component['mappedDailies']()).toEqual([
      { ...sampleDailies[0], partial: 300 },
      { ...sampleDailies[1], partial: 300 },
    ]);
    expect(component['totalValue']()).toBe(600);
    expect(component['footerColumns']()).toEqual([
      'name',
      'value',
      'amount',
      'partial',
      'actions',
    ]);
    expect(component['dataSource'].data).toEqual([
      { ...sampleDailies[0], partial: 300 },
      { ...sampleDailies[1], partial: 300 },
    ]);
  });

  it('deve aceitar resposta envelopada { data }, tratar lista vazia e valores numéricos inválidos', async () => {
    await createComponent(baseDialogData, {
      autoFetchDailies: {
        data: [
          { id: 10, amount: null, daily_cost: { value: 200 } },
          { id: 11, amount: 2, daily_cost: undefined },
        ] as unknown as AccountabilityDaily[],
      },
    });

    expect(component['mappedDailies']()[0].partial).toBe(0);
    expect(component['mappedDailies']()[1].partial).toBe(0);
    expect(component['totalValue']()).toBe(0);

    await createComponent(baseDialogData, {
      autoFetchDailies: [],
    });

    expect(component['footerColumns']()).toEqual([]);
    expect(component['totalValue']()).toBe(0);
  });

  it('não deve chamar serviço e deve encerrar loading quando accountabilityId estiver ausente', async () => {
    accountabilityServiceMock.getAccountabilityDailies.mockClear();
    await createComponent(null);

    expect(accountabilityServiceMock.getAccountabilityDailies).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
    expect(component['dailiesList']()).toEqual([]);
  });

  it('deve gerenciar isLoading durante carregamento assíncrono de diárias', async () => {
    const pending$ = new Subject<AccountabilityDaily[]>();
    accountabilityServiceMock.getAccountabilityDailies.mockReturnValue(pending$.asObservable());

    await createComponent(baseDialogData);
    expect(component['isLoading']()).toBe(true);

    pending$.next(sampleDailies);
    pending$.complete();
    fixture.detectChanges();

    expect(component['isLoading']()).toBe(false);
    expect(component['dailiesList']()).toEqual(sampleDailies);
  });

  it('deve limpar lista e exibir mensagem de erro ao falhar getAccountabilityDailies', async () => {
    accountabilityServiceMock.getAccountabilityDailies.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Falha específica na API.' } }))
    );

    await createComponent(baseDialogData);
    expect(component['dailiesList']()).toEqual([]);
    expect(component['isLoading']()).toBe(false);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Falha específica na API.');

    accountabilityServiceMock.getAccountabilityDailies.mockReturnValueOnce(
      throwError(() => new Error('Erro genérico'))
    );

    await createComponent(baseDialogData);
    expect(component['dailiesList']()).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar as diárias da prestação de contas.'
    );
  });

  it('deve avaliar checkPermissions corretamente', async () => {
    expect(component['checkPermissions']('create-accountability-daily')).toBe(false);
    expect(component['checkPermissions']('delete-accountability-daily')).toBe(true);

    await createComponent({
      accountability: { id: 77 } as unknown as PatientRequestAccountability,
    });
    expect(component['checkPermissions']('create-accountability-daily')).toBe(true);
  });

  it('deve recarregar diárias ao receber mensagem "update" no BroadcastChannel e fechar canal ao destruir', () => {
    accountabilityServiceMock.getAccountabilityDailies.mockClear();

    broadcastChannelMock.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(accountabilityServiceMock.getAccountabilityDailies).not.toHaveBeenCalled();

    broadcastChannelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(accountabilityServiceMock.getAccountabilityDailies).toHaveBeenCalledTimes(1);
    expect(accountabilityServiceMock.getAccountabilityDailies).toHaveBeenCalledWith(77);

    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Modais de criação, edição e exclusão de diárias', () => {
    it('deve abrir AccountabilityDailyCreateComponent e atualizar lista + canal quando fechado com truthy', async () => {
      await createComponent(baseDialogData, {
        autoFetchDailies: sampleDailies,
        dialogAfterClosedValue: true,
      });
      accountabilityServiceMock.getAccountabilityDailies.mockClear();

      component['accountabilityDailyCreate']();

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        AccountabilityDailyCreateComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { accountability: baseDialogData.accountability },
        })
      );

      expect(accountabilityServiceMock.getAccountabilityDailies).toHaveBeenCalledWith(77);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir AccountabilityDailyUpdateComponent e não atualizar quando fechado com falsy', async () => {
      await createComponent(baseDialogData, {
        autoFetchDailies: sampleDailies,
        dialogAfterClosedValue: false,
      });
      accountabilityServiceMock.getAccountabilityDailies.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      component['accountabilityDailyUpdate'](sampleDailies[0]);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        AccountabilityDailyUpdateComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { accountability_daily: sampleDailies[0] },
        })
      );

      expect(accountabilityServiceMock.getAccountabilityDailies).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir AccountabilityDailyDeleteComponent com largura 400px e atualizar quando fechado com sucesso', async () => {
      await createComponent(baseDialogData, {
        autoFetchDailies: sampleDailies,
        dialogAfterClosedValue: true,
      });
      accountabilityServiceMock.getAccountabilityDailies.mockClear();

      component['accountabilityDailyDelete'](sampleDailies[1]);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        AccountabilityDailyDeleteComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { accountability_daily: sampleDailies[1] },
        })
      );

      expect(accountabilityServiceMock.getAccountabilityDailies).toHaveBeenCalledWith(77);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });
  });
});