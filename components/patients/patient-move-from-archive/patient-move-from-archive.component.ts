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

// Services & Models
import { PatientCare } from '../../../models/patient-care.model';
import { PatientService } from '../../../services/patient.service';

const COMPONENT_CONFIG = {
  channelName: 'tfd-patients-channel',
  updateEvent: 'update',
  fallbackPatientName: 'Paciente',
  invalidCareIdMessage: 'Identificador do atendimento inválido.',
  successMessage: 'Paciente desalocado do arquivo com sucesso!',
  moveErrorMessage: 'Erro ao tentar desalocar o paciente do arquivo.',
} as const;

type PatientMoveFromArchiveDialogData = {
  patient_care?: PatientCare;
};

@Component({
  selector: 'app-patient-move-from-archive',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './patient-move-from-archive.component.html',
  styleUrl: './patient-move-from-archive.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientMoveFromArchiveComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly patientsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientMoveFromArchiveDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly patientService = inject(PatientService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<PatientMoveFromArchiveComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly patientCareId = computed<number | null>(
    () => this.data?.patient_care?.id ?? null
  );

  protected readonly patientName = computed<string>(() => {
    const name = this.data?.patient_care?.patient?.name?.trim();
    return name || COMPONENT_CONFIG.fallbackPatientName;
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

    if (!patientCareId) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidCareIdMessage);
      return;
    }

    this.isSubmitting.set(true);

    this.patientService
      .movePatientFromArchive(patientCareId)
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
            err?.error?.message || COMPONENT_CONFIG.moveErrorMessage
          );
        },
      });
  }
}