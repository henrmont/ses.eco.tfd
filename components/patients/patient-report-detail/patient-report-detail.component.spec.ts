// src/app/tfd/components/patients/patient-report-detail/patient-report-detail.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { saveAs } from 'file-saver';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { StorageService } from '../../../../core/services/storage.service';
import { Specialty } from '../../../enums/specialties';
import { PatientReport } from '../../../models/patient-report.model';
import { PatientReportDetailComponent } from './patient-report-detail.component';

vi.mock('file-saver', () => ({
  saveAs: vi.fn(),
}));

type PatientReportDetailDialogData = {
  patient_report?: PatientReport;
};

describe('PatientReportDetailComponent', () => {
  let component: PatientReportDetailComponent;
  let fixture: ComponentFixture<PatientReportDetailComponent>;

  let storageServiceMock: {
    download: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const sampleReport: PatientReport = {
    id: 10,
    protocol: 'PROT-2026-10',
    specialty: Object.keys(Specialty)[0],
    diagnosis: 'Diagnóstico de exemplo',
  } as unknown as PatientReport;

  async function createComponent(
    dialogData: PatientReportDetailDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientReportDetailComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: StorageService, useValue: storageServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientReportDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientReportDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    storageServiceMock = {
      download: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    await createComponent({
      patient_report: { ...sampleReport },
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente e inicializar estados e computeds corretamente', () => {
    expect(component).toBeTruthy();
    expect(component['downloadingArchiveId']()).toBeNull();
    expect(component['report']()).toEqual(sampleReport);

    const firstKey = Object.keys(Specialty)[0] as keyof typeof Specialty;
    expect(component['specialtyLabel']()).toBe(Specialty[firstKey]);
  });

  describe('Computed specialtyLabel e report', () => {
    it('deve retornar rawSpecialty quando não encontrado no enum Specialty', async () => {
      await createComponent({
        patient_report: { specialty: 'ESPECIALIDADE_CUSTOM' } as unknown as PatientReport,
      });

      expect(component['specialtyLabel']()).toBe('ESPECIALIDADE_CUSTOM');
    });

    it('deve retornar "Não informado" quando specialty ou patient_report estiver ausente', async () => {
      await createComponent({ patient_report: {} as PatientReport });
      expect(component['specialtyLabel']()).toBe('Não informado');

      await createComponent(null);
      expect(component['report']()).toBeUndefined();
      expect(component['specialtyLabel']()).toBe('Não informado');
    });
  });

  describe('Download de arquivo', () => {
    it('não deve iniciar download quando archiveId for nulo/indefinido ou já estiver em andamento para o mesmo id', () => {
      component['download'](null, 'arquivo.pdf');
      component['download'](undefined, 'arquivo.pdf');
      component['download'](0, 'arquivo.pdf');
      expect(storageServiceMock.download).not.toHaveBeenCalled();

      const pending$ = new Subject<{ archive?: Blob }>();
      storageServiceMock.download.mockReturnValue(pending$.asObservable());

      component['download'](77, 'laudo.pdf');
      expect(component['downloadingArchiveId']()).toBe(77);
      expect(storageServiceMock.download).toHaveBeenCalledTimes(1);

      component['download'](77, 'laudo.pdf');
      expect(storageServiceMock.download).toHaveBeenCalledTimes(1);

      pending$.next({});
      pending$.complete();
      expect(component['downloadingArchiveId']()).toBeNull();
      expect(saveAs).not.toHaveBeenCalled();
    });

    it('deve baixar arquivo com nome informado ou usar prefixo padrão "anexo-<id>"', () => {
      const blob1 = new Blob(['conteudo-1'], { type: 'application/pdf' });
      const blob2 = new Blob(['conteudo-2'], { type: 'application/pdf' });

      storageServiceMock.download
        .mockReturnValueOnce(of({ archive: blob1 }))
        .mockReturnValueOnce(of({ archive: blob2 }));

      component['download'](101, 'exame-sangue.pdf');
      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 101);
      expect(saveAs).toHaveBeenCalledWith(blob1, 'exame-sangue.pdf');
      expect(component['downloadingArchiveId']()).toBeNull();

      component['download'](202);
      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 202);
      expect(saveAs).toHaveBeenCalledWith(blob2, 'anexo-202');
      expect(component['downloadingArchiveId']()).toBeNull();
    });

    it('deve exibir mensagem de erro do backend ou mensagem padrão ao falhar download e limpar downloadingArchiveId', () => {
      storageServiceMock.download
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Arquivo não encontrado no servidor.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Falha de rede')));

      component['download'](303, 'doc.pdf');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Arquivo não encontrado no servidor.'
      );
      expect(component['downloadingArchiveId']()).toBeNull();

      component['download'](404, 'doc2.pdf');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao realizar o download do arquivo.'
      );
      expect(component['downloadingArchiveId']()).toBeNull();
    });
  });
});