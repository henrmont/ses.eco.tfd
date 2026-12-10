// src/app/tfd/components/patients/patient-finish-back/patient-finish-back.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientService } from '../../../services/patient.service';
import { PatientFinishBackComponent } from './patient-finish-back.component';

type PatientFinishBackDialogData = {
  patient_care?: PatientCare;
  back_to_user?: string;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientFinishBackComponent', () => {
  let component: PatientFinishBackComponent;
  let fixture: ComponentFixture<PatientFinishBackComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    finishBackPatient: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientFinishBackDialogData = {
    patient_care: {
      id: 42,
      back_to_user: '  Retorno confirmado na recepção  ',
    } as unknown as PatientCare,
    back_to_user: 'Retorno fallback',
  };

  async function createComponent(dialogData: PatientFinishBackDialogData | null): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientFinishBackComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientFinishBackComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientFinishBackComponent);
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
      finishBackPatient: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      patient_care: { ...baseDialogData.patient_care } as PatientCare,
      back_to_user: baseDialogData.back_to_user,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e iniciar isSubmitting como false', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['patientCareId']()).toBe(42);
    expect(component['backToUser']()).toBe('Retorno confirmado na recepção');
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

  describe('Computed backToUser', () => {
    it('deve usar data.back_to_user quando patient_care.back_to_user estiver ausente ou vazio', async () => {
      await createComponent({
        patient_care: { id: 42, back_to_user: '   ' } as unknown as PatientCare,
        back_to_user: '  Retorno direto no data  ',
      });

      expect(component['backToUser']()).toBe('Retorno direto no data');
    });

    it('deve retornar mensagem padrão quando nenhuma informação de retorno estiver disponível', async () => {
      await createComponent({
        patient_care: { id: 42 } as unknown as PatientCare,
      });
      expect(component['backToUser']()).toBe('Informação de retorno não disponível.');

      await createComponent(null);
      expect(component['backToUser']()).toBe('Informação de retorno não disponível.');
    });
  });

  describe('Finalização de retorno (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando patientCareId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do atendimento inválido.'
      );
      expect(patientServiceMock.finishBackPatient).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve finalizar retorno com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      patientServiceMock.finishBackPatient.mockReturnValue(
        of({ message: 'Retorno concluído!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.finishBackPatient).toHaveBeenCalledWith(42);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Retorno concluído!');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      patientServiceMock.finishBackPatient.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Retorno do paciente finalizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend e reverter isSubmitting', () => {
      patientServiceMock.finishBackPatient.mockReturnValue(
        throwError(() => ({ error: { message: 'Retorno já finalizado anteriormente.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Retorno já finalizado anteriormente.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de fallback quando erro não trouxer message', () => {
      patientServiceMock.finishBackPatient.mockReturnValue(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar finalizar o retorno do paciente.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});