import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

// Angular Material & CDK
import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';

// Core, Services & Models
import { MessageService } from '../../../../core/services/message.service';
import { Specialty } from '../../../enums/specialties';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientReport } from '../../../models/patient-report.model';
import { PatientService } from '../../../services/patient.service';

// Dialog Components
import { PatientReportCreateComponent } from '../patient-report-create/patient-report-create.component';
import { PatientReportDeleteComponent } from '../patient-report-delete/patient-report-delete.component';
import { PatientReportDetailComponent } from '../patient-report-detail/patient-report-detail.component';
import { PatientReportUpdateComponent } from '../patient-report-update/patient-report-update.component';
import { ReportAttachmentsComponent } from '../report-attachments/report-attachments.component';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-patients-channel',
  updateEvent: 'update',
  notInformedFemaleLabel: 'Não informada',
  notInformedMaleLabel: 'Não informado',
  loadErrorMessage: 'Não foi possível carregar os laudos do paciente.',
  defaultDialogHeight: 'auto',
  dialogWidths: {
    large: '800px',
    medium: '600px',
    small: '400px',
  },
} as const;

interface PatientReportDialogData {
  patient_care?: PatientCare;
  patient_report?: PatientReport;
}

@Component({
  selector: 'app-patient-reports',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTableModule,
    MatTooltipModule,
  ],
  templateUrl: './patient-reports.component.html',
  styleUrl: './patient-reports.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientReportsComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly patientsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientReportDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialog = inject(MatDialog);
  private readonly overlay = inject(Overlay);
  private readonly patientService = inject(PatientService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly displayedColumns: readonly string[] = [
    'protocol',
    'specialty',
    'cid',
    'lawsuit',
    'actions',
  ];
  protected readonly dataSource = new MatTableDataSource<PatientReport>([]);
  protected readonly isLoading = signal<boolean>(true);

  private readonly patientCareId = computed<number | null>(
    () => this.data?.patient_care?.id ?? null
  );

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.listenToBroadcastChannel();
    this.fetchPatientReports(true);
  }

  ngOnDestroy(): void {
    try {
      this.patientsChannel.close();
    } catch {
      // Ignora falhas ao encerrar o canal
    }
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected getSpecialtyLabel(specialtyKey?: string | null): string {
    if (!specialtyKey) return COMPONENT_CONFIG.notInformedFemaleLabel;
    return Specialty[specialtyKey as keyof typeof Specialty] ?? specialtyKey;
  }

  protected getCidLabel(report: PatientReport): string {
    const code = report.cid?.code?.trim();
    const name = report.cid?.name?.trim();

    if (code && name) return `${code} - ${name}`;
    if (code) return code;
    if (name) return name;
    return COMPONENT_CONFIG.notInformedMaleLabel;
  }

  protected patientReportDetail(patientReport: PatientReport): void {
    this.openDialog(
      PatientReportDetailComponent,
      { patient_care: this.data?.patient_care, patient_report: patientReport },
      COMPONENT_CONFIG.dialogWidths.large,
      COMPONENT_CONFIG.defaultDialogHeight,
      false
    );
  }

  protected patientReportCreate(): void {
    this.openDialog(
      PatientReportCreateComponent,
      { patient_care: this.data?.patient_care },
      COMPONENT_CONFIG.dialogWidths.large,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected patientReportUpdate(patientReport: PatientReport): void {
    this.openDialog(
      PatientReportUpdateComponent,
      {
        patient_care: this.data?.patient_care,
        patient_report: patientReport,
      },
      COMPONENT_CONFIG.dialogWidths.large,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected patientReportDelete(patientReport: PatientReport): void {
    this.openDialog(
      PatientReportDeleteComponent,
      { patient_care: this.data?.patient_care, patient_report: patientReport },
      COMPONENT_CONFIG.dialogWidths.small,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected reportAttachments(patientReport: PatientReport): void {
    this.openDialog(
      ReportAttachmentsComponent,
      { patient_care: this.data?.patient_care, patient_report: patientReport },
      COMPONENT_CONFIG.dialogWidths.medium,
      COMPONENT_CONFIG.defaultDialogHeight,
      false
    );
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private fetchPatientReports(showLoading = false): void {
    const careId = this.patientCareId();

    if (!careId) {
      this.isLoading.set(false);
      return;
    }

    if (showLoading) {
      this.isLoading.set(true);
    }

    this.patientService
      .getPatientReports(careId)
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: PatientReport[]) => {
          this.dataSource.data = response || [];
        },
        error: (err: HttpErrorResponse) => {
          this.dataSource.data = [];
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.loadErrorMessage
          );
        },
      });
  }

  private listenToBroadcastChannel(): void {
    this.patientsChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === COMPONENT_CONFIG.updateEvent) {
        this.fetchPatientReports(false);
      }
    };
  }

  private openDialog<T>(
    component: ComponentType<T>,
    data: PatientReportDialogData,
    width: string = COMPONENT_CONFIG.dialogWidths.large,
    height: string = COMPONENT_CONFIG.defaultDialogHeight,
    requiresRefresh = true
  ): void {
    this.dialog
      .open(component, {
        width,
        height,
        disableClose: true,
        autoFocus: false,
        scrollStrategy: this.overlay.scrollStrategies.noop(),
        data,
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result && requiresRefresh) {
          this.handleReportChange();
        }
      });
  }

  private handleReportChange(): void {
    this.fetchPatientReports(false);
    this.patientsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
  }
}