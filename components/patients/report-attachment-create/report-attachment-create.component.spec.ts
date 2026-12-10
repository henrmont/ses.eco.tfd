// src/app/tfd/components/patients/report-attachment-create/report-attachment-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientReport } from '../../../models/patient-report.model';
import { ReportAttachment } from '../../../models/report-attachment.model';
import { PatientService } from '../../../services/patient.service';
import { ReportAttachmentCreateComponent } from './report-attachment-create.component';

type ReportAttachmentCreateDialogData = {
  patient_care?: PatientCare;
  patient_report?: PatientReport;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('ReportAttachmentCreateComponent', () => {
  let component: ReportAttachmentCreateComponent;
  let fixture: ComponentFixture<ReportAttachmentCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    createReportAttachment: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: ReportAttachmentCreateDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ReportAttachmentCreateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(ReportAttachmentCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ReportAttachmentCreateComponent);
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
      createReportAttachment: vi.fn(),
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
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, inicializar formulário e estados e abrir BroadcastChannel', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['hasFile']()).toBe(false);
    expect(component['fileLabel']()).toBe('Nenhum arquivo selecionado');
    expect(component['isFormInvalidOrPending']()).toBe(true);
    expect(component['attachmentForm'].controls.name.value).toBe('');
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
      expect(component['fileLabel']()).toBe('Nenhum arquivo selecionado');
    });

    it('deve preencher nome sem extensão quando name estiver vazio e limpar input.value', () => {
      const file = new File(['conteudo'], 'exame-sangue.pdf', { type: 'application/pdf' });
      const input = { files: [file], value: 'C:\\fakepath\\exame-sangue.pdf' };

      component['onFileSelected']({ target: input } as unknown as Event);

      expect(component['hasFile']()).toBe(true);
      expect(component['fileLabel']()).toBe('exame-sangue.pdf');
      expect(component['attachmentForm'].controls.name.value).toBe('exame-sangue');
      expect(component['attachmentForm'].controls.name.dirty).toBe(true);
      expect(component['isFormInvalidOrPending']()).toBe(false);
      expect(input.value).toBe('');
    });

    it('deve usar nome completo quando arquivo não tiver ponto de extensão e preservar name já preenchido', () => {
      const fileWithoutExt = new File(['conteudo'], 'documento_sem_extensao');
      const input1 = { files: [fileWithoutExt], value: 'doc' };

      component['onFileSelected']({ target: input1 } as unknown as Event);
      expect(component['attachmentForm'].controls.name.value).toBe('documento_sem_extensao');

      component['attachmentForm'].controls.name.setValue('Nome Customizado');
      const secondFile = new File(['outro'], 'outro.png');
      const input2 = { files: [secondFile], value: 'outro.png' };

      component['onFileSelected']({ target: input2 } as unknown as Event);
      expect(component['attachmentForm'].controls.name.value).toBe('Nome Customizado');
    });
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando patientCareId ou reportId estiver ausente', async () => {
      await createComponent({
        patient_care: { id: 70 } as unknown as PatientCare,
      });
      component['onSubmit']();

      await createComponent({
        patient_report: { id: 15 } as unknown as PatientReport,
      });
      component['onSubmit']();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(3);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificadores do atendimento ou do laudo não encontrados.'
      );
      expect(patientServiceMock.createReportAttachment).not.toHaveBeenCalled();
    });

    it('não deve enviar quando formulário for inválido e deve exibir mensagem de arquivo obrigatório quando não houver arquivo', () => {
      component['onSubmit']();

      expect(patientServiceMock.createReportAttachment).not.toHaveBeenCalled();
      expect(component['attachmentForm'].touched).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'A seleção de um arquivo anexo é obrigatória.'
      );

      messageServiceMock.showMessage.mockClear();
      component['attachmentForm'].controls.name.setValue('Laudo válido');
      component['onSubmit']();

      expect(patientServiceMock.createReportAttachment).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'A seleção de um arquivo anexo é obrigatória.'
      );
    });

    it('deve criar anexo com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      const file = new File(['pdf-bytes'], 'laudo.pdf', { type: 'application/pdf' });
      component['onFileSelected']({ target: { files: [file], value: '' } } as unknown as Event);
      component['attachmentForm'].controls.name.setValue('  Laudo Médico Final  ');

      patientServiceMock.createReportAttachment.mockReturnValue(
        of({ message: 'Anexo salvo!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.createReportAttachment).toHaveBeenCalledWith(70, 15, {
        name: 'Laudo Médico Final',
        file,
      } as unknown as ReportAttachment);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Anexo salvo!');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      const file = new File(['pdf-bytes'], 'laudo.pdf', { type: 'application/pdf' });
      component['onFileSelected']({ target: { files: [file], value: '' } } as unknown as Event);
      component['attachmentForm'].controls.name.setValue('Laudo');

      patientServiceMock.createReportAttachment.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Arquivo anexado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar upload e reverter isSubmitting', () => {
      const file = new File(['pdf-bytes'], 'laudo.pdf', { type: 'application/pdf' });
      component['onFileSelected']({ target: { files: [file], value: '' } } as unknown as Event);
      component['attachmentForm'].controls.name.setValue('Laudo');

      patientServiceMock.createReportAttachment
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Arquivo excede o tamanho máximo.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Arquivo excede o tamanho máximo.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar o upload do anexo.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});