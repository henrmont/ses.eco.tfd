// src/app/tfd/components/patients/patient-detail/patient-detail.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { saveAs } from 'file-saver';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StorageService } from '../../../../core/services/storage.service';
import { PatientDocumentType } from '../../../enums/patient-document-type';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientEscort } from '../../../models/patient-escort.model';
import { PatientReport } from '../../../models/patient-report.model';
import { PatientEscortDetailComponent } from '../patient-escort-detail/patient-escort-detail.component';
import { PatientReportDetailComponent } from '../patient-report-detail/patient-report-detail.component';
import { PatientDetailComponent } from './patient-detail.component';

vi.mock('file-saver', () => ({
  saveAs: vi.fn(),
}));

type PatientDetailDialogData = {
  patient_care?: PatientCare;
};

describe('PatientDetailComponent', () => {
  let component: PatientDetailComponent;
  let fixture: ComponentFixture<PatientDetailComponent>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;

  let storageServiceMock: {
    download: ReturnType<typeof vi.fn>;
  };

  const basePatientCare: PatientCare = {
    id: 10,
    patient: {
      name: 'Ana Paula Costa',
      document_type: PatientDocumentType.CPF,
      patient_info: {
        cns: '700000000000001',
      },
    },
    escorts: [{ id: 1, name: 'Acompanhante 1' }],
    reports: [{ id: 2, title: 'Laudo 1' }],
  } as unknown as PatientCare;

  async function createComponent(dialogData: PatientDetailDialogData | null): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientDetailComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: StorageService, useValue: storageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({
      afterClosed: () => of(undefined),
    } as unknown as MatDialogRef<unknown>);

    fixture = TestBed.createComponent(PatientDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    storageServiceMock = {
      download: vi.fn(),
    };

    await createComponent({ patient_care: { ...basePatientCare } });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente e expor os computed properties corretamente', () => {
    expect(component).toBeTruthy();
    expect(component['patientCare']()?.id).toBe(10);
    expect(component['patient']()?.name).toBe('Ana Paula Costa');
    expect(component['patientInfo']()).toEqual({ cns: '700000000000001' });
    expect(component['escorts']()).toHaveLength(1);
    expect(component['reports']()).toHaveLength(1);
  });

  it('deve retornar arrays vazios e undefined quando data ou patient_care estiver ausente', async () => {
    await createComponent(null);

    expect(component['patientCare']()).toBeUndefined();
    expect(component['patient']()).toBeUndefined();
    expect(component['patientInfo']()).toBeUndefined();
    expect(component['escorts']()).toEqual([]);
    expect(component['reports']()).toEqual([]);
  });

  describe('Computed documentMask', () => {
    it('deve retornar máscara de CPF quando document_type for CPF', () => {
      expect(component['documentMask']()).toBe('000.000.000-00');
    });

    it('deve retornar máscara de certidão de nascimento para BIRTH_CERTIFICATE ou texto contendo CERTID', async () => {
      await createComponent({
        patient_care: {
          patient: { document_type: PatientDocumentType.BIRTH_CERTIFICATE },
        } as unknown as PatientCare,
      });
      expect(component['documentMask']()).toBe(
        '000000 00 00 0000 0 00000 000 0000000 00'
      );

      await createComponent({
        patient_care: {
          patient: { document_type: 'certidao_nascimento' },
        } as unknown as PatientCare,
      });
      expect(component['documentMask']()).toBe(
        '000000 00 00 0000 0 00000 000 0000000 00'
      );
    });

    it('deve retornar máscara padrão quando document_type for outro valor ou ausente', async () => {
      await createComponent({
        patient_care: {
          patient: { document_type: 'RG' },
        } as unknown as PatientCare,
      });
      expect(component['documentMask']()).toBe('000.000.000-00');

      await createComponent(null);
      expect(component['documentMask']()).toBe('000.000.000-00');
    });
  });

  describe('Download de arquivo (download)', () => {
    it('não deve chamar storageService.download quando archiveId for nulo ou undefined', () => {
      component['download'](null, 'arquivo.pdf');
      component['download'](undefined, 'arquivo.pdf');

      expect(storageServiceMock.download).not.toHaveBeenCalled();
      expect(saveAs).not.toHaveBeenCalled();
    });

    it('deve baixar o arquivo e chamar saveAs quando response.archive existir', () => {
      const blob = new Blob(['conteudo'], { type: 'application/pdf' });
      storageServiceMock.download.mockReturnValue(of({ archive: blob }));

      component['download'](99, 'documento.pdf');

      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 99);
      expect(saveAs).toHaveBeenCalledWith(blob, 'documento.pdf');
    });

    it('não deve chamar saveAs quando response ou response.archive não existir', () => {
      storageServiceMock.download.mockReturnValue(of({}));

      component['download'](99, 'documento.pdf');

      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 99);
      expect(saveAs).not.toHaveBeenCalled();
    });
  });

  describe('Sub-dialogs (showEscortDetail e showReportDetail)', () => {
    it('deve abrir PatientEscortDetailComponent com largura 900px e dados do acompanhante', () => {
      const escort = { id: 5, name: 'Carlos Acompanhante' } as unknown as PatientEscort;

      component['showEscortDetail'](escort);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientEscortDetailComponent,
        expect.objectContaining({
          width: '900px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          data: { patient_escort: escort },
        })
      );
    });

    it('não deve abrir dialog de acompanhante quando escort for nulo/undefined', () => {
      component['showEscortDetail'](null as unknown as PatientEscort);

      expect(dialogOpenSpy).not.toHaveBeenCalled();
    });

    it('deve abrir PatientReportDetailComponent com largura 800px e dados do laudo', () => {
      const report = { id: 8, title: 'Laudo Médico' } as unknown as PatientReport;

      component['showReportDetail'](report);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientReportDetailComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          data: { patient_report: report },
        })
      );
    });

    it('não deve abrir dialog de laudo quando report for nulo/undefined', () => {
      component['showReportDetail'](undefined as unknown as PatientReport);

      expect(dialogOpenSpy).not.toHaveBeenCalled();
    });
  });
});