// src/app/tfd/components/patient-request-accountabilities/accountability-daily-create/accountability-daily-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AccountabilityDailyCreateComponent,
  AccountabilityDailyCreateDialogData,
} from './accountability-daily-create.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { DailyCost } from '../../../models/daily-cost.model';
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('AccountabilityDailyCreateComponent', () => {
  let component: AccountabilityDailyCreateComponent;
  let fixture: ComponentFixture<AccountabilityDailyCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let accountabilityServiceMock: {
    getDailyCosts: ReturnType<typeof vi.fn>;
    createAccountabilityDaily: ReturnType<typeof vi.fn>;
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

  const baseDialogData: AccountabilityDailyCreateDialogData = {
    accountability: {
      id: 77,
    } as unknown as PatientRequestAccountability,
  };

  async function createComponent(
    dialogData: AccountabilityDailyCreateDialogData | null = baseDialogData,
    options?: {
      dailyCostsResponse?: DailyCost[] | { data?: DailyCost[] };
    }
  ): Promise<void> {
    if (options?.dailyCostsResponse !== undefined) {
      accountabilityServiceMock.getDailyCosts.mockReturnValue(of(options.dailyCostsResponse));
    }

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [AccountabilityDailyCreateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestAccountabilityService, useValue: accountabilityServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(AccountabilityDailyCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(AccountabilityDailyCreateComponent);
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
      createAccountabilityDaily: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel, inicializar formulário e carregar opções de diária', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(component['createAccountabilityDailyForm']).toBeDefined();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['isLoadingOptions']()).toBe(false);
    expect(accountabilityServiceMock.getDailyCosts).toHaveBeenCalledTimes(1);
    expect(component['dailyCostsOptions']()).toEqual(sampleDailyCosts);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Carregamento de opções de diária (fetchDailyCosts)', () => {
    it('deve aceitar resposta encapsulada em { data } ao carregar opções', async () => {
      await createComponent(baseDialogData, {
        dailyCostsResponse: { data: [sampleDailyCosts[0]] },
      });

      expect(component['dailyCostsOptions']()).toEqual([sampleDailyCosts[0]]);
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
      const form = component['createAccountabilityDailyForm'];
      expect(form.valid).toBe(false);

      form.patchValue({ daily_cost_id: 1, amount: 0 });
      expect(form.get('amount')?.hasError('min')).toBe(true);
      expect(form.valid).toBe(false);

      form.patchValue({ daily_cost_id: 1, amount: 2 });
      expect(form.valid).toBe(true);
    });
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('não deve chamar createAccountabilityDaily quando formulário for inválido ou accountabilityId estiver ausente', async () => {
      component['onSubmit']();
      expect(accountabilityServiceMock.createAccountabilityDaily).not.toHaveBeenCalled();
      expect(component['createAccountabilityDailyForm'].get('daily_cost_id')?.touched).toBe(true);
      expect(component['createAccountabilityDailyForm'].get('amount')?.touched).toBe(true);

      await createComponent(null);
      component['createAccountabilityDailyForm'].patchValue({
        daily_cost_id: 1,
        amount: 2,
      });
      component['onSubmit']();
      expect(accountabilityServiceMock.createAccountabilityDaily).not.toHaveBeenCalled();
    });

    it('deve desabilitar o formulário enquanto envia, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      accountabilityServiceMock.createAccountabilityDaily.mockReturnValue(pending$.asObservable());

      component['createAccountabilityDailyForm'].patchValue({
        daily_cost_id: 1,
        amount: 3,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['createAccountabilityDailyForm'].disabled).toBe(true);
      expect(accountabilityServiceMock.createAccountabilityDaily).toHaveBeenCalledWith(77, {
        daily_cost_id: 1,
        amount: 3,
      });

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(accountabilityServiceMock.createAccountabilityDaily).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Diária vinculada com sucesso!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['createAccountabilityDailyForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária vinculada com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      accountabilityServiceMock.createAccountabilityDaily.mockReturnValue(of({} as ApiResponse));

      component['createAccountabilityDailyForm'].patchValue({
        daily_cost_id: 2,
        amount: 1,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária adicionada com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      component['createAccountabilityDailyForm'].patchValue({
        daily_cost_id: 1,
        amount: 2,
      });

      accountabilityServiceMock.createAccountabilityDaily.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Diária já cadastrada para esta prestação.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Diária já cadastrada para esta prestação.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
      expect(component['createAccountabilityDailyForm'].enabled).toBe(true);

      accountabilityServiceMock.createAccountabilityDaily.mockReturnValueOnce(
        throwError(() => new Error('Falha inesperada'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao vincular a diária.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});