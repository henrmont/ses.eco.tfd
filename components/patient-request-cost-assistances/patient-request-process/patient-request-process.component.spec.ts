// src/app/tfd/components/patient-request-cost-assistances/patient-request-process/patient-request-process.component.spec.ts
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, firstValueFrom, of, skip, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestProcessComponent,
  PatientRequestProcessCostAssistanceDialogData,
} from './patient-request-process.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { TravelCompany } from '../../../enums/travel-company';
import { PatientRequestAttachment } from '../../../models/patient-request-attachment.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

const travelCompanyEntries = Object.entries(TravelCompany);
const sampleCompanyKey = travelCompanyEntries[0]?.[0] ?? 'AZUL';
const sampleCompanyLabel = travelCompanyEntries[0]?.[1] ?? sampleCompanyKey;

describe('PatientRequestProcessComponent', () => {
  let component: PatientRequestProcessComponent;
  let fixture: ComponentFixture<PatientRequestProcessComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    getPaymentProfessionals: ReturnType<typeof vi.fn>;
    processPatientRequestToPayment: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const professionalsList = [
    { id: 10, name: 'Dr. Carlos Mendes' },
    { id: 20, name: 'Dra. Ana Paula' },
  ];

  const costAssistancesList = [
    { id: 101, description: 'Ajuda Inicial', value: 500, status: true },
    { id: 102, name: 'Ajuda Sem Descrição', status: true },
    { id: 103, description: 'Ajuda Inativa', value: 200, status: false },
  ];

  const travelsList = [
    {
      id: 201,
      origin: 'CGB',
      destination: 'GRU',
      company: sampleCompanyKey,
      departure_date: '2026-12-15',
      status: true,
    },
    {
      id: 202,
      departure_location: 'GRU',
      arrival_location: 'BSB',
      airline: sampleCompanyLabel,
      travel_date: '10/05/2026',
      status: true,
    },
    {
      id: 203,
      origin: 'CGB',
      destination: 'VCP',
      travel_company: 'COMPANHIA_X',
      date: '04/2026',
      status: true,
    },
    {
      id: 204,
      origin: 'CGB',
      destination: 'CGH',
      status: false,
    },
  ];

  const attachmentsList = [
    { id: 1, name: 'requerimento.pdf' },
    { id: 2, name: 'declaracao.pdf' },
    { id: 3, name: 'comprovante.pdf' },
    { id: 4, name: 'situacao.pdf' },
  ] as unknown as PatientRequestAttachment[];

  const baseDialogData: PatientRequestProcessCostAssistanceDialogData = {
    patient_request: {
      id: 33,
      attachments: attachmentsList,
      cost_assistances: costAssistancesList,
      travels: travelsList,
    } as unknown as PatientRequestProcessCostAssistanceDialogData['patient_request'],
  };

  function fillRequiredSlots(): void {
    const slots = component['fixedSlots']().map((slot, index) => ({
      ...slot,
      assignedFile: slot.required
        ? ([{ id: index + 10, name: `doc-${index}.pdf` }] as unknown as PatientRequestAttachment[])
        : [],
    }));
    component['fixedSlots'].set(slots);
    component['validateSlots']();
  }

  function fillValidFormAndSlots(): void {
    component['setPaymentProfessional'](professionalsList[0]);
    component['setCostAssistance'](costAssistancesList[0]);
    component['setTravel'](travelsList[0]);
    fillRequiredSlots();
  }

  async function createComponent(
    dialogData: PatientRequestProcessCostAssistanceDialogData | null = baseDialogData,
    options?: {
      professionalsResponse?:
        | typeof professionalsList
        | { payment_professionals?: typeof professionalsList };
    }
  ): Promise<void> {
    if (options?.professionalsResponse !== undefined) {
      costAssistanceServiceMock.getPaymentProfessionals.mockReturnValue(
        of(options.professionalsResponse)
      );
    }

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestProcessComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestProcessComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestProcessComponent);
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
      getPaymentProfessionals: vi.fn(() => of(professionalsList)),
      processPatientRequestToPayment: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel, carregar opções ativas e validar slots iniciais', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(costAssistanceServiceMock.getPaymentProfessionals).toHaveBeenCalledTimes(1);
    expect(component['isLoadingProfessionals']()).toBe(false);
    expect(component['isReadOnly']()).toBe(false);
    expect(component['availableFiles']()).toEqual(attachmentsList);
    expect(component['costAssistanceOptions']).toEqual([
      costAssistancesList[0],
      costAssistancesList[1],
    ]);
    expect(component['travelOptions']).toEqual([travelsList[0], travelsList[1], travelsList[2]]);
    expect(component['areSlotsValid']()).toBe(false);
    expect(component['isFormInvalid']).toBe(true);
    expect(component['slotListIds']()).toEqual(['slot-0', 'slot-1', 'slot-2', 'slot-3']);
  });

  it('deve aceitar resposta { payment_professionals }, aplicar valores iniciais e validar formulário quando slots válidos', async () => {
    const initialProf = { id: 99, name: 'Dr. Inicial' };
    await createComponent(
      {
        patient_request: {
          id: 33,
          payment_professional: initialProf,
          cost_assistance: costAssistancesList[0],
          travel: travelsList[0],
        } as unknown as PatientRequestProcessCostAssistanceDialogData['patient_request'],
      },
      {
        professionalsResponse: {
          payment_professionals: [initialProf, ...professionalsList],
        },
      }
    );

    expect(component['paymentProfessionalOptions']).toEqual([initialProf, ...professionalsList]);
    expect(component['step1FormGroup'].value).toEqual({
      payment_professional_id: 99,
      cost_assistance_id: 101,
      travel_id: 201,
    });

    fillRequiredSlots();
    expect(component['areSlotsValid']()).toBe(true);
    expect(component['isFormInvalid']).toBe(false);
  });

  it('deve ativar isReadOnly e exibir mensagem de erro ao falhar getPaymentProfessionals', async () => {
    costAssistanceServiceMock.getPaymentProfessionals.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Falha ao buscar profissionais.' } }))
    );

    await createComponent(baseDialogData);
    expect(component['isReadOnly']()).toBe(true);
    expect(component['paymentProfessionalOptions']).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Falha ao buscar profissionais.'
    );

    costAssistanceServiceMock.getPaymentProfessionals.mockReturnValueOnce(
      throwError(() => new Error('Erro de rede'))
    );

    await createComponent(baseDialogData);
    expect(component['isReadOnly']()).toBe(true);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar os profissionais.'
    );
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Formatadores e filtros de autocomplete', () => {
    it('deve formatar exibição de profissional, ajuda de custo e viagem', () => {
      expect(component['displayPaymentProfessional'](null)).toBe('');
      expect(component['displayPaymentProfessional']('Texto')).toBe('Texto');
      expect(component['displayPaymentProfessional'](professionalsList[0])).toBe('Dr. Carlos Mendes');

      expect(component['displayCostAssistance'](null)).toBe('');
      expect(component['displayCostAssistance']('Ajuda')).toBe('Ajuda');
      expect(component['displayCostAssistance'](costAssistancesList[0])).toBe(
        'Ajuda Inicial R$ 500'
      );
      expect(component['displayCostAssistance'](costAssistancesList[1])).toBe(
        'Ajuda Sem Descrição'
      );

      expect(component['displayTravel'](null)).toBe('');
      expect(component['displayTravel']('Trecho')).toBe('Trecho');
      expect(component['displayTravel'](travelsList[0])).toBe(
        `TRECHO: (CGB-GRU) / COMPANHIA ÁEREA: ${sampleCompanyLabel} / DATA DA VIAGEM: 15/12/2026`
      );
      expect(component['displayTravel'](travelsList[1])).toBe(
        `TRECHO: (GRU-BSB) / COMPANHIA ÁEREA: ${sampleCompanyLabel} / DATA DA VIAGEM: 10/05/2026`
      );
      expect(component['displayTravel'](travelsList[2])).toBe(
        'TRECHO: (CGB-VCP) / COMPANHIA ÁEREA: COMPANHIA_X / DATA DA VIAGEM: 04/2026'
      );
    });

    it('deve filtrar opções de profissional, ajuda de custo e viagem e vincular controles', async () => {
      const profPromise = firstValueFrom(
        component['filteredPaymentProfessionalOptions'].pipe(skip(1))
      );
      component['paymentProfessionalControl'].setValue('Ana');
      expect(await profPromise).toEqual([professionalsList[1]]);

      const costPromise = firstValueFrom(
        component['filteredCostAssistanceOptions'].pipe(skip(1))
      );
      component['costAssistanceControl'].setValue('Sem Descrição');
      expect(await costPromise).toEqual([costAssistancesList[1]]);

      const travelPromise = firstValueFrom(
        component['filteredTravelOptions'].pipe(skip(1))
      );
      component['travelControl'].setValue('GRU-BSB');
      expect(await travelPromise).toEqual([travelsList[1]]);

      component['paymentProfessionalControl'].setValue(professionalsList[1]);
      expect(component['step1FormGroup'].get('payment_professional_id')?.value).toBe(20);
      expect(component['step1FormGroup'].get('payment_professional_id')?.touched).toBe(true);

      component['paymentProfessionalControl'].setValue('digitado sem objeto');
      expect(component['step1FormGroup'].get('payment_professional_id')?.value).toBeNull();
    });

    it('deve ignorar setters quando opção for null e atualizar campos quando válida', () => {
      component['setPaymentProfessional'](null);
      component['setCostAssistance'](null);
      component['setTravel'](null);
      expect(component['step1FormGroup'].value).toEqual({
        payment_professional_id: null,
        cost_assistance_id: null,
        travel_id: null,
      });

      component['setPaymentProfessional'](professionalsList[1]);
      component['setCostAssistance'](costAssistancesList[1]);
      component['setTravel'](travelsList[1]);

      expect(component['step1FormGroup'].value).toEqual({
        payment_professional_id: 20,
        cost_assistance_id: 102,
        travel_id: 202,
      });
    });
  });

  describe('Drag and drop e gerenciamento de slots', () => {
    it('deve validar disponibilidade de slot apenas quando vazio', () => {
      expect(component['isSlotAvailable'](null, { data: [] })).toBe(true);
      expect(component['isSlotAvailable'](null, { data: [attachmentsList[0]] })).toBe(false);
      expect(component['isSlotAvailable'](null, {})).toBe(false);
    });

    it('deve mover arquivo para slot, reordenar, remover para availableFiles e devolver ao disponível via dropToAvailable', () => {
      const availContainer = { data: [...component['availableFiles']()] };
      const slot0Container = { data: [] as PatientRequestAttachment[] };

      // Move primeiro arquivo (índice 0) de available para slot 0
      component['dropToSlot'](
        {
          previousContainer: availContainer,
          container: slot0Container,
          previousIndex: 0,
          currentIndex: 0,
        } as unknown as CdkDragDrop<PatientRequestAttachment[]>,
        0
      );

      expect(slot0Container.data).toEqual([attachmentsList[0]]);
      expect(availContainer.data).toHaveLength(3);

      // Reordena no mesmo container
      component['dropToSlot'](
        {
          previousContainer: availContainer,
          container: availContainer,
          previousIndex: 1,
          currentIndex: 0,
        } as unknown as CdkDragDrop<PatientRequestAttachment[]>,
        0
      );
      expect(availContainer.data[0]).toEqual(attachmentsList[2]);

      // Remove arquivo do slot 0 de volta para availableFiles
      component['fixedSlots'].update((slots) =>
        slots.map((s, idx) => (idx === 0 ? { ...s, assignedFile: [...slot0Container.data] } : s))
      );
      component['removeFileFromSlot'](0);
      expect(component['fixedSlots']()[0].assignedFile).toEqual([]);
      expect(component['availableFiles']().at(-1)).toEqual(attachmentsList[0]);

      // Move arquivo de um slot para availableFiles via dropToAvailable
      const sourceSlot = { data: [attachmentsList[1]] };
      const targetAvail = { data: [] as PatientRequestAttachment[] };
      component['dropToAvailable']({
        previousContainer: sourceSlot,
        container: targetAvail,
        previousIndex: 0,
        currentIndex: 0,
      } as unknown as CdkDragDrop<PatientRequestAttachment[]>);

      expect(sourceSlot.data).toEqual([]);
      expect(targetAvail.data).toEqual([attachmentsList[1]]);
    });
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('não deve enviar e deve marcar campos como tocados quando formulário ou slots forem inválidos', () => {
      component['onSubmit']();

      expect(costAssistanceServiceMock.processPatientRequestToPayment).not.toHaveBeenCalled();
      expect(component['step1FormGroup'].get('payment_professional_id')?.touched).toBe(true);
      expect(component['step1FormGroup'].get('cost_assistance_id')?.touched).toBe(true);
      expect(component['step1FormGroup'].get('travel_id')?.touched).toBe(true);
    });

    it('deve exibir mensagem quando requestId estiver ausente mesmo com formulário válido', async () => {
      await createComponent({
        patient_request: {
          attachments: attachmentsList,
          cost_assistances: costAssistancesList,
          travels: travelsList,
        } as unknown as PatientRequestProcessCostAssistanceDialogData['patient_request'],
      });
      fillValidFormAndSlots();

      component['onSubmit']();

      expect(costAssistanceServiceMock.processPatientRequestToPayment).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação não encontrado.'
      );
    });

    it('deve desabilitar controles durante envio, montar payload com anexos, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.processPatientRequestToPayment.mockReturnValue(
        pending$.asObservable()
      );
      fillValidFormAndSlots();

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['step1FormGroup'].disabled).toBe(true);
      expect(component['paymentProfessionalControl'].disabled).toBe(true);
      expect(costAssistanceServiceMock.processPatientRequestToPayment).toHaveBeenCalledWith(33, {
        payment_professional_id: 10,
        cost_assistance_id: 101,
        travel_id: 201,
        attachments: [{ id: 10 }, { id: 12 }, { id: 13 }],
      });

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(costAssistanceServiceMock.processPatientRequestToPayment).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Processado para pagamento!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['step1FormGroup'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Processado para pagamento!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      costAssistanceServiceMock.processPatientRequestToPayment.mockReturnValue(
        of({} as ApiResponse)
      );
      fillValidFormAndSlots();

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação processada para pagamento com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      fillValidFormAndSlots();
      costAssistanceServiceMock.processPatientRequestToPayment.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Pendência financeira bloqueou o envio.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Pendência financeira bloqueou o envio.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      fillValidFormAndSlots();
      costAssistanceServiceMock.processPatientRequestToPayment.mockReturnValueOnce(
        throwError(() => new Error('Erro inesperado'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar processar a solicitação para pagamento.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});