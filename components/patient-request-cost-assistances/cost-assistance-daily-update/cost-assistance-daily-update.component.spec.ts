// src/app/tfd/components/patient-request-cost-assistances/cost-assistance-daily-update/cost-assistance-daily-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CostAssistanceDailyUpdateComponent,
  CostAssistanceDailyUpdateDialogData,
} from './cost-assistance-daily-update.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { CostAssistanceDaily } from '../../../models/cost-assistance-daily.model';
import { DailyCost } from '../../../models/daily-cost.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('CostAssistanceDailyUpdateComponent', () => {
  let component: CostAssistanceDailyUpdateComponent;
  let fixture: ComponentFixture<CostAssistanceDailyUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    getDailyCosts: ReturnType<typeof vi.fn>;
    updateCostAssistanceDaily: ReturnType<typeof vi.fn>;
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

  const sampleDaily: CostAssistanceDaily = {
    id: 10,
    daily_cost_id: 1,
    amount: 3,
    daily_cost: {
      id: 1,
      name: 'Diária Completa',
      value: 150,
    },
  } as unknown as CostAssistanceDaily;

  const baseDialogData: CostAssistanceDailyUpdateDialogData = {
    cost_assistance_daily: sampleDaily,
  };

  async function createComponent(
    dialogData: CostAssistanceDailyUpdateDialogData | null = baseDialogData,
    options?: {
      dailyCostsResponse?: DailyCost[] | { data?: DailyCost[] };
    }
  ): Promise<void> {
    if (options?.dailyCostsResponse !== undefined) {
      costAssistanceServiceMock.getDailyCosts.mockReturnValue(of(options.dailyCostsResponse));
    }

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [CostAssistanceDailyUpdateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(CostAssistanceDailyUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(CostAssistanceDailyUpdateComponent);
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

    costAssistanceServiceMock = {
      getDailyCosts: vi.fn(() => of(sampleDailyCosts)),
      updateCostAssistanceDaily: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel, preencher formulário e carregar opções de diária', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(component['updateCostAssistanceDailyForm']).toBeDefined();
    expect(component['updateCostAssistanceDailyForm'].value).toEqual({
      daily_cost_id: 1,
      amount: 3,
    });
    expect(component['isSubmitting']()).toBe(false);
    expect(component['isLoadingOptions']()).toBe(false);
    expect(costAssistanceServiceMock.getDailyCosts).toHaveBeenCalledTimes(1);
    expect(component['dailyCostsOptions']()).toEqual(sampleDailyCosts);
  });

  it('deve inicializar campos com null quando cost_assistance_daily estiver ausente', async () => {
    await createComponent(null);

    expect(component['updateCostAssistanceDailyForm'].value).toEqual({
      daily_cost_id: null,
      amount: null,
    });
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
      costAssistanceServiceMock.getDailyCosts.mockReturnValueOnce(pending$.asObservable());

      await createComponent(baseDialogData);
      expect(component['isLoadingOptions']()).toBe(true);

      pending$.next(sampleDailyCosts);
      pending$.complete();
      fixture.detectChanges();
      expect(component['isLoadingOptions']()).toBe(false);
      expect(component['dailyCostsOptions']()).toEqual(sampleDailyCosts);

      costAssistanceServiceMock.getDailyCosts.mockReturnValueOnce(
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
    it('deve validar campos obrigatórios e quantidade mínima igual a 1', () => {
      const form = component['updateCostAssistanceDailyForm'];
      expect(form.valid).toBe(true);

      form.patchValue({ daily_cost_id: null, amount: null });
      expect(form.get('daily_cost_id')?.hasError('required')).toBe(true);
      expect(form.get('amount')?.hasError('required')).toBe(true);
      expect(form.valid).toBe(false);

      form.patchValue({ daily_cost_id: 2, amount: 0 });
      expect(form.get('amount')?.hasError('min')).toBe(true);
      expect(form.valid).toBe(false);

      form.patchValue({ daily_cost_id: 2, amount: 5 });
      expect(form.valid).toBe(true);
    });
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('deve exibir mensagem e não chamar updateCostAssistanceDaily quando dailyId estiver ausente', async () => {
      await createComponent(null);

      component['updateCostAssistanceDailyForm'].patchValue({
        daily_cost_id: 1,
        amount: 2,
      });
      component['onSubmit']();

      expect(costAssistanceServiceMock.updateCostAssistanceDaily).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da diária não encontrado.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve chamar updateCostAssistanceDaily e deve marcar campos como tocados quando formulário for inválido', () => {
      component['updateCostAssistanceDailyForm'].patchValue({
        daily_cost_id: null,
        amount: 0,
      });

      component['onSubmit']();

      expect(costAssistanceServiceMock.updateCostAssistanceDaily).not.toHaveBeenCalled();
      expect(component['updateCostAssistanceDailyForm'].get('daily_cost_id')?.touched).toBe(true);
      expect(component['updateCostAssistanceDailyForm'].get('amount')?.touched).toBe(true);
    });

    it('deve desabilitar o formulário enquanto envia, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.updateCostAssistanceDaily.mockReturnValue(pending$.asObservable());

      component['updateCostAssistanceDailyForm'].patchValue({
        daily_cost_id: 2,
        amount: 4,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['updateCostAssistanceDailyForm'].disabled).toBe(true);
      expect(costAssistanceServiceMock.updateCostAssistanceDaily).toHaveBeenCalledWith(10, {
        daily_cost_id: 2,
        amount: 4,
      });

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(costAssistanceServiceMock.updateCostAssistanceDaily).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Diária alterada!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateCostAssistanceDailyForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária alterada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      costAssistanceServiceMock.updateCostAssistanceDaily.mockReturnValue(
        of({} as ApiResponse)
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Diária atualizada com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      costAssistanceServiceMock.updateCostAssistanceDaily.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Quantidade excede o limite permitido.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Quantidade excede o limite permitido.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateCostAssistanceDailyForm'].enabled).toBe(true);

      costAssistanceServiceMock.updateCostAssistanceDaily.mockReturnValueOnce(
        throwError(() => new Error('Erro inesperado'))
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