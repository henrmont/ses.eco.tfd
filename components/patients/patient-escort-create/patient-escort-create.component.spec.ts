// src/app/tfd/components/patients/patient-escort-create/patient-escort-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import moment, { Moment } from 'moment';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { ViacepService } from '../../../../core/services/viacep.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientEscort } from '../../../models/patient-escort.model';
import { PatientService } from '../../../services/patient.service';
import { PatientEscortCreateComponent } from './patient-escort-create.component';

type PatientEscortCreateDialogData = {
  patient_care?: PatientCare;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientEscortCreateComponent', () => {
  let component: PatientEscortCreateComponent;
  let fixture: ComponentFixture<PatientEscortCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let viacepServiceMock: {
    getAddress: ReturnType<typeof vi.fn>;
  };
  let patientServiceMock: {
    createPatientEscort: ReturnType<typeof vi.fn>;
    cnsEscortExistsValidator: ReturnType<typeof vi.fn>;
    documentEscortExistsValidator: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientEscortCreateDialogData = {
    patient_care: {
      id: 15,
      patient: {
        name: 'José da Silva',
        cep: '78000-000',
        address: 'Rua das Flores',
        number: '250',
        complement: 'Casa',
        neighborhood: 'Centro',
        city: 'Cuiabá',
        state: 'MT',
        file_address_id: 77,
      },
    } as unknown as PatientCare,
  };

  async function createComponent(dialogData: PatientEscortCreateDialogData | null): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientEscortCreateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: ViacepService, useValue: viacepServiceMock },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientEscortCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientEscortCreateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function prepareValidFormForSubmit(): void {
    component['personalForm'].controls.cns.clearValidators();
    component['personalForm'].controls.cns.clearAsyncValidators();
    component['personalForm'].controls.document.clearValidators();
    component['personalForm'].controls.document.clearAsyncValidators();
    component['personalForm'].controls.birth_date.clearValidators();

    component['personalForm'].patchValue({
      cns: '700000000000001',
      document: '11144477705',
      name: 'Maria Acompanhante',
      relation: 'Mãe',
      birth_date: moment('1985-03-10', 'YYYY-MM-DD', true),
      gender: Object.values(component['options'].genders)[0] ?? 'Feminino',
      is_same_address: false,
    });

    component['addressForm'].patchValue({
      cep: '78000-000',
      address: 'Rua das Palmeiras',
      number: '120',
      neighborhood: 'Centro',
      city: 'Cuiabá',
      state: 'MT',
    });

    component['personalForm'].controls.cns.updateValueAndValidity();
    component['personalForm'].controls.document.updateValueAndValidity();
    component['personalForm'].controls.birth_date.updateValueAndValidity();
    component['addressForm'].updateValueAndValidity();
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
      createPatientEscort: vi.fn(),
      cnsEscortExistsValidator: vi.fn().mockReturnValue(() => of(null)),
      documentEscortExistsValidator: vi.fn().mockReturnValue(() => of(null)),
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
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, inicializar formulários, abrir BroadcastChannel e expor patientCareId', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['isSameAddress']()).toBe(false);
    expect(component['patientCareId']()).toBe(15);
    expect(component['personalForm']).toBeDefined();
    expect(component['addressForm']).toBeDefined();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Dependência de mesmo endereço (is_same_address)', () => {
    it('deve desabilitar addressForm e aplicar endereço do paciente quando is_same_address for true', () => {
      component['personalForm'].controls.is_same_address.setValue(true);

      expect(component['isSameAddress']()).toBe(true);
      expect(component['addressForm'].disabled).toBe(true);
      expect(component['addressForm'].getRawValue().address).toBe('Rua das Flores');
      expect(component['addressForm'].getRawValue().number).toBe('250');
      expect(component['addressForm'].getRawValue().city).toBe('Cuiabá');
      expect(component['addressForm'].getRawValue().state).toBe('MT');
      expect(component['addressForm'].getRawValue().file_address_id).toBe(77);
    });

    it('deve reabilitar e resetar addressForm quando is_same_address voltar para false', () => {
      component['personalForm'].controls.is_same_address.setValue(true);
      expect(component['addressForm'].disabled).toBe(true);

      component['personalForm'].controls.is_same_address.setValue(false);
      expect(component['isSameAddress']()).toBe(false);
      expect(component['addressForm'].enabled).toBe(true);
      expect(component['addressForm'].controls.address.value).toBe('');
    });
  });

  describe('Consulta de CEP (ViaCEP)', () => {
    it('deve preencher endereço após debounce de 400ms quando CEP tiver 8 dígitos', () => {
      vi.useFakeTimers();
      viacepServiceMock.getAddress.mockReturnValue(
        of({
          logradouro: 'Av. do CPA',
          bairro: 'Duque de Caxias',
          localidade: 'Cuiabá',
          uf: 'MT',
        })
      );

      component['addressForm'].controls.cep.setValue('78043300');
      vi.advanceTimersByTime(400);

      expect(viacepServiceMock.getAddress).toHaveBeenCalledWith('78043300');
      expect(component['addressForm'].controls.address.value).toBe('Av. do CPA');
      expect(component['addressForm'].controls.neighborhood.value).toBe('Duque de Caxias');
      expect(component['addressForm'].controls.city.value).toBe('Cuiabá');
      expect(component['addressForm'].controls.state.value).toBe('MT');
      expect(component['addressForm'].dirty).toBe(true);
    });

    it('deve tratar erro do ViaCEP sem interromper o fluxo', () => {
      vi.useFakeTimers();
      viacepServiceMock.getAddress.mockReturnValue(throwError(() => new Error('Erro ViaCEP')));

      component['addressForm'].controls.cep.setValue('78043300');
      vi.advanceTimersByTime(400);

      expect(viacepServiceMock.getAddress).toHaveBeenCalledWith('78043300');
      expect(component['addressForm'].controls.address.value).toBe('');
    });
  });

  describe('Campos auxiliares e arquivos', () => {
    it('deve filtrar opções de UF corretamente', () => {
      component['addressForm'].controls.state.setValue('MT');
      expect(component['filteredUfsOptions']()).toContain('MT');
    });

    it('deve permitir apenas números e barras em onlyNumbersAndSlashes', () => {
      const preventDefault = vi.fn();

      expect(
        component['onlyNumbersAndSlashes']({ key: '5', preventDefault } as unknown as KeyboardEvent)
      ).toBe(true);
      expect(
        component['onlyNumbersAndSlashes']({ key: '/', preventDefault } as unknown as KeyboardEvent)
      ).toBe(true);
      expect(
        component['onlyNumbersAndSlashes']({ key: 'x', preventDefault } as unknown as KeyboardEvent)
      ).toBe(false);
      expect(preventDefault).toHaveBeenCalledTimes(1);
    });

    it('deve atualizar arquivo e label em onFileSelected', () => {
      const file = new File(['dados'], 'documento.pdf', { type: 'application/pdf' });
      const event = { target: { files: [file] } } as unknown as Event;

      component['onFileSelected'](event, 'document');

      expect(component['files'].document.file).toBe(file);
      expect(component['files'].document.label()).toBe('documento.pdf');
      expect(component['files'].document.hasFile()).toBe(true);
    });

    it('deve popular dados do acompanhante via populateFromResponse', () => {
      const escortMock = {
        cns: '700000000000002',
        document: '11144477705',
        name: 'Carlos Acompanhante',
        relation: 'Pai',
        gender: 'Masculino',
        is_same_address: false,
        cep: '78010-000',
        address: 'Rua 1',
        number: '10',
        complement: 'Apto 2',
        neighborhood: 'Centro',
        city: 'Cuiabá',
        state: 'MT',
        birth_date: '1980-01-01',
      } as unknown as PatientEscort;

      component['populateFromResponse'](escortMock);

      expect(component['personalForm'].controls.name.value).toBe('Carlos Acompanhante');
      expect(component['personalForm'].controls.relation.value).toBe('Pai');
      expect(component['addressForm'].controls.address.value).toBe('Rua 1');
      expect(
        (component['personalForm'].controls.birth_date.value as Moment | null)?.format(
          'YYYY-MM-DD'
        )
      ).toBe('1980-01-01');
    });
  });

  describe('Data de nascimento e mensagens de erro (getErrorMessage)', () => {
    it('deve definir a data mínima de nascimento como 01/01/1900', () => {
      expect(component['minBirthDate'].format('YYYY-MM-DD')).toBe('1900-01-01');
    });

    it('deve retornar null quando o controle não tiver erros', () => {
      const control = component['personalForm'].controls.name;
      control.setValue('Maria');

      expect(component['getErrorMessage'](control, 'name')).toBeNull();
    });

    it('deve priorizar data inválida digitada sobre required', () => {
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

    it('deve priorizar vínculo com o paciente sobre vínculo com acompanhante no CNS', () => {
      const control = component['personalForm'].controls.cns;
      control.setErrors({ cnsExists: true, cnsPatientExists: true });

      expect(component['getErrorMessage'](control, 'cns')).toBe(
        'CNS já está vinculado ao paciente.'
      );
    });

    it('deve exibir a mensagem de CPF já vinculado a um acompanhante', () => {
      const control = component['personalForm'].controls.document;
      control.setErrors({ documentExists: true });

      expect(component['getErrorMessage'](control, 'document')).toBe(
        'CPF já está vinculado a um acompanhante.'
      );
    });

    it('deve retornar null para erro sem mensagem mapeada ou campo desconhecido', () => {
      const control = component['personalForm'].controls.name;
      control.setErrors({ erroDesconhecido: true });

      expect(component['getErrorMessage'](control, 'name')).toBeNull();
      expect(component['getErrorMessage'](control, 'campo_inexistente')).toBeNull();
    });
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando patientCareId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do atendimento do paciente inválido.'
      );
      expect(patientServiceMock.createPatientEscort).not.toHaveBeenCalled();
    });

    it('não deve chamar serviço e deve marcar campos como touched quando formulário for inválido', () => {
      component['onSubmit']();

      expect(patientServiceMock.createPatientEscort).not.toHaveBeenCalled();
      expect(component['personalForm'].touched).toBe(true);
      expect(component['addressForm'].touched).toBe(true);
    });

    it('deve cadastrar acompanhante com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      prepareValidFormForSubmit();
      patientServiceMock.createPatientEscort.mockReturnValue(
        of({ message: 'Acompanhante salvo com sucesso!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.createPatientEscort).toHaveBeenCalledWith(
        15,
        expect.objectContaining({
          name: 'Maria Acompanhante',
          birth_date: '1985-03-10',
        })
      );
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Acompanhante salvo com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      prepareValidFormForSubmit();
      patientServiceMock.createPatientEscort.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Acompanhante cadastrado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ao falhar o cadastro', () => {
      prepareValidFormForSubmit();
      patientServiceMock.createPatientEscort.mockReturnValue(
        throwError(() => ({ error: { message: 'Acompanhante já cadastrado.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Acompanhante já cadastrado.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de fallback quando erro não trouxer message', () => {
      prepareValidFormForSubmit();
      patientServiceMock.createPatientEscort.mockReturnValue(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao salvar acompanhante.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});