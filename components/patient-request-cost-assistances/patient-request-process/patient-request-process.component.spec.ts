// patient-request-process.component.spec.ts
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { TravelCompany } from '../../../enums/travel-company';
import { PatientRequestAttachment } from '../../../models/patient-request-attachment.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { PatientRequestProcessComponent } from './patient-request-process.component';

type ProcessDialogData = {
  patient_request?: Record<string, unknown>;
  cost_assistances?: unknown[];
  travels?: unknown[];
};

interface ProfessionalOption {
  id: number;
  name?: string;
  requests_count?: number;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestProcessComponent', () => {
  let component: PatientRequestProcessComponent;
  let fixture: ComponentFixture<PatientRequestProcessComponent>;

  let channelInstance: MockBroadcastChannel;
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

  const mockProfessionals: ProfessionalOption[] = [
    { id: 1, name: 'Dra. Ana Lima', requests_count: 3 },
    { id: 2, name: 'Dr. Bruno Costa', requests_count: 1 },
  ];

  const mockAttachments = [
    { id: 101, name: 'requerimento.pdf' },
    { id: 102, name: 'declaracao.pdf' },
    { id: 103, name: 'comprovante.pdf' },
  ] as unknown as PatientRequestAttachment[];

  const mockCostAssistances = [
    { id: 1, description: 'Ajuda Inicial', value: 150, status: true },
    { id: 2, description: 'Ajuda Inativa', value: 80, status: false },
    null,
  ];

  const mockTravels = [
    {
      id: 5,
      origin: 'CGB',
      destination: 'GRU',
      company: 'Companhia X',
      departure_date: '20/01/2027',
      status: true,
    },
    { id: 6, origin: 'GRU', destination: 'CGB', status: false },
    null,
  ];

  const baseDialogData: ProcessDialogData = {
    patient_request: {
      id: 77,
      attachments: mockAttachments,
      cost_assistances: mockCostAssistances,
      travels: mockTravels,
    },
  };

  async function createComponent(dialogData: ProcessDialogData | null): Promise<void> {
    channelInstance = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelInstance;
      })
    );

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestProcessComponent],
        providers: [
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

  /** Coleta todas as emissões de um Observable (síncronas e futuras). */
  function collect<T>(source: Observable<T>): T[] {
    const values: T[] = [];
    source.subscribe((value) => values.push(value));
    return values;
  }

  /** Preenche o step 1 com valores válidos. */
  function fillValidStep1(): void {
    component['step1FormGroup'].patchValue({
      payment_professional_id: 1,
      cost_assistance_id: 1,
      travel_id: 5,
    });
  }

  /** Atribui um arquivo a cada slot obrigatório (ids 901, 903 e 904 nos slots 0, 2 e 3) e revalida o step2. */
  function fillRequiredSlots(): void {
    component['fixedSlots'].update((slots) =>
      slots.map((slot, index) => ({
        ...slot,
        assignedFile: slot.required
          ? [{ id: 900 + index + 1 } as unknown as PatientRequestAttachment]
          : [],
      }))
    );
    component['validateSlots']();
  }

  /** Monta um evento de drag & drop com os containers informados. */
  function dropEvent(
    previousData: PatientRequestAttachment[],
    data: PatientRequestAttachment[],
    previousIndex: number,
    currentIndex: number
  ): CdkDragDrop<PatientRequestAttachment[]> {
    const container = { data };
    const previousContainer = previousData === data ? container : { data: previousData };
    return {
      previousContainer,
      container,
      previousIndex,
      currentIndex,
    } as unknown as CdkDragDrop<PatientRequestAttachment[]>;
  }

  beforeEach(async () => {
    costAssistanceServiceMock = {
      getPaymentProfessionals: vi.fn().mockReturnValue(of(mockProfessionals)),
      processPatientRequestToPayment: vi.fn(),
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

  // ==========================================================================
  // Inicialização
  // ==========================================================================
  it('deve criar o componente, abrir o BroadcastChannel, iniciar formulários e carregar dados no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(costAssistanceServiceMock.getPaymentProfessionals).toHaveBeenCalledTimes(1);

    expect(component['isSubmitting']()).toBe(false);
    expect(component['isLoadingProfessionals']()).toBe(false);
    expect(component['isReadOnly']()).toBe(false);
    expect(component['requestId']()).toBe(77);

    expect(component['step1FormGroup'].getRawValue()).toEqual({
      payment_professional_id: null,
      cost_assistance_id: null,
      travel_id: null,
    });
    expect(component['tramitPatientRequestForm'].get('step1')).toBe(component['step1FormGroup']);
    expect(component['tramitPatientRequestForm'].get('step2')).toBe(component['step2FormGroup']);

    expect(component['availableFiles']()).toEqual(mockAttachments);
    expect(component['availableFiles']()).not.toBe(mockAttachments);
    expect(component['paymentProfessionalOptions']).toEqual(mockProfessionals);
    expect(component['costAssistanceOptions']).toEqual([mockCostAssistances[0]]);
    expect(component['travelOptions']).toEqual([mockTravels[0]]);
  });

  it('deve expor slots iniciais, ids das listas e mapeamento de mensagens de erro', () => {
    expect(component['fixedSlots']()).toEqual([
      { key: 'cost_assistance_request', title: 'Requerimento de ajuda de custo', required: true, assignedFile: [] },
      { key: 'medical_declaration', title: 'Declaração médica', required: false, assignedFile: [] },
      { key: 'bank_statement', title: 'Comprovante bancário', required: true, assignedFile: [] },
      { key: 'registration_status', title: 'Situação cadastral', required: true, assignedFile: [] },
    ]);
    expect(component['areSlotsValid']()).toBe(false);
    expect(component['availableListId']).toBe('available-files-list');
    expect(component['slotListIds']()).toEqual(['slot-0', 'slot-1', 'slot-2', 'slot-3']);
    expect(component['errorMessages']).toEqual({
      payment_professional_id: [
        { type: 'required', message: 'A seleção do profissional é obrigatória.' },
      ],
      cost_assistance_id: [
        { type: 'required', message: 'A seleção da ajuda de custo é obrigatória.' },
      ],
      travel_id: [{ type: 'required', message: 'A seleção da viagem é obrigatória.' }],
    });
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('carregamento de dados do dialog', () => {
    it.each([
      ['dados sem patient_request', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve iniciar sem id, arquivos, ajudas e viagens quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as ProcessDialogData | null);

      expect(component['requestId']()).toBeNull();
      expect(component['availableFiles']()).toEqual([]);
      expect(component['costAssistanceOptions']).toEqual([]);
      expect(component['travelOptions']).toEqual([]);
    });

    it('deve usar cost_assistances e travels da raiz do dialog quando não existirem no patient_request', async () => {
      await createComponent({
        patient_request: { id: 77 },
        cost_assistances: [{ id: 3, name: 'Raiz', status: true }],
        travels: [{ id: 9, origin: 'A', status: true }],
      });

      expect(component['costAssistanceOptions']).toEqual([{ id: 3, name: 'Raiz', status: true }]);
      expect(component['travelOptions']).toEqual([{ id: 9, origin: 'A', status: true }]);
    });

    it('deve aceitar apenas itens com status estritamente true', async () => {
      await createComponent({
        patient_request: {
          id: 77,
          cost_assistances: [
            { id: 1, status: true },
            { id: 2, status: 1 },
            { id: 3, status: 'true' },
            { id: 4 },
          ],
          travels: [{ id: 5, status: true }, { id: 6, status: 1 }],
        },
      });

      expect(component['costAssistanceOptions']).toEqual([{ id: 1, status: true }]);
      expect(component['travelOptions']).toEqual([{ id: 5, status: true }]);
    });
  });

  // ==========================================================================
  // Profissionais de pagamento
  // ==========================================================================
  describe('carregamento dos profissionais', () => {
    it('deve manter isLoadingProfessionals true e o formulário desabilitado enquanto a requisição não terminar', async () => {
      const professionals$ = new Subject<ProfessionalOption[]>();
      costAssistanceServiceMock.getPaymentProfessionals.mockReturnValueOnce(professionals$);

      await createComponent(baseDialogData);

      expect(component['isLoadingProfessionals']()).toBe(true);
      expect(component['step1FormGroup'].disabled).toBe(true);
      expect(component['paymentProfessionalControl'].disabled).toBe(true);
      expect(component['costAssistanceControl'].disabled).toBe(true);
      expect(component['travelControl'].disabled).toBe(true);
      expect(component['isFormInvalid']).toBe(true);

      professionals$.next(mockProfessionals);
      professionals$.complete();
      fixture.detectChanges();

      expect(component['isLoadingProfessionals']()).toBe(false);
      expect(component['step1FormGroup'].enabled).toBe(true);
      expect(component['paymentProfessionalControl'].enabled).toBe(true);
      expect(component['costAssistanceControl'].enabled).toBe(true);
      expect(component['travelControl'].enabled).toBe(true);
    });

    it('deve aceitar resposta no formato { payment_professionals }', async () => {
      costAssistanceServiceMock.getPaymentProfessionals.mockReturnValueOnce(
        of({ payment_professionals: [mockProfessionals[1]] })
      );
      await createComponent(baseDialogData);

      expect(component['paymentProfessionalOptions']).toEqual([mockProfessionals[1]]);
      expect(component['isReadOnly']()).toBe(false);
    });

    it.each([
      ['resposta nula', null],
      ['objeto sem payment_professionals', {}],
      ['payment_professionals que não é array', { payment_professionals: 'x' }],
    ])('deve tratar %s como lista vazia', async (_label, response) => {
      costAssistanceServiceMock.getPaymentProfessionals.mockReturnValueOnce(of(response));
      await createComponent(baseDialogData);

      expect(component['paymentProfessionalOptions']).toEqual([]);
      expect(component['isReadOnly']()).toBe(false);
    });

    it('deve entrar em modo somente leitura e exibir mensagem do backend, fallback ou erro nulo ao falhar', async () => {
      costAssistanceServiceMock.getPaymentProfessionals.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Falha específica de profissionais.' } }))
      );
      await createComponent(baseDialogData);
      expect(component['isReadOnly']()).toBe(true);
      expect(component['isLoadingProfessionals']()).toBe(false);
      expect(component['paymentProfessionalOptions']).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Falha específica de profissionais.'
      );

      costAssistanceServiceMock.getPaymentProfessionals.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );
      await createComponent(baseDialogData);
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Não foi possível carregar os profissionais.'
      );

      costAssistanceServiceMock.getPaymentProfessionals.mockReturnValueOnce(throwError(() => null));
      await createComponent(baseDialogData);
      expect(component['isReadOnly']()).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Não foi possível carregar os profissionais.'
      );
    });

    it('deve usar o profissional correspondente da lista quando a resposta chegar após o init', async () => {
      const professionals$ = new Subject<ProfessionalOption[]>();
      costAssistanceServiceMock.getPaymentProfessionals.mockReturnValueOnce(professionals$);
      const initialProf = { id: 2, name: 'Nome desatualizado' };

      await createComponent({ patient_request: { id: 77, payment_professional: initialProf } });
      expect(component['paymentProfessionalControl'].value).toEqual(initialProf);

      professionals$.next(mockProfessionals);
      professionals$.complete();

      expect(component['paymentProfessionalControl'].value).toEqual(mockProfessionals[1]);
      expect(component['step1FormGroup'].get('payment_professional_id')?.value).toBe(2);
    });

    it('deve usar o próprio profissional inicial quando não houver correspondente na lista', async () => {
      const professionals$ = new Subject<ProfessionalOption[]>();
      costAssistanceServiceMock.getPaymentProfessionals.mockReturnValueOnce(professionals$);
      const initialProf = { id: 99, name: 'Fora da lista' };

      await createComponent({ patient_request: { id: 77, payment_professional: initialProf } });

      professionals$.next(mockProfessionals);
      professionals$.complete();

      expect(component['paymentProfessionalControl'].value).toEqual(initialProf);
      expect(component['step1FormGroup'].get('payment_professional_id')?.value).toBe(99);
    });

    it('deve manter o profissional do patchInitialValues quando a resposta for síncrona (patch ocorre depois)', async () => {
      const initialProf = { id: 2, name: 'Nome desatualizado' };

      await createComponent({ patient_request: { id: 77, payment_professional: initialProf } });

      expect(component['paymentProfessionalControl'].value).toEqual(initialProf);
      expect(component['step1FormGroup'].get('payment_professional_id')?.value).toBe(2);
    });
  });

  // ==========================================================================
  // Valores iniciais e setters
  // ==========================================================================
  describe('valores iniciais e setters', () => {
    it('deve aplicar profissional, ajuda de custo e viagem iniciais do patient_request', async () => {
      const costAssistance = { id: 1, description: 'Ajuda Inicial', value: 150, status: true };
      const travel = { id: 5, origin: 'CGB', destination: 'GRU', status: true };

      await createComponent({
        patient_request: {
          id: 77,
          payment_professional: mockProfessionals[0],
          cost_assistance: costAssistance,
          travel,
        },
      });

      expect(component['paymentProfessionalControl'].value).toEqual(mockProfessionals[0]);
      expect(component['costAssistanceControl'].value).toEqual(costAssistance);
      expect(component['travelControl'].value).toEqual(travel);
      expect(component['step1FormGroup'].getRawValue()).toEqual({
        payment_professional_id: 1,
        cost_assistance_id: 1,
        travel_id: 5,
      });
      expect(component['step1FormGroup'].get('cost_assistance_id')?.touched).toBe(true);
      expect(component['step1FormGroup'].get('travel_id')?.touched).toBe(true);
    });

    it('não deve aplicar valores quando patient_request não tiver profissional, ajuda ou viagem', () => {
      expect(component['paymentProfessionalControl'].value).toBe('');
      expect(component['costAssistanceControl'].value).toBe('');
      expect(component['travelControl'].value).toBe('');
    });

    it.each([
      ['setPaymentProfessional', 'paymentProfessionalControl'],
      ['setCostAssistance', 'costAssistanceControl'],
      ['setTravel', 'travelControl'],
    ])('%s não deve alterar nada quando a opção for nula', (method, controlName) => {
      (component as unknown as Record<string, (o: unknown) => void>)[method](null);

      expect(
        (component as unknown as Record<string, { value: unknown }>)[controlName].value
      ).toBe('');
      expect(component['step1FormGroup'].getRawValue()).toEqual({
        payment_professional_id: null,
        cost_assistance_id: null,
        travel_id: null,
      });
    });

    it.each([
      ['setPaymentProfessional', 'payment_professional_id'],
      ['setCostAssistance', 'cost_assistance_id'],
      ['setTravel', 'travel_id'],
    ])('%s deve gravar null no campo quando a opção não tiver id', (method, field) => {
      (component as unknown as Record<string, (o: unknown) => void>)[method]({ name: 'Sem id' });

      expect(component['step1FormGroup'].get(field)?.value).toBeNull();
      expect(component['step1FormGroup'].get(field)?.touched).toBe(true);
    });
  });

  // ==========================================================================
  // Vínculo dos autocompletes com o formulário
  // ==========================================================================
  describe('vínculo dos controles de autocomplete com o step1', () => {
    it.each([
      ['paymentProfessionalControl', 'payment_professional_id'],
      ['costAssistanceControl', 'cost_assistance_id'],
      ['travelControl', 'travel_id'],
    ])(
      'deve copiar o id do objeto selecionado em %s e limpar ao digitar texto',
      (controlName, field) => {
        const control = (component as unknown as Record<string, { setValue: (v: unknown) => void }>)[
          controlName
        ];

        control.setValue({ id: 42, name: 'Selecionado' });
        expect(component['step1FormGroup'].get(field)?.value).toBe(42);
        expect(component['step1FormGroup'].get(field)?.touched).toBe(true);

        control.setValue('texto digitado');
        expect(component['step1FormGroup'].get(field)?.value).toBeNull();

        control.setValue({ name: 'Objeto sem id' });
        expect(component['step1FormGroup'].get(field)?.value).toBeNull();

        control.setValue(null);
        expect(component['step1FormGroup'].get(field)?.value).toBeNull();
      }
    );
  });

  // ==========================================================================
  // Funções de exibição
  // ==========================================================================
  describe('displayPaymentProfessional()', () => {
    it.each([
      ['nulo', null, ''],
      ['string vazia', '', ''],
      ['texto', 'Ana', 'Ana'],
      ['objeto com nome', { id: 1, name: 'Dra. Ana' }, 'Dra. Ana'],
      ['objeto sem nome', { id: 1 }, ''],
    ])('deve exibir corretamente quando %s', (_label, value, expected) => {
      expect(component['displayPaymentProfessional'](value as never)).toBe(expected);
    });
  });

  describe('displayCostAssistance()', () => {
    it.each([
      ['nulo', null, ''],
      ['string vazia', '', ''],
      ['texto', 'Ajuda', 'Ajuda'],
      ['descrição e valor', { id: 1, description: 'Ajuda Inicial', value: 150 }, 'Ajuda Inicial R$ 150'],
      ['descrição e valor 0', { id: 1, description: 'Ajuda', value: 0 }, 'Ajuda R$ 0'],
      ['descrição sem valor', { id: 1, description: 'Ajuda' }, 'Ajuda R$ 0,00'],
      ['apenas nome', { id: 1, name: 'Nome da ajuda' }, 'Nome da ajuda'],
      ['sem descrição e sem nome', { id: 1 }, ''],
    ])('deve exibir corretamente quando %s', (_label, value, expected) => {
      expect(component['displayCostAssistance'](value as never)).toBe(expected);
    });
  });

  describe('displayTravel()', () => {
    it.each([
      ['nulo', null, ''],
      ['string vazia', '', ''],
      ['texto', 'CGB', 'CGB'],
    ])('deve exibir corretamente quando %s', (_label, value, expected) => {
      expect(component['displayTravel'](value as never)).toBe(expected);
    });

    it('deve montar o texto com origem, destino, companhia e data', () => {
      expect(component['displayTravel'](mockTravels[0] as never)).toBe(
        'TRECHO: (CGB-GRU) / COMPANHIA ÁEREA: Companhia X / DATA DA VIAGEM: 20/01/2027'
      );
    });

    it('deve usar os campos alternativos de origem, destino, companhia e data', () => {
      expect(
        component['displayTravel']({
          id: 1,
          departure_location: 'Cuiabá',
          arrival_location: 'São Paulo',
          airline: 'Companhia Y',
          travel_date: '05/2027',
        } as never)
      ).toBe('TRECHO: (Cuiabá-São Paulo) / COMPANHIA ÁEREA: Companhia Y / DATA DA VIAGEM: 05/2027');

      expect(
        component['displayTravel']({
          id: 1,
          travel_company: 'Companhia Z',
          date: '2027-03-10',
        } as never)
      ).toBe('TRECHO: (-) / COMPANHIA ÁEREA: Companhia Z / DATA DA VIAGEM: 10/03/2027');
    });

    it('deve gerar campos vazios quando a viagem não tiver dados', () => {
      expect(component['displayTravel']({ id: 1 } as never)).toBe(
        'TRECHO: (-) / COMPANHIA ÁEREA:  / DATA DA VIAGEM: '
      );
    });
  });

  describe('getCompanyLabel()', () => {
    const enumEntries = Object.entries(TravelCompany).filter(
      ([, value]) => typeof value === 'string'
    ) as [string, string][];
    const [enumKey, enumLabel] = enumEntries[0] ?? ['', ''];
    const valueOnly = enumEntries.find(
      ([, value]) => value === value.toUpperCase() && !(value in TravelCompany)
    )?.[1];

    it('deve retornar string vazia quando não houver companhia', () => {
      expect(component['getCompanyLabel']('')).toBe('');
    });

    it.runIf(Boolean(enumKey) && enumKey === enumKey.toUpperCase())(
      'deve retornar o rótulo do enum quando o valor for uma chave (ignorando espaços e caixa)',
      () => {
        expect(component['getCompanyLabel'](`  ${enumKey.toLowerCase()}  `)).toBe(enumLabel);
      }
    );

    it.runIf(Boolean(valueOnly))(
      'deve retornar o valor em caixa alta quando ele já for um valor do enum',
      () => {
        expect(component['getCompanyLabel'](` ${valueOnly!.toLowerCase()} `)).toBe(valueOnly);
      }
    );

    it('deve retornar o valor original quando não corresponder ao enum', () => {
      expect(component['getCompanyLabel']('Companhia Desconhecida 123')).toBe(
        'Companhia Desconhecida 123'
      );
    });
  });

  describe('formatDepartureDate()', () => {
    it.each([
      ['vazio', '', ''],
      ['nulo', null, ''],
      ['formato MM/AAAA', '05/2027', '05/2027'],
      ['formato DD/MM/AAAA', '20/01/2027', '20/01/2027'],
      ['ISO (data)', '2027-01-20', '20/01/2027'],
      ['timestamp numérico', Date.UTC(2027, 0, 20), '20/01/2027'],
      ['texto inválido', 'data-invalida', 'data-invalida'],
    ])('deve formatar corretamente quando %s', (_label, value, expected) => {
      expect(component['formatDepartureDate'](value)).toBe(expected);
    });
  });

  // ==========================================================================
  // Filtros dos autocompletes
  // ==========================================================================
  describe('filtros dos autocompletes', () => {
    it('deve limitar os profissionais a 10 opções sem termo e filtrar por nome (sem diferenciar caixa)', async () => {
      const manyProfessionals = Array.from({ length: 12 }, (_, i) => ({
        id: i + 1,
        name: i === 11 ? 'Zélia Especial' : `Profissional ${i + 1}`,
      }));
      costAssistanceServiceMock.getPaymentProfessionals.mockReturnValueOnce(of(manyProfessionals));
      await createComponent(baseDialogData);

      const emissions = collect(component['filteredPaymentProfessionalOptions']);
      expect(emissions.at(-1)).toHaveLength(10);

      component['paymentProfessionalControl'].setValue('  ZÉLIA ');
      expect(emissions.at(-1)).toEqual([manyProfessionals[11]]);

      component['paymentProfessionalControl'].setValue({ id: 12, name: 'Zélia Especial' });
      expect(emissions.at(-1)).toEqual([manyProfessionals[11]]);

      component['paymentProfessionalControl'].setValue({ id: 1 } as never);
      expect(emissions.at(-1)).toHaveLength(10);

      component['paymentProfessionalControl'].setValue(null);
      expect(emissions.at(-1)).toHaveLength(10);
    });

    it('deve ignorar profissionais sem nome ao filtrar por termo', async () => {
      costAssistanceServiceMock.getPaymentProfessionals.mockReturnValueOnce(
        of([{ id: 1 }, { id: 2, name: 'Ana' }])
      );
      await createComponent(baseDialogData);

      const emissions = collect(component['filteredPaymentProfessionalOptions']);
      component['paymentProfessionalControl'].setValue('ana');

      expect(emissions.at(-1)).toEqual([{ id: 2, name: 'Ana' }]);
    });

    it('deve filtrar ajudas de custo pelo texto exibido', () => {
      const emissions = collect(component['filteredCostAssistanceOptions']);
      expect(emissions.at(-1)).toEqual([mockCostAssistances[0]]);

      component['costAssistanceControl'].setValue('inicial');
      expect(emissions.at(-1)).toEqual([mockCostAssistances[0]]);

      component['costAssistanceControl'].setValue('inexistente');
      expect(emissions.at(-1)).toEqual([]);

      component['costAssistanceControl'].setValue(mockCostAssistances[0] as never);
      expect(emissions.at(-1)).toEqual([mockCostAssistances[0]]);

      component['costAssistanceControl'].setValue({ id: 9 } as never);
      expect(emissions.at(-1)).toEqual([mockCostAssistances[0]]);
    });

    it('deve filtrar viagens pelo texto exibido', () => {
      const emissions = collect(component['filteredTravelOptions']);
      expect(emissions.at(-1)).toEqual([mockTravels[0]]);

      component['travelControl'].setValue('gru');
      expect(emissions.at(-1)).toEqual([mockTravels[0]]);

      component['travelControl'].setValue('POA');
      expect(emissions.at(-1)).toEqual([]);

      component['travelControl'].setValue(mockTravels[0] as never);
      expect(emissions.at(-1)).toEqual([mockTravels[0]]);

      component['travelControl'].setValue(null);
      expect(emissions.at(-1)).toEqual([mockTravels[0]]);
    });

    it('filterOptions deve retornar as primeiras opções sem termo e nenhuma para tipo desconhecido', () => {
      const options = [{ id: 1, name: 'Ana' }];

      expect(component['filterOptions']('', options, 'professional')).toEqual(options);
      expect(component['filterOptions']('ana', options, 'desconhecido' as never)).toEqual([]);
    });
  });

  // ==========================================================================
  // Effect de habilitação
  // ==========================================================================
  describe('effect de habilitação', () => {
    it('deve desabilitar tudo durante a submissão e reabilitar ao final', () => {
      component['isSubmitting'].set(true);
      fixture.detectChanges();

      expect(component['step1FormGroup'].disabled).toBe(true);
      expect(component['step2FormGroup'].disabled).toBe(true);
      expect(component['paymentProfessionalControl'].disabled).toBe(true);

      component['isSubmitting'].set(false);
      fixture.detectChanges();

      expect(component['step1FormGroup'].enabled).toBe(true);
      expect(component['step2FormGroup'].enabled).toBe(true);
      expect(component['paymentProfessionalControl'].enabled).toBe(true);
    });

    it('não deve quebrar quando os formulários ainda não existirem', () => {
      component['step1FormGroup'] = undefined as unknown as FormGroup;
      component['step2FormGroup'] = undefined as unknown as FormGroup;

      component['isSubmitting'].set(true);
      expect(() => fixture.detectChanges()).not.toThrow();
      expect(component['travelControl'].disabled).toBe(true);

      component['isSubmitting'].set(false);
      expect(() => fixture.detectChanges()).not.toThrow();
      expect(component['travelControl'].enabled).toBe(true);
    });
  });

  // ==========================================================================
  // Slots e Drag & Drop
  // ==========================================================================
  describe('slots e drag & drop', () => {
    it('deve considerar os slots válidos quando todos os obrigatórios tiverem arquivo', () => {
      fillRequiredSlots();
      expect(component['areSlotsValid']()).toBe(true);
    });

    it('dropToSlot deve transferir um arquivo disponível para o slot e validar o step2', () => {
      const available = component['availableFiles']();
      const slot0 = component['fixedSlots']()[0].assignedFile;

      component['dropToSlot'](dropEvent(available, slot0, 1, 3), 0);

      expect(component['fixedSlots']()[0].assignedFile).toEqual([mockAttachments[1]]);
      expect(component['availableFiles']()).toEqual([mockAttachments[0], mockAttachments[2]]);
      expect(component['step2FormGroup'].hasError('incompleteSlots')).toBe(true);
    });

    it('dropToSlot deve limpar o erro do step2 quando o último slot obrigatório for preenchido', () => {
      component['fixedSlots'].update((slots) =>
        slots.map((slot, index) => ({
          ...slot,
          assignedFile: index === 0 || index === 2 ? [{ id: 1 } as PatientRequestAttachment] : [],
        }))
      );
      const available = component['availableFiles']();
      const slot3 = component['fixedSlots']()[3].assignedFile;

      component['dropToSlot'](dropEvent(available, slot3, 0, 0), 3);

      expect(component['areSlotsValid']()).toBe(true);
      expect(component['step2FormGroup'].hasError('incompleteSlots')).toBe(false);
      expect(component['step2FormGroup'].errors).toBeNull();
    });

    it('dropToSlot deve reordenar quando o arquivo for solto no mesmo slot', () => {
      const a = { id: 1 } as PatientRequestAttachment;
      const b = { id: 2 } as PatientRequestAttachment;
      component['fixedSlots'].update((slots) =>
        slots.map((slot, index) => ({ ...slot, assignedFile: index === 0 ? [a, b] : [] }))
      );
      const slot0 = component['fixedSlots']()[0].assignedFile;

      component['dropToSlot'](dropEvent(slot0, slot0, 0, 1), 0);

      expect(component['fixedSlots']()[0].assignedFile).toEqual([b, a]);
    });

    it('dropToAvailable deve reordenar arquivos na própria lista de disponíveis', () => {
      const available = component['availableFiles']();

      component['dropToAvailable'](dropEvent(available, available, 0, 2));

      expect(component['availableFiles']()).toEqual([
        mockAttachments[1],
        mockAttachments[2],
        mockAttachments[0],
      ]);
    });

    it('dropToAvailable deve devolver o arquivo de um slot para a lista de disponíveis e invalidar o step2', () => {
      // fillRequiredSlots() já lê areSlotsValid() (como o template faria), deixando o computed em cache como true.
      fillRequiredSlots();
      expect(component['areSlotsValid']()).toBe(true);
      const available = component['availableFiles']();
      const slot0 = component['fixedSlots']()[0].assignedFile;

      component['dropToAvailable'](dropEvent(slot0, available, 0, 0));

      expect(component['fixedSlots']()[0].assignedFile).toEqual([]);
      expect(component['availableFiles']()[0]).toEqual({ id: 901 });
      expect(component['areSlotsValid']()).toBe(false);
      expect(component['step2FormGroup'].hasError('incompleteSlots')).toBe(true);
    });

    it.each([
      ['lista vazia', { data: [] }, true],
      ['lista com arquivo', { data: [{ id: 1 }] }, false],
      ['data ausente', {}, false],
      ['drop indefinido', undefined, false],
    ])('isSlotAvailable deve retornar o valor correto quando %s', (_label, drop, expected) => {
      expect(component['isSlotAvailable'](null, drop as never)).toBe(expected);
    });

    it('removeFileFromSlot deve devolver o arquivo do slot para a lista de disponíveis', () => {
      fillRequiredSlots();

      component['removeFileFromSlot'](2);

      expect(component['fixedSlots']()[2].assignedFile).toEqual([]);
      expect(component['availableFiles']().at(-1)).toEqual({ id: 903 });
      expect(component['areSlotsValid']()).toBe(false);
      expect(component['step2FormGroup'].hasError('incompleteSlots')).toBe(true);
    });

    it('removeFileFromSlot não deve alterar os disponíveis quando o slot estiver vazio', () => {
      component['removeFileFromSlot'](1);

      expect(component['availableFiles']()).toEqual(mockAttachments);
    });

    it('removeFileFromSlot não deve adicionar item quando o arquivo removido for indefinido', () => {
      component['fixedSlots'].update((slots) =>
        slots.map((slot, index) => ({
          ...slot,
          assignedFile: index === 1 ? [undefined as unknown as PatientRequestAttachment] : [],
        }))
      );

      component['removeFileFromSlot'](1);

      expect(component['fixedSlots']()[1].assignedFile).toEqual([]);
      expect(component['availableFiles']()).toEqual(mockAttachments);
    });
  });

  // ==========================================================================
  // isFormInvalid
  // ==========================================================================
  describe('isFormInvalid', () => {
    it('deve ser true com step1 inválido', () => {
      fillRequiredSlots();
      expect(component['isFormInvalid']).toBe(true);
    });

    it('deve ser true com slots obrigatórios vazios mesmo com step1 válido', () => {
      fillValidStep1();
      expect(component['isFormInvalid']).toBe(true);
    });

    it('deve ser true durante a submissão ou o carregamento de profissionais', () => {
      fillValidStep1();
      fillRequiredSlots();
      expect(component['isFormInvalid']).toBe(false);

      component['isSubmitting'].set(true);
      expect(component['isFormInvalid']).toBe(true);

      component['isSubmitting'].set(false);
      component['isLoadingProfessionals'].set(true);
      expect(component['isFormInvalid']).toBe(true);
    });
  });

  // ==========================================================================
  // onSubmit
  // ==========================================================================
  describe('onSubmit()', () => {
    it('não deve submeter e deve marcar os formulários como touched quando estiver inválido', () => {
      const tramitSpy = vi.spyOn(component['tramitPatientRequestForm'], 'markAllAsTouched');
      const step1Spy = vi.spyOn(component['step1FormGroup'], 'markAllAsTouched');

      component['onSubmit']();

      expect(tramitSpy).toHaveBeenCalledTimes(1);
      // 1x propagado pelo tramitPatientRequestForm (pai) + 1x pela chamada direta no componente
      expect(step1Spy).toHaveBeenCalledTimes(2);
      expect(component['step1FormGroup'].get('payment_professional_id')?.touched).toBe(true);
      expect(costAssistanceServiceMock.processPatientRequestToPayment).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      fillValidStep1();
      fillRequiredSlots();
      costAssistanceServiceMock.processPatientRequestToPayment.mockReturnValueOnce(
        new Subject<ApiResponse>()
      );

      component['onSubmit']();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(costAssistanceServiceMock.processPatientRequestToPayment).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['dados sem patient_request', {}],
      ['patient_request sem id', { patient_request: {} }],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'deve exibir mensagem de erro quando requestId estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as ProcessDialogData | null);
        fillValidStep1();
        fillRequiredSlots();

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador da solicitação não encontrado.'
        );
        expect(costAssistanceServiceMock.processPatientRequestToPayment).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
      }
    );

    it.each([
      ['0', 0],
      ['texto não numérico', 'abc'],
    ])(
      'deve exibir mensagem de profissional obrigatório quando payment_professional_id for %s',
      (_label, value) => {
        fillValidStep1();
        fillRequiredSlots();
        component['step1FormGroup'].patchValue({ payment_professional_id: value });

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'A seleção do profissional é obrigatória.'
        );
        expect(costAssistanceServiceMock.processPatientRequestToPayment).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
      }
    );

    it('deve desabilitar durante o envio, enviar payload com anexos dos slots, notificar canal e fechar dialog no sucesso', () => {
      fillValidStep1();
      fillRequiredSlots();
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.processPatientRequestToPayment.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['step1FormGroup'].disabled).toBe(true);
      expect(component['paymentProfessionalControl'].disabled).toBe(true);
      expect(costAssistanceServiceMock.processPatientRequestToPayment).toHaveBeenCalledWith(77, {
        payment_professional_id: 1,
        cost_assistance_id: 1,
        travel_id: 5,
        attachments: [{ id: 901 }, { id: 903 }, { id: 904 }],
      });

      response$.next({ message: 'Processado pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['step1FormGroup'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Processado pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve converter payment_professional_id para número e incluir anexo do slot opcional', () => {
      fillValidStep1();
      fillRequiredSlots();
      component['step1FormGroup'].patchValue({ payment_professional_id: '2' });
      component['fixedSlots'].update((slots) =>
        slots.map((slot, index) =>
          index === 1 ? { ...slot, assignedFile: [{ id: 902 } as PatientRequestAttachment] } : slot
        )
      );
      costAssistanceServiceMock.processPatientRequestToPayment.mockReturnValueOnce(of({}));

      component['onSubmit']();

      expect(costAssistanceServiceMock.processPatientRequestToPayment).toHaveBeenCalledWith(
        77,
        expect.objectContaining({
          payment_professional_id: 2,
          attachments: [{ id: 901 }, { id: 902 }, { id: 903 }, { id: 904 }],
        })
      );
    });

    it('deve ignorar anexos sem id numérico no payload', () => {
      fillValidStep1();
      component['fixedSlots'].update((slots) =>
        slots.map((slot, index) => ({
          ...slot,
          assignedFile: slot.required
            ? [{ id: index === 2 ? '903' : index === 3 ? undefined : 901 } as unknown as PatientRequestAttachment]
            : [],
        }))
      );
      component['validateSlots']();
      costAssistanceServiceMock.processPatientRequestToPayment.mockReturnValueOnce(of({}));

      component['onSubmit']();

      expect(costAssistanceServiceMock.processPatientRequestToPayment).toHaveBeenCalledWith(
        77,
        expect.objectContaining({ attachments: [{ id: 901 }] })
      );
    });

    it('deve enviar null para ajuda de custo e viagem quando esses campos estiverem desabilitados (ausentes em value)', () => {
      fillValidStep1();
      fillRequiredSlots();
      component['step1FormGroup'].get('cost_assistance_id')?.disable();
      component['step1FormGroup'].get('travel_id')?.disable();
      costAssistanceServiceMock.processPatientRequestToPayment.mockReturnValueOnce(of({}));

      component['onSubmit']();

      expect(costAssistanceServiceMock.processPatientRequestToPayment).toHaveBeenCalledWith(77, {
        payment_professional_id: 1,
        cost_assistance_id: null,
        travel_id: null,
        attachments: [{ id: 901 }, { id: 903 }, { id: 904 }],
      });
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      fillValidStep1();
      fillRequiredSlots();
      costAssistanceServiceMock.processPatientRequestToPayment.mockReturnValueOnce(of(response));

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação processada para pagamento com sucesso!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e liberar nova submissão em caso de falha', () => {
      fillValidStep1();
      fillRequiredSlots();
      costAssistanceServiceMock.processPatientRequestToPayment
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Profissional sem disponibilidade.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Profissional sem disponibilidade.');
      expect(component['isSubmitting']()).toBe(false);
      expect(component['step1FormGroup'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar processar a solicitação para pagamento.'
      );

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar processar a solicitação para pagamento.'
      );
      expect(costAssistanceServiceMock.processPatientRequestToPayment).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});