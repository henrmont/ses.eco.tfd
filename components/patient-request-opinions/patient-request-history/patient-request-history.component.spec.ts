// src/app/tfd/components/patient-request-opinions/patient-request-history/patient-request-history.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { saveAs } from 'file-saver';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { StorageService } from '../../../../core/services/storage.service';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestOpinionService } from '../../../services/patient-request-opinion.service';
import { PatientRequestDetailComponent } from '../../patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequestOpinionDetailComponent } from '../patient-request-opinion-detail/patient-request-opinion-detail.component';
import { PatientRequestHistoryComponent } from './patient-request-history.component';

vi.mock('file-saver', () => ({
  saveAs: vi.fn(),
}));

type PatientRequestHistoryDialogData = {
  patient_request?: PatientRequest;
};

describe('PatientRequestHistoryComponent', () => {
  let component: PatientRequestHistoryComponent;
  let fixture: ComponentFixture<PatientRequestHistoryComponent>;

  let opinionServiceMock: {
    getHistoryPatientRequests: ReturnType<typeof vi.fn>;
  };
  let storageServiceMock: {
    download: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogMock: {
    open: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientRequestHistoryDialogData | null = null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestHistoryComponent],
        providers: [
          { provide: PatientRequestOpinionService, useValue: opinionServiceMock },
          { provide: StorageService, useValue: storageServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialog, useValue: dialogMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideProvider(MatDialog, { useValue: dialogMock })
      .overrideComponent(PatientRequestHistoryComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestHistoryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    opinionServiceMock = {
      getHistoryPatientRequests: vi.fn().mockReturnValue(of([])),
    };

    storageServiceMock = {
      download: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogMock = {
      open: vi.fn(),
    };

    vi.mocked(saveAs).mockReset();

    await createComponent();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e encerrar loading sem chamar serviço quando report.id ou patient_request.id estiverem ausentes', async () => {
    expect(component).toBeTruthy();
    expect(component['isLoading']()).toBe(false);
    expect(component['patient_requests']()).toEqual([]);
    expect(opinionServiceMock.getHistoryPatientRequests).not.toHaveBeenCalled();

    await createComponent({
      patient_request: { report: { id: 10 } } as unknown as PatientRequest,
    });
    expect(component['isLoading']()).toBe(false);
    expect(opinionServiceMock.getHistoryPatientRequests).not.toHaveBeenCalled();

    await createComponent({
      patient_request: { id: 20 } as unknown as PatientRequest,
    });
    expect(component['isLoading']()).toBe(false);
    expect(opinionServiceMock.getHistoryPatientRequests).not.toHaveBeenCalled();
  });

  describe('Carregamento do histórico', () => {
    it('deve carregar solicitações do histórico com sucesso', async () => {
      const mockHistory = [
        { id: 1 },
        { id: 2 },
      ] as unknown as PatientRequest[];
      opinionServiceMock.getHistoryPatientRequests.mockReturnValue(of(mockHistory));

      await createComponent({
        patient_request: {
          id: 25,
          report: { id: 12 },
        } as unknown as PatientRequest,
      });

      expect(opinionServiceMock.getHistoryPatientRequests).toHaveBeenCalledWith(12, 25);
      expect(component['patient_requests']()).toEqual(mockHistory);
      expect(component['isLoading']()).toBe(false);
    });

    it('deve tratar resposta nula/vazia como array vazio', async () => {
      opinionServiceMock.getHistoryPatientRequests.mockReturnValue(
        of(null as unknown as PatientRequest[])
      );

      await createComponent({
        patient_request: {
          id: 25,
          report: { id: 12 },
        } as unknown as PatientRequest,
      });

      expect(component['patient_requests']()).toEqual([]);
      expect(component['isLoading']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar ao carregar histórico', async () => {
      opinionServiceMock.getHistoryPatientRequests.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Histórico indisponível.' } }))
      );

      await createComponent({
        patient_request: {
          id: 25,
          report: { id: 12 },
        } as unknown as PatientRequest,
      });

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Histórico indisponível.');
      expect(component['isLoading']()).toBe(false);

      opinionServiceMock.getHistoryPatientRequests.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      await createComponent({
        patient_request: {
          id: 25,
          report: { id: 12 },
        } as unknown as PatientRequest,
      });

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao carregar o histórico de solicitações.'
      );
      expect(component['isLoading']()).toBe(false);
    });
  });

  describe('download', () => {
    it('não deve chamar storageService quando archiveId for nulo, indefinido ou zero', () => {
      component['download'](null, 'doc.pdf');
      component['download'](undefined, 'doc.pdf');
      component['download'](0, 'doc.pdf');

      expect(storageServiceMock.download).not.toHaveBeenCalled();
    });

    it('deve baixar arquivo e chamar saveAs quando archive existir', () => {
      const blob = new Blob(['conteudo'], { type: 'application/pdf' });
      storageServiceMock.download.mockReturnValue(of({ archive: blob }));

      component['download'](99, 'laudo.pdf');
      fixture.detectChanges();

      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 99);
      expect(saveAs).toHaveBeenCalledWith(blob, 'laudo.pdf');
    });

    it('não deve chamar saveAs quando resposta não contiver archive', () => {
      storageServiceMock.download.mockReturnValue(of({}));

      component['download'](99, 'laudo.pdf');
      fixture.detectChanges();

      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 99);
      expect(saveAs).not.toHaveBeenCalled();
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar download', () => {
      storageServiceMock.download
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Arquivo não encontrado.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Falha de rede')));

      component['download'](99, 'laudo.pdf');
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Arquivo não encontrado.');

      component['download'](99, 'laudo.pdf');
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Erro ao baixar o arquivo.');
    });
  });

  describe('Interações e dialogs', () => {
    it('deve chamar stopPropagation no clickEvent', () => {
      const event = { stopPropagation: vi.fn() } as unknown as MouseEvent;

      component['clickEvent'](event);

      expect(event.stopPropagation).toHaveBeenCalledTimes(1);
    });

    it('deve abrir PatientRequestDetailComponent com dimensões customizadas', () => {
      const request = { id: 44 } as PatientRequest;

      component['showPatientRequest'](request);

      expect(dialogMock.open).toHaveBeenCalledWith(
        PatientRequestDetailComponent,
        {
          width: '1000px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          data: { patient_request: request },
        }
      );
    });

    it('deve abrir PatientRequestOpinionDetailComponent com dimensões padrão', () => {
      const opinion = { id: 77 } as PatientRequestOpinion;

      component['showOpinion'](opinion);

      expect(dialogMock.open).toHaveBeenCalledWith(
        PatientRequestOpinionDetailComponent,
        {
          width: '1200px',
          height: '700px',
          disableClose: true,
          autoFocus: false,
          data: { opinion },
        }
      );
    });
  });
});