// src/app/tfd/components/patient-request-accountabilities/accountability-daily-delete/accountability-daily-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AccountabilityDailyDeleteComponent,
  AccountabilityDailyDeleteDialogData,
} from './accountability-daily-delete.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { AccountabilityDaily } from '../../../models/accountability-daily.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('AccountabilityDailyDeleteComponent', () => {
  let component: AccountabilityDailyDeleteComponent;
  let fixture: ComponentFixture<AccountabilityDailyDeleteComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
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
      id: 91,
      daily_cost: { name: 'Diária Completa' },
    } as unknown as AccountabilityDaily,
  };

  async function createComponent(
    dialogData: AccountabilityDailyDeleteDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [AccountabilityDailyDeleteComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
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
      deleteAccountabilityDaily: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel e computar dailyName corretamente', async () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['dailyName']()).toBe('Diária Completa');

    await createComponent({
      accountability_daily: { id: 92 } as unknown as AccountabilityDaily,
    });
    expect(component['dailyName']()).toBe('Não informado');

    await createComponent(null);
    expect(component['dailyName']()).toBe('Não informado');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Exclusão da diária (onSubmit)', () => {
    it('deve exibir mensagem e não chamar deleteAccountabilityDaily quando dailyId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(accountabilityServiceMock.deleteAccountabilityDaily).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da diária não encontrado.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve gerenciar isSubmitting, evitar disparo duplicado, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      accountabilityServiceMock.deleteAccountabilityDaily.mockReturnValue(pending$.asObservable());

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(accountabilityServiceMock.deleteAccountabilityDaily).toHaveBeenCalledWith(91);

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(accountabilityServiceMock.deleteAccountabilityDaily).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Diária excluída com sucesso!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária excluída com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      accountabilityServiceMock.deleteAccountabilityDaily.mockReturnValue(of({} as ApiResponse));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária removida com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      accountabilityServiceMock.deleteAccountabilityDaily.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Não é possível excluir diária vinculada.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não é possível excluir diária vinculada.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      accountabilityServiceMock.deleteAccountabilityDaily.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao tentar remover a diária.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});