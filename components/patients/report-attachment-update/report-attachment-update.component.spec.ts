// src/app/tfd/components/patients/report-attachment-update/report-attachment-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { saveAs } from 'file-saver';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { StorageService } from '../../../../core/services/storage.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientReport } from '../../../models/patient-report.model';
import { ReportAttachment } from '../../../models/report-attachment.model';
import { PatientService } from '../../../services/patient.service';
import { ReportAttachmentUpdateComponent } from './report-attachment-update.component';

vi.mock('file-saver', () => ({
  saveAs: vi.fn(),
}));

type ReportAttachmentUpdateDialogData = {
  patient_care?: PatientCare;
  patient_report?: PatientReport;
  report_attachment?: ReportAttachment;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('ReportAttachmentUpdateComponent', () => {
  let component: ReportAttachmentUpdateComponent;
  let fixture: ComponentFixture<ReportAttachmentUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    updateReportAttachment: ReturnType<typeof vi.fn>;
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

  async function createComponent(
    dialogData: ReportAttachmentUpdateDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ReportAttachmentUpdateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: StorageService, useValue: storageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(ReportAttachmentUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ReportAttachmentUpdateComponent);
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
      updateReportAttachment: vi.fn(),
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
      patient_care: { id: 70 } as unknown as PatientCare,
      patient_report: { id: 15 } as unknown as PatientReport,
      report_attachment: { id: 99, name: 'Anexo Original' } as unknown as ReportAttachment,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, popular formulário com nome do anexo, abrir BroadcastChannel e inicializar estados', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['isDownloading']()).toBe(false);
    expect(component['hasFile']()).toBe(false);
    expect(component['fileLabel']()).toBe('Nenhum arquivo selecionado');
    expect(component['isFormInvalidOrPending']()).toBe(false);
    expect(component['isFormPristine']()).toBe(true);
    expect(component['attachmentForm'].controls.name.value).toBe('Anexo Original');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Seleção de arquivo (onFileSelected)', () => {
    it('deve ignorar quando nenhum arquivo for selecionado', () => {
      component['onFileSelected']({ target: { files: [] } } as unknown as Event);

      expect(component['hasFile']()).toBe(false);
      expect(component['isFormPristine']()).toBe(true);
    });

    it('deve atualizar arquivo, marcar formulário como dirty e preservar name já preenchido', () => {
      const file = new File(['conteudo'], 'novo-exame.pdf', { type: 'application/pdf' });
      const input = { files: [file], value: 'C:\\fakepath\\novo-exame.pdf' };

      component['onFileSelected']({ target: input } as unknown as Event);

      expect(component['hasFile']()).toBe(true);
      expect(component['fileLabel']()).toBe('novo-exame.pdf');
      expect(component['attachmentForm'].controls.name.value).toBe('Anexo Original');
      expect(component['attachmentForm'].dirty).toBe(true);
      expect(component['isFormPristine']()).toBe(false);
      expect(input.value).toBe('');
    });

    it('deve preencher nome sem extensão quando name estiver vazio e usar nome completo quando não houver ponto', async () => {
      await createComponent({
        patient_care: { id: 70 } as unknown as PatientCare,
        patient_report: { id: 15 } as unknown as PatientReport,
        report_attachment: { id: 99, name: '   ' } as unknown as ReportAttachment,
      });

      const fileWithExt = new File(['data'], 'relatorio-final.docx');
      const input1 = { files: [fileWithExt], value: 'a' };
      component['onFileSelected']({ target: input1 } as unknown as Event);
      expect(component['attachmentForm'].controls.name.value).toBe('relatorio-final');

      component['attachmentForm'].controls.name.setValue('');
      const fileNoExt = new File(['data'], 'arquivo_sem_extensao');
      const input2 = { files: [fileNoExt], value: 'b' };
      component['onFileSelected']({ target: input2 } as unknown as Event);
      expect(component['attachmentForm'].controls.name.value).toBe('arquivo_sem_extensao');
    });
  });

  describe('Download de arquivo (download)', () => {
    it('deve ignorar quando archiveId estiver ausente ou quando já estiver baixando', () => {
      component['download'](null, 'arq.pdf');
      expect(storageServiceMock.download).not.toHaveBeenCalled();

      component['isDownloading'].set(true);
      component['download'](120, 'arq.pdf');
      expect(storageServiceMock.download).not.toHaveBeenCalled();
    });

    it('deve baixar arquivo com nome informado ou fallback "anexo-<id>" e ignorar resposta sem archive', () => {
      const blob = new Blob(['bytes'], { type: 'application/pdf' });
      storageServiceMock.download
        .mockReturnValueOnce(of({ archive: blob }))
        .mockReturnValueOnce(of({ archive: blob }))
        .mockReturnValueOnce(of({}));

      component['download'](120, 'laudo-assinado.pdf');
      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 120);
      expect(saveAs).toHaveBeenCalledWith(blob, 'laudo-assinado.pdf');
      expect(component['isDownloading']()).toBe(false);

      component['download'](121);
      expect(saveAs).toHaveBeenCalledWith(blob, 'anexo-121');

      component['download'](122, 'sem-archive.pdf');
      expect(saveAs).toHaveBeenCalledTimes(2);
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar download', () => {
      storageServiceMock.download
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Arquivo não encontrado no storage.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Falha rede')));

      component['download'](130, 'arq1.pdf');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Arquivo não encontrado no storage.'
      );
      expect(component['isDownloading']()).toBe(false);

      component['download'](131, 'arq2.pdf');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao realizar o download do arquivo.'
      );
      expect(component['isDownloading']()).toBe(false);
    });
  });

  describe('Atualização de anexo (onSubmit)', () => {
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
      expect(patientServiceMock.updateReportAttachment).not.toHaveBeenCalled();
    });

    it('não deve chamar serviço e deve marcar formulário como touched quando inválido', () => {
      component['attachmentForm'].controls.name.setValue('');
      component['onSubmit']();

      expect(patientServiceMock.updateReportAttachment).not.toHaveBeenCalled();
      expect(component['attachmentForm'].touched).toBe(true);
      expect(component['isFormInvalidOrPending']()).toBe(true);
    });

    it('deve atualizar anexo sem arquivo novo, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      component['attachmentForm'].controls.name.setValue('  Nome Atualizado  ');
      patientServiceMock.updateReportAttachment.mockReturnValue(
        of({ message: 'Anexo editado com sucesso!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.updateReportAttachment).toHaveBeenCalledWith(70, 15, 99, {
        name: 'Nome Atualizado',
      } as unknown as ReportAttachment);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Anexo editado com sucesso!'
      );
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve incluir file no payload quando um arquivo for selecionado e usar mensagem padrão quando sem message', () => {
      const file = new File(['conteudo-novo'], 'atualizado.pdf', { type: 'application/pdf' });
      component['onFileSelected']({ target: { files: [file], value: '' } } as unknown as Event);
      component['attachmentForm'].controls.name.setValue('Anexo com Arquivo');

      patientServiceMock.updateReportAttachment.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.updateReportAttachment).toHaveBeenCalledWith(70, 15, 99, {
        name: 'Anexo com Arquivo',
        file,
      } as unknown as ReportAttachment);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Anexo atualizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar atualização e reverter isSubmitting', () => {
      patientServiceMock.updateReportAttachment
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Falha ao validar anexo.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Falha ao validar anexo.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar a atualização do anexo.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});