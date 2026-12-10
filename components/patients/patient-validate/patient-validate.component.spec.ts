// src/app/tfd/components/patients/patient-validate/patient-validate.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientService } from '../../../services/patient.service';
import { PatientValidateComponent } from './patient-validate.component';

type PatientValidateDialogData = {
  patient_care?: PatientCare;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientValidateComponent', () => {
  let component: PatientValidateComponent;
  let fixture: ComponentFixture<PatientValidateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    validatePatient: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientValidateDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientValidateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientValidateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientValidateComponent);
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

    patientServiceMock = {
      validatePatient: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      patient_care: {
        id: 64,
        is_valid: true,
        patient: {
          name: '  Maria Aparecida  ',
        },
      } as unknown as PatientCare,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e inicializar estados e computeds', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['isValid']()).toBe(true);
    expect(component['patientName']()).toBe('Maria Aparecida');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Computeds isValid e patientName', () => {
    it('deve retornar isValid false quando is_valid for falso/ausente e fallback "Paciente" quando nome estiver vazio/ausente', async () => {
      await createComponent({
        patient_care: {
          id: 64,
          is_valid: false,
          patient: { name: '   ' },
        } as unknown as PatientCare,
      });
      expect(component['isValid']()).toBe(false);
      expect(component['patientName']()).toBe('Paciente');

      await createComponent({
        patient_care: { id: 64 } as unknown as PatientCare,
      });
      expect(component['isValid']()).toBe(false);
      expect(component['patientName']()).toBe('Paciente');

      await createComponent(null);
      expect(component['isValid']()).toBe(false);
      expect(component['patientName']()).toBe('Paciente');
    });
  });

  describe('Validação do atendimento (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando patientCareId estiver ausente', async () => {
      await createComponent({
        patient_care: {} as PatientCare,
      });
      component['onSubmit']();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(2);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do atendimento inválido.'
      );
      expect(patientServiceMock.validatePatient).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve alterar validação com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      patientServiceMock.validatePatient.mockReturnValue(
        of({ message: 'Validação alterada!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.validatePatient).toHaveBeenCalledWith(64);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Validação alterada!');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      patientServiceMock.validatePatient.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Status do atendimento atualizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend e reverter isSubmitting', () => {
      patientServiceMock.validatePatient.mockReturnValue(
        throwError(() => ({ error: { message: 'Atendimento já finalizado.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Atendimento já finalizado.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de fallback quando erro não trouxer message', () => {
      patientServiceMock.validatePatient.mockReturnValue(
        throwError(() => new Error('Falha de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar alterar a validação do atendimento.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});