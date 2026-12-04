import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// Core, Services & Models
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { CostAssistanceDaily } from '../../../models/cost-assistance-daily.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

const COMPONENT_CONFIG = {
  channelName: 'tfd-cost-assistances-channel',
  updateEvent: 'update',
} as const;

export type CostAssistanceDailyDeleteDialogData = {
  cost_assistance_daily?: CostAssistanceDaily;
};

@Component({
  selector: 'app-cost-assistance-daily-delete',
  standalone: true,
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './cost-assistance-daily-delete.component.html',
  styleUrl: './cost-assistance-daily-delete.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CostAssistanceDailyDeleteComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly costAssistancesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<CostAssistanceDailyDeleteDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly costAssistanceService = inject(PatientRequestCostAssistanceService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<CostAssistanceDailyDeleteComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Estados Reativos via Signals
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnDestroy(): void {
    this.costAssistancesChannel.close();
  }

  // ==========================================
  // Getters / Helpers de Exibição
  // ==========================================
  protected get dailyName(): string {
    return this.data?.cost_assistance_daily?.daily_cost?.name ?? 'Não informado';
  }

  // ==========================================
  // Métodos de Ação
  // ==========================================
  protected onSubmit(): void {
    const dailyId = this.data?.cost_assistance_daily?.id;

    if (!dailyId) {
      this.messageService.showMessage('Identificador da diária não encontrado.');
      return;
    }

    if (this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);

    this.costAssistanceService
      .deleteCostAssistanceDaily(dailyId)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || 'Diária removida com sucesso!'
          );
          this.costAssistancesChannel.postMessage(COMPONENT_CONFIG.updateEvent);
          this.dialogRef.close(true);
        },
        error: (err: { error?: { message?: string } }) => {
          const fallbackError =
            err?.error?.message || 'Ocorreu um erro ao tentar remover a diária.';
          this.messageService.showMessage(fallbackError);
        },
      });
  }
}