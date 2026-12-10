// src/app/tfd/components/patients/patient-report-delete/patient-report-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientReport } from '../../../models/patient-report.model';
import { PatientService } from '../../../services/patient.service';
import { PatientReportDeleteComponent } from './patient-report-delete.component';

type PatientReportDeleteDialogData = {
  patient_care?: PatientCare;
  patient_report?: PatientReport;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientReportDeleteComponent', () => {
  let component: PatientReportDeleteComponent;
  let fixture: ComponentFixture<PatientReportDeleteComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    deletePatientReport: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientReportDeleteDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientReportDeleteComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientReportDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientReportDeleteComponent);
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
      deletePatientReport: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      patient_care: { id: 71 } as unknown as PatientCare,
      patient_report: {
        id: 14,
        protocol: '  LAUDO-2026-88  ',
      } as unknown as PatientReport,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e inicializar computeds e isSubmitting', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['patientCareId']()).toBe(71);
    expect(component['reportId']()).toBe(14);
    expect(component['reportProtocol']()).toBe('LAUDO-2026-88');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Computeds de identificação e protocolo', () => {
    it('deve retornar null para IDs quando ausentes ou data for null', async () => {
      await createComponent({
        patient_care: {} as PatientCare,
        patient_report: {} as PatientReport,
      });
      expect(component['patientCareId']()).toBeNull();
      expect(component['reportId']()).toBeNull();

      await createComponent(null);
      expect(component['patientCareId']()).toBeNull();
      expect(component['reportId']()).toBeNull();
    });

    it('deve retornar "Sem protocolo" quando protocol for vazio, espaços ou ausente', async () => {
      await createComponent({
        patient_care: { id: 71 } as unknown as PatientCare,
        patient_report: { id: 14, protocol: '   ' } as unknown as PatientReport,
      });
      expect(component['reportProtocol']()).toBe('Sem protocolo');

      await createComponent({
        patient_care: { id: 71 } as unknown as PatientCare,
        patient_report: { id: 14 } as unknown as PatientReport,
      });
      expect(component['reportProtocol']()).toBe('Sem protocolo');

      await createComponent(null);
      expect(component['reportProtocol']()).toBe('Sem protocolo');
    });
  });

  describe('Remoção do laudo (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando patientCareId ou reportId estiver ausente', async () => {
      await createComponent({
        patient_care: { id: 71 } as unknown as PatientCare,
      });
      component['onSubmit']();

      await createComponent({
        patient_report: { id: 14 } as unknown as PatientReport,
      });
      component['onSubmit']();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(3);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificadores do atendimento ou do laudo inválidos.'
      );
      expect(patientServiceMock.deletePatientReport).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve remover laudo com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      patientServiceMock.deletePatientReport.mockReturnValue(
        of({ message: 'Laudo excluído!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.deletePatientReport).toHaveBeenCalledWith(71, 14);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Laudo excluído!');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      patientServiceMock.deletePatientReport.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Laudo removido com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend e reverter isSubmitting', () => {
      patientServiceMock.deletePatientReport.mockReturnValue(
        throwError(() => ({ error: { message: 'Laudo vinculado a viagem.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Laudo vinculado a viagem.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de fallback quando erro não trouxer message', () => {
      patientServiceMock.deletePatientReport.mockReturnValue(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao tentar remover o laudo.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});