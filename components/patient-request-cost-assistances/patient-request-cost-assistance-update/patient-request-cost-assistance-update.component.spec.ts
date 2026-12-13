// patient-request-cost-assistance-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { PatientRequestCostAssistanceUpdateComponent } from './patient-request-cost-assistance-update.component';

interface PatientRequestCostAssistanceUpdateDialogData {
  cost_assistance?: PatientRequestCostAssistance;
  patient_request?: PatientRequest;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestCostAssistanceUpdateComponent', () => {
  let component: PatientRequestCostAssistanceUpdateComponent;
  let fixture: ComponentFixture<PatientRequestCostAssistanceUpdateComponent>;

  let channelInstance: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    updateCostAssistance: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const mockCostAssistance = {
    id: 55,
    name: 'Ajuda de custo Janeiro',
    type: 'Inicial',
    passenger_id: 1,
    bank: '001',
    agency: '1234',
    account: '56789-0',
  } as unknown as PatientRequestCostAssistance;

  const mockPatientRequest = {
    id: 77,
    travels: [
      {
        passengers: [
          { id: 1, is_patient: true, patient: { id: 10, name: 'Maria da Silva' } },
          { id: 2, is_patient: false, escort: { id: 20, name: 'João Souza' } },
        ],
      },
    ],
  } as unknown as PatientRequest;

  const baseDialogData: PatientRequestCostAssistanceUpdateDialogData = {
    cost_assistance: mockCostAssistance,
    patient_request: mockPatientRequest,
  };

  const expectedInitialValue = {
    name: 'Ajuda de custo Janeiro',
    type: 'Inicial',
    passenger_id: 1,
    bank: '001',
    agency: '1234',
    account: '56789-0',
  };

  async function createComponent(
    dialogData: PatientRequestCostAssistanceUpdateDialogData | null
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
        imports: [PatientRequestCostAssistanceUpdateComponent],
        providers: [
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

  /** Cria o componente com uma lista de passageiros em uma única viagem do patient_request. */
  async function createWithPassengers(passengers: unknown[]): Promise<void> {
    await createComponent({
      cost_assistance: mockCostAssistance,
      patient_request: { id: 77, travels: [{ passengers }] } as unknown as PatientRequest,
    });
  }

  beforeEach(async () => {
    costAssistanceServiceMock = {
      updateCostAssistance: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel, iniciar o formulário preenchido e extrair passageiros no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['costAssistance']()).toEqual(mockCostAssistance);
    expect(component['costAssistanceId']()).toBe(55);

    const form = component['updateCostAssistanceForm'];
    expect(form.getRawValue()).toEqual(expectedInitialValue);
    expect(form.get('type')?.disabled).toBe(true);
    expect(form.valid).toBe(true);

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

  describe('estado inicial sem dados completos', () => {
    it('deve iniciar todos os campos como null quando ausentes na ajuda de custo', async () => {
      await createComponent({ cost_assistance: { id: 55 } as PatientRequestCostAssistance });

      expect(component['costAssistanceId']()).toBe(55);
      expect(component['updateCostAssistanceForm'].getRawValue()).toEqual({
        name: null,
        type: null,
        passenger_id: null,
        bank: null,
        agency: null,
        account: null,
      });
      expect(component['updateCostAssistanceForm'].invalid).toBe(true);
    });

    it.each([
      ['dados sem cost_assistance', {}],
      ['cost_assistance nula', { cost_assistance: null }],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'deve retornar ajuda de custo e id nulos, formulário vazio e sem passageiros quando %s',
      async (_label, dialogData) => {
        await createComponent(dialogData as PatientRequestCostAssistanceUpdateDialogData | null);

        expect(component['costAssistance']()).toBeNull();
        expect(component['costAssistanceId']()).toBeNull();
        expect(component['updateCostAssistanceForm'].get('name')?.value).toBeNull();
        expect(component['passengersOptions']()).toEqual([]);
      }
    );
  });

  describe('effect de habilitação do formulário', () => {
    it('deve manter o campo type desabilitado após reabilitar o formulário', () => {
      component['isSubmitting'].set(true);
      fixture.detectChanges();
      expect(component['updateCostAssistanceForm'].disabled).toBe(true);

      component['isSubmitting'].set(false);
      fixture.detectChanges();
      expect(component['updateCostAssistanceForm'].get('name')?.enabled).toBe(true);
      expect(component['updateCostAssistanceForm'].get('type')?.disabled).toBe(true);
    });

    it('não deve quebrar quando o formulário ainda não existir', () => {
      component['updateCostAssistanceForm'] = undefined as unknown as FormGroup;
      component['isSubmitting'].set(true);

      expect(() => fixture.detectChanges()).not.toThrow();
      expect(component['updateCostAssistanceForm']).toBeUndefined();
    });

    it('não deve quebrar quando o controle type não existir no formulário', () => {
      component['updateCostAssistanceForm'].removeControl('type');

      component['isSubmitting'].set(true);
      fixture.detectChanges();
      expect(component['updateCostAssistanceForm'].disabled).toBe(true);

      component['isSubmitting'].set(false);
      expect(() => fixture.detectChanges()).not.toThrow();
      expect(component['updateCostAssistanceForm'].enabled).toBe(true);
    });
  });

  describe('extração de passageiros', () => {
    it('deve usar as viagens de cost_assistance.patient_request quando data.patient_request não existir', async () => {
      await createComponent({
        cost_assistance: {
          ...mockCostAssistance,
          patient_request: {
            travels: [
              { passengers: [{ id: 9, is_patient: false, escort: { id: 90, name: 'Via ajuda' } }] },
            ],
          },
        } as unknown as PatientRequestCostAssistance,
      });

      expect(component['passengersOptions']()).toEqual([
        { id: 9, name: 'Via ajuda', isPatient: false, typeLabel: 'Acompanhante' },
      ]);
    });

    it('deve priorizar as viagens de data.patient_request sobre as de cost_assistance.patient_request', async () => {
      await createComponent({
        cost_assistance: {
          ...mockCostAssistance,
          patient_request: {
            travels: [
              { passengers: [{ id: 9, is_patient: false, escort: { id: 90, name: 'Via ajuda' } }] },
            ],
          },
        } as unknown as PatientRequestCostAssistance,
        patient_request: mockPatientRequest,
      });

      expect(component['passengersOptions']().map((p) => p.id)).toEqual([1, 2]);
    });

    it('não deve usar o fallback quando data.patient_request.travels for um array vazio', async () => {
      await createComponent({
        cost_assistance: {
          ...mockCostAssistance,
          patient_request: {
            travels: [
              { passengers: [{ id: 9, is_patient: false, escort: { id: 90, name: 'Via ajuda' } }] },
            ],
          },
        } as unknown as PatientRequestCostAssistance,
        patient_request: { id: 77, travels: [] } as unknown as PatientRequest,
      });

      expect(component['passengersOptions']()).toEqual([]);
    });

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
        cost_assistance: mockCostAssistance,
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
      ['sem patient_request em nenhum lugar', { cost_assistance: mockCostAssistance }],
      [
        'travels nulo nos dois lugares',
        {
          cost_assistance: { ...mockCostAssistance, patient_request: { travels: null } },
          patient_request: { id: 77, travels: null },
        },
      ],
      ['viagem nula', { cost_assistance: mockCostAssistance, patient_request: { travels: [null] } }],
      ['viagem sem passengers', { cost_assistance: mockCostAssistance, patient_request: { travels: [{}] } }],
    ])('deve retornar lista vazia quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as unknown as PatientRequestCostAssistanceUpdateDialogData);
      expect(component['passengersOptions']()).toEqual([]);
    });
  });

  it('deve validar o campo obrigatório name', () => {
    const form = component['updateCostAssistanceForm'];
    const nameCtrl = form.get('name')!;

    form.patchValue({ name: '' });
    expect(nameCtrl.hasError('required')).toBe(true);
    expect(form.invalid).toBe(true);

    form.patchValue({ name: 'Ajuda renomeada' });
    expect(nameCtrl.hasError('required')).toBe(false);
    expect(form.valid).toBe(true);
  });

  describe('onSubmit()', () => {
    it.each([
      ['cost_assistance sem id', { cost_assistance: { name: 'Sem id' } as PatientRequestCostAssistance }],
      ['dados sem cost_assistance', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve exibir mensagem de erro quando costAssistanceId estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as PatientRequestCostAssistanceUpdateDialogData | null);
        component['updateCostAssistanceForm'].patchValue({ name: 'Nome válido' });
        const markAllAsTouchedSpy = vi.spyOn(
          component['updateCostAssistanceForm'],
          'markAllAsTouched'
        );

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador da ajuda de custo não encontrado.'
        );
        expect(markAllAsTouchedSpy).not.toHaveBeenCalled();
        expect(costAssistanceServiceMock.updateCostAssistance).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('deve validar o id antes do formulário: sem id e com form inválido exibe apenas a mensagem de id', async () => {
      await createComponent({});
      const markAllAsTouchedSpy = vi.spyOn(
        component['updateCostAssistanceForm'],
        'markAllAsTouched'
      );

      component['onSubmit']();

      expect(component['updateCostAssistanceForm'].invalid).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da ajuda de custo não encontrado.'
      );
      expect(markAllAsTouchedSpy).not.toHaveBeenCalled();
    });

    it('não deve submeter e deve marcar campos como touched quando formulário for inválido', () => {
      component['updateCostAssistanceForm'].patchValue({ name: '' });
      const markAllAsTouchedSpy = vi.spyOn(
        component['updateCostAssistanceForm'],
        'markAllAsTouched'
      );

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(component['updateCostAssistanceForm'].get('name')?.touched).toBe(true);
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
      expect(costAssistanceServiceMock.updateCostAssistance).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.updateCostAssistance.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(costAssistanceServiceMock.updateCostAssistance).toHaveBeenCalledTimes(1);
    });

    it('deve desabilitar form durante envio, enviar payload com type, notificar canal e fechar dialog no sucesso', () => {
      component['updateCostAssistanceForm'].patchValue({
        name: 'Ajuda renomeada',
        passenger_id: 2,
        bank: '237',
      });
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.updateCostAssistance.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['updateCostAssistanceForm'].disabled).toBe(true);
      expect(costAssistanceServiceMock.updateCostAssistance).toHaveBeenCalledWith(55, {
        ...expectedInitialValue,
        name: 'Ajuda renomeada',
        passenger_id: 2,
        bank: '237',
      });

      response$.next({ message: 'Ajuda de custo atualizada pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateCostAssistanceForm'].get('name')?.enabled).toBe(true);
      expect(component['updateCostAssistanceForm'].get('type')?.disabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ajuda de custo atualizada pela API!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      costAssistanceServiceMock.updateCostAssistance.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(costAssistanceServiceMock.updateCostAssistance).toHaveBeenCalledWith(
        55,
        expectedInitialValue
      );
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ajuda de custo atualizada com sucesso!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      costAssistanceServiceMock.updateCostAssistance
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Dados bancários inválidos.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Dados bancários inválidos.');
      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateCostAssistanceForm'].get('name')?.enabled).toBe(true);
      expect(component['updateCostAssistanceForm'].get('type')?.disabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao atualizar a ajuda de custo.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao atualizar a ajuda de custo.'
      );
      expect(costAssistanceServiceMock.updateCostAssistance).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});