// cost-assistance-daily-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { DailyCost } from '../../../models/daily-cost.model';
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { CostAssistanceDailyCreateComponent } from './cost-assistance-daily-create.component';

interface CostAssistanceDailyCreateDialogData {
  cost_assistance?: PatientRequestCostAssistance;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('CostAssistanceDailyCreateComponent', () => {
  let component: CostAssistanceDailyCreateComponent;
  let fixture: ComponentFixture<CostAssistanceDailyCreateComponent>;

  let channelInstance: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    getDailyCosts: ReturnType<typeof vi.fn>;
    createCostAssistanceDaily: ReturnType<typeof vi.fn>;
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

  const baseDialogData: CostAssistanceDailyCreateDialogData = {
    cost_assistance: { id: 55 } as unknown as PatientRequestCostAssistance,
  };

  async function createComponent(
    dialogData: CostAssistanceDailyCreateDialogData | null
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
        imports: [CostAssistanceDailyCreateComponent],
        providers: [
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(CostAssistanceDailyCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(CostAssistanceDailyCreateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Preenche o formulário com valores válidos. */
  function fillValidForm(dailyCostId = 1, amount = 2): void {
    component['createCostAssistanceDailyForm'].patchValue({
      daily_cost_id: dailyCostId,
      amount,
    });
  }

  beforeEach(async () => {
    costAssistanceServiceMock = {
      getDailyCosts: vi.fn().mockReturnValue(of(mockDailyCosts)),
      createCostAssistanceDaily: vi.fn(),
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
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(costAssistanceServiceMock.getDailyCosts).toHaveBeenCalledTimes(1);
    expect(component['isLoadingOptions']()).toBe(false);
    expect(component['isSubmitting']()).toBe(false);
    expect(component['dailyCostsOptions']()).toEqual(mockDailyCosts);
    expect(component['costAssistanceId']()).toBe(55);
    expect(component['createCostAssistanceDailyForm']).toBeDefined();
    expect(component['createCostAssistanceDailyForm'].getRawValue()).toEqual({
      daily_cost_id: null,
      amount: null,
    });
    expect(component['createCostAssistanceDailyForm'].invalid).toBe(true);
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

  it.each([
    ['cost_assistance sem id', { cost_assistance: {} as PatientRequestCostAssistance }],
    ['dados sem cost_assistance', {}],
    ['MAT_DIALOG_DATA nulo', null],
  ])('deve retornar costAssistanceId nulo quando %s', async (_label, dialogData) => {
    await createComponent(dialogData as CostAssistanceDailyCreateDialogData | null);
    expect(component['costAssistanceId']()).toBeNull();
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
    const form = component['createCostAssistanceDailyForm'];
    const dailyCostCtrl = form.get('daily_cost_id')!;
    const amountCtrl = form.get('amount')!;

    expect(dailyCostCtrl.hasError('required')).toBe(true);
    expect(amountCtrl.hasError('required')).toBe(true);

    form.patchValue({ daily_cost_id: 1, amount: 0 });
    expect(dailyCostCtrl.hasError('required')).toBe(false);
    expect(amountCtrl.hasError('min')).toBe(true);
    expect(form.invalid).toBe(true);

    form.patchValue({ daily_cost_id: 1, amount: 1 });
    expect(amountCtrl.hasError('min')).toBe(false);
    expect(form.valid).toBe(true);
  });

  it('não deve quebrar o effect quando o formulário ainda não existir', () => {
    component['createCostAssistanceDailyForm'] = undefined as unknown as FormGroup;
    component['isSubmitting'].set(true);

    expect(() => fixture.detectChanges()).not.toThrow();
    expect(component['createCostAssistanceDailyForm']).toBeUndefined();
  });

  describe('onSubmit()', () => {
    it('não deve submeter e deve marcar campos como touched quando formulário for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(
        component['createCostAssistanceDailyForm'],
        'markAllAsTouched'
      );

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(component['createCostAssistanceDailyForm'].get('amount')?.touched).toBe(true);
      expect(costAssistanceServiceMock.createCostAssistanceDaily).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it.each([
      ['cost_assistance sem id', { cost_assistance: {} as PatientRequestCostAssistance }],
      ['dados sem cost_assistance', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve marcar campos como touched quando costAssistanceId estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as CostAssistanceDailyCreateDialogData | null);
        fillValidForm();
        const markAllAsTouchedSpy = vi.spyOn(
          component['createCostAssistanceDailyForm'],
          'markAllAsTouched'
        );

        component['onSubmit']();

        expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
        expect(costAssistanceServiceMock.createCostAssistanceDaily).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      fillValidForm();
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.createCostAssistanceDaily.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(costAssistanceServiceMock.createCostAssistanceDaily).toHaveBeenCalledTimes(1);
    });

    it('deve desabilitar form durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      fillValidForm(1, 3);
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.createCostAssistanceDaily.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['createCostAssistanceDailyForm'].disabled).toBe(true);
      expect(costAssistanceServiceMock.createCostAssistanceDaily).toHaveBeenCalledWith(55, {
        daily_cost_id: 1,
        amount: 3,
      });

      response$.next({ message: 'Diária vinculada pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['createCostAssistanceDailyForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária vinculada pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      fillValidForm(2, 1);
      costAssistanceServiceMock.createCostAssistanceDaily.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária adicionada com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      fillValidForm();
      costAssistanceServiceMock.createCostAssistanceDaily
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Limite de diárias excedido.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Limite de diárias excedido.');
      expect(component['isSubmitting']()).toBe(false);
      expect(component['createCostAssistanceDailyForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao vincular a diária.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao vincular a diária.'
      );
      expect(costAssistanceServiceMock.createCostAssistanceDaily).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});