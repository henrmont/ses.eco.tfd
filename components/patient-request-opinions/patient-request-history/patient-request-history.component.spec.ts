import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveAs } from 'file-saver';

import {
  PatientRequestHistoryComponent,
  PatientRequestHistoryDialogData,
} from './patient-request-history.component';
import { StorageService } from '../../../../core/services/storage.service';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestOpinionService } from '../../../services/patient-request-opinion.service';
import { PatientRequestDetailComponent } from '../../patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequestOpinionDetailComponent } from '../patient-request-opinion-detail/patient-request-opinion-detail.component';

vi.mock('file-saver', () => ({
  saveAs: vi.fn(),
}));

describe('PatientRequestHistoryComponent', () => {
  let component: PatientRequestHistoryComponent;
  let fixture: ComponentFixture<PatientRequestHistoryComponent>;

  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;
  let opinionServiceMock: {
    getHistoryPatientRequests: ReturnType<typeof vi.fn>;
  };
  let storageServiceMock: {
    download: ReturnType<typeof vi.fn>;
  };

  const historyItems: PatientRequest[] = [
    { id: 10 } as unknown as PatientRequest,
    { id: 11 } as unknown as PatientRequest,
  ];

  const defaultDialogData: PatientRequestHistoryDialogData = {
    type: 'medical',
    patient_request: {
      id: 11,
      report: { id: 7 },
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestHistoryDialogData | null = defaultDialogData
  ): Promise<void> {
    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({} as never);

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestHistoryComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestOpinionService, useValue: opinionServiceMock },
          { provide: StorageService, useValue: storageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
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
      getHistoryPatientRequests: vi.fn().mockReturnValue(of(historyItems)),
    };

    storageServiceMock = {
      download: vi.fn(),
    };

    vi.mocked(saveAs).mockClear();

    await createComponent();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e carregar o histórico no ngOnInit', () => {
    expect(component).toBeTruthy();
    expect(opinionServiceMock.getHistoryPatientRequests).toHaveBeenCalledWith(7, 11);
    expect(component['patient_requests']()).toEqual(historyItems);
    expect(component['isLoading']()).toBe(false);
  });

  describe('Carregamento do Histórico (getHistoryPatientRequests)', () => {
    it('deve encerrar isLoading sem chamar serviço quando report.id ou patient_request.id forem inválidos', async () => {
      opinionServiceMock.getHistoryPatientRequests.mockClear();

      await createComponent(null);
      expect(component['isLoading']()).toBe(false);
      expect(component['patient_requests']()).toEqual([]);
      expect(opinionServiceMock.getHistoryPatientRequests).not.toHaveBeenCalled();

      await createComponent({
        patient_request: { id: 11 } as unknown as PatientRequest,
      });
      expect(component['isLoading']()).toBe(false);
      expect(component['patient_requests']()).toEqual([]);
      expect(opinionServiceMock.getHistoryPatientRequests).not.toHaveBeenCalled();
    });

    it('deve gerenciar isLoading durante requisição pendente e definir lista vazia em caso de erro ou resposta nula', async () => {
      const pending$ = new Subject<PatientRequest[]>();
      opinionServiceMock.getHistoryPatientRequests.mockReturnValue(pending$.asObservable());

      await createComponent();
      expect(component['isLoading']()).toBe(true);

      pending$.next(historyItems);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isLoading']()).toBe(false);
      expect(component['patient_requests']()).toEqual(historyItems);

      opinionServiceMock.getHistoryPatientRequests.mockReturnValueOnce(
        of(null as unknown as PatientRequest[])
      );
      await createComponent();
      expect(component['patient_requests']()).toEqual([]);

      opinionServiceMock.getHistoryPatientRequests.mockReturnValueOnce(
        throwError(() => new Error('Erro ao carregar histórico'))
      );
      await createComponent();
      expect(component['patient_requests']()).toEqual([]);
      expect(component['isLoading']()).toBe(false);
    });
  });

  describe('Ações e Dialogs', () => {
    it('deve interromper propagação em clickEvent', () => {
      const event = { stopPropagation: vi.fn() } as unknown as MouseEvent;
      component['clickEvent'](event);
      expect(event.stopPropagation).toHaveBeenCalledTimes(1);
    });

    it('deve abrir dialog de detalhes da solicitação com opções customizadas', () => {
      const req = { id: 99 } as unknown as PatientRequest;
      component['showPatientRequest'](req);

      expect(dialogOpenSpy).toHaveBeenCalledWith(PatientRequestDetailComponent, {
        width: '1000px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        data: { patient_request: req },
      });
    });

    it('deve abrir dialog de detalhes do parecer com opções padrão', () => {
      const opinion = { id: 5 } as unknown as PatientRequestOpinion;
      component['showOpinion'](opinion);

      expect(dialogOpenSpy).toHaveBeenCalledWith(PatientRequestOpinionDetailComponent, {
        width: '1200px',
        height: '700px',
        disableClose: true,
        autoFocus: false,
        data: { opinion },
      });
    });

    it('deve ignorar download quando archiveId for inválido e baixar arquivo quando válido', () => {
      component['download'](null, 'doc.pdf');
      component['download'](undefined, 'doc.pdf');
      expect(storageServiceMock.download).not.toHaveBeenCalled();

      const blob = new Blob(['conteudo'], { type: 'application/pdf' });
      storageServiceMock.download.mockReturnValueOnce(of({ archive: blob }));

      component['download'](123, 'relatorio.pdf');
      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 123);
      expect(saveAs).toHaveBeenCalledWith(blob, 'relatorio.pdf');

      storageServiceMock.download.mockReturnValueOnce(of({}));
      component['download'](124, 'sem-arquivo.pdf');
      expect(saveAs).toHaveBeenCalledTimes(1);

      storageServiceMock.download.mockReturnValueOnce(throwError(() => new Error('Falha download')));
      expect(() => component['download'](125, 'erro.pdf')).not.toThrow();
    });
  });
});