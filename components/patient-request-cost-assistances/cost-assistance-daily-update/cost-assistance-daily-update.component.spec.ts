// cost-assistance-daily-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { CostAssistanceDaily } from '../../../models/cost-assistance-daily.model';
import { DailyCost } from '../../../models/daily-cost.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { CostAssistanceDailyUpdateComponent } from './cost-assistance-daily-update.component';

interface CostAssistanceDailyUpdateDialogData {
  cost_assistance_daily?: CostAssistanceDaily;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('CostAssistanceDailyUpdateComponent', () => {
  let component: CostAssistanceDailyUpdateComponent;
  let fixture: ComponentFixture<CostAssistanceDailyUpdateComponent>;

  let channelInstance: MockBroadcastChannel;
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

  const mockDailyCosts: DailyCost[] = [
    { id: 1, name: 'Diária Completa', value: 150 } as unknown as DailyCost,
    { id: 2, name: 'Meia Diária', value: 75 } as unknown as DailyCost,
  ];

  const mockDaily = {
    id: 99,
    daily_cost_id: 1,
    amount: 2,
    daily_cost: { id: 1, name: 'Diária Completa', value: 150 },
  } as unknown as CostAssistanceDaily;

  const baseDialogData: CostAssistanceDailyUpdateDialogData = {
    cost_assistance_daily: mockDaily,
  };

  async function createComponent(
    dialogData: CostAssistanceDailyUpdateDialogData | null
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
        imports: [CostAssistanceDailyUpdateComponent],
        providers: [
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
    costAssistanceServiceMock = {
      getDailyCosts: vi.fn().mockReturnValue(of(mockDailyCosts)),
      updateCostAssistanceDaily: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel, iniciar o formulário preenchido e carregar opções no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(costAssistanceServiceMock.getDailyCosts).toHaveBeenCalledTimes(1);
    expect(component['isLoadingOptions']()).toBe(false);
    expect(component['isSubmitting']()).toBe(false);
    expect(component['dailyCostsOptions']()).toEqual(mockDailyCosts);
    expect(component['costAssistanceDaily']()).toEqual(mockDaily);
    expect(component['dailyId']()).toBe(99);
    expect(component['updateCostAssistanceDailyForm'].getRawValue()).toEqual({
      daily_cost_id: 1,
      amount: 2,
    });
    expect(component['updateCostAssistanceDailyForm'].valid).toBe(true);
    expect(component['updateCostAssistanceDailyForm'].enabled).toBe(true);
    expect(component['errorMessages']).toEqual({
      daily_cost_id: [{ type: 'required', message: 'O tipo de diária é obrigatório.' }],
      amount: [
        { type: 'required', message: 'A quantidade é obrigatória.' },
        { type: 'min', message: 'A quantidade mínima deve ser igual a 1.' },
      ],
    });
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('estado inicial sem dados completos', () => {
    it('deve iniciar daily_cost_id e amount como null quando ausentes na diária', async () => {
      await createComponent({ cost_assistance_daily: { id: 99 } as CostAssistanceDaily });

      expect(component['dailyId']()).toBe(99);
      expect(component['updateCostAssistanceDailyForm'].getRawValue()).toEqual({
        daily_cost_id: null,
        amount: null,
      });
      expect(component['updateCostAssistanceDailyForm'].invalid).toBe(true);
    });

    it.each([
      ['dados sem cost_assistance_daily', {}],
      ['cost_assistance_daily nulo', { cost_assistance_daily: null }],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'deve retornar diária e id nulos e iniciar formulário vazio quando %s',
      async (_label, dialogData) => {
        await createComponent(dialogData as CostAssistanceDailyUpdateDialogData | null);

        expect(component['costAssistanceDaily']()).toBeNull();
        expect(component['dailyId']()).toBeNull();
        expect(component['updateCostAssistanceDailyForm'].getRawValue()).toEqual({
          daily_cost_id: null,
          amount: null,
        });
      }
    );
  });

  describe('carregamento das opções de diária', () => {
    it('deve aceitar resposta embrulhada em { data }', async () => {
      costAssistanceServiceMock.getDailyCosts.mockReturnValueOnce(of({ data: [mockDailyCosts[1]] }));
      await createComponent(baseDialogData);

      expect(component['dailyCostsOptions']()).toEqual([mockDailyCosts[1]]);
      expect(component['isLoadingOptions']()).toBe(false);
    });

    it.each([
      ['resposta { } sem data', {}],
      ['resposta nula', null],
    ])('deve tratar %s como lista vazia', async (_label, response) => {
      costAssistanceServiceMock.getDailyCosts.mockReturnValueOnce(of(response));
      await createComponent(baseDialogData);

      expect(component['dailyCostsOptions']()).toEqual([]);
      expect(component['isLoadingOptions']()).toBe(false);
    });

    it('deve manter isLoadingOptions true enquanto a requisição não terminar', async () => {
      const options$ = new Subject<DailyCost[]>();
      costAssistanceServiceMock.getDailyCosts.mockReturnValueOnce(options$);
      await createComponent(baseDialogData);

      expect(component['isLoadingOptions']()).toBe(true);

      options$.next(mockDailyCosts);
      options$.complete();

      expect(component['isLoadingOptions']()).toBe(false);
      expect(component['dailyCostsOptions']()).toEqual(mockDailyCosts);
    });

    it('deve exibir mensagem fixa de erro e finalizar loading ao falhar', async () => {
      costAssistanceServiceMock.getDailyCosts.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Mensagem do backend ignorada.' } }))
      );
      await createComponent(baseDialogData);

      expect(component['isLoadingOptions']()).toBe(false);
      expect(component['dailyCostsOptions']()).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Falha ao carregar as opções de diária.'
      );
      expect(messageServiceMock.showMessage).not.toHaveBeenCalledWith(
        'Mensagem do backend ignorada.'
      );
    });
  });

  it('deve validar campos obrigatórios e quantidade mínima', () => {
    const form = component['updateCostAssistanceDailyForm'];
    const dailyCostCtrl = form.get('daily_cost_id')!;
    const amountCtrl = form.get('amount')!;

    form.patchValue({ daily_cost_id: null, amount: null });
    expect(dailyCostCtrl.hasError('required')).toBe(true);
    expect(amountCtrl.hasError('required')).toBe(true);

    form.patchValue({ daily_cost_id: 2, amount: 0 });
    expect(dailyCostCtrl.hasError('required')).toBe(false);
    expect(amountCtrl.hasError('min')).toBe(true);
    expect(form.invalid).toBe(true);

    form.patchValue({ daily_cost_id: 2, amount: 1 });
    expect(form.valid).toBe(true);
  });

  it('não deve quebrar o effect quando o formulário ainda não existir', () => {
    component['updateCostAssistanceDailyForm'] = undefined as unknown as FormGroup;
    component['isSubmitting'].set(true);

    expect(() => fixture.detectChanges()).not.toThrow();
    expect(component['updateCostAssistanceDailyForm']).toBeUndefined();
  });

  describe('onSubmit()', () => {
    it.each([
      ['cost_assistance_daily sem id', { cost_assistance_daily: { daily_cost_id: 1, amount: 2 } }],
      ['dados sem cost_assistance_daily', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve exibir mensagem de erro quando dailyId estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as CostAssistanceDailyUpdateDialogData | null);
        component['updateCostAssistanceDailyForm'].patchValue({ daily_cost_id: 1, amount: 2 });
        const markAllAsTouchedSpy = vi.spyOn(
          component['updateCostAssistanceDailyForm'],
          'markAllAsTouched'
        );

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador da diária não encontrado.'
        );
        expect(markAllAsTouchedSpy).not.toHaveBeenCalled();
        expect(costAssistanceServiceMock.updateCostAssistanceDaily).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('deve validar o id antes do formulário: sem id e com form inválido exibe apenas a mensagem de id', async () => {
      await createComponent({});
      const markAllAsTouchedSpy = vi.spyOn(
        component['updateCostAssistanceDailyForm'],
        'markAllAsTouched'
      );

      component['onSubmit']();

      expect(component['updateCostAssistanceDailyForm'].invalid).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da diária não encontrado.'
      );
      expect(markAllAsTouchedSpy).not.toHaveBeenCalled();
    });

    it('não deve submeter e deve marcar campos como touched quando formulário for inválido', () => {
      component['updateCostAssistanceDailyForm'].patchValue({ amount: 0 });
      const markAllAsTouchedSpy = vi.spyOn(
        component['updateCostAssistanceDailyForm'],
        'markAllAsTouched'
      );

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(component['updateCostAssistanceDailyForm'].get('amount')?.touched).toBe(true);
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
      expect(costAssistanceServiceMock.updateCostAssistanceDaily).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.updateCostAssistanceDaily.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(costAssistanceServiceMock.updateCostAssistanceDaily).toHaveBeenCalledTimes(1);
    });

    it('deve desabilitar form durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      component['updateCostAssistanceDailyForm'].patchValue({ daily_cost_id: 2, amount: 5 });
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.updateCostAssistanceDaily.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['updateCostAssistanceDailyForm'].disabled).toBe(true);
      expect(costAssistanceServiceMock.updateCostAssistanceDaily).toHaveBeenCalledWith(99, {
        daily_cost_id: 2,
        amount: 5,
      });

      response$.next({ message: 'Diária atualizada pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateCostAssistanceDailyForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária atualizada pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      costAssistanceServiceMock.updateCostAssistanceDaily.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(costAssistanceServiceMock.updateCostAssistanceDaily).toHaveBeenCalledWith(99, {
        daily_cost_id: 1,
        amount: 2,
      });
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária atualizada com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      costAssistanceServiceMock.updateCostAssistanceDaily
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Limite de diárias excedido.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Limite de diárias excedido.');
      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateCostAssistanceDailyForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao atualizar a diária.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao atualizar a diária.'
      );
      expect(costAssistanceServiceMock.updateCostAssistanceDaily).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});