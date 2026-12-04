// src/app/tfd/components/patient-request-cost-assistances/patient-request-cost-assistance-create/patient-request-cost-assistance-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestCostAssistanceCreateComponent,
  PatientRequestCostAssistanceCreateDialogData,
} from './patient-request-cost-assistance-create.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestCostAssistanceCreateComponent', () => {
  let component: PatientRequestCostAssistanceCreateComponent;
  let fixture: ComponentFixture<PatientRequestCostAssistanceCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    createCostAssistance: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestCostAssistanceCreateDialogData = {
    patient_request: {
      id: 33,
      has_initial_cost_assistance: false,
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
    dialogData: PatientRequestCostAssistanceCreateDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestCostAssistanceCreateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestCostAssistanceCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestCostAssistanceCreateComponent);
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
      createCostAssistance: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel, inicializar formulário e extrair passageiros únicos', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(component['createCostAssistanceForm']).toBeDefined();
    expect(component['hasInitialCostAssistance']()).toBe(false);
    expect(component['costAssistanceType']()).toBe('Inicial');
    expect(component['createCostAssistanceForm'].get('type')?.value).toBe('Inicial');
    expect(component['createCostAssistanceForm'].get('type')?.disabled).toBe(true);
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

  it('deve definir tipo como "Complemento" quando has_initial_cost_assistance for verdadeiro', async () => {
    await createComponent({
      patient_request: {
        id: 33,
        has_initial_cost_assistance: true,
        travels: [],
      } as unknown as PatientRequest,
    });

    expect(component['hasInitialCostAssistance']()).toBe(true);
    expect(component['costAssistanceType']()).toBe('Complemento');
    expect(component['createCostAssistanceForm'].get('type')?.value).toBe('Complemento');
    expect(component['passengersOptions']()).toEqual([]);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('não deve chamar createCostAssistance quando formulário for inválido ou requestId estiver ausente', async () => {
      component['onSubmit']();
      expect(costAssistanceServiceMock.createCostAssistance).not.toHaveBeenCalled();
      expect(component['createCostAssistanceForm'].get('name')?.touched).toBe(true);

      await createComponent(null);
      component['createCostAssistanceForm'].patchValue({ name: 'Ajuda Inicial' });
      component['onSubmit']();
      expect(costAssistanceServiceMock.createCostAssistance).not.toHaveBeenCalled();
    });

    it('deve desabilitar formulário durante envio, enviar getRawValue, atualizar estado, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.createCostAssistance.mockReturnValue(pending$.asObservable());

      component['createCostAssistanceForm'].patchValue({
        name: 'Ajuda de Custo 01',
        passenger_id: 501,
        bank: 'Banco do Brasil',
        agency: '1234-5',
        account: '98765-4',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['createCostAssistanceForm'].disabled).toBe(true);
      expect(costAssistanceServiceMock.createCostAssistance).toHaveBeenCalledWith(33, {
        name: 'Ajuda de Custo 01',
        type: 'Inicial',
        passenger_id: 501,
        bank: 'Banco do Brasil',
        agency: '1234-5',
        account: '98765-4',
      });

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(costAssistanceServiceMock.createCostAssistance).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Ajuda cadastrada!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['hasInitialCostAssistance']()).toBe(true);
      expect(component['costAssistanceType']()).toBe('Complemento');
      expect(component['createCostAssistanceForm'].enabled).toBe(true);
      expect(component['createCostAssistanceForm'].get('type')?.disabled).toBe(true);
      expect(component['createCostAssistanceForm'].get('type')?.value).toBe('Complemento');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Ajuda cadastrada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      costAssistanceServiceMock.createCostAssistance.mockReturnValue(of({} as ApiResponse));

      component['createCostAssistanceForm'].patchValue({ name: 'Ajuda Padrão' });
      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ajuda de custo criada com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      component['createCostAssistanceForm'].patchValue({ name: 'Ajuda com Erro' });

      costAssistanceServiceMock.createCostAssistance.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Já existe ajuda de custo ativa.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Já existe ajuda de custo ativa.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      costAssistanceServiceMock.createCostAssistance.mockReturnValueOnce(
        throwError(() => new Error('Erro inesperado'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao criar a ajuda de custo.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});