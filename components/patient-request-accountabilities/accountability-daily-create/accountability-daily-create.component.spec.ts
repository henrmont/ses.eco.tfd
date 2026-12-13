// src/app/tfd/components/.../accountability-daily-create/accountability-daily-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { DailyCost } from '../../../models/daily-cost.model';
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';
import { AccountabilityDailyCreateComponent } from './accountability-daily-create.component';

interface AccountabilityDailyCreateDialogData {
  accountability?: PatientRequestAccountability;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('AccountabilityDailyCreateComponent', () => {
  let component: AccountabilityDailyCreateComponent;
  let fixture: ComponentFixture<AccountabilityDailyCreateComponent>;

  let channelInstance: MockBroadcastChannel;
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

  const mockDailyCosts: DailyCost[] = [
    { id: 1, name: 'Diária Completa', value: 150 } as unknown as DailyCost,
    { id: 2, name: 'Meia Diária', value: 75 } as unknown as DailyCost,
  ];

  const baseDialogData: AccountabilityDailyCreateDialogData = {
    accountability: { id: 88 } as unknown as PatientRequestAccountability,
  };

  async function createComponent(
    dialogData: AccountabilityDailyCreateDialogData | null,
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
        imports: [AccountabilityDailyCreateComponent],
        providers: [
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

    if (!options?.skipInitialDetectChanges) {
      fixture.detectChanges();
    }
  }

  beforeEach(async () => {
    accountabilityServiceMock = {
      getDailyCosts: vi.fn().mockReturnValue(of(mockDailyCosts)),
      createAccountabilityDaily: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel, iniciar o formulário e carregar opções de diária no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(accountabilityServiceMock.getDailyCosts).toHaveBeenCalledTimes(1);
    expect(component['isLoadingOptions']()).toBe(false);
    expect(component['isSubmitting']()).toBe(false);
    expect(component['dailyCostsOptions']()).toEqual(mockDailyCosts);
    expect(component['createAccountabilityDailyForm']).toBeDefined();
    expect(component['createAccountabilityDailyForm'].invalid).toBe(true);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  it('deve aceitar resposta embrulhada em { data } ao carregar opções e tratar erro ou fallback', async () => {
    const wrappedOptions = { data: [mockDailyCosts[1]] };
    accountabilityServiceMock.getDailyCosts.mockReturnValueOnce(of(wrappedOptions));
    await createComponent(baseDialogData);
    expect(component['dailyCostsOptions']()).toEqual([mockDailyCosts[1]]);

    accountabilityServiceMock.getDailyCosts.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Erro específico ao listar diárias.' } }))
    );
    await createComponent(baseDialogData);
    expect(component['isLoadingOptions']()).toBe(false);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Erro específico ao listar diárias.'
    );

    accountabilityServiceMock.getDailyCosts.mockReturnValueOnce(
      throwError(() => new Error('Falha de rede'))
    );
    await createComponent(baseDialogData);
    expect(component['isLoadingOptions']()).toBe(false);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Falha ao carregar as opções de diária.'
    );
  });

  it('deve validar campos obrigatórios e quantidade mínima', () => {
    const form = component['createAccountabilityDailyForm'];
    const amountCtrl = form.get('amount')!;

    form.patchValue({ daily_cost_id: 1, amount: 0 });
    expect(amountCtrl.hasError('min')).toBe(true);
    expect(form.invalid).toBe(true);

    form.patchValue({ daily_cost_id: 1, amount: 2 });
    expect(form.valid).toBe(true);
  });

  describe('onSubmit()', () => {
    it('não deve submeter e deve marcar campos como touched quando formulário for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(
        component['createAccountabilityDailyForm'],
        'markAllAsTouched'
      );

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(accountabilityServiceMock.createAccountabilityDaily).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve submeter e deve exibir mensagem de erro quando accountabilityId estiver ausente', async () => {
      await createComponent({ accountability: {} as PatientRequestAccountability });
      component['createAccountabilityDailyForm'].patchValue({ daily_cost_id: 1, amount: 2 });

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Prestação de contas não encontrada.'
      );
      expect(accountabilityServiceMock.createAccountabilityDaily).not.toHaveBeenCalled();
    });

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      component['createAccountabilityDailyForm'].patchValue({ daily_cost_id: 1, amount: 2 });
      const response$ = new Subject<ApiResponse>();
      accountabilityServiceMock.createAccountabilityDaily.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(accountabilityServiceMock.createAccountabilityDaily).toHaveBeenCalledTimes(1);
    });

    it('deve desabilitar form durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      component['createAccountabilityDailyForm'].patchValue({ daily_cost_id: 1, amount: 3 });
      const response$ = new Subject<ApiResponse>();
      accountabilityServiceMock.createAccountabilityDaily.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['createAccountabilityDailyForm'].disabled).toBe(true);
      expect(accountabilityServiceMock.createAccountabilityDaily).toHaveBeenCalledWith(88, {
        daily_cost_id: 1,
        amount: 3,
      });

      response$.next({ message: 'Diária vinculada pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['createAccountabilityDailyForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária vinculada pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response.message não vier preenchida', () => {
      component['createAccountabilityDailyForm'].patchValue({ daily_cost_id: 2, amount: 1 });
      accountabilityServiceMock.createAccountabilityDaily.mockReturnValueOnce(
        of({} as ApiResponse)
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária adicionada com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      component['createAccountabilityDailyForm'].patchValue({ daily_cost_id: 1, amount: 2 });
      accountabilityServiceMock.createAccountabilityDaily
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Limite de diárias excedido.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Limite de diárias excedido.');
      expect(component['isSubmitting']()).toBe(false);
      expect(component['createAccountabilityDailyForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao vincular a diária.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});