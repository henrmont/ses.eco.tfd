// src/app/tfd/components/patients/patient-create/patient-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import moment from 'moment';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { IbgeMunicipality, IbgeService } from '../../../../core/services/ibge.service';
import { MessageService } from '../../../../core/services/message.service';
import { ViacepService } from '../../../../core/services/viacep.service';
import { CustomValidators } from '../../../../core/validators/custom.validator';
import { PatientDocumentType } from '../../../enums/patient-document-type';
import { Race } from '../../../enums/race';
import { Patient } from '../../../models/patient.model';
import { PatientService } from '../../../services/patient.service';
import { PatientCreateComponent } from './patient-create.component';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

const MUNICIPALITIES_MOCK: IbgeMunicipality[] = [
  { id: 5103403, nome: 'Cuiabá', uf: 'MT' },
  { id: 5108402, nome: 'Várzea Grande', uf: 'MT' },
  { id: 3550308, nome: 'São Paulo', uf: 'SP' },
  { id: 5300108, nome: 'Brasília', uf: 'DF' },
];

describe('PatientCreateComponent', () => {
  let component: PatientCreateComponent;
  let fixture: ComponentFixture<PatientCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let viacepServiceMock: {
    getAddress: ReturnType<typeof vi.fn>;
  };
  let ibgeServiceMock: {
    getMunicipalities: ReturnType<typeof vi.fn>;
  };
  let patientServiceMock: {
    createPatient: ReturnType<typeof vi.fn>;
    cnsPatientExistsValidator: ReturnType<typeof vi.fn>;
    documentPatientExistsValidator: ReturnType<typeof vi.fn>;
  };

  // Resultado devolvido pelos validators assíncronos de duplicidade (lido a cada validação).
  let cnsExistsResult$: Observable<Record<string, boolean> | null>;
  let documentExistsResult$: Observable<Record<string, boolean> | null>;
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientCreateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: ViacepService, useValue: viacepServiceMock },
          { provide: IbgeService, useValue: ibgeServiceMock },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
        ],
      })
      .overrideComponent(PatientCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientCreateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function fillValidForms(): void {
    // CPF válido padrão para testes (111.444.777-05)
    component['identificationForm'].patchValue({
      cns: '700000000000001',
      document_type: PatientDocumentType.CPF,
      document: '11144477705',
    });

    component['personalForm'].patchValue({
      name: 'Maria Aparecida Souza',
      birth_date: moment('1990-05-15', 'YYYY-MM-DD', true),
      race: Race.PARDA,
      naturalness: 'Cuiabá - MT',
      gender: component['options'].genders[0],
    });

    component['addressForm'].patchValue({
      cep: '78000-000',
      address: 'Rua Barão de Melgaço',
      number: '100',
      neighborhood: 'Centro',
      city: 'Cuiabá',
      state: 'MT',
    });

    component['infoForm'].patchValue({
      sigadoc: 'SIG-12345',
    });

    // Garante que validadores customizados (CNS/CPF/data) não bloqueiem os testes de envio:
    // aqui o foco é o fluxo do onSubmit, não as regras de cada validador.
    if (component['isFormInvalidOrPending']) {
      const { cns, document } = component['identificationForm'].controls;
      const { birth_date } = component['personalForm'].controls;
      [cns, document, birth_date].forEach((control) => {
        control.clearValidators();
        control.updateValueAndValidity();
      });
    }
  }

  function lastPayload(): Patient & Record<string, unknown> {
    return patientServiceMock.createPatient.mock.calls.at(-1)?.[0];
  }

  beforeEach(async () => {
    broadcastChannelMock = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return broadcastChannelMock;
      })
    );

    viacepServiceMock = {
      getAddress: vi.fn(),
    };

    ibgeServiceMock = {
      getMunicipalities: vi.fn().mockReturnValue(of(MUNICIPALITIES_MOCK)),
    };

    cnsExistsResult$ = of(null);
    documentExistsResult$ = of(null);

    patientServiceMock = {
      createPatient: vi.fn(),
      cnsPatientExistsValidator: vi.fn(() => () => cnsExistsResult$),
      documentPatientExistsValidator: vi.fn(() => () => documentExistsResult$),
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
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, inicializar formulários, abrir o BroadcastChannel e iniciar isSubmitting como false', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['identificationForm']).toBeDefined();
    expect(component['personalForm']).toBeDefined();
    expect(component['addressForm']).toBeDefined();
    expect(component['infoForm']).toBeDefined();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Dependência de tipo de documento e máscara', () => {
    it('deve ajustar a máscara para CPF quando document_type for CPF', () => {
      component['identificationForm'].controls.document_type.setValue(PatientDocumentType.CPF);

      expect(component['documentMask']()).toBe('000.000.000-00');
    });

    it('deve voltar para a máscara de certidão quando document_type não for CPF', () => {
      component['identificationForm'].controls.document_type.setValue(PatientDocumentType.CPF);
      component['identificationForm'].controls.document_type.setValue(
        PatientDocumentType.BIRTH_CERTIFICATE
      );

      expect(component['documentMask']()).toBe('000000 00 00 0000 0 00000 000 0000000 00');
    });

    it('deve validar certidão de nascimento com 32 dígitos', () => {
      component['identificationForm'].controls.document_type.setValue(
        PatientDocumentType.BIRTH_CERTIFICATE
      );
      const docControl = component['identificationForm'].controls.document;

      docControl.setValue('123456');
      expect(docControl.errors?.['documentInvalid']).toBe(true);

      const validCert = '12345678901234567890123456789012';
      docControl.setValue(validCert);
      expect(docControl.errors?.['documentInvalid']).toBeUndefined();
    });
  });

  describe('Duplicidade de CNS e documento (validators assíncronos)', () => {
    beforeEach(async () => {
      // Validadores síncronos liberados para garantir que o assíncrono seja executado.
      vi.spyOn(CustomValidators, 'cnsValidator').mockReturnValue(() => null);
      vi.spyOn(CustomValidators, 'cpfValidator').mockReturnValue(() => null);
      await createComponent();
    });

    it('deve registrar os validators de CNS e documento sem valor inicial', () => {
      expect(patientServiceMock.cnsPatientExistsValidator).toHaveBeenCalledWith(
        null,
        expect.any(Function)
      );
      expect(patientServiceMock.documentPatientExistsValidator).toHaveBeenCalledWith(
        null,
        expect.any(Function)
      );
    });

    it('não deve fazer nada quando o callback de paciente encontrado for chamado', () => {
      const onCnsFound = patientServiceMock.cnsPatientExistsValidator.mock.calls[0][1];
      const onDocFound = patientServiceMock.documentPatientExistsValidator.mock.calls[0][1];
      const nameBefore = component['personalForm'].controls.name.value;

      expect(() => onCnsFound({ name: 'Outro Paciente' })).not.toThrow();
      expect(() => onDocFound({ name: 'Outro Paciente' })).not.toThrow();
      expect(component['personalForm'].controls.name.value).toBe(nameBefore);
    });

    it('deve aceitar CNS que não está cadastrado', () => {
      const cns = component['identificationForm'].controls.cns;
      cns.setValue('700000000000001');

      expect(cns.hasError('cnsExists')).toBe(false);
      expect(cns.valid).toBe(true);
    });

    it('deve marcar erro e exibir mensagem quando o CNS já estiver cadastrado', () => {
      cnsExistsResult$ = of({ cnsExists: true });
      const cns = component['identificationForm'].controls.cns;

      cns.setValue('700000000000001');

      expect(cns.hasError('cnsExists')).toBe(true);
      expect(component['getErrorMessage'](cns, 'cns')).toBe('CNS já está cadastrado no sistema.');
      expect(component['identificationForm'].invalid).toBe(true);
    });

    it('deve marcar erro e exibir mensagem quando o documento já estiver cadastrado', () => {
      documentExistsResult$ = of({ documentExists: true });
      component['identificationForm'].controls.document_type.setValue(PatientDocumentType.CPF);
      const document = component['identificationForm'].controls.document;

      document.setValue('11144477705');

      expect(document.hasError('documentExists')).toBe(true);
      expect(component['getErrorMessage'](document, 'document')).toBe(
        'Documento já está cadastrado no sistema.'
      );
      expect(component['identificationForm'].invalid).toBe(true);
    });

    it('deve revalidar a duplicidade do documento ao trocar o tipo de documento', () => {
      const document = component['identificationForm'].controls.document;
      document.setValue('11144477705');
      expect(document.hasError('documentExists')).toBe(false);

      documentExistsResult$ = of({ documentExists: true });
      component['identificationForm'].controls.document_type.setValue(PatientDocumentType.CPF);

      expect(document.hasError('documentExists')).toBe(true);
    });

    it('não deve enviar o cadastro quando o CNS já estiver cadastrado', () => {
      cnsExistsResult$ = of({ cnsExists: true });
      fillValidForms();

      component['onSubmit']();

      expect(component['identificationForm'].controls.cns.hasError('cnsExists')).toBe(true);
      expect(patientServiceMock.createPatient).not.toHaveBeenCalled();
    });

    it('não deve enviar o cadastro quando o documento já estiver cadastrado', () => {
      documentExistsResult$ = of({ documentExists: true });
      fillValidForms();

      component['onSubmit']();

      expect(component['identificationForm'].controls.document.hasError('documentExists')).toBe(
        true
      );
      expect(patientServiceMock.createPatient).not.toHaveBeenCalled();
    });

    it('não deve enviar o cadastro enquanto a verificação estiver pendente', () => {
      fillValidForms();
      cnsExistsResult$ = NEVER;
      component['identificationForm'].controls.cns.setValue('898001160660008');

      expect(component['identificationForm'].pending).toBe(true);
      expect(component['isFormInvalidOrPending']).toBe(true);

      component['onSubmit']();

      expect(patientServiceMock.createPatient).not.toHaveBeenCalled();
    });
  });

  describe('Mensagens de erro (getErrorMessage)', () => {
    it('deve retornar null quando o controle não tiver erros', () => {
      const control = component['personalForm'].controls.name;
      control.setValue('Maria');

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

    it('deve retornar null para erro sem mensagem mapeada ou campo desconhecido', () => {
      const control = component['personalForm'].controls.name;
      control.setErrors({ erroDesconhecido: true });

      expect(component['getErrorMessage'](control, 'name')).toBeNull();
      expect(component['getErrorMessage'](control, 'campo_inexistente')).toBeNull();
    });

    it('deve definir a data mínima de nascimento como 01/01/1900', () => {
      expect(component['minBirthDate'].format('YYYY-MM-DD')).toBe('1900-01-01');
    });
  });

  describe('Etnia condicionada à raça indígena', () => {
    it('deve iniciar o campo etnia desabilitado', () => {
      expect(component['personalForm'].controls.ethnicity.disabled).toBe(true);
    });

    it('deve habilitar e tornar obrigatória a etnia quando a raça for indígena', () => {
      const { race, ethnicity } = component['personalForm'].controls;

      race.setValue(Race.INDÍGENA);

      expect(ethnicity.enabled).toBe(true);
      expect(ethnicity.hasError('required')).toBe(true);

      ethnicity.setValue(component['options'].ethnicities[0]);
      expect(ethnicity.valid).toBe(true);
    });

    it('deve limpar e desabilitar a etnia quando a raça deixar de ser indígena', () => {
      const { race, ethnicity } = component['personalForm'].controls;
      race.setValue(Race.INDÍGENA);
      ethnicity.setValue(component['options'].ethnicities[0]);

      race.setValue(Race.PARDA);

      expect(ethnicity.disabled).toBe(true);
      expect(ethnicity.value).toBe('');
      expect(ethnicity.hasError('required')).toBe(false);
    });

    it('não deve invalidar o formulário pessoal por etnia quando a raça não for indígena', () => {
      fillValidForms();

      expect(component['personalForm'].controls.ethnicity.disabled).toBe(true);
      expect(component['personalForm'].valid).toBe(true);
    });

    it('deve invalidar o formulário pessoal se raça indígena estiver sem etnia', () => {
      fillValidForms();
      component['personalForm'].controls.race.setValue(Race.INDÍGENA);

      expect(component['personalForm'].invalid).toBe(true);
      expect(component['isFormInvalidOrPending']).toBe(true);
    });
  });

  describe('Naturalidade (IBGE)', () => {
    it('deve carregar os municípios do IBGE ao iniciar e encerrar o loading', () => {
      expect(ibgeServiceMock.getMunicipalities).toHaveBeenCalledTimes(1);
      expect(component['naturalnessLoading']()).toBe(false);
    });

    it('não deve sugerir opções com menos de 2 caracteres', () => {
      component['personalForm'].controls.naturalness.setValue('C');

      expect(component['filteredNaturalnessOptions']()).toEqual([]);
    });

    it('deve filtrar no formato "Cidade - UF" ignorando acentos e maiúsculas', () => {
      component['personalForm'].controls.naturalness.setValue('cuiaba');

      expect(component['filteredNaturalnessOptions']()).toEqual(['Cuiabá - MT']);
    });

    it('deve permitir buscar pela UF', () => {
      component['personalForm'].controls.naturalness.setValue('- mt');

      expect(component['filteredNaturalnessOptions']()).toEqual([
        'Cuiabá - MT',
        'Várzea Grande - MT',
      ]);
    });

    it('deve limitar as sugestões a 50 resultados', async () => {
      const manyMunicipalities: IbgeMunicipality[] = Array.from({ length: 60 }, (_, i) => ({
        id: i,
        nome: `Santa Cidade ${i}`,
        uf: 'MT',
      }));
      ibgeServiceMock.getMunicipalities.mockReturnValue(of(manyMunicipalities));
      await createComponent();

      component['personalForm'].controls.naturalness.setValue('santa');

      expect(component['filteredNaturalnessOptions']()).toHaveLength(50);
    });

    it('deve exibir mensagem e encerrar o loading quando o IBGE falhar', async () => {
      ibgeServiceMock.getMunicipalities.mockReturnValue(
        throwError(() => new Error('Falha IBGE'))
      );
      await createComponent();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível carregar a lista de naturalidades.'
      );
      expect(component['naturalnessLoading']()).toBe(false);

      component['personalForm'].controls.naturalness.setValue('cuiaba');
      expect(component['filteredNaturalnessOptions']()).toEqual([]);
    });

    it('deve atualizar naturalidade e marcar como dirty ao selecionar opção', () => {
      component['onNaturalnessSelected']('Várzea Grande - MT');

      expect(component['personalForm'].controls.naturalness.value).toBe('Várzea Grande - MT');
      expect(component['personalForm'].controls.naturalness.dirty).toBe(true);
    });
  });

  describe('Consulta de CEP (ViaCEP)', () => {
    it('deve buscar endereço após debounce de 400ms quando CEP tiver 8 dígitos', () => {
      vi.useFakeTimers();
      viacepServiceMock.getAddress.mockReturnValue(
        of({
          logradouro: 'Av. Getúlio Vargas',
          bairro: 'Goiabeiras',
          localidade: 'Cuiabá',
          uf: 'MT',
        })
      );

      component['addressForm'].controls.cep.setValue('78032000');
      vi.advanceTimersByTime(400);

      expect(viacepServiceMock.getAddress).toHaveBeenCalledWith('78032000');
      expect(component['addressForm'].controls.address.value).toBe('Av. Getúlio Vargas');
      expect(component['addressForm'].controls.neighborhood.value).toBe('Goiabeiras');
      expect(component['addressForm'].controls.city.value).toBe('Cuiabá');
      expect(component['addressForm'].controls.state.value).toBe('MT');
      expect(component['addressForm'].dirty).toBe(true);
    });

    it('não deve consultar o ViaCEP com menos de 8 dígitos', () => {
      vi.useFakeTimers();

      component['addressForm'].controls.cep.setValue('7803');
      vi.advanceTimersByTime(400);

      expect(viacepServiceMock.getAddress).not.toHaveBeenCalled();
    });

    it('não deve preencher o endereço quando o ViaCEP retornar erro no corpo', () => {
      vi.useFakeTimers();
      viacepServiceMock.getAddress.mockReturnValue(of({ erro: true }));

      component['addressForm'].controls.cep.setValue('78032000');
      vi.advanceTimersByTime(400);

      expect(component['addressForm'].controls.address.value).toBe('');
      expect(component['addressForm'].dirty).toBe(false);
    });

    it('deve ignorar erro do ViaCEP sem quebrar o fluxo', () => {
      vi.useFakeTimers();
      viacepServiceMock.getAddress.mockReturnValue(throwError(() => new Error('Falha ViaCEP')));

      component['addressForm'].controls.cep.setValue('78032000');
      vi.advanceTimersByTime(400);

      expect(viacepServiceMock.getAddress).toHaveBeenCalledWith('78032000');
      expect(component['addressForm'].controls.address.value).toBe('');
    });
  });

  describe('Autocompletes e campos auxiliares', () => {
    it('deve filtrar opções de UF corretamente', () => {
      component['addressForm'].controls.state.setValue('MT');
      expect(component['filteredUfsOptions']()).toContain('MT');
    });

    it('deve filtrar profissões a partir das opções do enum', () => {
      const firstProfession = component['options'].professions[0];
      expect(firstProfession).toBeDefined();

      component['personalForm'].controls.profession.setValue(firstProfession);

      expect(component['filteredProfessionsOptions']()).toContain(firstProfession);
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

    it('deve permitir apenas números e barras em onlyNumbersAndSlashes', () => {
      const preventDefault = vi.fn();
      const validEvent = { key: '1', preventDefault } as unknown as KeyboardEvent;
      const slashEvent = { key: '/', preventDefault } as unknown as KeyboardEvent;
      const invalidEvent = { key: 'a', preventDefault } as unknown as KeyboardEvent;

      expect(component['onlyNumbersAndSlashes'](validEvent)).toBe(true);
      expect(component['onlyNumbersAndSlashes'](slashEvent)).toBe(true);
      expect(component['onlyNumbersAndSlashes'](invalidEvent)).toBe(false);
      expect(preventDefault).toHaveBeenCalledTimes(1);
    });

    it('deve atualizar estado do arquivo ao selecionar em onFileSelected', () => {
      const file = new File(['conteudo'], 'cns.pdf', { type: 'application/pdf' });
      const event = {
        target: { files: [file] },
      } as unknown as Event;

      component['onFileSelected'](event, 'cns');

      expect(component['files'].cns.file).toBe(file);
      expect(component['files'].cns.label()).toBe('cns.pdf');
      expect(component['files'].cns.hasFile()).toBe(true);
    });

    it('não deve alterar o estado do arquivo quando nenhum arquivo for selecionado', () => {
      const event = { target: { files: [] } } as unknown as Event;

      component['onFileSelected'](event, 'cns');

      expect(component['files'].cns.file).toBeNull();
      expect(component['files'].cns.label()).toBe('Nenhum arquivo selecionado');
      expect(component['files'].cns.hasFile()).toBe(false);
    });
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('não deve chamar o serviço e deve marcar controles como touched quando formulário for inválido', () => {
      component['onSubmit']();

      expect(patientServiceMock.createPatient).not.toHaveBeenCalled();
      expect(component['identificationForm'].touched).toBe(true);
      expect(component['personalForm'].touched).toBe(true);
      expect(component['addressForm'].touched).toBe(true);
      expect(component['infoForm'].touched).toBe(true);
    });

    it('deve cadastrar paciente com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      fillValidForms();
      patientServiceMock.createPatient.mockReturnValue(
        of({ message: 'Paciente salvo com sucesso!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.createPatient).toHaveBeenCalledTimes(1);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Paciente salvo com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve montar o payload com data em ISO, naturalidade e etnia vazia para não indígena', () => {
      fillValidForms();
      patientServiceMock.createPatient.mockReturnValue(of({}));

      component['onSubmit']();

      const payload = lastPayload();
      expect(payload['birth_date']).toBe('1990-05-15');
      expect(payload['naturalness']).toBe('Cuiabá - MT');
      expect(payload['race']).toBe(Race.PARDA);
      expect(payload['ethnicity']).toBe('');
    });

    it('deve enviar a etnia no payload quando a raça for indígena', () => {
      fillValidForms();
      const ethnicity = component['options'].ethnicities[0];
      component['personalForm'].controls.race.setValue(Race.INDÍGENA);
      component['personalForm'].controls.ethnicity.setValue(ethnicity);
      patientServiceMock.createPatient.mockReturnValue(of({}));

      component['onSubmit']();

      const payload = lastPayload();
      expect(payload['race']).toBe(Race.INDÍGENA);
      expect(payload['ethnicity']).toBe(ethnicity);
    });

    it('deve enviar os arquivos anexados no payload', () => {
      fillValidForms();
      const file = new File(['conteudo'], 'cns.pdf', { type: 'application/pdf' });
      component['onFileSelected']({ target: { files: [file] } } as unknown as Event, 'cns');
      patientServiceMock.createPatient.mockReturnValue(of({}));

      component['onSubmit']();

      const payload = lastPayload();
      expect(payload['file_cns']).toBe(file);
      expect(payload['file_document']).toBeNull();
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      fillValidForms();
      patientServiceMock.createPatient.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Paciente cadastrado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ao falhar o cadastro', () => {
      fillValidForms();
      patientServiceMock.createPatient.mockReturnValue(
        throwError(() => ({ error: { message: 'CNS já cadastrado.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('CNS já cadastrado.');
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de fallback quando erro não trouxer message', () => {
      fillValidForms();
      patientServiceMock.createPatient.mockReturnValue(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Erro ao salvar paciente.');
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve reabilitar os formulários após erro mantendo a etnia desabilitada para não indígena', () => {
      fillValidForms();
      patientServiceMock.createPatient.mockReturnValue(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();

      expect(component['identificationForm'].enabled).toBe(true);
      expect(component['personalForm'].controls.name.enabled).toBe(true);
      expect(component['addressForm'].enabled).toBe(true);
      expect(component['infoForm'].enabled).toBe(true);
      expect(component['personalForm'].controls.ethnicity.disabled).toBe(true);
    });

    it('deve manter a etnia habilitada após erro quando a raça for indígena', () => {
      fillValidForms();
      component['personalForm'].controls.race.setValue(Race.INDÍGENA);
      component['personalForm'].controls.ethnicity.setValue(
        component['options'].ethnicities[0]
      );
      patientServiceMock.createPatient.mockReturnValue(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();

      expect(component['personalForm'].controls.ethnicity.enabled).toBe(true);
      expect(component['personalForm'].controls.ethnicity.value).toBe(
        component['options'].ethnicities[0]
      );
    });
  });
});