// src/app/tfd/components/patients/report-attachments/report-attachments.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { saveAs } from 'file-saver';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { StorageService } from '../../../../core/services/storage.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientReport } from '../../../models/patient-report.model';
import { ReportAttachment } from '../../../models/report-attachment.model';
import { PatientService } from '../../../services/patient.service';
import { ReportAttachmentCreateComponent } from '../report-attachment-create/report-attachment-create.component';
import { ReportAttachmentDeleteComponent } from '../report-attachment-delete/report-attachment-delete.component';
import { ReportAttachmentUpdateComponent } from '../report-attachment-update/report-attachment-update.component';
import { ReportAttachmentsComponent } from './report-attachments.component';

vi.mock('file-saver', () => ({
  saveAs: vi.fn(),
}));

type ReportAttachmentDialogData = {
  patient_care?: PatientCare;
  patient_report?: PatientReport;
  report_attachment?: ReportAttachment;
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('ReportAttachmentsComponent', () => {
  let component: ReportAttachmentsComponent;
  let fixture: ComponentFixture<ReportAttachmentsComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    getReportAttachments: ReturnType<typeof vi.fn>;
  };
  let storageServiceMock: {
    download: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const mockAttachments: ReportAttachment[] = [
    { id: 1, name: 'Exame de Sangue', archive_id: 101 } as unknown as ReportAttachment,
    { id: 2, name: '   ', archive_id: 102 } as unknown as ReportAttachment,
  ];

  const baseDialogData: ReportAttachmentDialogData = {
    patient_care: { id: 70 } as unknown as PatientCare,
    patient_report: { id: 15 } as unknown as PatientReport,
  };

  async function createComponent(
    dialogData: ReportAttachmentDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ReportAttachmentsComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: StorageService, useValue: storageServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(ReportAttachmentsComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ReportAttachmentsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function spyDialogOpen(afterClosedResult: unknown = false) {
    return vi.spyOn(component['dialog'], 'open').mockReturnValue({
      afterClosed: () => of(afterClosedResult),
    } as unknown as ReturnType<MatDialog['open']>);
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
      getReportAttachments: vi.fn().mockReturnValue(of(mockAttachments)),
    };

    storageServiceMock = {
      download: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, carregar anexos, abrir BroadcastChannel e inicializar estados', () => {
    expect(component).toBeTruthy();
    expect(component['isLoading']()).toBe(false);
    expect(component['downloadingArchiveId']()).toBeNull();
    expect(component['displayedColumns']).toEqual(['name', 'actions']);
    expect(component['fallbackAttachmentName']).toBe('Sem nome');
    expect(component['emptyAttachmentsMessage']).toBe('Nenhum arquivo encontrado para este laudo.');
    expect(component['dataSource'].data).toEqual(mockAttachments);
    expect(patientServiceMock.getReportAttachments).toHaveBeenCalledWith(70, 15);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve limpar onmessage e fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.onmessage).toBeNull();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Carregamento de anexos e BroadcastChannel', () => {
    it('deve interromper carregamento sem chamar serviço quando patientCareId ou reportId estiver ausente', async () => {
      patientServiceMock.getReportAttachments.mockClear();

      await createComponent({
        patient_care: { id: 70 } as unknown as PatientCare,
      });
      expect(component['isLoading']()).toBe(false);
      expect(patientServiceMock.getReportAttachments).not.toHaveBeenCalled();

      await createComponent({
        patient_report: { id: 15 } as unknown as PatientReport,
      });
      expect(patientServiceMock.getReportAttachments).not.toHaveBeenCalled();

      await createComponent(null);
      expect(patientServiceMock.getReportAttachments).not.toHaveBeenCalled();
    });

    it('deve lidar com resposta nula/vazia e exibir mensagem de erro ao falhar busca de anexos', async () => {
      patientServiceMock.getReportAttachments.mockReturnValueOnce(
        of(null as unknown as ReportAttachment[])
      );
      await createComponent(baseDialogData);
      expect(component['dataSource'].data).toEqual([]);

      patientServiceMock.getReportAttachments
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Laudo não encontrado.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      await createComponent(baseDialogData);
      expect(component['dataSource'].data).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Laudo não encontrado.');

      await createComponent(baseDialogData);
      expect(component['dataSource'].data).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível carregar os anexos do laudo.'
      );
    });

    it('deve recarregar anexos quando BroadcastChannel receber "update" e ignorar outros eventos', () => {
      patientServiceMock.getReportAttachments.mockClear();
      const updatedList = [{ id: 3, name: 'Novo Anexo' } as unknown as ReportAttachment];
      patientServiceMock.getReportAttachments.mockReturnValue(of(updatedList));

      broadcastChannelMock.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
      expect(patientServiceMock.getReportAttachments).not.toHaveBeenCalled();

      broadcastChannelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
      expect(patientServiceMock.getReportAttachments).toHaveBeenCalledTimes(1);
      expect(patientServiceMock.getReportAttachments).toHaveBeenCalledWith(70, 15);
      expect(component['dataSource'].data).toEqual(updatedList);
    });
  });

  describe('Download de arquivo (download)', () => {
    it('deve ignorar quando archiveId estiver ausente ou quando já estiver baixando o mesmo archiveId', () => {
      component['download'](null, 'arq.pdf');
      expect(storageServiceMock.download).not.toHaveBeenCalled();

      component['downloadingArchiveId'].set(101);
      component['download'](101, 'arq.pdf');
      expect(storageServiceMock.download).not.toHaveBeenCalled();
    });

    it('deve baixar arquivo com nome informado, fallback "anexo-<id>" ou ignorar resposta sem archive', () => {
      const blob = new Blob(['conteudo'], { type: 'application/pdf' });
      storageServiceMock.download
        .mockReturnValueOnce(of({ archive: blob }))
        .mockReturnValueOnce(of({ archive: blob }))
        .mockReturnValueOnce(of({ archive: blob }))
        .mockReturnValueOnce(of({}));

      component['download'](101, '  Laudo Completo.pdf  ');
      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 101);
      expect(saveAs).toHaveBeenCalledWith(blob, 'Laudo Completo.pdf');
      expect(component['downloadingArchiveId']()).toBeNull();

      component['download'](102, '   ');
      expect(saveAs).toHaveBeenCalledWith(blob, 'anexo-102');

      component['download'](103);
      expect(saveAs).toHaveBeenCalledWith(blob, 'anexo-103');

      component['download'](104, 'sem-archive.pdf');
      expect(saveAs).toHaveBeenCalledTimes(3);
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar download', () => {
      storageServiceMock.download
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Acesso negado ao arquivo.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Falha rede')));

      component['download'](105, 'arq1.pdf');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Acesso negado ao arquivo.');
      expect(component['downloadingArchiveId']()).toBeNull();

      component['download'](106, 'arq2.pdf');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao realizar o download do arquivo.'
      );
      expect(component['downloadingArchiveId']()).toBeNull();
    });
  });

  describe('Dialogs de criar, atualizar e remover anexo', () => {
    const attachmentItem = { id: 10, name: 'Receita Médica' } as unknown as ReportAttachment;

    it('deve abrir ReportAttachmentCreateComponent e atualizar lista + BroadcastChannel quando fechar com true', () => {
      const openSpy = spyDialogOpen(true);
      patientServiceMock.getReportAttachments.mockClear();

      component['reportAttachmentCreate']();

      expect(openSpy).toHaveBeenCalledWith(ReportAttachmentCreateComponent, {
        width: '400px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: expect.anything(),
        data: {
          patient_care: baseDialogData.patient_care,
          patient_report: baseDialogData.patient_report,
        },
      });
      expect(patientServiceMock.getReportAttachments).toHaveBeenCalledWith(70, 15);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir ReportAttachmentUpdateComponent com report_attachment e não recarregar quando fechar com falsy', () => {
      const openSpy = spyDialogOpen(false);
      patientServiceMock.getReportAttachments.mockClear();

      component['reportAttachmentUpdate'](attachmentItem);

      expect(openSpy).toHaveBeenCalledWith(ReportAttachmentUpdateComponent, {
        width: '400px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: expect.anything(),
        data: {
          patient_care: baseDialogData.patient_care,
          patient_report: baseDialogData.patient_report,
          report_attachment: attachmentItem,
        },
      });
      expect(patientServiceMock.getReportAttachments).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir ReportAttachmentDeleteComponent com report_attachment e notificar quando fechar com true', () => {
      const openSpy = spyDialogOpen(true);
      patientServiceMock.getReportAttachments.mockClear();

      component['reportAttachmentDelete'](attachmentItem);

      expect(openSpy).toHaveBeenCalledWith(ReportAttachmentDeleteComponent, {
        width: '400px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: expect.anything(),
        data: {
          patient_care: baseDialogData.patient_care,
          patient_report: baseDialogData.patient_report,
          report_attachment: attachmentItem,
        },
      });
      expect(patientServiceMock.getReportAttachments).toHaveBeenCalledWith(70, 15);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });
  });
});