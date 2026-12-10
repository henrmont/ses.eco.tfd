import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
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
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import {
  OpinionAreaType,
  PatientRequestOpinionService,
} from '../../../services/patient-request-opinion.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-opinions-channel',
  updateEvent: 'update',
  invalidDataMessage: 'Identificador do parecer ou perfil inválido.',
  successMessage: 'Parecer removido com sucesso!',
  errorMessage: 'Ocorreu um erro ao tentar remover o parecer.',
} as const;

interface PatientRequestOpinionDeleteDialogData {
  opinion?: PatientRequestOpinion;
  type?: OpinionAreaType;
}

@Component({
  selector: 'app-patient-request-opinion-delete',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './patient-request-opinion-delete.component.html',
  styleUrl: './patient-request-opinion-delete.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestOpinionDeleteComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly opinionsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestOpinionDeleteDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly opinionService = inject(PatientRequestOpinionService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<PatientRequestOpinionDeleteComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnDestroy(): void {
    this.opinionsChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onSubmit(): void {
    const opinionId = this.data?.opinion?.id;
    const areaType = this.data?.type;

    if (!opinionId || !areaType) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidDataMessage);
      return;
    }

    this.isSubmitting.set(true);

    this.opinionService
      .deleteOpinion(areaType, opinionId)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.opinionsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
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