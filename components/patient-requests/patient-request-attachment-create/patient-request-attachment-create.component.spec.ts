// src/app/tfd/components/patient-requests/patient-request-attachment-create/patient-request-attachment-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestAttachment } from '../../../models/patient-request-attachment.model';
import { PatientRequestService } from '../../../services/patient-request.service';
import { PatientRequestAttachmentCreateComponent } from './patient-request-attachment-create.component';

type PatientRequestAttachmentCreateDialogData = {
  patient_request?: PatientRequest;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestAttachmentCreateComponent', () => {
  let component: PatientRequestAttachmentCreateComponent;
  let fixture: ComponentFixture<PatientRequestAttachmentCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientRequestServiceMock: {
    createPatientRequestAttachment: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientRequestAttachmentCreateDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestAttachmentCreateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestService, useValue: patientRequestServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestAttachmentCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestAttachmentCreateComponent);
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

    patientRequestServiceMock = {
      createPatientRequestAttachment: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      patient_request: { id: 88 } as unknown as PatientRequest,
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
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patient-requests-channel');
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
      const file = new File(['conteudo'], 'comprovante-viagem.pdf', { type: 'application/pdf' });
      const input = { files: [file], value: 'C:\\fakepath\\comprovante-viagem.pdf' };

      component['onFileSelected']({ target: input } as unknown as Event);

      expect(component['hasFile']()).toBe(true);
      expect(component['fileLabel']()).toBe('comprovante-viagem.pdf');
      expect(component['attachmentForm'].controls.name.value).toBe('comprovante-viagem');
      expect(component['attachmentForm'].controls.name.dirty).toBe(true);
      expect(component['isFormInvalidOrPending']()).toBe(false);
      expect(input.value).toBe('');
    });

    it('deve usar nome completo quando arquivo não tiver ponto de extensão e preservar name já preenchido', () => {
      const fileWithoutExt = new File(['conteudo'], 'arquivo_sem_extensao');
      const input1 = { files: [fileWithoutExt], value: 'doc' };

      component['onFileSelected']({ target: input1 } as unknown as Event);
      expect(component['attachmentForm'].controls.name.value).toBe('arquivo_sem_extensao');

      component['attachmentForm'].controls.name.setValue('Nome Personalizado');
      const secondFile = new File(['outro'], 'outro.png');
      const input2 = { files: [secondFile], value: 'outro.png' };

      component['onFileSelected']({ target: input2 } as unknown as Event);
      expect(component['attachmentForm'].controls.name.value).toBe('Nome Personalizado');
    });
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando patientRequestId for inválido ou ausente', async () => {
      await createComponent({
        patient_request: {} as PatientRequest,
      });
      component['onSubmit']();

      await createComponent({
        patient_request: { id: Number.NaN } as unknown as PatientRequest,
      });
      component['onSubmit']();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(3);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação não encontrado.'
      );
      expect(patientRequestServiceMock.createPatientRequestAttachment).not.toHaveBeenCalled();
    });

    it('não deve enviar quando formulário for inválido e deve exibir mensagem de arquivo obrigatório quando não houver arquivo', () => {
      component['onSubmit']();

      expect(patientRequestServiceMock.createPatientRequestAttachment).not.toHaveBeenCalled();
      expect(component['attachmentForm'].touched).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'A seleção de um arquivo anexo é obrigatória.'
      );

      messageServiceMock.showMessage.mockClear();
      component['attachmentForm'].controls.name.setValue('Anexo válido');
      component['onSubmit']();

      expect(patientRequestServiceMock.createPatientRequestAttachment).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'A seleção de um arquivo anexo é obrigatória.'
      );
    });

    it('deve criar anexo com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      const file = new File(['pdf-bytes'], 'solicitacao.pdf', { type: 'application/pdf' });
      component['onFileSelected']({ target: { files: [file], value: '' } } as unknown as Event);
      component['attachmentForm'].controls.name.setValue('  Solicitação Médica  ');

      patientRequestServiceMock.createPatientRequestAttachment.mockReturnValue(
        of({ message: 'Anexo criado com sucesso!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientRequestServiceMock.createPatientRequestAttachment).toHaveBeenCalledWith(88, {
        name: 'Solicitação Médica',
        file,
      } as unknown as PatientRequestAttachment);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Anexo criado com sucesso!');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      const file = new File(['pdf-bytes'], 'solicitacao.pdf', { type: 'application/pdf' });
      component['onFileSelected']({ target: { files: [file], value: '' } } as unknown as Event);
      component['attachmentForm'].controls.name.setValue('Solicitação');

      patientRequestServiceMock.createPatientRequestAttachment.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Arquivo anexado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar upload e reverter isSubmitting', () => {
      const file = new File(['pdf-bytes'], 'solicitacao.pdf', { type: 'application/pdf' });
      component['onFileSelected']({ target: { files: [file], value: '' } } as unknown as Event);
      component['attachmentForm'].controls.name.setValue('Solicitação');

      patientRequestServiceMock.createPatientRequestAttachment
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Formato de arquivo não suportado.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Formato de arquivo não suportado.'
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