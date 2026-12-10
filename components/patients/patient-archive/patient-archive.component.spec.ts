// src/app/tfd/components/patients/patient-archive/patient-archive.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientService } from '../../../services/patient.service';
import { PatientArchiveComponent, PatientArchiveDialogData } from './patient-archive.component';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientArchiveComponent', () => {
  let component: PatientArchiveComponent;
  let fixture: ComponentFixture<PatientArchiveComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    archivePatient: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };
  let mockDialogData: PatientArchiveDialogData | null;

  const basePatientCare: PatientCare = {
    id: 42,
    patient: {
      name: 'Carlos Eduardo Silva',
    },
  } as unknown as PatientCare;

  async function createComponent(dialogData: PatientArchiveDialogData | null): Promise<void> {
    mockDialogData = dialogData;

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientArchiveComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: mockDialogData },
        ],
      })
      .overrideComponent(PatientArchiveComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientArchiveComponent);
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
      archivePatient: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({ patient_care: { ...basePatientCare } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e iniciar isSubmitting como false', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['patientCareId']()).toBe(42);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Computed patientCareId', () => {
    it('deve retornar o id do atendimento quando patient_care estiver presente', () => {
      expect(component['patientCareId']()).toBe(42);
    });

    it('deve retornar null quando patient_care ou id estiver ausente ou data for null', async () => {
      await createComponent({ patient_care: {} as PatientCare });
      expect(component['patientCareId']()).toBeNull();

      await createComponent({ patient_care: undefined });
      expect(component['patientCareId']()).toBeNull();

      await createComponent(null);
      expect(component['patientCareId']()).toBeNull();
    });
  });

  describe('Computed patientName', () => {
    it('deve retornar patient.name quando disponível', () => {
      expect(component['patientName']()).toBe('Carlos Eduardo Silva');
    });

    it('deve retornar "Paciente" quando patient ou name não estiver disponível', async () => {
      await createComponent({ patient_care: { id: 42, patient: {} } as unknown as PatientCare });
      expect(component['patientName']()).toBe('Paciente');

      await createComponent({ patient_care: { id: 42 } as unknown as PatientCare });
      expect(component['patientName']()).toBe('Paciente');

      await createComponent(null);
      expect(component['patientName']()).toBe('Paciente');
    });
  });

  describe('Arquivamento de Paciente (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar o serviço quando patientCareId estiver ausente', async () => {
      await createComponent({ patient_care: undefined });

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do atendimento inválido.'
      );
      expect(patientServiceMock.archivePatient).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve arquivar o paciente com sucesso, notificar o BroadcastChannel, exibir mensagem e fechar o dialog com true', () => {
      patientServiceMock.archivePatient.mockReturnValue(
        of({ message: 'Atendimento arquivado com sucesso!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.archivePatient).toHaveBeenCalledWith(42);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Atendimento arquivado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando a resposta não trouxer message', () => {
      patientServiceMock.archivePatient.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Paciente arquivado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro retornada pelo backend e reverter isSubmitting', () => {
      patientServiceMock.archivePatient.mockReturnValue(
        throwError(() => ({ error: { message: 'Atendimento já arquivado.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Atendimento já arquivado.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de fallback quando o erro não possuir message explícita', () => {
      patientServiceMock.archivePatient.mockReturnValue(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar arquivar o paciente.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});