// patient-request-cost-assistance-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { PatientRequestCostAssistanceCreateComponent } from './patient-request-cost-assistance-create.component';

interface PatientRequestCostAssistanceCreateDialogData {
  patient_request?: PatientRequest;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestCostAssistanceCreateComponent', () => {
  let component: PatientRequestCostAssistanceCreateComponent;
  let fixture: ComponentFixture<PatientRequestCostAssistanceCreateComponent>;

  let channelInstance: MockBroadcastChannel;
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
      id: 77,
      has_initial_cost_assistance: false,
      travels: [
        {
          passengers: [
            { id: 1, is_patient: true, patient: { id: 10, name: 'Maria da Silva' } },
            { id: 2, is_patient: false, escort: { id: 20, name: 'João Souza' } },
          ],
        },
      ],
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestCostAssistanceCreateDialogData | null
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
        imports: [PatientRequestCostAssistanceCreateComponent],
        providers: [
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

  /** Cria o componente com uma lista de passageiros em uma única viagem. */
  async function createWithPassengers(passengers: unknown[]): Promise<void> {
    await createComponent({
      patient_request: { id: 77, travels: [{ passengers }] } as unknown as PatientRequest,
    });
  }

  /** Preenche o formulário com valores válidos. */
  function fillValidForm(): void {
    component['createCostAssistanceForm'].patchValue({
      name: 'Ajuda de custo Janeiro',
      passenger_id: 1,
      bank: '001',
      agency: '1234',
      account: '56789-0',
    });
  }

  beforeEach(async () => {
    costAssistanceServiceMock = {
      createCostAssistance: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel, iniciar o formulário e extrair passageiros no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['patientRequestId']()).toBe(77);
    expect(component['hasInitialCostAssistance']()).toBe(false);
    expect(component['costAssistanceType']()).toBe('Inicial');

    const form = component['createCostAssistanceForm'];
    expect(form.getRawValue()).toEqual({
      name: null,
      type: 'Inicial',
      passenger_id: null,
      bank: null,
      agency: null,
      account: null,
    });
    expect(form.get('type')?.disabled).toBe(true);
    expect(form.invalid).toBe(true);

    expect(component['passengersOptions']()).toEqual([
      { id: 1, name: 'Maria da Silva', isPatient: true, typeLabel: 'Paciente' },
      { id: 2, name: 'João Souza', isPatient: false, typeLabel: 'Acompanhante' },
    ]);
  });

  it('deve expor o mapeamento de mensagens de erro', () => {
    expect(component['errorMessages']).toEqual({
      name: [{ type: 'required', message: 'O nome da ajuda de custo é obrigatório.' }],
      type: [{ type: 'required', message: 'O tipo da ajuda de custo é obrigatório.' }],
      passenger_id: [],
      bank: [],
      agency: [],
      account: [],
    });
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('tipo da ajuda de custo', () => {
    it.each([
      ['true', true],
      ['1', 1],
    ])(
      'deve iniciar como "Complemento" quando has_initial_cost_assistance for %s',
      async (_label, value) => {
        await createComponent({
          patient_request: { id: 77, has_initial_cost_assistance: value } as unknown as PatientRequest,
        });

        expect(component['hasInitialCostAssistance']()).toBe(true);
        expect(component['costAssistanceType']()).toBe('Complemento');
        expect(component['createCostAssistanceForm'].get('type')?.value).toBe('Complemento');
      }
    );

    it.each([
      ['dados sem patient_request', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve iniciar como "Inicial" e sem id quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as PatientRequestCostAssistanceCreateDialogData | null);

      expect(component['patientRequestId']()).toBeNull();
      expect(component['hasInitialCostAssistance']()).toBe(false);
      expect(component['costAssistanceType']()).toBe('Inicial');
      expect(component['passengersOptions']()).toEqual([]);
    });

    it('deve sincronizar o campo type e mantê-lo desabilitado quando hasInitialCostAssistance mudar', () => {
      component['hasInitialCostAssistance'].set(true);
      fixture.detectChanges();

      const typeCtrl = component['createCostAssistanceForm'].get('type')!;
      expect(component['costAssistanceType']()).toBe('Complemento');
      expect(typeCtrl.value).toBe('Complemento');
      expect(typeCtrl.disabled).toBe(true);
      expect(component['createCostAssistanceForm'].get('name')?.enabled).toBe(true);
    });
  });

  describe('effect de habilitação do formulário', () => {
    it('não deve quebrar quando o formulário ainda não existir', () => {
      component['createCostAssistanceForm'] = undefined as unknown as FormGroup;
      component['isSubmitting'].set(true);

      expect(() => fixture.detectChanges()).not.toThrow();
      expect(component['createCostAssistanceForm']).toBeUndefined();
    });

    it('não deve quebrar quando o controle type não existir no formulário', () => {
      component['createCostAssistanceForm'].removeControl('type');

      component['isSubmitting'].set(true);
      fixture.detectChanges();
      expect(component['createCostAssistanceForm'].disabled).toBe(true);

      component['isSubmitting'].set(false);
      expect(() => fixture.detectChanges()).not.toThrow();
      expect(component['createCostAssistanceForm'].enabled).toBe(true);
    });
  });

  describe('extração de passageiros', () => {
    it('deve usar o próprio item como entidade quando paciente não tiver o objeto patient', async () => {
      await createWithPassengers([{ id: 5, is_patient: true, name: 'Paciente Direto' }]);

      expect(component['passengersOptions']()).toEqual([
        { id: 5, name: 'Paciente Direto', isPatient: true, typeLabel: 'Paciente' },
      ]);
    });

    it('deve usar full_name e depois o fallback "Passageiro <id>" quando não houver name', async () => {
      await createWithPassengers([
        { id: 1, is_patient: true, patient: { id: 10, full_name: 'Maria Completa' } },
        { id: 2, is_patient: false, escort: { id: 20 } },
      ]);

      expect(component['passengersOptions']()).toEqual([
        { id: 1, name: 'Maria Completa', isPatient: true, typeLabel: 'Paciente' },
        { id: 2, name: 'Passageiro 20', isPatient: false, typeLabel: 'Acompanhante' },
      ]);
    });

    it('deve desduplicar passageiros repetidos entre viagens mantendo o primeiro encontrado', async () => {
      await createComponent({
        patient_request: {
          id: 77,
          travels: [
            {
              passengers: [
                { id: 1, is_patient: true, patient: { id: 10, name: 'Maria (ida)' } },
                { id: 2, is_patient: false, escort: { id: 20, name: 'João (ida)' } },
              ],
            },
            {
              passengers: [
                { id: 3, is_patient: true, patient: { id: 10, name: 'Maria (volta)' } },
                { id: 4, is_patient: false, escort: { id: 20, name: 'João (volta)' } },
              ],
            },
          ],
        } as unknown as PatientRequest,
      });

      expect(component['passengersOptions']()).toEqual([
        { id: 1, name: 'Maria (ida)', isPatient: true, typeLabel: 'Paciente' },
        { id: 2, name: 'João (ida)', isPatient: false, typeLabel: 'Acompanhante' },
      ]);
    });

    it('deve diferenciar paciente e acompanhante com o mesmo id de entidade', async () => {
      await createWithPassengers([
        { id: 1, is_patient: true, patient: { id: 10, name: 'Paciente 10' } },
        { id: 2, is_patient: false, escort: { id: 10, name: 'Acompanhante 10' } },
      ]);

      expect(component['passengersOptions']()).toHaveLength(2);
    });

    it('deve ignorar passageiros inválidos (sem entidade, sem id da entidade ou com id do item não numérico)', async () => {
      await createWithPassengers([
        null,
        { id: 1, is_patient: false },
        { id: 2, is_patient: false, escort: {} },
        { id: 3, is_patient: true, patient: { name: 'Sem id' } },
        { id: '4', is_patient: false, escort: { id: 40, name: 'Id string' } },
        { is_patient: false, escort: { id: 50, name: 'Sem id do item' } },
        { id: 6, is_patient: false, escort: { id: 60, name: 'Válido' } },
      ]);

      expect(component['passengersOptions']()).toEqual([
        { id: 6, name: 'Válido', isPatient: false, typeLabel: 'Acompanhante' },
      ]);
    });

    it.each([
      ['travels ausente', { id: 77 }],
      ['travels nulo', { id: 77, travels: null }],
      ['viagem nula', { id: 77, travels: [null] }],
      ['viagem sem passengers', { id: 77, travels: [{}] }],
      ['passengers vazio', { id: 77, travels: [{ passengers: [] }] }],
    ])('deve retornar lista vazia quando %s', async (_label, patientRequest) => {
      await createComponent({ patient_request: patientRequest as unknown as PatientRequest });
      expect(component['passengersOptions']()).toEqual([]);
    });
  });

  it('deve validar o campo obrigatório name e manter type válido mesmo desabilitado', () => {
    const form = component['createCostAssistanceForm'];
    const nameCtrl = form.get('name')!;

    expect(nameCtrl.hasError('required')).toBe(true);
    expect(form.invalid).toBe(true);

    form.patchValue({ name: 'Ajuda de custo Janeiro' });
    expect(nameCtrl.hasError('required')).toBe(false);
    expect(form.valid).toBe(true);
  });

  describe('onSubmit()', () => {
    it('não deve submeter e deve marcar campos como touched quando formulário for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(component['createCostAssistanceForm'], 'markAllAsTouched');

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(component['createCostAssistanceForm'].get('name')?.touched).toBe(true);
      expect(costAssistanceServiceMock.createCostAssistance).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it.each([
      ['patient_request sem id', { patient_request: {} as PatientRequest }],
      ['dados sem patient_request', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve marcar campos como touched quando patientRequestId estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as PatientRequestCostAssistanceCreateDialogData | null);
        fillValidForm();
        const markAllAsTouchedSpy = vi.spyOn(
          component['createCostAssistanceForm'],
          'markAllAsTouched'
        );

        component['onSubmit']();

        expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
        expect(costAssistanceServiceMock.createCostAssistance).not.toHaveBeenCalled();
        expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      fillValidForm();
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.createCostAssistance.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(costAssistanceServiceMock.createCostAssistance).toHaveBeenCalledTimes(1);
    });

    it('deve desabilitar form durante envio, enviar payload com type, notificar canal, marcar como complemento e fechar dialog no sucesso', () => {
      fillValidForm();
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.createCostAssistance.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['createCostAssistanceForm'].disabled).toBe(true);
      expect(costAssistanceServiceMock.createCostAssistance).toHaveBeenCalledWith(77, {
        name: 'Ajuda de custo Janeiro',
        type: 'Inicial',
        passenger_id: 1,
        bank: '001',
        agency: '1234',
        account: '56789-0',
      });

      response$.next({ message: 'Ajuda de custo criada pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      const form = component['createCostAssistanceForm'];
      expect(component['isSubmitting']()).toBe(false);
      expect(form.get('name')?.enabled).toBe(true);
      expect(form.get('type')?.disabled).toBe(true);
      expect(component['hasInitialCostAssistance']()).toBe(true);
      expect(component['costAssistanceType']()).toBe('Complemento');
      expect(form.get('type')?.value).toBe('Complemento');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Ajuda de custo criada pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve enviar type "Complemento" quando já existir ajuda de custo inicial', async () => {
      await createComponent({
        patient_request: { id: 77, has_initial_cost_assistance: true } as unknown as PatientRequest,
      });
      fillValidForm();
      costAssistanceServiceMock.createCostAssistance.mockReturnValueOnce(of({} as ApiResponse));

      component['onSubmit']();

      expect(costAssistanceServiceMock.createCostAssistance).toHaveBeenCalledWith(
        77,
        expect.objectContaining({ type: 'Complemento' })
      );
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      fillValidForm();
      costAssistanceServiceMock.createCostAssistance.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Ajuda de custo criada com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback, reabilitar formulário e não alterar o tipo em caso de falha', () => {
      fillValidForm();
      costAssistanceServiceMock.createCostAssistance
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Dados bancários inválidos.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Dados bancários inválidos.');
      expect(component['isSubmitting']()).toBe(false);
      expect(component['createCostAssistanceForm'].get('name')?.enabled).toBe(true);
      expect(component['createCostAssistanceForm'].get('type')?.disabled).toBe(true);
      expect(component['hasInitialCostAssistance']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao criar a ajuda de custo.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao criar a ajuda de custo.'
      );
      expect(costAssistanceServiceMock.createCostAssistance).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});