// src/app/tfd/components/patients/patient-escort-delete/patient-escort-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientEscort } from '../../../models/patient-escort.model';
import { PatientService } from '../../../services/patient.service';
import { PatientEscortDeleteComponent } from './patient-escort-delete.component';

type PatientEscortDeleteDialogData = {
  patient_care?: PatientCare;
  patient_escort?: PatientEscort;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientEscortDeleteComponent', () => {
  let component: PatientEscortDeleteComponent;
  let fixture: ComponentFixture<PatientEscortDeleteComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    deletePatientEscort: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientEscortDeleteDialogData = {
    patient_care: {
      id: 10,
    } as unknown as PatientCare,
    patient_escort: {
      id: 20,
      name: 'Maria Oliveira',
      pivot: {
        id: 30,
      },
    } as unknown as PatientEscort,
  };

  async function createComponent(dialogData: PatientEscortDeleteDialogData | null): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientEscortDeleteComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientEscortDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientEscortDeleteComponent);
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
      deletePatientEscort: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      patient_care: { ...baseDialogData.patient_care } as PatientCare,
      patient_escort: {
        ...baseDialogData.patient_escort,
        pivot: { id: 30 },
      } as unknown as PatientEscort,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e iniciar isSubmitting como false', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['patientCareId']()).toBe(10);
    expect(component['escortId']()).toBe(30);
    expect(component['escortName']()).toBe('Maria Oliveira');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Computed patientCareId', () => {
    it('deve retornar o id do atendimento quando presente', () => {
      expect(component['patientCareId']()).toBe(10);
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

  describe('Computed escortId', () => {
    it('deve priorizar patient_escort.pivot.id quando disponível', () => {
      expect(component['escortId']()).toBe(30);
    });

    it('deve usar patient_escort.id quando pivot.id não estiver disponível', async () => {
      await createComponent({
        patient_care: { id: 10 } as unknown as PatientCare,
        patient_escort: { id: 20, name: 'Maria Oliveira' } as unknown as PatientEscort,
      });

      expect(component['escortId']()).toBe(20);
    });

    it('deve retornar null quando pivot.id e id estiverem ausentes ou data for null', async () => {
      await createComponent({
        patient_care: { id: 10 } as unknown as PatientCare,
        patient_escort: { name: 'Maria Oliveira' } as unknown as PatientEscort,
      });
      expect(component['escortId']()).toBeNull();

      await createComponent(null);
      expect(component['escortId']()).toBeNull();
    });
  });

  describe('Computed escortName', () => {
    it('deve retornar o nome aparado quando disponível', async () => {
      await createComponent({
        patient_escort: { name: '  João Pedro  ' } as unknown as PatientEscort,
      });

      expect(component['escortName']()).toBe('João Pedro');
    });

    it('deve retornar "Acompanhante" quando nome for vazio, espaços ou ausente', async () => {
      await createComponent({
        patient_escort: { name: '   ' } as unknown as PatientEscort,
      });
      expect(component['escortName']()).toBe('Acompanhante');

      await createComponent({
        patient_escort: {} as unknown as PatientEscort,
      });
      expect(component['escortName']()).toBe('Acompanhante');

      await createComponent(null);
      expect(component['escortName']()).toBe('Acompanhante');
    });
  });

  describe('Remoção de Acompanhante (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar o serviço quando patientCareId ou escortId estiver ausente', async () => {
      await createComponent({
        patient_care: undefined,
        patient_escort: { id: 20 } as unknown as PatientEscort,
      });
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificadores do atendimento ou do acompanhante inválidos.'
      );
      expect(patientServiceMock.deletePatientEscort).not.toHaveBeenCalled();

      await createComponent({
        patient_care: { id: 10 } as unknown as PatientCare,
        patient_escort: undefined,
      });
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificadores do atendimento ou do acompanhante inválidos.'
      );
      expect(patientServiceMock.deletePatientEscort).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve remover o acompanhante com sucesso, notificar o BroadcastChannel, exibir mensagem e fechar o dialog com true', () => {
      patientServiceMock.deletePatientEscort.mockReturnValue(
        of({ message: 'Vínculo removido com sucesso!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.deletePatientEscort).toHaveBeenCalledWith(10, 30);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Vínculo removido com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando a resposta não trouxer message', () => {
      patientServiceMock.deletePatientEscort.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Acompanhante removido com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro retornada pelo backend e reverter isSubmitting', () => {
      patientServiceMock.deletePatientEscort.mockReturnValue(
        throwError(() => ({ error: { message: 'Não é possível remover acompanhante ativo.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não é possível remover acompanhante ativo.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de fallback quando o erro não possuir message explícita', () => {
      patientServiceMock.deletePatientEscort.mockReturnValue(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar remover o acompanhante.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});