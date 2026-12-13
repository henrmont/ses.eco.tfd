// patient-request-cost-assistance-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { PatientRequestCostAssistanceDeleteComponent } from './patient-request-cost-assistance-delete.component';

interface PatientRequestCostAssistanceDeleteDialogData {
  cost_assistance?: PatientRequestCostAssistance;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestCostAssistanceDeleteComponent', () => {
  let component: PatientRequestCostAssistanceDeleteComponent;
  let fixture: ComponentFixture<PatientRequestCostAssistanceDeleteComponent>;

  let channelInstance: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    deleteCostAssistance: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestCostAssistanceDeleteDialogData = {
    cost_assistance: {
      id: 99,
      name: 'Ajuda de custo Janeiro',
    } as unknown as PatientRequestCostAssistance,
  };

  async function createComponent(
    dialogData: PatientRequestCostAssistanceDeleteDialogData | null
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
        imports: [PatientRequestCostAssistanceDeleteComponent],
        providers: [
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestCostAssistanceDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestCostAssistanceDeleteComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    costAssistanceServiceMock = {
      deleteCostAssistance: vi.fn(),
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
    expect(component['costAssistanceId']()).toBe(99);
    expect(component['costAssistanceName']()).toBe('Ajuda de custo Janeiro');
    expect(costAssistanceServiceMock.deleteCostAssistance).not.toHaveBeenCalled();
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('costAssistanceName()', () => {
    it.each([
      ['name nulo', { cost_assistance: { id: 1, name: null } }],
      ['name ausente', { cost_assistance: { id: 1 } }],
      ['dados sem cost_assistance', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve usar o nome padrão quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as PatientRequestCostAssistanceDeleteDialogData | null);
      expect(component['costAssistanceName']()).toBe('Não informado');
    });

    it.each([
      ['string vazia', ''],
      ['nome com espaços nas bordas', '  Ajuda  '],
    ])(
      'deve manter o valor original quando %s, pois o fallback usa ?? (sem trim)',
      async (_label, name) => {
        await createComponent({
          cost_assistance: { id: 1, name } as unknown as PatientRequestCostAssistance,
        });
        expect(component['costAssistanceName']()).toBe(name);
      }
    );
  });

  describe('onSubmit()', () => {
    it.each([
      ['cost_assistance sem id', { cost_assistance: {} as PatientRequestCostAssistance }],
      ['dados sem cost_assistance', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve exibir mensagem de erro quando costAssistanceId estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as PatientRequestCostAssistanceDeleteDialogData | null);

        component['onSubmit']();

        expect(component['costAssistanceId']()).toBeNull();
        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador da ajuda de custo não encontrado.'
        );
        expect(costAssistanceServiceMock.deleteCostAssistance).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(channelInstance.postMessage).not.toHaveBeenCalled();
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.deleteCostAssistance.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(costAssistanceServiceMock.deleteCostAssistance).toHaveBeenCalledTimes(1);
    });

    it('deve marcar submissão durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.deleteCostAssistance.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(costAssistanceServiceMock.deleteCostAssistance).toHaveBeenCalledWith(99);
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      response$.next({ message: 'Ajuda de custo removida pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Ajuda de custo removida pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      costAssistanceServiceMock.deleteCostAssistance.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Ajuda de custo removida com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e liberar nova submissão em caso de falha', () => {
      costAssistanceServiceMock.deleteCostAssistance
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Ajuda de custo possui diárias vinculadas.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Ajuda de custo possui diárias vinculadas.');
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao tentar remover a ajuda de custo.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao tentar remover a ajuda de custo.'
      );
      expect(costAssistanceServiceMock.deleteCostAssistance).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});