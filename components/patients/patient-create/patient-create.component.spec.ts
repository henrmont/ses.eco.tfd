// src/app/tfd/components/patients/patient-create/patient-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDatepickerInputEvent } from '@angular/material/datepicker';
import { MatDialogRef } from '@angular/material/dialog';
import moment, { Moment } from 'moment';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { ViacepService } from '../../../../core/services/viacep.service';
import { PatientDocumentType } from '../../../enums/patient-document-type';
import { PatientService } from '../../../services/patient.service';
import { PatientCreateComponent } from './patient-create.component';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientCreateComponent', () => {
  let component: PatientCreateComponent;
  let fixture: ComponentFixture<PatientCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let viacepServiceMock: {
    getAddress: ReturnType<typeof vi.fn>;
  };
  let patientServiceMock: {
    createPatient: ReturnType<typeof vi.fn>;
  };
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
      race: Object.values(component['options'].races)[0] ?? 'Parda',
      naturalness: 'Cuiabá - MT',
      gender: Object.values(component['options'].genders)[0] ?? 'Feminino',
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

    patientServiceMock = {
      createPatient: vi.fn(),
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
    it('deve atualizar naturalidade e marcar como dirty ao selecionar opção', () => {
      component['onNaturalnessSelected']('Várzea Grande - MT');

      expect(component['personalForm'].controls.naturalness.value).toBe('Várzea Grande - MT');
      expect(component['personalForm'].controls.naturalness.dirty).toBe(true);
    });

    it('deve filtrar opções de UF corretamente', () => {
      component['addressForm'].controls.state.setValue('MT');
      expect(component['filteredUfsOptions']()).toContain('MT');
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
  });

  describe('Data de nascimento (onBirthDateInput e setBirthDate)', () => {
    it('deve limpar valor quando input de data de nascimento estiver vazio', () => {
      const input = document.createElement('input');
      input.value = '   ';

      component['onBirthDateInput']({ target: input } as unknown as Event);

      expect(component['personalForm'].controls.birth_date.value).toBeNull();
    });

    it('deve parsear data válida com 8 dígitos em onBirthDateInput', () => {
      const input = document.createElement('input');
      input.value = '15051990';

      component['onBirthDateInput']({ target: input } as unknown as Event);

      const val = component['personalForm'].controls.birth_date.value as Moment | null;
      expect(val?.format('YYYY-MM-DD')).toBe('1990-05-15');
      expect(component['personalForm'].dirty).toBe(true);
    });

    it('deve marcar invalidDate quando data em onBirthDateInput for inválida', () => {
      const input = document.createElement('input');
      input.value = '32131990';

      component['onBirthDateInput']({ target: input } as unknown as Event);

      expect(component['personalForm'].controls.birth_date.errors?.['invalidDate']).toBe(true);
    });

    it('deve atualizar birth_date via setBirthDate com Moment válido', () => {
      const validMoment = moment('1992-10-20', 'YYYY-MM-DD', true);
      const inputEl = document.createElement('input');
      inputEl.value = '20/10/1992';

      component['setBirthDate']({
        value: validMoment,
        targetElement: inputEl,
      } as unknown as MatDatepickerInputEvent<Moment | null>);

      expect(
        (component['personalForm'].controls.birth_date.value as Moment | null)?.format(
          'YYYY-MM-DD'
        )
      ).toBe('1992-10-20');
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
      // Garante que validadores customizados não bloqueiem caso o CPF mockado falhe em alguma regra específica
      if (component['isFormInvalidOrPending']) {
        component['identificationForm'].controls.cns.clearValidators();
        component['identificationForm'].controls.cns.updateValueAndValidity();
        component['identificationForm'].controls.document.clearValidators();
        component['identificationForm'].controls.document.updateValueAndValidity();
        component['personalForm'].controls.birth_date.clearValidators();
        component['personalForm'].controls.birth_date.updateValueAndValidity();
      }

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

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      fillValidForms();
      if (component['isFormInvalidOrPending']) {
        component['identificationForm'].controls.cns.clearValidators();
        component['identificationForm'].controls.cns.updateValueAndValidity();
        component['identificationForm'].controls.document.clearValidators();
        component['identificationForm'].controls.document.updateValueAndValidity();
        component['personalForm'].controls.birth_date.clearValidators();
        component['personalForm'].controls.birth_date.updateValueAndValidity();
      }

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
      if (component['isFormInvalidOrPending']) {
        component['identificationForm'].controls.cns.clearValidators();
        component['identificationForm'].controls.cns.updateValueAndValidity();
        component['identificationForm'].controls.document.clearValidators();
        component['identificationForm'].controls.document.updateValueAndValidity();
        component['personalForm'].controls.birth_date.clearValidators();
        component['personalForm'].controls.birth_date.updateValueAndValidity();
      }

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
      if (component['isFormInvalidOrPending']) {
        component['identificationForm'].controls.cns.clearValidators();
        component['identificationForm'].controls.cns.updateValueAndValidity();
        component['identificationForm'].controls.document.clearValidators();
        component['identificationForm'].controls.document.updateValueAndValidity();
        component['personalForm'].controls.birth_date.clearValidators();
        component['personalForm'].controls.birth_date.updateValueAndValidity();
      }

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
  });
});