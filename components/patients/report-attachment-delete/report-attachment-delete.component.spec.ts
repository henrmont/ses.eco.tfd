// src/app/tfd/components/patients/report-attachment-delete/report-attachment-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientReport } from '../../../models/patient-report.model';
import { ReportAttachment } from '../../../models/report-attachment.model';
import { PatientService } from '../../../services/patient.service';
import { ReportAttachmentDeleteComponent } from './report-attachment-delete.component';

type ReportAttachmentDeleteDialogData = {
  patient_care?: PatientCare;
  patient_report?: PatientReport;
  report_attachment?: ReportAttachment;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('ReportAttachmentDeleteComponent', () => {
  let component: ReportAttachmentDeleteComponent;
  let fixture: ComponentFixture<ReportAttachmentDeleteComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    deleteReportAttachment: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: ReportAttachmentDeleteDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ReportAttachmentDeleteComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(ReportAttachmentDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ReportAttachmentDeleteComponent);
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
      deleteReportAttachment: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      patient_care: { id: 70 } as unknown as PatientCare,
      patient_report: { id: 15 } as unknown as PatientReport,
      report_attachment: { id: 99, name: 'Exame de Sangue.pdf' } as unknown as ReportAttachment,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel e inicializar estados e computeds', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['attachmentName']()).toBe('Exame de Sangue.pdf');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Computed attachmentName', () => {
    it('deve retornar "Sem nome" quando report_attachment ou name estiver ausente/vazio', async () => {
      await createComponent({
        patient_care: { id: 70 } as unknown as PatientCare,
        patient_report: { id: 15 } as unknown as PatientReport,
        report_attachment: { id: 99, name: '' } as unknown as ReportAttachment,
      });
      expect(component['attachmentName']()).toBe('Sem nome');

      await createComponent({
        patient_care: { id: 70 } as unknown as PatientCare,
        patient_report: { id: 15 } as unknown as PatientReport,
      });
      expect(component['attachmentName']()).toBe('Sem nome');

      await createComponent(null);
      expect(component['attachmentName']()).toBe('Sem nome');
    });
  });

  describe('Remoção de anexo (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando algum ID estiver ausente', async () => {
      await createComponent({
        patient_care: { id: 70 } as unknown as PatientCare,
        patient_report: { id: 15 } as unknown as PatientReport,
      });
      component['onSubmit']();

      await createComponent({
        patient_care: { id: 70 } as unknown as PatientCare,
        report_attachment: { id: 99 } as unknown as ReportAttachment,
      });
      component['onSubmit']();

      await createComponent({
        patient_report: { id: 15 } as unknown as PatientReport,
        report_attachment: { id: 99 } as unknown as ReportAttachment,
      });
      component['onSubmit']();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(4);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificadores do atendimento, laudo ou anexo não encontrados.'
      );
      expect(patientServiceMock.deleteReportAttachment).not.toHaveBeenCalled();
    });

    it('deve remover anexo com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      patientServiceMock.deleteReportAttachment.mockReturnValue(
        of({ message: 'Anexo excluído!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.deleteReportAttachment).toHaveBeenCalledWith(70, 15, 99);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Anexo excluído!');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      patientServiceMock.deleteReportAttachment.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Anexo removido com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar remoção e reverter isSubmitting', () => {
      patientServiceMock.deleteReportAttachment
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Anexo bloqueado para remoção.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Anexo bloqueado para remoção.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao tentar remover o anexo.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});