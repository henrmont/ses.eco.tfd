// src/app/tfd/components/.../accountability-daily-update/accountability-daily-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { AccountabilityDaily } from '../../../models/accountability-daily.model';
import { DailyCost } from '../../../models/daily-cost.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';
import { AccountabilityDailyUpdateComponent } from './accountability-daily-update.component';

type AccountabilityDailyUpdateDialogData = {
  accountability_daily?: AccountabilityDaily;
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('AccountabilityDailyUpdateComponent', () => {
  let component: AccountabilityDailyUpdateComponent;
  let fixture: ComponentFixture<AccountabilityDailyUpdateComponent>;

  let channelInstance: MockBroadcastChannel;
  let accountabilityServiceMock: {
    getDailyCosts: ReturnType<typeof vi.fn>;
    updateAccountabilityDaily: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const mockDailyCosts: DailyCost[] = [
    { id: 1, name: 'Diária Completa', value: 150 } as unknown as DailyCost,
    { id: 2, name: 'Meia Diária', value: 75 } as unknown as DailyCost,
  ];

  const baseDialogData: AccountabilityDailyUpdateDialogData = {
    accountability_daily: {
      id: 64,
      daily_cost_id: 1,
      amount: 3,
    } as unknown as AccountabilityDaily,
  };

  async function createComponent(
    dialogData: AccountabilityDailyUpdateDialogData | null,
    options?: { skipInitialDetectChanges?: boolean }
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
        imports: [AccountabilityDailyUpdateComponent],
        providers: [
          { provide: PatientRequestAccountabilityService, useValue: accountabilityServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(AccountabilityDailyUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(AccountabilityDailyUpdateComponent);
    component = fixture.componentInstance;

    if (!options?.skipInitialDetectChanges) {
      fixture.detectChanges();
    }
  }

  beforeEach(async () => {
    accountabilityServiceMock = {
      getDailyCosts: vi.fn().mockReturnValue(of(mockDailyCosts)),
      updateAccountabilityDaily: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel, preencher o formulário com a diária e carregar opções', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(accountabilityServiceMock.getDailyCosts).toHaveBeenCalledTimes(1);
    expect(component['isLoadingOptions']()).toBe(false);
    expect(component['isSubmitting']()).toBe(false);
    expect(component['dailyCostsOptions']()).toEqual(mockDailyCosts);
    expect(component['dailyId']()).toBe(64);
    expect(component['updateAccountabilityDailyForm'].value).toEqual({
      daily_cost_id: 1,
      amount: 3,
    });
    expect(component['updateAccountabilityDailyForm'].valid).toBe(true);
  });

  it('deve inicializar formulário vazio e inválido quando accountability_daily não for informado', async () => {
    await createComponent(null);
    expect(component['dailyId']()).toBeNull();
    expect(component['updateAccountabilityDailyForm'].value).toEqual({
      daily_cost_id: null,
      amount: null,
    });
    expect(component['updateAccountabilityDailyForm'].invalid).toBe(true);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  it('deve aceitar resposta embrulhada em { data } ao carregar opções e tratar erro ou fallback', async () => {
    const wrappedOptions = { data: [mockDailyCosts[0]] };
    accountabilityServiceMock.getDailyCosts.mockReturnValueOnce(of(wrappedOptions));
    await createComponent(baseDialogData);
    expect(component['dailyCostsOptions']()).toEqual([mockDailyCosts[0]]);

    accountabilityServiceMock.getDailyCosts.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Falha específica nas opções.' } }))
    );
    await createComponent(baseDialogData);
    expect(component['isLoadingOptions']()).toBe(false);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Falha específica nas opções.');

    accountabilityServiceMock.getDailyCosts.mockReturnValueOnce(
      throwError(() => new Error('Erro de rede'))
    );
    await createComponent(baseDialogData);
    expect(component['isLoadingOptions']()).toBe(false);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Falha ao carregar as opções de diária.'
    );
  });

  describe('onSubmit()', () => {
    it('não deve atualizar e deve exibir mensagem quando dailyId estiver ausente', async () => {
      await createComponent({ accountability_daily: {} as AccountabilityDaily });
      component['updateAccountabilityDailyForm'].patchValue({ daily_cost_id: 1, amount: 2 });

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da diária não encontrado.'
      );
      expect(accountabilityServiceMock.updateAccountabilityDaily).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve submeter e deve marcar campos como touched quando formulário for inválido', () => {
      component['updateAccountabilityDailyForm'].patchValue({ daily_cost_id: null, amount: 0 });
      const markAllAsTouchedSpy = vi.spyOn(
        component['updateAccountabilityDailyForm'],
        'markAllAsTouched'
      );

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(accountabilityServiceMock.updateAccountabilityDaily).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve iniciar nova atualização se já estiver submetendo', () => {
      const response$ = new Subject<ApiResponse>();
      accountabilityServiceMock.updateAccountabilityDaily.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(accountabilityServiceMock.updateAccountabilityDaily).toHaveBeenCalledTimes(1);
    });

    it('deve desabilitar form durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      component['updateAccountabilityDailyForm'].patchValue({ daily_cost_id: 2, amount: 5 });
      const response$ = new Subject<ApiResponse>();
      accountabilityServiceMock.updateAccountabilityDaily.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['updateAccountabilityDailyForm'].disabled).toBe(true);
      expect(accountabilityServiceMock.updateAccountabilityDaily).toHaveBeenCalledWith(64, {
        daily_cost_id: 2,
        amount: 5,
      });

      response$.next({ message: 'Diária alterada pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateAccountabilityDailyForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária alterada pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response.message não vier preenchida', () => {
      accountabilityServiceMock.updateAccountabilityDaily.mockReturnValueOnce(
        of({} as ApiResponse)
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária atualizada com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      accountabilityServiceMock.updateAccountabilityDaily
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Prestação já encerrada.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Prestação já encerrada.');
      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateAccountabilityDailyForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao atualizar a diária.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});