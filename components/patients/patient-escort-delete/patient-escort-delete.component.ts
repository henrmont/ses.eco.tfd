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
import { PatientCare } from '../../../models/patient-care.model';
import { PatientEscort } from '../../../models/patient-escort.model';
import { PatientService } from '../../../services/patient.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-patients-channel',
  updateEvent: 'update',
  fallbackEscortName: 'Acompanhante',
  invalidIdsMessage: 'Identificadores do atendimento ou do acompanhante inválidos.',
  successMessage: 'Acompanhante removido com sucesso!',
  deleteErrorMessage: 'Erro ao tentar remover o acompanhante.',
} as const;

type PatientEscortDeleteDialogData = {
  patient_care?: PatientCare;
  patient_escort?: PatientEscort;
};

@Component({
  selector: 'app-patient-escort-delete',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './patient-escort-delete.component.html',
  styleUrl: './patient-escort-delete.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientEscortDeleteComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly patientsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientEscortDeleteDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly patientService = inject(PatientService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<PatientEscortDeleteComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly patientCareId = computed<number | null>(
    () => this.data?.patient_care?.id ?? null
  );

  protected readonly escortId = computed<number | null>(
    () => this.data?.patient_escort?.pivot?.id ?? this.data?.patient_escort?.id ?? null
  );

  protected readonly escortName = computed<string>(() => {
    const name = this.data?.patient_escort?.name?.trim();
    return name || COMPONENT_CONFIG.fallbackEscortName;
  });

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
    const escortId = this.escortId();

    if (!patientCareId || !escortId) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidIdsMessage);
      return;
    }

    this.isSubmitting.set(true);

    this.patientService
      .deletePatientEscort(patientCareId, escortId)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.patientsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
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