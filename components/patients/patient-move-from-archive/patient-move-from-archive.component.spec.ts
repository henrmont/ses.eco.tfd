// src/app/tfd/components/patients/patient-move-from-archive/patient-move-from-archive.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientService } from '../../../services/patient.service';
import { PatientMoveFromArchiveComponent } from './patient-move-from-archive.component';

type PatientMoveFromArchiveDialogData = {
  patient_care?: PatientCare;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientMoveFromArchiveComponent', () => {
  let component: PatientMoveFromArchiveComponent;
  let fixture: ComponentFixture<PatientMoveFromArchiveComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    movePatientFromArchive: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientMoveFromArchiveDialogData = {
    patient_care: {
      id: 51,
      patient: {
        name: '  Lucas Almeida  ',
      },
    } as unknown as PatientCare,
  };

  async function createComponent(
    dialogData: PatientMoveFromArchiveDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientMoveFromArchiveComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientMoveFromArchiveComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientMoveFromArchiveComponent);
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
      movePatientFromArchive: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      patient_care: {
        id: 51,
        patient: { name: '  Lucas Almeida  ' },
      } as unknown as PatientCare,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e iniciar isSubmitting como false', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['patientCareId']()).toBe(51);
    expect(component['patientName']()).toBe('Lucas Almeida');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Computed patientCareId', () => {
    it('deve retornar null quando patient_care ou id estiver ausente ou data for null', async () => {
      await createComponent({ patient_care: {} as PatientCare });
      expect(component['patientCareId']()).toBeNull();

      await createComponent(null);
      expect(component['patientCareId']()).toBeNull();
    });
  });

  describe('Computed patientName', () => {
    it('deve retornar "Paciente" quando nome for vazio, espaços ou ausente', async () => {
      await createComponent({
        patient_care: { id: 51, patient: { name: '   ' } } as unknown as PatientCare,
      });
      expect(component['patientName']()).toBe('Paciente');

      await createComponent({
        patient_care: { id: 51, patient: {} } as unknown as PatientCare,
      });
      expect(component['patientName']()).toBe('Paciente');

      await createComponent(null);
      expect(component['patientName']()).toBe('Paciente');
    });
  });

  describe('Desalocação do arquivo (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando patientCareId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do atendimento inválido.'
      );
      expect(patientServiceMock.movePatientFromArchive).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve desalocar paciente do arquivo com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      patientServiceMock.movePatientFromArchive.mockReturnValue(
        of({ message: 'Paciente retirado do arquivo!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.movePatientFromArchive).toHaveBeenCalledWith(51);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Paciente retirado do arquivo!');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      patientServiceMock.movePatientFromArchive.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Paciente desalocado do arquivo com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend e reverter isSubmitting', () => {
      patientServiceMock.movePatientFromArchive.mockReturnValue(
        throwError(() => ({ error: { message: 'Paciente não está arquivado.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Paciente não está arquivado.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de fallback quando erro não trouxer message', () => {
      patientServiceMock.movePatientFromArchive.mockReturnValue(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar desalocar o paciente do arquivo.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});