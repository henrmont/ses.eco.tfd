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

// Services
import { PatientRequestService } from '../../../services/patient-request.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-patient-requests-channel',
  updateEvent: 'update',
  fallbackBackToOwner: 'Informação de retorno não disponível.',
  invalidIdMessage: 'Identificador da solicitação inválido.',
  successMessage: 'Retorno da solicitação finalizado com sucesso!',
  errorMessage: 'Erro ao tentar finalizar o retorno da solicitação.',
} as const;

interface PatientRequestFinishBackDialogData {
  patient_request?: PatientRequest;
  back_to_owner?: string;
}

@Component({
  selector: 'app-patient-request-finish-back',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './patient-request-finish-back.component.html',
  styleUrl: './patient-request-finish-back.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestFinishBackComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly requestsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestFinishBackDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly patientRequestService = inject(PatientRequestService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<PatientRequestFinishBackComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly backToOwner = computed<string>(
    () =>
      this.data?.patient_request?.back_to_owner?.trim() ||
      this.data?.back_to_owner?.trim() ||
      COMPONENT_CONFIG.fallbackBackToOwner
  );

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnDestroy(): void {
    this.requestsChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onSubmit(): void {
    const requestId = this.data?.patient_request?.id;

    if (!requestId) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidIdMessage);
      return;
    }

    this.isSubmitting.set(true);

    this.patientRequestService
      .finishBackPatientRequest(requestId)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.requestsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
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