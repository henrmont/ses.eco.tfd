import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// Core, Services & Models
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-cost-assistances-channel',
  updateEvent: 'update',
  notInformedLabel: 'Não informado',
  missingIdErrorMessage: 'Identificador da ajuda de custo não encontrado.',
  successMessage: 'Ajuda de custo removida com sucesso!',
  errorMessage: 'Ocorreu um erro ao tentar remover a ajuda de custo.',
} as const;

type PatientRequestCostAssistanceDeleteDialogData = {
  cost_assistance?: PatientRequestCostAssistance;
};

@Component({
  selector: 'app-patient-request-cost-assistance-delete',
  standalone: true,
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './patient-request-cost-assistance-delete.component.html',
  styleUrl: './patient-request-cost-assistance-delete.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestCostAssistanceDeleteComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly costAssistancesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestCostAssistanceDeleteDialogData | null>(
    MAT_DIALOG_DATA,
    { optional: true }
  );
  private readonly costAssistanceService = inject(PatientRequestCostAssistanceService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<PatientRequestCostAssistanceDeleteComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly costAssistanceId = computed<number | null>(
    () => this.data?.cost_assistance?.id ?? null
  );
  protected readonly costAssistanceName = computed<string>(
    () => this.data?.cost_assistance?.name ?? COMPONENT_CONFIG.notInformedLabel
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
    const costAssistanceId = this.costAssistanceId();

    if (!costAssistanceId) {
      this.messageService.showMessage(COMPONENT_CONFIG.missingIdErrorMessage);
      return;
    }

    if (this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);

    this.costAssistanceService
      .deleteCostAssistance(costAssistanceId)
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