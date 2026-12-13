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
import { AccountabilityDaily } from '../../../models/accountability-daily.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-accountabilities-channel',
  updateEvent: 'update',
  fallbackDailyName: 'Não informado',
  missingIdErrorMessage: 'Identificador da diária não encontrado.',
  successMessage: 'Diária removida com sucesso!',
  errorMessage: 'Ocorreu um erro ao tentar remover a diária.',
} as const;

type AccountabilityDailyDeleteDialogData = {
  accountability_daily?: AccountabilityDaily;
};

@Component({
  selector: 'app-accountability-daily-delete',
  standalone: true,
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './accountability-daily-delete.component.html',
  styleUrl: './accountability-daily-delete.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountabilityDailyDeleteComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly accountabilitiesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<AccountabilityDailyDeleteDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly accountabilityService = inject(PatientRequestAccountabilityService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<AccountabilityDailyDeleteComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Estados Reativos via Signals
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly dailyName = computed<string>(
    () =>
      this.data?.accountability_daily?.daily_cost?.name?.trim() ||
      COMPONENT_CONFIG.fallbackDailyName
  );

  private readonly dailyId = computed<number | null>(
    () => this.data?.accountability_daily?.id ?? null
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
  protected onSubmit(): void {
    const currentDailyId = this.dailyId();

    if (!currentDailyId) {
      this.messageService.showMessage(COMPONENT_CONFIG.missingIdErrorMessage);
      return;
    }

    if (this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);

    this.accountabilityService
      .deleteAccountabilityDaily(currentDailyId)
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