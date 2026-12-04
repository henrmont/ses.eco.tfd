// src/app/tfd/components/patient-request-cost-assistances/patient-request-cost-assistance-update/patient-request-cost-assistance-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestCostAssistanceUpdateComponent,
  PatientRequestCostAssistanceUpdateDialogData,
} from './patient-request-cost-assistance-update.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestCostAssistanceUpdateComponent', () => {
  let component: PatientRequestCostAssistanceUpdateComponent;
  let fixture: ComponentFixture<PatientRequestCostAssistanceUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    updateCostAssistance: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestCostAssistanceUpdateDialogData = {
    cost_assistance: {
      id: 77,
      name: 'Ajuda Inicial',
      type: 'Inicial',
      passenger_id: 501,
      bank: 'Banco do Brasil',
      agency: '1234-5',
      account: '98765-4',
    } as unknown as PatientRequestCostAssistance,
    patient_request: {
      id: 33,
      travels: [
        {
          passengers: [
            {
              id: 501,
              is_patient: true,
              patient: { id: 10, name: 'João Paciente' },
            },
            {
              id: 502,
              is_patient: false,
              escort: { id: 20, full_name: 'Maria Acompanhante' },
            },
            {
              id: 503,
              is_patient: true,
              patient: { id: 10, name: 'João Paciente Duplicado' },
            },
            {
              id: 504,
              is_patient: false,
              escort: { id: 21 },
            },
          ],
        },
      ],
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestCostAssistanceUpdateDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestCostAssistanceUpdateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestCostAssistanceUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestCostAssistanceUpdateComponent);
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
      updateCostAssistance: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel, preencher formulário e extrair passageiros únicos', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(component['updateCostAssistanceForm']).toBeDefined();
    expect(component['updateCostAssistanceForm'].getRawValue()).toEqual({
      name: 'Ajuda Inicial',
      type: 'Inicial',
      passenger_id: 501,
      bank: 'Banco do Brasil',
      agency: '1234-5',
      account: '98765-4',
    });
    expect(component['updateCostAssistanceForm'].get('type')?.disabled).toBe(true);
    expect(component['passengersOptions']()).toEqual([
      {
        id: 501,
        name: 'João Paciente',
        isPatient: true,
        typeLabel: 'Paciente',
      },
      {
        id: 502,
        name: 'Maria Acompanhante',
        isPatient: false,
        typeLabel: 'Acompanhante',
      },
      {
        id: 504,
        name: 'Passageiro 21',
        isPatient: false,
        typeLabel: 'Acompanhante',
      },
    ]);
  });

  it('deve buscar viagens de cost_assistance.patient_request quando patient_request direto não vier', async () => {
    await createComponent({
      cost_assistance: {
        id: 77,
        name: 'Ajuda Complemento',
        type: 'Complemento',
        patient_request: {
          travels: [
            {
              passengers: [
                {
                  id: 601,
                  is_patient: true,
                  patient: { id: 15, name: 'Pedro Paciente' },
                },
              ],
            },
          ],
        },
      } as unknown as PatientRequestCostAssistance,
    });

    expect(component['updateCostAssistanceForm'].getRawValue()).toEqual({
      name: 'Ajuda Complemento',
      type: 'Complemento',
      passenger_id: null,
      bank: null,
      agency: null,
      account: null,
    });
    expect(component['passengersOptions']()).toEqual([
      {
        id: 601,
        name: 'Pedro Paciente',
        isPatient: true,
        typeLabel: 'Paciente',
      },
    ]);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('deve exibir mensagem e não chamar updateCostAssistance quando costAssistanceId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(costAssistanceServiceMock.updateCostAssistance).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da ajuda de custo não encontrado.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve chamar updateCostAssistance e deve marcar campos como tocados quando formulário for inválido', () => {
      component['updateCostAssistanceForm'].patchValue({ name: null });

      component['onSubmit']();

      expect(costAssistanceServiceMock.updateCostAssistance).not.toHaveBeenCalled();
      expect(component['updateCostAssistanceForm'].get('name')?.touched).toBe(true);
    });

    it('deve desabilitar formulário durante envio, enviar getRawValue, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.updateCostAssistance.mockReturnValue(pending$.asObservable());

      component['updateCostAssistanceForm'].patchValue({
        name: 'Ajuda Atualizada',
        passenger_id: 502,
        bank: 'Caixa',
        agency: '0001',
        account: '11111-2',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['updateCostAssistanceForm'].disabled).toBe(true);
      expect(costAssistanceServiceMock.updateCostAssistance).toHaveBeenCalledWith(77, {
        name: 'Ajuda Atualizada',
        type: 'Inicial',
        passenger_id: 502,
        bank: 'Caixa',
        agency: '0001',
        account: '11111-2',
      });

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(costAssistanceServiceMock.updateCostAssistance).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Ajuda alterada!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateCostAssistanceForm'].enabled).toBe(true);
      expect(component['updateCostAssistanceForm'].get('type')?.disabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Ajuda alterada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      costAssistanceServiceMock.updateCostAssistance.mockReturnValue(of({} as ApiResponse));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ajuda de custo atualizada com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      costAssistanceServiceMock.updateCostAssistance.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Dados bancários inválidos.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Dados bancários inválidos.');
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      costAssistanceServiceMock.updateCostAssistance.mockReturnValueOnce(
        throwError(() => new Error('Erro inesperado'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao atualizar a ajuda de custo.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});