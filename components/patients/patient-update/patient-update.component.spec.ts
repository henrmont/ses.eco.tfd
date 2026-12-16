// src/app/tfd/components/patients/patient-update/patient-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { saveAs } from 'file-saver';
import moment from 'moment';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { IbgeMunicipality, IbgeService } from '../../../../core/services/ibge.service';
import { MessageService } from '../../../../core/services/message.service';
import { StorageService } from '../../../../core/services/storage.service';
import { ViacepService } from '../../../../core/services/viacep.service';
import { CustomValidators } from '../../../../core/validators/custom.validator';
import { Race } from '../../../enums/race';
import { PatientCare } from '../../../models/patient-care.model';
import { Patient } from '../../../models/patient.model';
import { PatientService } from '../../../services/patient.service';
import { PatientUpdateComponent } from './patient-update.component';

vi.mock('file-saver', () => ({
  saveAs: vi.fn(),
}));

type PatientUpdateDialogData = {
  patient_care: PatientCare;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

const MUNICIPALITIES_MOCK: IbgeMunicipality[] = [
  { id: 5103403, nome: 'Cuiabá', uf: 'MT' },
  { id: 5108402, nome: 'Várzea Grande', uf: 'MT' },
  { id: 5107602, nome: 'Rondonópolis', uf: 'MT' },
  { id: 3550308, nome: 'São Paulo', uf: 'SP' },
];

describe('PatientUpdateComponent', () => {
  let component: PatientUpdateComponent;
  let fixture: ComponentFixture<PatientUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let viacepServiceMock: {
    getAddress: ReturnType<typeof vi.fn>;
  };
  let ibgeServiceMock: {
    getMunicipalities: ReturnType<typeof vi.fn>;
  };
  let patientServiceMock: {
    updatePatient: ReturnType<typeof vi.fn>;
    cnsPatientExistsValidator: ReturnType<typeof vi.fn>;
    documentPatientExistsValidator: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let storageServiceMock: {
    download: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  // Resultado devolvido pelos validators assíncronos de duplicidade (lido a cada validação).
  let cnsExistsResult$: Observable<Record<string, boolean> | null>;
  let documentExistsResult$: Observable<Record<string, boolean> | null>;

  let capturedCnsFoundCallback: ((found: Patient) => void) | undefined;
  let capturedDocFoundCallback: ((found: Patient) => void) | undefined;

  const basePatient = {
    id: 12,
    cns: '700000000000001',
    document_type: 'CPF',
    document: '12345678901',
    name: 'João da Silva',
    birth_date: '1990-05-15',
    gender: 'MASCULINO',
    newborn: false,
    race: Race.PARDA,
    ethnicity: '',
    marital_status: 'SOLTEIRO',
    mother_name: 'Maria da Silva',
    father_name: 'José da Silva',
    naturalness: 'Cuiabá - MT',
    phone: '6533221100',
    cell_phone: '65999887766',
    email: 'joao@exemplo.com',
    profession: 'Analista',
    deficiency: 'Nenhuma',
    cep: '78000-000',
    address: 'Rua das Flores',
    number: '100',
    complement: 'Apto 1',
    neighborhood: 'Centro',
    city: 'Cuiabá',
    state: 'MT',
    patient_info: {
      control_number: 'CTRL-01',
      sigadoc: 'SIG-001',
      observation: 'Observação inicial',
    },
  } as unknown as Patient;

  // Overrides livres (Record) para poder simular dados legados/inválidos vindos do backend,
  // como etnia vazia ou fora do enum, sem brigar com a tipagem de Patient.
  function careData(patient: Record<string, unknown> = {}, id = 40): PatientUpdateDialogData {
    return {
      patient_care: { id, patient: { ...basePatient, ...patient } } as unknown as PatientCare,
    };
  }

  async function createComponent(dialogData: PatientUpdateDialogData | null): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientUpdateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: ViacepService, useValue: viacepServiceMock },
          { provide: IbgeService, useValue: ibgeServiceMock },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: StorageService, useValue: storageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientUpdateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function makeFormsValid(careId: number | null = 40): void {
    const cnsCtrl = component['identificationForm'].controls.cns;
    const docCtrl = component['identificationForm'].controls.document;
    const birthCtrl = component['personalForm'].controls.birth_date;

    cnsCtrl.clearValidators();
    cnsCtrl.clearAsyncValidators();
    cnsCtrl.setValue('700000000000001');
    cnsCtrl.setErrors(null);
    cnsCtrl.updateValueAndValidity();

    docCtrl.clearValidators();
    docCtrl.clearAsyncValidators();
    docCtrl.setValue('12345678901');
    docCtrl.setErrors(null);
    docCtrl.updateValueAndValidity();

    birthCtrl.clearValidators();
    birthCtrl.setValue(moment('1990-05-15', 'YYYY-MM-DD', true));
    birthCtrl.setErrors(null);
    birthCtrl.updateValueAndValidity();

    component['personalForm'].patchValue({
      name: 'João da Silva',
      gender: 'MASCULINO',
      race: Race.PARDA,
      naturalness: 'Cuiabá - MT',
      email: '',
    });

    component['addressForm'].patchValue({
      cep: '78000-000',
      address: 'Rua das Flores',
      number: '100',
      neighborhood: 'Centro',
    });

    component['infoForm'].patchValue({
      sigadoc: 'SIG-001',
    });

    if (careId != null) {
      (component as unknown as { data: PatientUpdateDialogData | null }).data = careData({}, careId);
    }

    component['syncFormsState']();
  }

  function lastPayload(): Record<string, unknown> {
    return patientServiceMock.updatePatient.mock.calls.at(-1)?.[1];
  }

  beforeEach(async () => {
    vi.spyOn(CustomValidators, 'cnsValidator').mockReturnValue(() => null);
    vi.spyOn(CustomValidators, 'cpfOrCnjValidator').mockReturnValue(() => null);
    vi.spyOn(CustomValidators, 'dateValidator').mockReturnValue(() => null);
    vi.spyOn(CustomValidators, 'birthDateValidator').mockReturnValue(() => null);

    capturedCnsFoundCallback = undefined;
    capturedDocFoundCallback = undefined;

    broadcastChannelMock = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return broadcastChannelMock;
      })
    );

    viacepServiceMock = {
      getAddress: vi.fn().mockReturnValue(
        of({
          logradouro: 'Av. Historiador Rubens de Mendonça',
          bairro: 'Bosque da Saúde',
          localidade: 'Cuiabá',
          uf: 'MT',
        })
      ),
    };

    ibgeServiceMock = {
      getMunicipalities: vi.fn().mockReturnValue(of(MUNICIPALITIES_MOCK)),
    };

    cnsExistsResult$ = of(null);
    documentExistsResult$ = of(null);

    patientServiceMock = {
      updatePatient: vi.fn(),
      cnsPatientExistsValidator: vi.fn((_initial, onFound) => {
        capturedCnsFoundCallback = onFound;
        return () => cnsExistsResult$;
      }),
      documentPatientExistsValidator: vi.fn((_initial, onFound) => {
        capturedDocFoundCallback = onFound;
        return () => documentExistsResult$;
      }),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    storageServiceMock = {
      download: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent(careData());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, inicializar formulários, carregar naturalidades e abrir BroadcastChannel', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['naturalnessLoading']()).toBe(false);
    expect(component['personalForm'].controls.ethnicity.disabled).toBe(true);
    expect(component['personalForm'].controls.name.value).toBe('João da Silva');
    expect(component['addressForm'].controls.cep.value).toBe('78000-000');
    expect(component['infoForm'].controls.sigadoc.value).toBe('SIG-001');
    expect(ibgeServiceMock.getMunicipalities).toHaveBeenCalledTimes(1);
    expect(component['filteredNaturalnessOptions']()).toEqual(['Cuiabá - MT']);
    expect(component['isFormInvalidOrPending']()).toBe(false);
    expect(component['isFormsPristine']()).toBe(true);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve inicializar com valores padrão quando data for null', async () => {
    await createComponent(null);

    expect(component['identificationForm'].controls.document_type.value).toBe('CPF');
    expect(component['personalForm'].controls.birth_date.value).toBeNull();
    expect(component['personalForm'].controls.ethnicity.disabled).toBe(true);
    expect(component['filteredNaturalnessOptions']()).toEqual([]);
  });

  it('deve definir a data mínima de nascimento como 01/01/1900', () => {
    expect(component['minBirthDate'].format('YYYY-MM-DD')).toBe('1900-01-01');
  });

  describe('Duplicidade de CNS e documento (validators assíncronos)', () => {
    it('deve registrar os validators com os valores atuais do paciente', () => {
      expect(patientServiceMock.cnsPatientExistsValidator).toHaveBeenCalledWith(
        '700000000000001',
        expect.any(Function)
      );
      expect(patientServiceMock.documentPatientExistsValidator).toHaveBeenCalledWith(
        '12345678901',
        expect.any(Function)
      );
    });

    it('deve registrar os validators com null quando não houver paciente', async () => {
      await createComponent(null);

      expect(patientServiceMock.cnsPatientExistsValidator).toHaveBeenLastCalledWith(
        null,
        expect.any(Function)
      );
      expect(patientServiceMock.documentPatientExistsValidator).toHaveBeenLastCalledWith(
        null,
        expect.any(Function)
      );
    });

    it('deve marcar erro, exibir mensagem e bloquear o envio quando o CNS já pertencer a outro paciente', () => {
      cnsExistsResult$ = of({ cnsExists: true });
      const cns = component['identificationForm'].controls.cns;

      cns.setValue('898001160660008');

      expect(cns.hasError('cnsExists')).toBe(true);
      expect(component['getErrorMessage'](cns, 'cns')).toBe('Este CNS já está cadastrado.');
      expect(component['isFormInvalidOrPending']()).toBe(true);

      component['onSubmit']();

      expect(patientServiceMock.updatePatient).not.toHaveBeenCalled();
    });

    it('deve marcar erro, exibir mensagem e bloquear o envio quando o documento já pertencer a outro paciente', () => {
      documentExistsResult$ = of({ documentExists: true });
      const document = component['identificationForm'].controls.document;

      document.setValue('98765432100');

      expect(document.hasError('documentExists')).toBe(true);
      expect(component['getErrorMessage'](document, 'document')).toBe(
        'Este documento já está cadastrado.'
      );
      expect(component['isFormInvalidOrPending']()).toBe(true);

      component['onSubmit']();

      expect(patientServiceMock.updatePatient).not.toHaveBeenCalled();
    });

    it('deve liberar o formulário quando o CNS deixar de ser duplicado', () => {
      cnsExistsResult$ = of({ cnsExists: true });
      const cns = component['identificationForm'].controls.cns;
      cns.setValue('898001160660008');
      expect(component['isFormInvalidOrPending']()).toBe(true);

      cnsExistsResult$ = of(null);
      cns.setValue('700000000000001');

      expect(cns.hasError('cnsExists')).toBe(false);
      expect(component['isFormInvalidOrPending']()).toBe(false);
    });

    it('não deve enviar enquanto a verificação estiver pendente', () => {
      cnsExistsResult$ = NEVER;
      component['identificationForm'].controls.cns.setValue('898001160660008');

      expect(component['identificationForm'].pending).toBe(true);
      expect(component['isFormInvalidOrPending']()).toBe(true);

      component['onSubmit']();

      expect(patientServiceMock.updatePatient).not.toHaveBeenCalled();
    });
  });

  describe('Mensagens de erro (getErrorMessage)', () => {
    it('deve retornar null quando o controle não tiver erros', () => {
      const control = component['personalForm'].controls.name;

      expect(component['getErrorMessage'](control, 'name')).toBeNull();
    });

    it('deve retornar apenas a primeira mensagem conforme a ordem de prioridade', () => {
      const control = component['personalForm'].controls.birth_date;
      control.setErrors({ required: true, matDatepickerParse: { text: '99/99/9999' } });

      expect(component['getErrorMessage'](control, 'birth_date')).toBe(
        'Digite uma data válida (DD/MM/AAAA).'
      );
    });

    it('deve retornar a mensagem de obrigatoriedade quando só houver required', () => {
      const control = component['personalForm'].controls.birth_date;
      control.setErrors({ required: true });

      expect(component['getErrorMessage'](control, 'birth_date')).toBe(
        'A data de nascimento é obrigatória.'
      );
    });

    it('deve retornar a mensagem de data mínima para matDatepickerMin', () => {
      const control = component['personalForm'].controls.birth_date;
      control.setErrors({ matDatepickerMin: { min: component['minBirthDate'] } });

      expect(component['getErrorMessage'](control, 'birth_date')).toBe(
        'A data de nascimento deve ser a partir de 01/01/1900.'
      );
    });

    it('deve priorizar required sobre cnjInvalid no documento', () => {
      const control = component['identificationForm'].controls.document;
      control.setErrors({ cnjInvalid: true, required: true });

      expect(component['getErrorMessage'](control, 'document')).toBe('O documento é obrigatório.');
    });

    it('deve retornar null para erro sem mensagem mapeada ou campo desconhecido', () => {
      const control = component['personalForm'].controls.name;
      control.setErrors({ erroDesconhecido: true });

      expect(component['getErrorMessage'](control, 'name')).toBeNull();
      expect(component['getErrorMessage'](control, 'campo_inexistente')).toBeNull();
    });
  });

  describe('Etnia condicionada à raça indígena', () => {
    it('deve habilitar e tornar obrigatória a etnia ao selecionar raça indígena', () => {
      const { race, ethnicity } = component['personalForm'].controls;

      race.setValue(Race.INDÍGENA);

      expect(ethnicity.enabled).toBe(true);
      expect(ethnicity.hasError('required')).toBe(true);
      expect(component['isFormInvalidOrPending']()).toBe(true);

      ethnicity.setValue(component['options'].ethnicities[0]);
      expect(ethnicity.valid).toBe(true);
      expect(component['isFormInvalidOrPending']()).toBe(false);
    });

    it('deve limpar e desabilitar a etnia quando a raça deixar de ser indígena', () => {
      const { race, ethnicity } = component['personalForm'].controls;
      race.setValue(Race.INDÍGENA);
      ethnicity.setValue(component['options'].ethnicities[0]);

      race.setValue(Race.BRANCA);

      expect(ethnicity.disabled).toBe(true);
      expect(ethnicity.value).toBe('');
      expect(ethnicity.hasError('required')).toBe(false);
    });

    it('deve iniciar com etnia habilitada e preenchida para paciente indígena', async () => {
      const ethnicity = Object.values(component['options'].ethnicities)[0];
      await createComponent(careData({ race: Race.INDÍGENA, ethnicity }));

      const ctrl = component['personalForm'].controls.ethnicity;
      expect(ctrl.enabled).toBe(true);
      expect(ctrl.value).toBe(ethnicity);
      expect(ctrl.valid).toBe(true);
    });

    it('deve iniciar inválido quando paciente indígena estiver sem etnia', async () => {
      await createComponent(careData({ race: Race.INDÍGENA, ethnicity: '' }));

      expect(component['personalForm'].controls.ethnicity.hasError('required')).toBe(true);
      expect(component['isFormInvalidOrPending']()).toBe(true);
    });

    it('deve descartar etnia gravada quando a raça do paciente não for indígena', async () => {
      await createComponent(careData({ race: Race.PARDA, ethnicity: 'Qualquer' }));

      const ctrl = component['personalForm'].controls.ethnicity;
      expect(ctrl.disabled).toBe(true);
      expect(ctrl.value).toBe('');
    });
  });

  describe('Naturalidade (IBGE)', () => {
    it('não deve sugerir opções com menos de 2 caracteres', () => {
      component['personalForm'].controls.naturalness.setValue('C');

      expect(component['filteredNaturalnessOptions']()).toEqual([]);
    });

    it('deve filtrar no formato "Cidade - UF" ignorando acentos e maiúsculas', () => {
      component['personalForm'].controls.naturalness.setValue('varzea');

      expect(component['filteredNaturalnessOptions']()).toEqual(['Várzea Grande - MT']);
    });

    it('deve permitir buscar pela UF', () => {
      component['personalForm'].controls.naturalness.setValue('- mt');

      expect(component['filteredNaturalnessOptions']()).toEqual([
        'Cuiabá - MT',
        'Várzea Grande - MT',
        'Rondonópolis - MT',
      ]);
    });

    it('deve limitar as sugestões a 50 resultados', async () => {
      ibgeServiceMock.getMunicipalities.mockReturnValue(
        of(
          Array.from({ length: 60 }, (_, i) => ({ id: i, nome: `Santa Cidade ${i}`, uf: 'MT' }))
        )
      );
      await createComponent(careData());

      component['personalForm'].controls.naturalness.setValue('santa');

      expect(component['filteredNaturalnessOptions']()).toHaveLength(50);
    });

    it('deve lidar com lista vazia do IBGE', async () => {
      ibgeServiceMock.getMunicipalities.mockReturnValue(of([]));
      await createComponent(careData());

      expect(component['filteredNaturalnessOptions']()).toEqual([]);
      expect(component['naturalnessLoading']()).toBe(false);
    });

    it('deve exibir mensagem e encerrar o loading quando o IBGE falhar', async () => {
      ibgeServiceMock.getMunicipalities.mockReturnValue(throwError(() => new Error('Falha IBGE')));
      await createComponent(careData());

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível carregar a lista de naturalidades.'
      );
      expect(component['naturalnessLoading']()).toBe(false);
      expect(component['filteredNaturalnessOptions']()).toEqual([]);
    });

    it('deve selecionar naturalidade e marcar como dirty', () => {
      component['onNaturalnessSelected']('Várzea Grande - MT');

      expect(component['personalForm'].controls.naturalness.value).toBe('Várzea Grande - MT');
      expect(component['personalForm'].controls.naturalness.dirty).toBe(true);
      expect(component['isFormsPristine']()).toBe(false);
    });
  });

  describe('Campos auxiliares, anexos e CEP (ViaCEP)', () => {
    it('deve filtrar caracteres em onlyNumbersAndSlashes', () => {
      const preventDefault = vi.fn();

      expect(
        component['onlyNumbersAndSlashes']({ key: '5', preventDefault } as unknown as KeyboardEvent)
      ).toBe(true);
      expect(
        component['onlyNumbersAndSlashes']({ key: '/', preventDefault } as unknown as KeyboardEvent)
      ).toBe(true);
      expect(
        component['onlyNumbersAndSlashes']({ key: 'a', preventDefault } as unknown as KeyboardEvent)
      ).toBe(false);
      expect(preventDefault).toHaveBeenCalledTimes(1);
    });

    it('deve atualizar estado de arquivos para todos os FileTypes e marcar formulário correspondente como dirty', () => {
      const types: Array<'cns' | 'document' | 'deficiency' | 'address' | 'sigadoc'> = [
        'cns',
        'document',
        'deficiency',
        'address',
        'sigadoc',
      ];

      for (const type of types) {
        const file = new File(['conteudo'], `${type}.pdf`, { type: 'application/pdf' });
        component['onFileSelected']({ target: { files: [file] } } as unknown as Event, type);
        expect(component['files'][type].file).toBe(file);
        expect(component['files'][type].label()).toBe(`${type}.pdf`);
        expect(component['files'][type].hasFile()).toBe(true);
      }

      expect(component['identificationForm'].dirty).toBe(true);
      expect(component['personalForm'].dirty).toBe(true);
      expect(component['addressForm'].dirty).toBe(true);
      expect(component['infoForm'].dirty).toBe(true);
      expect(component['hasAttachedFiles']()).toBe(true);
      expect(component['isFormsPristine']()).toBe(false);
    });

    it('deve ignorar onFileSelected quando nenhum arquivo for selecionado', () => {
      component['onFileSelected']({ target: { files: [] } } as unknown as Event, 'cns');

      expect(component['files'].cns.hasFile()).toBe(false);
      expect(component['isFormsPristine']()).toBe(true);
    });

    it('deve filtrar profissões ignorando acentos e maiúsculas', () => {
      const firstProfession = component['options'].professions[0];
      const typed = firstProfession
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toUpperCase();

      component['personalForm'].controls.profession.setValue(typed);

      expect(component['filteredProfessionsOptions']()).toContain(firstProfession);
    });

    it('deve filtrar opções de UF', () => {
      component['addressForm'].controls.state.setValue('MT');

      expect(component['filteredUfsOptions']()).toContain('MT');
    });

    it('deve buscar endereço no ViaCEP após debounce ao digitar CEP com 8 dígitos e tratar erro ou resposta com "erro"', async () => {
      vi.useFakeTimers();
      await createComponent(careData());

      component['addressForm'].controls.cep.setValue('78050-000');
      await vi.advanceTimersByTimeAsync(450);

      expect(viacepServiceMock.getAddress).toHaveBeenCalledWith('78050000');
      expect(component['addressForm'].controls.address.value).toBe(
        'Av. Historiador Rubens de Mendonça'
      );
      expect(component['addressForm'].controls.neighborhood.value).toBe('Bosque da Saúde');
      expect(component['addressForm'].controls.city.value).toBe('Cuiabá');
      expect(component['addressForm'].controls.state.value).toBe('MT');

      viacepServiceMock.getAddress.mockReturnValueOnce(of({ erro: true }));
      component['addressForm'].controls.cep.setValue('78050-001');
      await vi.advanceTimersByTimeAsync(450);
      expect(component['addressForm'].controls.address.value).toBe(
        'Av. Historiador Rubens de Mendonça'
      );

      viacepServiceMock.getAddress.mockReturnValueOnce(
        throwError(() => new Error('ViaCEP offline'))
      );
      component['addressForm'].controls.cep.setValue('78050-002');
      await vi.advanceTimersByTimeAsync(450);
      expect(component['addressForm'].controls.address.value).toBe(
        'Av. Historiador Rubens de Mendonça'
      );
    });
  });

  describe('Download de arquivo e populateFromResponse', () => {
    it('deve baixar arquivo quando archiveId for válido e ignorar quando ausente', () => {
      component['download'](null, 'doc.pdf');
      expect(storageServiceMock.download).not.toHaveBeenCalled();

      const blob = new Blob(['pdf-data'], { type: 'application/pdf' });
      storageServiceMock.download.mockReturnValueOnce(of({ archive: blob }));

      component['download'](55, 'comprovante.pdf');
      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 55);
      expect(saveAs).toHaveBeenCalledWith(blob, 'comprovante.pdf');

      storageServiceMock.download.mockReturnValueOnce(of({}));
      component['download'](56, 'vazio.pdf');
      expect(saveAs).toHaveBeenCalledTimes(1);
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar download', () => {
      storageServiceMock.download
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Sem permissão para baixar.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['download'](60, 'arq1.pdf');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Sem permissão para baixar.');

      component['download'](61, 'arq2.pdf');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao realizar o download do arquivo.'
      );
    });

    it('deve popular formulários via callbacks de cns/document existentes e lidar com birth_date e sigadoc alternativos', () => {
      component['identificationForm'].controls.cns.markAsDirty();
      component['identificationForm'].controls.document_type.markAsDirty();
      component['identificationForm'].controls.document.markAsDirty();

      capturedCnsFoundCallback?.({
        ...basePatient,
        cns: '999999999999999',
        document_type: 'CNJ',
        document: '0000000-00.0000.0.00.0000',
        birth_date: '1985-11-20T00:00:00Z',
        sigadoc: 'SIG-ALT',
        patient_info: undefined,
      } as unknown as Patient);

      expect(component['identificationForm'].controls.cns.value).toBe('700000000000001');
      expect(component['personalForm'].controls.birth_date.value?.format('YYYY-MM-DD')).toBe(
        '1985-11-20'
      );
      expect(component['infoForm'].controls.sigadoc.value).toBe('SIG-ALT');

      component['identificationForm'].controls.cns.markAsPristine();
      component['identificationForm'].controls.document_type.markAsPristine();
      component['identificationForm'].controls.document.markAsPristine();

      capturedDocFoundCallback?.({
        ...basePatient,
        cns: '888888888888888',
        document_type: 'CPF',
        document: '98765432100',
        birth_date: 'data-invalida',
        patient_info: { sigadoc: 'SIG-INFO', control_number: 'C2', observation: 'Obs2' },
      } as unknown as Patient);

      expect(component['identificationForm'].controls.cns.value).toBe('888888888888888');
      expect(component['identificationForm'].controls.document.value).toBe('98765432100');
      expect(component['infoForm'].controls.sigadoc.value).toBe('SIG-INFO');
    });

    it('deve aplicar a regra de etnia e atualizar a naturalidade ao popular paciente indígena', () => {
      const ethnicity = component['options'].ethnicities[0];

      capturedCnsFoundCallback?.({
        ...basePatient,
        race: Race.INDÍGENA,
        ethnicity,
        naturalness: 'Várzea Grande - MT',
      } as unknown as Patient);

      const ctrl = component['personalForm'].controls.ethnicity;
      expect(ctrl.enabled).toBe(true);
      expect(ctrl.value).toBe(ethnicity);
      expect(component['personalForm'].controls.naturalness.value).toBe('Várzea Grande - MT');
      expect(component['filteredNaturalnessOptions']()).toEqual(['Várzea Grande - MT']);
      expect(component['isFormsPristine']()).toBe(false);
    });
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando patientCareId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do paciente inválido.'
      );
      expect(patientServiceMock.updatePatient).not.toHaveBeenCalled();
    });

    it('não deve chamar serviço e deve marcar todos os formulários como touched quando inválido', () => {
      component['personalForm'].controls.name.setValue('');

      component['onSubmit']();

      expect(patientServiceMock.updatePatient).not.toHaveBeenCalled();
      expect(component['personalForm'].touched).toBe(true);
      expect(component['addressForm'].touched).toBe(true);
      expect(component['infoForm'].touched).toBe(true);
      expect(component['identificationForm'].touched).toBe(true);
    });

    it('deve atualizar paciente com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      makeFormsValid(40);
      patientServiceMock.updatePatient.mockReturnValue(of({ message: 'Cadastro atualizado!' }));

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.updatePatient).toHaveBeenCalledWith(
        40,
        expect.objectContaining({
          name: 'João da Silva',
          birth_date: '1990-05-15',
          naturalness: 'Cuiabá - MT',
          address: 'Rua das Flores',
          neighborhood: 'Centro',
          sigadoc: 'SIG-001',
        })
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Cadastro atualizado!');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve enviar etnia vazia para não indígena e preenchida para indígena', () => {
      makeFormsValid(40);
      patientServiceMock.updatePatient.mockReturnValue(of({}));

      component['onSubmit']();
      expect(lastPayload()['ethnicity']).toBe('');

      const ethnicity = component['options'].ethnicities[0];
      component['personalForm'].controls.race.setValue(Race.INDÍGENA);
      component['personalForm'].controls.ethnicity.setValue(ethnicity);

      component['onSubmit']();
      expect(lastPayload()['race']).toBe(Race.INDÍGENA);
      expect(lastPayload()['ethnicity']).toBe(ethnicity);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      makeFormsValid(40);
      patientServiceMock.updatePatient.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Paciente atualizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar atualização e reverter isSubmitting', () => {
      makeFormsValid(40);
      patientServiceMock.updatePatient
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'CNS já pertence a outro paciente.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'CNS já pertence a outro paciente.'
      );
      expect(component['isSubmitting']()).toBe(false);

      makeFormsValid(40);
      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Erro ao atualizar paciente.');
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve reabilitar os formulários após erro mantendo a regra da etnia', () => {
      makeFormsValid(40);
      patientServiceMock.updatePatient.mockReturnValue(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();

      expect(component['identificationForm'].controls.cns.enabled).toBe(true);
      expect(component['personalForm'].controls.name.enabled).toBe(true);
      expect(component['addressForm'].enabled).toBe(true);
      expect(component['infoForm'].enabled).toBe(true);
      expect(component['personalForm'].controls.ethnicity.disabled).toBe(true);
    });
  });
});