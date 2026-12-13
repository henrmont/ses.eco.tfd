// src/app/tfd/components/payments/patient-request-undo/patient-request-undo.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { Professionals } from '../../../enums/professionals';
import { PatientRequest } from '../../../models/patient-request.model';
import { PaymentService } from '../../../services/payment.service';
import { PatientRequestUndoComponent } from './patient-request-undo.component';

interface PatientRequestUndoDialogData {
  patient_request?: PatientRequest;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestUndoComponent (payments)', () => {
  let component: PatientRequestUndoComponent;
  let fixture: ComponentFixture<PatientRequestUndoComponent>;

  let channelInstance: MockBroadcastChannel;
  let paymentServiceMock: {
    undoPatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const FALLBACK = 'Não informado';

  const baseDialogData: PatientRequestUndoDialogData = {
    patient_request: {
      id: 77,
      report: {
        patient_care: {
          user: { professional: { name: '  Carla Cadastro  ' } },
        },
      },
      owner_professional: { name: 'Otávio Administrativo' },
      social_professional: { name: 'Sara Social' },
      medical_professional: { name: 'Dr. Marcos' },
      travel_professional: { name: 'Paula Passagem' },
      cost_assistance_professional: { name: 'Ana Ajuda' },
    } as unknown as PatientRequest,
  };

  async function createComponent(dialogData: PatientRequestUndoDialogData | null): Promise<void> {
    channelInstance = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelInstance;
      })
    );

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestUndoComponent],
        providers: [
          { provide: PaymentService, useValue: paymentServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestUndoComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestUndoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Preenche o formulário com valores válidos. */
  function fillValidForm(to = 'cost_assistance', reason = 'Documentação incompleta'): void {
    component['undoForm'].patchValue({ to, reason });
  }

  beforeEach(async () => {
    paymentServiceMock = {
      undoPatientRequest: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e iniciar o formulário vazio e inválido', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-payments-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['undoForm'].getRawValue()).toEqual({ to: '', reason: '' });
    expect(component['undoForm'].invalid).toBe(true);
    expect(component['undoForm'].enabled).toBe(true);
  });

  it('deve expor o mapeamento de mensagens de erro', () => {
    expect(component['errorMessages']).toEqual({
      to: [{ type: 'required', message: 'A definição do setor de destino é obrigatória.' }],
      reason: [{ type: 'required', message: 'A justificativa do retorno é obrigatória.' }],
    });
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('destinationOptions()', () => {
    it('deve montar as 6 opções de destino com o nome (trim) de cada profissional', () => {
      expect(component['destinationOptions']()).toEqual([
        { value: 'user', label: `${Professionals.CADASTRO} (Carla Cadastro)` },
        { value: 'owner', label: `${Professionals.ADMINISTRATIVO} (Otávio Administrativo)` },
        { value: 'social', label: `${Professionals.ASSISTENTE_SOCIAL} (Sara Social)` },
        { value: 'medical', label: `${Professionals.MEDICO} (Dr. Marcos)` },
        { value: 'travel', label: `${Professionals.PASSAGEM} (Paula Passagem)` },
        { value: 'cost_assistance', label: `${Professionals.AJUDA_DE_CUSTO} (Ana Ajuda)` },
      ]);
    });

    it('deve usar "Não informado" para todos os profissionais ausentes', async () => {
      await createComponent({ patient_request: { id: 77 } as PatientRequest });

      expect(component['destinationOptions']()).toEqual([
        { value: 'user', label: `${Professionals.CADASTRO} (${FALLBACK})` },
        { value: 'owner', label: `${Professionals.ADMINISTRATIVO} (${FALLBACK})` },
        { value: 'social', label: `${Professionals.ASSISTENTE_SOCIAL} (${FALLBACK})` },
        { value: 'medical', label: `${Professionals.MEDICO} (${FALLBACK})` },
        { value: 'travel', label: `${Professionals.PASSAGEM} (${FALLBACK})` },
        { value: 'cost_assistance', label: `${Professionals.AJUDA_DE_CUSTO} (${FALLBACK})` },
      ]);
    });

    it.each([
      ['report ausente', {}],
      ['patient_care ausente', { report: {} }],
      ['user ausente', { report: { patient_care: {} } }],
      ['professional ausente', { report: { patient_care: { user: {} } } }],
      ['name ausente', { report: { patient_care: { user: { professional: {} } } } }],
      ['name vazio', { report: { patient_care: { user: { professional: { name: '' } } } } }],
      ['name só com espaços', { report: { patient_care: { user: { professional: { name: '   ' } } } } }],
    ])('deve usar o fallback no destino de cadastro quando %s', async (_label, partial) => {
      await createComponent({ patient_request: { id: 77, ...partial } as unknown as PatientRequest });

      expect(component['destinationOptions']()[0]).toEqual({
        value: 'user',
        label: `${Professionals.CADASTRO} (${FALLBACK})`,
      });
    });

    it.each([
      ['owner_professional', 1, Professionals.ADMINISTRATIVO],
      ['social_professional', 2, Professionals.ASSISTENTE_SOCIAL],
      ['medical_professional', 3, Professionals.MEDICO],
      ['travel_professional', 4, Professionals.PASSAGEM],
      ['cost_assistance_professional', 5, Professionals.AJUDA_DE_CUSTO],
    ])(
      'deve usar o fallback quando %s vier sem nome, vazio ou só com espaços',
      async (field, index, professionalLabel) => {
        for (const professional of [{}, { name: '' }, { name: '   ' }]) {
          await createComponent({
            patient_request: {
              ...baseDialogData.patient_request,
              [field]: professional,
            } as unknown as PatientRequest,
          });

          expect(component['destinationOptions']()[index as number].label).toBe(
            `${professionalLabel} (${FALLBACK})`
          );
        }
      }
    );

    it.each([
      ['dados sem patient_request', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve retornar lista vazia quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as PatientRequestUndoDialogData | null);

      expect(component['destinationOptions']()).toEqual([]);
    });
  });

  it('deve validar os campos obrigatórios to e reason', () => {
    const form = component['undoForm'];

    expect(form.controls.to.hasError('required')).toBe(true);
    expect(form.controls.reason.hasError('required')).toBe(true);

    form.patchValue({ to: 'social' });
    expect(form.controls.to.hasError('required')).toBe(false);
    expect(form.invalid).toBe(true);

    form.patchValue({ reason: 'Justificativa' });
    expect(form.valid).toBe(true);
  });

  it('deve desabilitar o formulário durante a submissão e reabilitar ao final (effect)', () => {
    component['isSubmitting'].set(true);
    fixture.detectChanges();
    expect(component['undoForm'].disabled).toBe(true);

    component['isSubmitting'].set(false);
    fixture.detectChanges();
    expect(component['undoForm'].enabled).toBe(true);
  });

  describe('onSubmit()', () => {
    it('não deve submeter e deve marcar campos como touched quando formulário for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(component['undoForm'], 'markAllAsTouched');

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(component['undoForm'].controls.reason.touched).toBe(true);
      expect(paymentServiceMock.undoPatientRequest).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it.each([
      ['patient_request sem id', { patient_request: {} as PatientRequest }],
      ['dados sem patient_request', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve exibir mensagem de erro quando o id estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as PatientRequestUndoDialogData | null);
        fillValidForm();

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador da solicitação inválido.'
        );
        expect(paymentServiceMock.undoPatientRequest).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo (checagem antes da validação)', () => {
      fillValidForm();
      paymentServiceMock.undoPatientRequest.mockReturnValueOnce(new Subject<ApiResponse>());

      component['onSubmit']();
      expect(component['isSubmitting']()).toBe(true);

      const markAllAsTouchedSpy = vi.spyOn(component['undoForm'], 'markAllAsTouched');
      component['undoForm'].patchValue({ reason: '' });
      component['onSubmit']();

      expect(markAllAsTouchedSpy).not.toHaveBeenCalled();
      expect(paymentServiceMock.undoPatientRequest).toHaveBeenCalledTimes(1);
    });

    it('deve desabilitar form durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      fillValidForm('travel', 'Passagem com data incorreta');
      const response$ = new Subject<ApiResponse>();
      paymentServiceMock.undoPatientRequest.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['undoForm'].disabled).toBe(true);
      expect(paymentServiceMock.undoPatientRequest).toHaveBeenCalledWith(77, {
        to: 'travel',
        reason: 'Passagem com data incorreta',
      });

      response$.next({ message: 'Solicitação devolvida pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['undoForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação devolvida pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      fillValidForm();
      paymentServiceMock.undoPatientRequest.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação devolvida com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      fillValidForm();
      paymentServiceMock.undoPatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Destino indisponível para devolução.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Destino indisponível para devolução.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(component['undoForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar devolver a solicitação.'
      );

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar devolver a solicitação.'
      );
      expect(paymentServiceMock.undoPatientRequest).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});