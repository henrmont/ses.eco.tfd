// cost-assistance-daily-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { CostAssistanceDaily } from '../../../models/cost-assistance-daily.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { CostAssistanceDailyDeleteComponent } from './cost-assistance-daily-delete.component';

interface CostAssistanceDailyDeleteDialogData {
  cost_assistance_daily?: CostAssistanceDaily;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('CostAssistanceDailyDeleteComponent', () => {
  let component: CostAssistanceDailyDeleteComponent;
  let fixture: ComponentFixture<CostAssistanceDailyDeleteComponent>;

  let channelInstance: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    deleteCostAssistanceDaily: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: CostAssistanceDailyDeleteDialogData = {
    cost_assistance_daily: {
      id: 99,
      amount: 2,
      daily_cost: { id: 1, name: 'Diária Completa', value: 150 },
    } as unknown as CostAssistanceDaily,
  };

  async function createComponent(
    dialogData: CostAssistanceDailyDeleteDialogData | null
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
        imports: [CostAssistanceDailyDeleteComponent],
        providers: [
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(CostAssistanceDailyDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(CostAssistanceDailyDeleteComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    costAssistanceServiceMock = {
      deleteCostAssistanceDaily: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e iniciar sem submissão em andamento', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['dailyId']()).toBe(99);
    expect(component['dailyName']()).toBe('Diária Completa');
    expect(costAssistanceServiceMock.deleteCostAssistanceDaily).not.toHaveBeenCalled();
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('dailyName()', () => {
    it.each([
      ['name nulo', { cost_assistance_daily: { id: 1, daily_cost: { name: null } } }],
      ['name ausente', { cost_assistance_daily: { id: 1, daily_cost: {} } }],
      ['daily_cost ausente', { cost_assistance_daily: { id: 1 } }],
      ['dados sem cost_assistance_daily', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve usar o nome padrão quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as CostAssistanceDailyDeleteDialogData | null);
      expect(component['dailyName']()).toBe('Não informado');
    });

    it('deve manter string vazia, pois o fallback usa ?? (apenas null/undefined)', async () => {
      await createComponent({
        cost_assistance_daily: {
          id: 1,
          daily_cost: { name: '' },
        } as unknown as CostAssistanceDaily,
      });

      expect(component['dailyName']()).toBe('');
    });
  });

  describe('onSubmit()', () => {
    it.each([
      ['cost_assistance_daily sem id', { cost_assistance_daily: {} as CostAssistanceDaily }],
      ['dados sem cost_assistance_daily', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve exibir mensagem de erro quando dailyId estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as CostAssistanceDailyDeleteDialogData | null);

        component['onSubmit']();

        expect(component['dailyId']()).toBeNull();
        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador da diária não encontrado.'
        );
        expect(costAssistanceServiceMock.deleteCostAssistanceDaily).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(channelInstance.postMessage).not.toHaveBeenCalled();
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.deleteCostAssistanceDaily.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(costAssistanceServiceMock.deleteCostAssistanceDaily).toHaveBeenCalledTimes(1);
    });

    it('deve marcar submissão durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.deleteCostAssistanceDaily.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(costAssistanceServiceMock.deleteCostAssistanceDaily).toHaveBeenCalledWith(99);
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      response$.next({ message: 'Diária removida pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária removida pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      costAssistanceServiceMock.deleteCostAssistanceDaily.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária removida com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e liberar nova submissão em caso de falha', () => {
      costAssistanceServiceMock.deleteCostAssistanceDaily
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Diária vinculada a pagamento.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Diária vinculada a pagamento.');
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao tentar remover a diária.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao tentar remover a diária.'
      );
      expect(costAssistanceServiceMock.deleteCostAssistanceDaily).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});