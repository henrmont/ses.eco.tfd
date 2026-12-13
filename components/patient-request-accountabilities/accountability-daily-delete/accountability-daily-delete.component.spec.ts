// src/app/tfd/components/patient-request-accountabilities/accountability-daily-delete/accountability-daily-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { AccountabilityDaily } from '../../../models/accountability-daily.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';
import { AccountabilityDailyDeleteComponent } from './accountability-daily-delete.component';

type AccountabilityDailyDeleteDialogData = {
  accountability_daily?: AccountabilityDaily;
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('AccountabilityDailyDeleteComponent', () => {
  let component: AccountabilityDailyDeleteComponent;
  let fixture: ComponentFixture<AccountabilityDailyDeleteComponent>;

  let channelInstance: MockBroadcastChannel;
  let accountabilityServiceMock: {
    deleteAccountabilityDaily: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: AccountabilityDailyDeleteDialogData = {
    accountability_daily: {
      id: 55,
      daily_cost: { name: '  Diária Completa  ' },
    } as unknown as AccountabilityDaily,
  };

  async function createComponent(
    dialogData: AccountabilityDailyDeleteDialogData | null,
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
        imports: [AccountabilityDailyDeleteComponent],
        providers: [
          { provide: PatientRequestAccountabilityService, useValue: accountabilityServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(AccountabilityDailyDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(AccountabilityDailyDeleteComponent);
    component = fixture.componentInstance;

    if (!options?.skipInitialDetectChanges) {
      fixture.detectChanges();
    }
  }

  beforeEach(async () => {
    accountabilityServiceMock = {
      deleteAccountabilityDaily: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e resolver dailyName e dailyId', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['dailyName']()).toBe('Diária Completa');
    expect(component['dailyId']()).toBe(55);
  });

  it('deve usar fallback "Não informado" para dailyName quando nome estiver ausente ou vazio', async () => {
    await createComponent({
      accountability_daily: { id: 10, daily_cost: { name: '   ' } } as unknown as AccountabilityDaily,
    });
    expect(component['dailyName']()).toBe('Não informado');

    await createComponent({});
    expect(component['dailyName']()).toBe('Não informado');
    expect(component['dailyId']()).toBeNull();

    await createComponent(null);
    expect(component['dailyName']()).toBe('Não informado');
    expect(component['dailyId']()).toBeNull();
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('onSubmit()', () => {
    it('não deve excluir e deve exibir mensagem quando dailyId estiver ausente', async () => {
      await createComponent({ accountability_daily: {} as AccountabilityDaily });

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da diária não encontrado.'
      );
      expect(accountabilityServiceMock.deleteAccountabilityDaily).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve iniciar nova exclusão se já estiver submetendo', () => {
      const response$ = new Subject<ApiResponse>();
      accountabilityServiceMock.deleteAccountabilityDaily.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(accountabilityServiceMock.deleteAccountabilityDaily).toHaveBeenCalledTimes(1);
    });

    it('deve excluir diária, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      accountabilityServiceMock.deleteAccountabilityDaily.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(accountabilityServiceMock.deleteAccountabilityDaily).toHaveBeenCalledWith(55);

      response$.next({ message: 'Diária excluída pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária excluída pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response.message não vier preenchida', () => {
      accountabilityServiceMock.deleteAccountabilityDaily.mockReturnValueOnce(
        of({} as ApiResponse)
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária removida com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e resetar isSubmitting em caso de falha', () => {
      accountabilityServiceMock.deleteAccountabilityDaily
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Diária já faturada.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária já faturada.');
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao tentar remover a diária.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});