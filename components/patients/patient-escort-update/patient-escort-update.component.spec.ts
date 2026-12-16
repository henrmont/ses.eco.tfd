// src/app/tfd/components/patients/patient-escort-update/patient-escort-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { saveAs } from 'file-saver';
import moment, { Moment } from 'moment';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { StorageService } from '../../../../core/services/storage.service';
import { ViacepService } from '../../../../core/services/viacep.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientEscort } from '../../../models/patient-escort.model';
import { PatientService } from '../../../services/patient.service';
import { PatientEscortUpdateComponent } from './patient-escort-update.component';

vi.mock('file-saver', () => ({
  saveAs: vi.fn(),
}));

type PatientEscortUpdateDialogData = {
  patient_care?: PatientCare;
  patient_escort?: PatientEscort;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientEscortUpdateComponent', () => {
  let component: PatientEscortUpdateComponent;
  let fixture: ComponentFixture<PatientEscortUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let viacepServiceMock: {
    getAddress: ReturnType<typeof vi.fn>;
  };
  let patientServiceMock: {
    updatePatientEscort: ReturnType<typeof vi.fn>;
    cnsEscortExistsValidator: ReturnType<typeof vi.fn>;
    documentEscortExistsValidator: ReturnType<typeof vi.fn>;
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

  const baseDialogData: PatientEscortUpdateDialogData = {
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
    patient_escort: {
      id: 40,
      cns: '700000000000001',
      file_cns_id: 11,
      document: '11144477705',
      file_document_id: 22,
      name: 'Maria Acompanhante',
      relation: 'Mãe',
      birth_date: '1985-03-10',
      gender: 'Feminino',
      is_same_address: false,
      cep: '78010-000',
      address: 'Rua das Palmeiras',
      file_address_id: 33,
      number: '120',
      complement: 'Apto 1',
      neighborhood: 'Centro',
      city: 'Cuiabá',
      state: 'MT',
    } as unknown as PatientEscort,
  };

  async function createComponent(dialogData: PatientEscortUpdateDialogData | null): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientEscortUpdateComponent],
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
      .overrideComponent(PatientEscortUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientEscortUpdateComponent);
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
      name: 'Maria Acompanhante Atualizada',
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
    component['personalForm'].markAsDirty();
    component['addressForm'].markAsDirty();
    component['syncFormsState']();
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
      updatePatientEscort: vi.fn(),
      cnsEscortExistsValidator: vi.fn().mockReturnValue(() => of(null)),
      documentEscortExistsValidator: vi.fn().mockReturnValue(() => of(null)),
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
      patient_care: { ...baseDialogData.patient_care } as PatientCare,
      patient_escort: { ...baseDialogData.patient_escort } as PatientEscort,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, inicializar formulários com dados existentes e abrir BroadcastChannel', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['isSameAddress']()).toBe(false);
    expect(component['hasAttachedFiles']()).toBe(false);
    expect(component['personalForm'].controls.name.value).toBe('Maria Acompanhante');
    expect(component['addressForm'].controls.address.value).toBe('Rua das Palmeiras');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve inicializar com is_same_address true aplicando endereço do paciente e desabilitando addressForm', async () => {
    await createComponent({
      patient_care: baseDialogData.patient_care,
      patient_escort: {
        ...baseDialogData.patient_escort,
        is_same_address: true,
      } as PatientEscort,
    });

    expect(component['isSameAddress']()).toBe(true);
    expect(component['addressForm'].disabled).toBe(true);
    expect(component['addressForm'].getRawValue().address).toBe('Rua das Flores');
    expect(component['addressForm'].getRawValue().number).toBe('250');
  });

  describe('Dependência de mesmo endereço (is_same_address)', () => {
    it('deve desabilitar addressForm e aplicar endereço do paciente quando is_same_address for true', () => {
      component['personalForm'].controls.is_same_address.setValue(true);

      expect(component['isSameAddress']()).toBe(true);
      expect(component['addressForm'].disabled).toBe(true);
      expect(component['addressForm'].getRawValue().address).toBe('Rua das Flores');
      expect(component['addressForm'].getRawValue().file_address_id).toBe(77);
      expect(component['isFormsPristine']()).toBe(false);
    });

    it('deve reabilitar addressForm quando is_same_address voltar para false', () => {
      component['personalForm'].controls.is_same_address.setValue(true);
      component['personalForm'].controls.is_same_address.setValue(false);

      expect(component['isSameAddress']()).toBe(false);
      expect(component['addressForm'].enabled).toBe(true);
    });
  });

  describe('Consulta de CEP (ViaCEP)', () => {
    it('deve preencher endereço após debounce de 400ms quando CEP tiver 8 dígitos', () => {
      vi.useFakeTimers();
      viacepServiceMock.getAddress.mockReturnValue(
        of({
          logradouro: 'Av. Historiador Rubens de Mendonça',
          bairro: 'Bosque da Saúde',
          localidade: 'Cuiabá',
          uf: 'MT',
        })
      );

      component['addressForm'].controls.cep.setValue('78050000');
      vi.advanceTimersByTime(400);

      expect(viacepServiceMock.getAddress).toHaveBeenCalledWith('78050000');
      expect(component['addressForm'].controls.address.value).toBe(
        'Av. Historiador Rubens de Mendonça'
      );
      expect(component['addressForm'].controls.neighborhood.value).toBe('Bosque da Saúde');
      expect(component['addressForm'].controls.city.value).toBe('Cuiabá');
      expect(component['addressForm'].controls.state.value).toBe('MT');
    });

    it('deve tratar erro do ViaCEP sem interromper o fluxo', () => {
      vi.useFakeTimers();
      viacepServiceMock.getAddress.mockReturnValue(throwError(() => new Error('Erro ViaCEP')));

      component['addressForm'].controls.cep.setValue('78050000');
      vi.advanceTimersByTime(400);

      expect(viacepServiceMock.getAddress).toHaveBeenCalledWith('78050000');
    });
  });

  describe('Arquivos, download e populateFromResponse', () => {
    it('deve filtrar opções de UF corretamente', () => {
      component['addressForm'].controls.state.setValue('MT');
      expect(component['filteredUfsOptions']()).toContain('MT');
    });

    it('deve permitir apenas números e barras em onlyNumbersAndSlashes', () => {
      const preventDefault = vi.fn();

      expect(
        component['onlyNumbersAndSlashes']({ key: '0', preventDefault } as unknown as KeyboardEvent)
      ).toBe(true);
      expect(
        component['onlyNumbersAndSlashes']({ key: '/', preventDefault } as unknown as KeyboardEvent)
      ).toBe(true);
      expect(
        component['onlyNumbersAndSlashes']({ key: 'z', preventDefault } as unknown as KeyboardEvent)
      ).toBe(false);
      expect(preventDefault).toHaveBeenCalledTimes(1);
    });

    it('deve atualizar arquivo e marcar formulário sujo em onFileSelected', () => {
      const file = new File(['conteudo'], 'cns-novo.pdf', { type: 'application/pdf' });
      const event = { target: { files: [file] } } as unknown as Event;

      component['onFileSelected'](event, 'cns');

      expect(component['files'].cns.file).toBe(file);
      expect(component['files'].cns.label()).toBe('cns-novo.pdf');
      expect(component['files'].cns.hasFile()).toBe(true);
      expect(component['hasAttachedFiles']()).toBe(true);
      expect(component['personalForm'].dirty).toBe(true);

      const addrFile = new File(['end'], 'end.pdf', { type: 'application/pdf' });
      component['onFileSelected'](
        { target: { files: [addrFile] } } as unknown as Event,
        'address'
      );
      expect(component['addressForm'].dirty).toBe(true);
    });

    it('deve baixar arquivo quando archiveId for válido e response.archive existir', () => {
      component['download'](null, 'a.pdf');
      expect(storageServiceMock.download).not.toHaveBeenCalled();

      const blob = new Blob(['pdf'], { type: 'application/pdf' });
      storageServiceMock.download.mockReturnValue(of({ archive: blob }));

      component['download'](88, 'doc.pdf');
      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 88);
      expect(saveAs).toHaveBeenCalledWith(blob, 'doc.pdf');
    });

    it('deve popular dados do acompanhante via populateFromResponse', () => {
      const foundEscort = {
        cns: '700000000000009',
        document: '11144477705',
        name: 'Carlos Henrique',
        relation: 'Irmão',
        gender: 'Masculino',
        is_same_address: false,
        cep: '78020-000',
        address: 'Rua B',
        number: '50',
        complement: '',
        neighborhood: 'Centro',
        city: 'Cuiabá',
        state: 'MT',
        birth_date: '1982-06-15',
      } as unknown as PatientEscort;

      component['populateFromResponse'](foundEscort);

      expect(component['personalForm'].controls.name.value).toBe('Carlos Henrique');
      expect(component['addressForm'].controls.address.value).toBe('Rua B');
      expect(
        (component['personalForm'].controls.birth_date.value as Moment | null)?.format('YYYY-MM-DD')
      ).toBe('1982-06-15');
    });
  });

  describe('Data de nascimento e mensagens de erro (getErrorMessage)', () => {
    it('deve definir a data mínima de nascimento como 01/01/1900', () => {
      expect(component['minBirthDate'].format('YYYY-MM-DD')).toBe('1900-01-01');
    });

    it('deve carregar a data de nascimento existente do acompanhante', () => {
      expect(
        (component['personalForm'].controls.birth_date.value as Moment | null)?.format('YYYY-MM-DD')
      ).toBe('1985-03-10');
    });

    it('deve retornar null quando o controle não tiver erros', () => {
      const control = component['personalForm'].controls.name;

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

    it('deve priorizar vínculo com o paciente sobre vínculo com acompanhante no CPF', () => {
      const control = component['personalForm'].controls.document;
      control.setErrors({ documentExists: true, documentPatientExists: true });

      expect(component['getErrorMessage'](control, 'document')).toBe(
        'CPF já está vinculado ao paciente.'
      );
    });

    it('deve exibir a mensagem de CNS já vinculado a um acompanhante', () => {
      const control = component['personalForm'].controls.cns;
      control.setErrors({ cnsExists: true });

      expect(component['getErrorMessage'](control, 'cns')).toBe(
        'CNS já está vinculado a um acompanhante.'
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
    it('deve exibir mensagem de erro e não chamar serviço quando ids estiverem ausentes', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificadores do atendimento ou acompanhante não encontrados.'
      );
      expect(patientServiceMock.updatePatientEscort).not.toHaveBeenCalled();
    });

    it('não deve chamar serviço e deve marcar controles como touched quando formulário for inválido', async () => {
      await createComponent({
        patient_care: { id: 15 } as unknown as PatientCare,
        patient_escort: { id: 40, name: '' } as unknown as PatientEscort,
      });

      component['onSubmit']();

      expect(patientServiceMock.updatePatientEscort).not.toHaveBeenCalled();
      expect(component['personalForm'].touched).toBe(true);
      expect(component['addressForm'].touched).toBe(true);
    });

    it('deve atualizar acompanhante com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      prepareValidFormForSubmit();
      patientServiceMock.updatePatientEscort.mockReturnValue(
        of({ message: 'Acompanhante alterado com sucesso!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.updatePatientEscort).toHaveBeenCalledWith(
        15,
        40,
        expect.objectContaining({
          name: 'Maria Acompanhante Atualizada',
          birth_date: '1985-03-10',
        })
      );
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Acompanhante alterado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      prepareValidFormForSubmit();
      patientServiceMock.updatePatientEscort.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Acompanhante atualizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ao falhar atualização', () => {
      prepareValidFormForSubmit();
      patientServiceMock.updatePatientEscort.mockReturnValue(
        throwError(() => ({ error: { message: 'Falha de validação no servidor.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Falha de validação no servidor.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de fallback quando erro não trouxer message', () => {
      prepareValidFormForSubmit();
      patientServiceMock.updatePatientEscort.mockReturnValue(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao atualizar acompanhante.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});