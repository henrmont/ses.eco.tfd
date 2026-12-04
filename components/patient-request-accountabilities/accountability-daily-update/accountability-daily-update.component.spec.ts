// src/app/tfd/components/patient-request-accountabilities/accountability-daily-update/accountability-daily-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AccountabilityDailyUpdateComponent,
  AccountabilityDailyUpdateDialogData,
} from './accountability-daily-update.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { AccountabilityDaily } from '../../../models/accountability-daily.model';
import { DailyCost } from '../../../models/daily-cost.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('AccountabilityDailyUpdateComponent', () => {
  let component: AccountabilityDailyUpdateComponent;
  let fixture: ComponentFixture<AccountabilityDailyUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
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

  const sampleDailyCosts: DailyCost[] = [
    { id: 1, name: 'Diária Completa', value: 150 } as unknown as DailyCost,
    { id: 2, name: 'Meia Diária', value: 75 } as unknown as DailyCost,
  ];

  const baseDialogData: AccountabilityDailyUpdateDialogData = {
    accountability_daily: {
      id: 91,
      daily_cost_id: 1,
      amount: 3,
    } as unknown as AccountabilityDaily,
  };

  async function createComponent(
    dialogData: AccountabilityDailyUpdateDialogData | null = baseDialogData,
    options?: {
      dailyCostsResponse?: DailyCost[] | { data?: DailyCost[] };
    }
  ): Promise<void> {
    if (options?.dailyCostsResponse !== undefined) {
      accountabilityServiceMock.getDailyCosts.mockReturnValue(of(options.dailyCostsResponse));
    }

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [AccountabilityDailyUpdateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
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
      getDailyCosts: vi.fn(() => of(sampleDailyCosts)),
      updateAccountabilityDaily: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel, inicializar formulário com dados existentes e carregar opções', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(component['updateAccountabilityDailyForm']).toBeDefined();
    expect(component['updateAccountabilityDailyForm'].getRawValue()).toEqual({
      daily_cost_id: 1,
      amount: 3,
    });
    expect(component['updateAccountabilityDailyForm'].valid).toBe(true);
    expect(component['isSubmitting']()).toBe(false);
    expect(component['isLoadingOptions']()).toBe(false);
    expect(accountabilityServiceMock.getDailyCosts).toHaveBeenCalledTimes(1);
    expect(component['dailyCostsOptions']()).toEqual(sampleDailyCosts);
  });

  it('deve inicializar formulário vazio quando accountability_daily não tiver valores prévios', async () => {
    await createComponent(null);

    expect(component['updateAccountabilityDailyForm'].getRawValue()).toEqual({
      daily_cost_id: null,
      amount: null,
    });
    expect(component['updateAccountabilityDailyForm'].invalid).toBe(true);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Carregamento de opções de diária (fetchDailyCosts)', () => {
    it('deve aceitar resposta encapsulada em { data } ao carregar opções', async () => {
      await createComponent(baseDialogData, {
        dailyCostsResponse: { data: [sampleDailyCosts[1]] },
      });

      expect(component['dailyCostsOptions']()).toEqual([sampleDailyCosts[1]]);
      expect(component['isLoadingOptions']()).toBe(false);
    });

    it('deve gerenciar isLoadingOptions durante carregamento assíncrono e exibir erro ao falhar', async () => {
      const pending$ = new Subject<DailyCost[]>();
      accountabilityServiceMock.getDailyCosts.mockReturnValueOnce(pending$.asObservable());

      await createComponent(baseDialogData);
      expect(component['isLoadingOptions']()).toBe(true);

      pending$.next(sampleDailyCosts);
      pending$.complete();
      fixture.detectChanges();
      expect(component['isLoadingOptions']()).toBe(false);
      expect(component['dailyCostsOptions']()).toEqual(sampleDailyCosts);

      accountabilityServiceMock.getDailyCosts.mockReturnValueOnce(
        throwError(() => new Error('Falha ao buscar opções'))
      );

      await createComponent(baseDialogData);
      expect(component['isLoadingOptions']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Falha ao carregar as opções de diária.'
      );
    });
  });

  describe('Validação do formulário', () => {
    it('deve marcar campos obrigatórios e validar quantidade mínima igual a 1', () => {
      const form = component['updateAccountabilityDailyForm'];

      form.patchValue({ daily_cost_id: 1, amount: 0 });
      expect(form.get('amount')?.hasError('min')).toBe(true);
      expect(form.valid).toBe(false);

      form.patchValue({ daily_cost_id: null, amount: 2 });
      expect(form.get('daily_cost_id')?.hasError('required')).toBe(true);
      expect(form.valid).toBe(false);

      form.patchValue({ daily_cost_id: 2, amount: 4 });
      expect(form.valid).toBe(true);
    });
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('deve exibir mensagem e não chamar updateAccountabilityDaily quando dailyId estiver ausente', async () => {
      await createComponent(null);
      component['updateAccountabilityDailyForm'].patchValue({
        daily_cost_id: 1,
        amount: 2,
      });

      component['onSubmit']();

      expect(accountabilityServiceMock.updateAccountabilityDaily).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da diária não encontrado.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve chamar updateAccountabilityDaily e deve marcar campos como tocados quando formulário for inválido', () => {
      component['updateAccountabilityDailyForm'].patchValue({
        daily_cost_id: null,
        amount: 0,
      });

      component['onSubmit']();

      expect(accountabilityServiceMock.updateAccountabilityDaily).not.toHaveBeenCalled();
      expect(component['updateAccountabilityDailyForm'].get('daily_cost_id')?.touched).toBe(true);
      expect(component['updateAccountabilityDailyForm'].get('amount')?.touched).toBe(true);
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve desabilitar o formulário enquanto envia, evitar disparo duplicado, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      accountabilityServiceMock.updateAccountabilityDaily.mockReturnValue(pending$.asObservable());

      component['updateAccountabilityDailyForm'].patchValue({
        daily_cost_id: 2,
        amount: 5,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['updateAccountabilityDailyForm'].disabled).toBe(true);
      expect(accountabilityServiceMock.updateAccountabilityDaily).toHaveBeenCalledWith(91, {
        daily_cost_id: 2,
        amount: 5,
      });

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(accountabilityServiceMock.updateAccountabilityDaily).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Diária alterada com sucesso!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateAccountabilityDailyForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária alterada com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      accountabilityServiceMock.updateAccountabilityDaily.mockReturnValue(of({} as ApiResponse));

      component['updateAccountabilityDailyForm'].patchValue({
        daily_cost_id: 1,
        amount: 2,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Diária atualizada com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      component['updateAccountabilityDailyForm'].patchValue({
        daily_cost_id: 1,
        amount: 2,
      });

      accountabilityServiceMock.updateAccountabilityDaily.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Quantidade excede o limite permitido.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Quantidade excede o limite permitido.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateAccountabilityDailyForm'].enabled).toBe(true);

      accountabilityServiceMock.updateAccountabilityDaily.mockReturnValueOnce(
        throwError(() => new Error('Falha inesperada'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao atualizar a diária.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});