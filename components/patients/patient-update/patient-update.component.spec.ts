// src/app/tfd/components/patients/patient-update/patient-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDatepickerInputEvent } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { saveAs } from 'file-saver';
import moment, { Moment } from 'moment';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

describe('PatientUpdateComponent', () => {
  let component: PatientUpdateComponent;
  let fixture: ComponentFixture<PatientUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let viacepServiceMock: {
    getAddress: ReturnType<typeof vi.fn>;
    getNaturalness: ReturnType<typeof vi.fn>;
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
    race: 'Parda',
    ethnicity: '',
    marital_status: 'SOLTEIRO',
    mother_name: 'Maria da Silva',
    father_name: 'José da Silva',
    naturalness: 'Cuiabá',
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

  async function createComponent(
    dialogData: PatientUpdateDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientUpdateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: ViacepService, useValue: viacepServiceMock },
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
      race: 'Parda',
      naturalness: 'Cuiabá',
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
      (component as unknown as { data: PatientUpdateDialogData | null }).data = {
        patient_care: { id: careId, patient: basePatient } as unknown as PatientCare,
      };
    }

    component['syncFormsState']();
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
      getNaturalness: vi
        .fn()
        .mockReturnValue(of([{ nome: 'Cuiabá' }, { nome: 'Várzea Grande' }, { nome: 'Rondonópolis' }])),
    };

    patientServiceMock = {
      updatePatient: vi.fn(),
      cnsPatientExistsValidator: vi.fn((_initial, onFound) => {
        capturedCnsFoundCallback = onFound;
        return () => of(null);
      }),
      documentPatientExistsValidator: vi.fn((_initial, onFound) => {
        capturedDocFoundCallback = onFound;
        return () => of(null);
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

    await createComponent({
      patient_care: { id: 40, patient: basePatient } as unknown as PatientCare,
    });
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
    expect(component['isEthnicityDisabled']()).toBe(true);
    expect(component['personalForm'].controls.ethnicity.disabled).toBe(true);
    expect(component['personalForm'].controls.name.value).toBe('João da Silva');
    expect(component['addressForm'].controls.cep.value).toBe('78000-000');
    expect(component['infoForm'].controls.sigadoc.value).toBe('SIG-001');
    expect(viacepServiceMock.getNaturalness).toHaveBeenCalledTimes(1);
    expect(component['filteredNaturalnessOptions']()).toEqual(['Cuiabá']);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Inicialização sem dados e raça Indígena', () => {
    it('deve inicializar com valores padrão quando data for null e habilitar etnia ao selecionar Indígena', async () => {
      await createComponent(null);

      expect(component['identificationForm'].controls.document_type.value).toBe('CPF');
      expect(component['personalForm'].controls.birth_date.value).toBeNull();
      expect(component['isEthnicityDisabled']()).toBe(true);

      component['personalForm'].controls.race.setValue('Indígena');
      expect(component['isEthnicityDisabled']()).toBe(false);
      expect(component['personalForm'].controls.ethnicity.enabled).toBe(true);

      component['personalForm'].controls.race.setValue(Race ? Object.values(Race)[0] : 'Branca');
      expect(component['isEthnicityDisabled']()).toBe(true);
      expect(component['personalForm'].controls.ethnicity.disabled).toBe(true);
      expect(component['personalForm'].controls.ethnicity.value).toBe('');
    });

    it('deve lidar com getNaturalness retornando vazio', async () => {
      viacepServiceMock.getNaturalness.mockReturnValueOnce(of(null as unknown as []));

      await createComponent({
        patient_care: { id: 40, patient: { ...basePatient, naturalness: '' } } as unknown as PatientCare,
      });

      expect(component['filteredNaturalnessOptions']()).toEqual([]);
    });
  });

  describe('Data de nascimento (onBirthDateInput, setBirthDate, onlyNumbersAndSlashes)', () => {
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

    it('deve limpar birth_date quando onBirthDateInput receber vazio e ignorar menos de 8 dígitos', () => {
      const ctrl = component['personalForm'].controls.birth_date;

      component['onBirthDateInput']({ target: { value: '1505' } } as unknown as Event);
      expect(ctrl.value).not.toBeNull();

      component['onBirthDateInput']({ target: { value: '   ' } } as unknown as Event);
      expect(ctrl.value).toBeNull();
    });

    it('deve validar data em onBirthDateInput (inválida, ano menor que 1000 e válida)', () => {
      const ctrl = component['personalForm'].controls.birth_date;

      component['onBirthDateInput']({ target: { value: '31022020' } } as unknown as Event);
      expect(ctrl.errors?.['invalidDate']).toBe(true);

      component['onBirthDateInput']({ target: { value: '01010500' } } as unknown as Event);
      expect(ctrl.errors?.['invalidDate']).toBe(true);

      component['onBirthDateInput']({ target: { value: '20101995' } } as unknown as Event);
      expect(ctrl.errors?.['invalidDate']).toBeUndefined();
      expect(moment.isMoment(ctrl.value)).toBe(true);
      expect((ctrl.value as Moment).format('YYYY-MM-DD')).toBe('1995-10-20');
    });

    it('deve tratar setBirthDate com texto no inputElement (inválido, ano < 1000 e válido)', () => {
      const ctrl = component['personalForm'].controls.birth_date;

      component['setBirthDate']({
        targetElement: { value: '99999999' },
        value: null,
      } as unknown as MatDatepickerInputEvent<Moment | null>);
      expect(ctrl.errors?.['invalidDate']).toBe(true);

      component['setBirthDate']({
        targetElement: { value: '01/01/0900' },
        value: null,
      } as unknown as MatDatepickerInputEvent<Moment | null>);
      expect(ctrl.errors?.['invalidDate']).toBe(true);

      component['setBirthDate']({
        targetElement: { value: '12031992' },
        value: null,
      } as unknown as MatDatepickerInputEvent<Moment | null>);
      expect(ctrl.errors?.['invalidDate']).toBeUndefined();
      expect((ctrl.value as Moment).format('YYYY-MM-DD')).toBe('1992-03-12');
    });

    it('deve tratar setBirthDate quando inputElement estiver vazio e event.value for Moment (ano < 1000 e válido)', () => {
      const ctrl = component['personalForm'].controls.birth_date;

      component['setBirthDate']({
        targetElement: { value: '' },
        value: moment('0800-01-01', 'YYYY-MM-DD', true),
      } as unknown as MatDatepickerInputEvent<Moment | null>);
      expect(ctrl.errors?.['invalidDate']).toBe(true);

      component['setBirthDate']({
        targetElement: { value: '' },
        value: moment('1998-07-25', 'YYYY-MM-DD', true),
      } as unknown as MatDatepickerInputEvent<Moment | null>);
      expect(ctrl.errors?.['invalidDate']).toBeUndefined();
      expect((ctrl.value as Moment).format('YYYY-MM-DD')).toBe('1998-07-25');
    });
  });

  describe('Anexos, filtros de autocomplete e CEP (ViaCEP)', () => {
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
        component['onFileSelected'](
          { target: { files: [file] } } as unknown as Event,
          type
        );
        expect(component['files'][type].file).toBe(file);
        expect(component['files'][type].label()).toBe(`${type}.pdf`);
        expect(component['files'][type].hasFile()).toBe(true);
      }

      expect(component['hasAttachedFiles']()).toBe(true);
      expect(component['isFormsPristine']()).toBe(false);
    });

    it('deve ignorar onFileSelected quando nenhum arquivo for selecionado', () => {
      component['onFileSelected']({ target: { files: [] } } as unknown as Event, 'cns');
      expect(component['files'].cns.hasFile()).toBe(false);
    });

    it('deve selecionar naturalidade e filtrar opções de naturalidade, profissão e UF', () => {
      component['onNaturalnessSelected']('Várzea Grande');
      expect(component['personalForm'].controls.naturalness.value).toBe('Várzea Grande');
      expect(component['personalForm'].controls.naturalness.dirty).toBe(true);

      component['personalForm'].controls.naturalness.setValue('Várzea');
      expect(component['filteredNaturalnessOptions']()).toEqual(['Várzea Grande']);

      component['personalForm'].controls.profession.setValue(
        component['filteredProfessionsOptions']()[0] ?? ''
      );
      expect(Array.isArray(component['filteredProfessionsOptions']())).toBe(true);

      component['addressForm'].controls.state.setValue('MT');
      expect(component['filteredUfsOptions']()).toContain('MT');
    });

    it('deve buscar endereço no ViaCEP após debounce ao digitar CEP com 8 dígitos e tratar erro ou resposta com "erro"', async () => {
      vi.useFakeTimers();
      await createComponent({
        patient_care: { id: 40, patient: basePatient } as unknown as PatientCare,
      });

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

      viacepServiceMock.getAddress.mockReturnValueOnce(throwError(() => new Error('ViaCEP offline')));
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
      component['syncFormsState']();

      component['onSubmit']();

      expect(patientServiceMock.updatePatient).not.toHaveBeenCalled();
      expect(component['personalForm'].touched).toBe(true);
      expect(component['addressForm'].touched).toBe(true);
      expect(component['infoForm'].touched).toBe(true);
      expect(component['identificationForm'].touched).toBe(true);
    });

    it('deve atualizar paciente com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      makeFormsValid(40);
      patientServiceMock.updatePatient.mockReturnValue(
        of({ message: 'Cadastro atualizado!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.updatePatient).toHaveBeenCalledWith(
        40,
        expect.objectContaining({
          name: 'João da Silva',
          birth_date: '1990-05-15',
          naturalness: 'Cuiabá',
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
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao atualizar paciente.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});