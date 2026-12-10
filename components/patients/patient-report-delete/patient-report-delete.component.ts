import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// Core & Models
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';

// Models & Services
import { PatientCare } from '../../../models/patient-care.model';
import { PatientReport } from '../../../models/patient-report.model';
import { PatientService } from '../../../services/patient.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-patients-channel',
  updateEvent: 'update',
  fallbackProtocol: 'Sem protocolo',
  invalidIdsMessage: 'Identificadores do atendimento ou do laudo inválidos.',
  successMessage: 'Laudo removido com sucesso!',
  deleteErrorMessage: 'Ocorreu um erro ao tentar remover o laudo.',
} as const;

interface PatientReportDeleteDialogData {
  patient_care?: PatientCare;
  patient_report?: PatientReport;
}

@Component({
  selector: 'app-patient-report-delete',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './patient-report-delete.component.html',
  styleUrl: './patient-report-delete.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientReportDeleteComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly patientsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientReportDeleteDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly patientService = inject(PatientService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<PatientReportDeleteComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly patientCareId = computed<number | null>(
    () => this.data?.patient_care?.id ?? null
  );

  protected readonly reportId = computed<number | null>(
    () => this.data?.patient_report?.id ?? null
  );

  protected readonly reportProtocol = computed<string>(
    () => this.data?.patient_report?.protocol?.trim() || COMPONENT_CONFIG.fallbackProtocol
  );

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnDestroy(): void {
    this.patientsChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onSubmit(): void {
    const patientCareId = this.patientCareId();
    const reportId = this.reportId();

    if (!patientCareId || !reportId) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidIdsMessage);
      return;
    }

    this.isSubmitting.set(true);

    this.patientService
      .deletePatientReport(patientCareId, reportId)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.patientsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.dialogRef.close(true);
        },
        error: (err: HttpErrorResponse) => {
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.deleteErrorMessage
          );
        },
      });
  }
}