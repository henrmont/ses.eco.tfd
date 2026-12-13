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
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-cost-assistances-channel',
  updateEvent: 'update',
  fallbackPatientName: 'Não informado',
  invalidIdMessage: 'Identificador da solicitação inválido.',
  successMessage: 'Solicitação movimentada com sucesso!',
  errorMessage: 'Erro ao tentar movimentar a solicitação.',
} as const;

type PatientRequestMoveFromHistoryDialogData = {
  patient_request?: PatientRequest;
};

@Component({
  selector: 'app-patient-request-move-from-history',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './patient-request-move-from-history.component.html',
  styleUrl: './patient-request-move-from-history.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestMoveFromHistoryComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly costAssistancesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestMoveFromHistoryDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly costAssistanceService = inject(PatientRequestCostAssistanceService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<PatientRequestMoveFromHistoryComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly patientName = computed<string>(
    () =>
      this.data?.patient_request?.report?.patient_care?.patient?.name?.trim() ||
      COMPONENT_CONFIG.fallbackPatientName
  );

  private readonly patientRequestId = computed<number | null>(
    () => this.data?.patient_request?.id ?? null
  );

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnDestroy(): void {
    this.costAssistancesChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onSubmit(): void {
    const patientRequestId = this.patientRequestId();

    if (!patientRequestId) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidIdMessage);
      return;
    }

    if (this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);

    this.costAssistanceService
      .movePatientRequestFromHistory(patientRequestId)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.costAssistancesChannel.postMessage(COMPONENT_CONFIG.updateEvent);
          this.dialogRef.close(true);
        },
        error: (err: HttpErrorResponse) => {
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.errorMessage
          );
        },
      });
  }
}