import { CommonModule } from '@angular/common';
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

// Core, Services & Models
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-accountabilities-channel',
  updateEvent: 'update',
  fallbackPatientName: 'Não informado',
  invalidIdErrorMessage: 'Identificador da solicitação inválido.',
  successMessage: 'Status de sobrestamento atualizado!',
  errorMessage: 'Ocorreu um erro operacional ao atualizar o sobrestamento.',
} as const;

type PatientRequestHaltedDialogData = {
  patient_request?: PatientRequest;
};

@Component({
  selector: 'app-patient-request-halted',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './patient-request-halted.component.html',
  styleUrl: './patient-request-halted.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestHaltedComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly accountabilitiesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestHaltedDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly accountabilityService = inject(PatientRequestAccountabilityService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<PatientRequestHaltedComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Estados Reativos via Signals e Computed
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly isBookmark = computed<boolean>(
    () => Boolean(this.data?.patient_request?.is_accountability_bookmark)
  );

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
    this.accountabilitiesChannel.close();
  }

  // ==========================================
  // Métodos de Ação
  // ==========================================
  /**
   * Dispara a requisição para paralisar/sobrestar a prestação de contas da solicitação do paciente.
   */
  protected onSubmit(): void {
    const currentPatientRequestId = this.patientRequestId();

    if (!currentPatientRequestId) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidIdErrorMessage);
      return;
    }

    if (this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);

    this.accountabilityService
      .haltedPatientRequest(currentPatientRequestId)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.accountabilitiesChannel.postMessage(COMPONENT_CONFIG.updateEvent);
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