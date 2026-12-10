// src/app/tfd/components/patient-requests/patient-request-attachment-delete/patient-request-attachment-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestAttachment } from '../../../models/patient-request-attachment.model';
import { PatientRequestService } from '../../../services/patient-request.service';
import { PatientRequestAttachmentDeleteComponent } from './patient-request-attachment-delete.component';

type PatientRequestAttachmentDeleteDialogData = {
  patient_request_attachment?: PatientRequestAttachment;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestAttachmentDeleteComponent', () => {
  let component: PatientRequestAttachmentDeleteComponent;
  let fixture: ComponentFixture<PatientRequestAttachmentDeleteComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientRequestServiceMock: {
    deletePatientRequestAttachment: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientRequestAttachmentDeleteDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestAttachmentDeleteComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestService, useValue: patientRequestServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestAttachmentDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestAttachmentDeleteComponent);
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
      deletePatientRequestAttachment: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      patient_request_attachment: {
        id: 95,
        name: '  Comprovante de Residência.pdf  ',
      } as unknown as PatientRequestAttachment,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e inicializar estados e computeds', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['attachmentName']()).toBe('Comprovante de Residência.pdf');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patient-requests-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Computed attachmentName', () => {
    it('deve retornar fallback "Sem nome" quando name estiver vazio ou ausente', async () => {
      await createComponent({
        patient_request_attachment: {
          id: 95,
          name: '   ',
        } as unknown as PatientRequestAttachment,
      });
      expect(component['attachmentName']()).toBe('Sem nome');

      await createComponent({
        patient_request_attachment: { id: 95 } as unknown as PatientRequestAttachment,
      });
      expect(component['attachmentName']()).toBe('Sem nome');

      await createComponent(null);
      expect(component['attachmentName']()).toBe('Sem nome');
    });
  });

  describe('Remoção do anexo (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando attachmentId for inválido ou ausente', async () => {
      await createComponent({
        patient_request_attachment: {} as PatientRequestAttachment,
      });
      component['onSubmit']();

      await createComponent({
        patient_request_attachment: { id: Number.NaN } as unknown as PatientRequestAttachment,
      });
      component['onSubmit']();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(3);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do anexo não encontrado.'
      );
      expect(patientRequestServiceMock.deletePatientRequestAttachment).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve remover anexo com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      patientRequestServiceMock.deletePatientRequestAttachment.mockReturnValue(
        of({ message: 'Anexo excluído!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientRequestServiceMock.deletePatientRequestAttachment).toHaveBeenCalledWith(95);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Anexo excluído!');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      patientRequestServiceMock.deletePatientRequestAttachment.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Anexo removido com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar remoção e reverter isSubmitting', () => {
      patientRequestServiceMock.deletePatientRequestAttachment
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Anexo vinculado à solicitação.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Falha de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Anexo vinculado à solicitação.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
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