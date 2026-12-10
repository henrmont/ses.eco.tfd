// src/app/tfd/components/patients/patient-reports/patient-reports.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { Specialty } from '../../../enums/specialties';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientReport } from '../../../models/patient-report.model';
import { PatientService } from '../../../services/patient.service';
import { PatientReportCreateComponent } from '../patient-report-create/patient-report-create.component';
import { PatientReportDeleteComponent } from '../patient-report-delete/patient-report-delete.component';
import { PatientReportDetailComponent } from '../patient-report-detail/patient-report-detail.component';
import { PatientReportUpdateComponent } from '../patient-report-update/patient-report-update.component';
import { ReportAttachmentsComponent } from '../report-attachments/report-attachments.component';
import { PatientReportsComponent } from './patient-reports.component';

interface PatientReportDialogData {
  patient_care?: PatientCare;
  patient_report?: PatientReport;
}

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
}

describe('PatientReportsComponent', () => {
  let component: PatientReportsComponent;
  let fixture: ComponentFixture<PatientReportsComponent>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    getPatientReports: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const firstSpecialtyKey = Object.keys(Specialty)[0] as keyof typeof Specialty;

  const baseDialogData: PatientReportDialogData = {
    patient_care: { id: 90 } as unknown as PatientCare,
  };

  const sampleReports: PatientReport[] = [
    {
      id: 1,
      protocol: 'PROT-01',
      specialty: firstSpecialtyKey,
      cid: { code: 'I10', name: 'Hipertensão essencial' },
      lawsuit: true,
    } as unknown as PatientReport,
    {
      id: 2,
      protocol: 'PROT-02',
      specialty: 'CUSTOM_SPEC',
      cid: { code: 'E11' },
      lawsuit: false,
    } as unknown as PatientReport,
    {
      id: 3,
      protocol: 'PROT-03',
      specialty: null,
      cid: { name: 'Asma' },
      lawsuit: false,
    } as unknown as PatientReport,
    {
      id: 4,
      protocol: 'PROT-04',
      specialty: '',
      cid: {},
      lawsuit: false,
    } as unknown as PatientReport,
  ];

  async function createComponent(
    dialogData: PatientReportDialogData | null,
    afterClosedResult: unknown = undefined
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientReportsComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientReportsComponent, {
        set: { template: '' },
      })
      .compileComponents();

    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({
      afterClosed: () => of(afterClosedResult),
    } as unknown as MatDialogRef<unknown>);

    fixture = TestBed.createComponent(PatientReportsComponent);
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
      getPatientReports: vi.fn().mockReturnValue(of(sampleReports)),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    await createComponent({
      patient_care: { id: 90 } as unknown as PatientCare,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, carregar laudos no dataSource e configurar estados iniciais', () => {
    expect(component).toBeTruthy();
    expect(component['isLoading']()).toBe(false);
    expect(component['displayedColumns']).toEqual([
      'protocol',
      'specialty',
      'cid',
      'lawsuit',
      'actions',
    ]);
    expect(patientServiceMock.getPatientReports).toHaveBeenCalledWith(90);
    expect(component['dataSource'].data).toEqual(sampleReports);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('não deve chamar getPatientReports quando patientCareId estiver ausente', async () => {
    patientServiceMock.getPatientReports.mockClear();
    await createComponent(null);

    expect(patientServiceMock.getPatientReports).not.toHaveBeenCalled();
    expect(component['dataSource'].data).toEqual([]);
    expect(component['isLoading']()).toBe(false);
  });

  it('deve lidar com erro ao carregar laudos exibindo mensagem e limpando dataSource', async () => {
    patientServiceMock.getPatientReports.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Erro específico do servidor.' } }))
    );

    await createComponent({ patient_care: { id: 90 } as unknown as PatientCare });
    expect(component['dataSource'].data).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Erro específico do servidor.'
    );
    expect(component['isLoading']()).toBe(false);
  });

  it('deve usar mensagem padrão ao falhar carregamento sem message e tratar resposta vazia', async () => {
    patientServiceMock.getPatientReports
      .mockReturnValueOnce(throwError(() => new Error('Falha rede')))
      .mockReturnValueOnce(of(null as unknown as PatientReport[]));

    await createComponent({ patient_care: { id: 90 } as unknown as PatientCare });
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar os laudos do paciente.'
    );

    await createComponent({ patient_care: { id: 90 } as unknown as PatientCare });
    expect(component['dataSource'].data).toEqual([]);
  });

  describe('Formatação de especialidade e CID', () => {
    it('deve retornar rótulo correto para especialidades mapeadas, customizadas ou ausentes', () => {
      expect(component['getSpecialtyLabel'](firstSpecialtyKey)).toBe(Specialty[firstSpecialtyKey]);
      expect(component['getSpecialtyLabel']('CUSTOM_SPEC')).toBe('CUSTOM_SPEC');
      expect(component['getSpecialtyLabel'](null)).toBe('Não informada');
      expect(component['getSpecialtyLabel'](undefined)).toBe('Não informada');
    });

    it('deve formatar CID com código e nome, apenas código, apenas nome ou "Não informado"', () => {
      expect(component['getCidLabel'](sampleReports[0])).toBe('I10 - Hipertensão essencial');
      expect(component['getCidLabel'](sampleReports[1])).toBe('E11');
      expect(component['getCidLabel'](sampleReports[2])).toBe('Asma');
      expect(component['getCidLabel'](sampleReports[3])).toBe('Não informado');
      expect(component['getCidLabel']({} as PatientReport)).toBe('Não informado');
    });
  });

  describe('BroadcastChannel e ciclo de vida', () => {
    it('deve recarregar laudos ao receber "update" no BroadcastChannel e ignorar outros eventos', () => {
      patientServiceMock.getPatientReports.mockClear();

      broadcastChannelMock.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
      expect(patientServiceMock.getPatientReports).not.toHaveBeenCalled();

      broadcastChannelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
      expect(patientServiceMock.getPatientReports).toHaveBeenCalledWith(90);
    });

    it('deve fechar o BroadcastChannel ao destruir o componente', () => {
      fixture.destroy();

      expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
    });

    it('não deve lançar erro se BroadcastChannel.close falhar ao destruir o componente', () => {
      broadcastChannelMock.close.mockImplementationOnce(() => {
        throw new Error('Falha ao fechar canal');
      });

      expect(() => fixture.destroy()).not.toThrow();
    });
  });

  describe('Ações e abertura de sub-dialogs', () => {
    it('deve abrir PatientReportDetailComponent com largura 800px e sem refresh mesmo se fechar com true', async () => {
      await createComponent(baseDialogData, true);
      patientServiceMock.getPatientReports.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      component['patientReportDetail'](sampleReports[0]);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientReportDetailComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          data: {
            patient_care: baseDialogData.patient_care,
            patient_report: sampleReports[0],
          },
        })
      );
      expect(patientServiceMock.getPatientReports).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir PatientReportCreateComponent e atualizar lista e canal quando fechar com true', async () => {
      await createComponent(baseDialogData, true);
      patientServiceMock.getPatientReports.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      component['patientReportCreate']();

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientReportCreateComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          data: {
            patient_care: baseDialogData.patient_care,
          },
        })
      );
      expect(patientServiceMock.getPatientReports).toHaveBeenCalledWith(90);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar lista quando sub-dialog fechar sem truthy result', async () => {
      await createComponent(baseDialogData, false);
      patientServiceMock.getPatientReports.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      component['patientReportCreate']();

      expect(patientServiceMock.getPatientReports).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir PatientReportUpdateComponent e atualizar ao fechar com true', async () => {
      await createComponent(baseDialogData, true);
      patientServiceMock.getPatientReports.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      component['patientReportUpdate'](sampleReports[0]);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientReportUpdateComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          data: {
            patient_care: baseDialogData.patient_care,
            patient_report: sampleReports[0],
          },
        })
      );
      expect(patientServiceMock.getPatientReports).toHaveBeenCalledWith(90);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir PatientReportDeleteComponent com largura 400px e atualizar ao fechar com true', async () => {
      await createComponent(baseDialogData, true);
      patientServiceMock.getPatientReports.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      component['patientReportDelete'](sampleReports[0]);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientReportDeleteComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          data: {
            patient_care: baseDialogData.patient_care,
            patient_report: sampleReports[0],
          },
        })
      );
      expect(patientServiceMock.getPatientReports).toHaveBeenCalledWith(90);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir ReportAttachmentsComponent com largura 600px e sem refresh mesmo se fechar com true', async () => {
      await createComponent(baseDialogData, true);
      patientServiceMock.getPatientReports.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      component['reportAttachments'](sampleReports[0]);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        ReportAttachmentsComponent,
        expect.objectContaining({
          width: '600px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          data: {
            patient_care: baseDialogData.patient_care,
            patient_report: sampleReports[0],
          },
        })
      );
      expect(patientServiceMock.getPatientReports).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });
  });
});