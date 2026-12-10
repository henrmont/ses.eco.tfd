// src/app/tfd/components/patient-requests/patient-request-attachments/patient-request-attachments.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { saveAs } from 'file-saver';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { StorageService } from '../../../../core/services/storage.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestAttachment } from '../../../models/patient-request-attachment.model';
import { PatientRequestService } from '../../../services/patient-request.service';
import { PatientRequestAttachmentCreateComponent } from '../patient-request-attachment-create/patient-request-attachment-create.component';
import { PatientRequestAttachmentDeleteComponent } from '../patient-request-attachment-delete/patient-request-attachment-delete.component';
import { PatientRequestAttachmentUpdateComponent } from '../patient-request-attachment-update/patient-request-attachment-update.component';
import { PatientRequestAttachmentsComponent } from './patient-request-attachments.component';

vi.mock('file-saver', () => ({
  saveAs: vi.fn(),
}));

type PatientRequestAttachmentDialogData = {
  patient_request?: PatientRequest;
  patient_request_attachment?: PatientRequestAttachment;
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

const EXPECTED_CHANNELS = [
  'tfd-patient-requests-channel',
  'tfd-opinions-channel',
  'tfd-travels-channel',
  'tfd-cost-assistances-channel',
  'tfd-accountabilities-channel',
] as const;

describe('PatientRequestAttachmentsComponent', () => {
  let component: PatientRequestAttachmentsComponent;
  let fixture: ComponentFixture<PatientRequestAttachmentsComponent>;

  let channelsByName: Map<string, MockBroadcastChannel>;
  let patientRequestServiceMock: {
    getPatientRequestAttachments: ReturnType<typeof vi.fn>;
  };
  let storageServiceMock: {
    download: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const mockAttachments: PatientRequestAttachment[] = [
    { id: 1, name: 'Guia TFD', archive_id: 201 } as unknown as PatientRequestAttachment,
    { id: 2, name: '   ', archive_id: 202 } as unknown as PatientRequestAttachment,
  ];

  const baseDialogData: PatientRequestAttachmentDialogData = {
    patient_request: { id: 88 } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestAttachmentDialogData | null
  ): Promise<void> {
    channelsByName = new Map<string, MockBroadcastChannel>();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function (name: string) {
        const channel = new MockBroadcastChannel();
        channelsByName.set(name, channel);
        return channel;
      })
    );

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestAttachmentsComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestService, useValue: patientRequestServiceMock },
          { provide: StorageService, useValue: storageServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestAttachmentsComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestAttachmentsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function spyDialogOpen(afterClosedResult: unknown = false) {
    return vi.spyOn(component['dialog'], 'open').mockReturnValue({
      afterClosed: () => of(afterClosedResult),
    } as unknown as ReturnType<MatDialog['open']>);
  }

  beforeEach(async () => {
    patientRequestServiceMock = {
      getPatientRequestAttachments: vi.fn().mockReturnValue(of(mockAttachments)),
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

  it('deve criar o componente, carregar anexos, abrir os canais BroadcastChannel e inicializar estados', () => {
    expect(component).toBeTruthy();
    expect(component['isLoading']()).toBe(false);
    expect(component['downloadingArchiveId']()).toBeNull();
    expect(component['displayedColumns']).toEqual(['name', 'actions']);
    expect(component['dataSource'].data).toEqual(mockAttachments);
    expect(patientRequestServiceMock.getPatientRequestAttachments).toHaveBeenCalledWith(88);

    EXPECTED_CHANNELS.forEach((channelName) => {
      expect(BroadcastChannel).toHaveBeenCalledWith(channelName);
      expect(channelsByName.has(channelName)).toBe(true);
    });
  });

  it('deve limpar onmessage e fechar todos os canais BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    EXPECTED_CHANNELS.forEach((channelName) => {
      const channel = channelsByName.get(channelName)!;
      expect(channel.onmessage).toBeNull();
      expect(channel.close).toHaveBeenCalledTimes(1);
    });
  });

  describe('Carregamento de anexos e BroadcastChannels', () => {
    it('deve interromper carregamento sem chamar serviço quando patientRequestId for ausente ou inválido', async () => {
      patientRequestServiceMock.getPatientRequestAttachments.mockClear();

      await createComponent({
        patient_request: {} as PatientRequest,
      });
      expect(component['isLoading']()).toBe(false);
      expect(patientRequestServiceMock.getPatientRequestAttachments).not.toHaveBeenCalled();

      await createComponent({
        patient_request: { id: Number.NaN } as unknown as PatientRequest,
      });
      expect(patientRequestServiceMock.getPatientRequestAttachments).not.toHaveBeenCalled();

      await createComponent(null);
      expect(patientRequestServiceMock.getPatientRequestAttachments).not.toHaveBeenCalled();
    });

    it('deve lidar com resposta nula/vazia e exibir mensagem de erro ao falhar busca de anexos', async () => {
      patientRequestServiceMock.getPatientRequestAttachments.mockReturnValueOnce(
        of(null as unknown as PatientRequestAttachment[])
      );
      await createComponent(baseDialogData);
      expect(component['dataSource'].data).toEqual([]);

      patientRequestServiceMock.getPatientRequestAttachments
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Solicitação não encontrada.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      await createComponent(baseDialogData);
      expect(component['dataSource'].data).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação não encontrada.'
      );

      await createComponent(baseDialogData);
      expect(component['dataSource'].data).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível carregar os anexos da solicitação.'
      );
    });

    it('deve recarregar anexos quando qualquer canal receber "update" e ignorar outros eventos', () => {
      patientRequestServiceMock.getPatientRequestAttachments.mockClear();
      const updatedList = [
        { id: 3, name: 'Novo Anexo' } as unknown as PatientRequestAttachment,
      ];
      patientRequestServiceMock.getPatientRequestAttachments.mockReturnValue(of(updatedList));

      const firstChannel = channelsByName.get('tfd-patient-requests-channel')!;
      firstChannel.onmessage?.({ data: 'ignorar' } as MessageEvent<string>);
      expect(patientRequestServiceMock.getPatientRequestAttachments).not.toHaveBeenCalled();

      firstChannel.onmessage?.({ data: 'update' } as MessageEvent<string>);
      expect(patientRequestServiceMock.getPatientRequestAttachments).toHaveBeenCalledTimes(1);
      expect(patientRequestServiceMock.getPatientRequestAttachments).toHaveBeenCalledWith(88);
      expect(component['dataSource'].data).toEqual(updatedList);

      const secondChannel = channelsByName.get('tfd-travels-channel')!;
      secondChannel.onmessage?.({ data: 'update' } as MessageEvent<string>);
      expect(patientRequestServiceMock.getPatientRequestAttachments).toHaveBeenCalledTimes(2);
    });
  });

  describe('Download de arquivo (download)', () => {
    it('deve ignorar quando archiveId estiver ausente ou quando já estiver baixando o mesmo archiveId', () => {
      component['download'](null, 'arq.pdf');
      expect(storageServiceMock.download).not.toHaveBeenCalled();

      component['downloadingArchiveId'].set(201);
      component['download'](201, 'arq.pdf');
      expect(storageServiceMock.download).not.toHaveBeenCalled();
    });

    it('deve baixar arquivo com nome informado, fallback "anexo-<id>" ou ignorar resposta sem archive', () => {
      const blob = new Blob(['conteudo'], { type: 'application/pdf' });
      storageServiceMock.download
        .mockReturnValueOnce(of({ archive: blob }))
        .mockReturnValueOnce(of({ archive: blob }))
        .mockReturnValueOnce(of({ archive: blob }))
        .mockReturnValueOnce(of({}));

      component['download'](201, '  Guia TFD Final.pdf  ');
      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 201);
      expect(saveAs).toHaveBeenCalledWith(blob, 'Guia TFD Final.pdf');
      expect(component['downloadingArchiveId']()).toBeNull();

      component['download'](202, '   ');
      expect(saveAs).toHaveBeenCalledWith(blob, 'anexo-202');

      component['download'](203);
      expect(saveAs).toHaveBeenCalledWith(blob, 'anexo-203');

      component['download'](204, 'sem-archive.pdf');
      expect(saveAs).toHaveBeenCalledTimes(3);
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar download', () => {
      storageServiceMock.download
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Arquivo indisponível.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Falha de rede')));

      component['download'](205, 'arq1.pdf');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Arquivo indisponível.');
      expect(component['downloadingArchiveId']()).toBeNull();

      component['download'](206, 'arq2.pdf');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao realizar o download do arquivo.'
      );
      expect(component['downloadingArchiveId']()).toBeNull();
    });
  });

  describe('Dialogs de criar, atualizar e remover anexo', () => {
    const attachmentItem = {
      id: 10,
      name: 'Autorização Médica',
    } as unknown as PatientRequestAttachment;

    it('deve abrir PatientRequestAttachmentCreateComponent e atualizar lista + notificar canais quando fechar com true', () => {
      const openSpy = spyDialogOpen(true);
      patientRequestServiceMock.getPatientRequestAttachments.mockClear();

      component['patientRequestAttachmentCreate']();

      expect(openSpy).toHaveBeenCalledWith(PatientRequestAttachmentCreateComponent, {
        width: '400px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: expect.anything(),
        data: {
          patient_request: baseDialogData.patient_request,
        },
      });
      expect(patientRequestServiceMock.getPatientRequestAttachments).toHaveBeenCalledWith(88);
      EXPECTED_CHANNELS.forEach((channelName) => {
        expect(channelsByName.get(channelName)!.postMessage).toHaveBeenCalledWith('update');
      });
    });

    it('deve abrir PatientRequestAttachmentUpdateComponent com patient_request_attachment e não recarregar quando fechar com falsy', () => {
      const openSpy = spyDialogOpen(false);
      patientRequestServiceMock.getPatientRequestAttachments.mockClear();

      component['patientRequestAttachmentUpdate'](attachmentItem);

      expect(openSpy).toHaveBeenCalledWith(PatientRequestAttachmentUpdateComponent, {
        width: '400px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: expect.anything(),
        data: {
          patient_request: baseDialogData.patient_request,
          patient_request_attachment: attachmentItem,
        },
      });
      expect(patientRequestServiceMock.getPatientRequestAttachments).not.toHaveBeenCalled();
      EXPECTED_CHANNELS.forEach((channelName) => {
        expect(channelsByName.get(channelName)!.postMessage).not.toHaveBeenCalled();
      });
    });

    it('deve abrir PatientRequestAttachmentDeleteComponent com patient_request_attachment e notificar quando fechar com true', () => {
      const openSpy = spyDialogOpen(true);
      patientRequestServiceMock.getPatientRequestAttachments.mockClear();

      component['patientRequestAttachmentDelete'](attachmentItem);

      expect(openSpy).toHaveBeenCalledWith(PatientRequestAttachmentDeleteComponent, {
        width: '400px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: expect.anything(),
        data: {
          patient_request: baseDialogData.patient_request,
          patient_request_attachment: attachmentItem,
        },
      });
      expect(patientRequestServiceMock.getPatientRequestAttachments).toHaveBeenCalledWith(88);
      EXPECTED_CHANNELS.forEach((channelName) => {
        expect(channelsByName.get(channelName)!.postMessage).toHaveBeenCalledWith('update');
      });
    });
  });
});