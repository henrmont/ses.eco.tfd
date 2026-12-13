import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { finalize } from 'rxjs';

// Angular Material e Módulos Externos
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { NgxMaskDirective } from 'ngx-mask';

// Services, Models & Interfaces
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { CostAssistanceDaily } from '../../../models/cost-assistance-daily.model';
import { DailyCost } from '../../../models/daily-cost.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-cost-assistances-channel',
  updateEvent: 'update',
  minAmount: 1,
  missingIdErrorMessage: 'Identificador da diária não encontrado.',
  successMessage: 'Diária atualizada com sucesso!',
  errorMessage: 'Ocorreu um erro ao atualizar a diária.',
  loadOptionsErrorMessage: 'Falha ao carregar as opções de diária.',
} as const;

type CostAssistanceDailyUpdateDialogData = {
  cost_assistance_daily?: CostAssistanceDaily;
};

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-cost-assistance-daily-update',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatIconModule,
    MatProgressSpinnerModule,
    NgxMaskDirective,
  ],
  templateUrl: './cost-assistance-daily-update.component.html',
  styleUrl: './cost-assistance-daily-update.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CostAssistanceDailyUpdateComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly costAssistancesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<CostAssistanceDailyUpdateDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialogRef = inject(MatDialogRef<CostAssistanceDailyUpdateComponent>);
  private readonly fb = inject(FormBuilder);
  private readonly costAssistanceService = inject(PatientRequestCostAssistanceService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected updateCostAssistanceDailyForm!: FormGroup;

  protected readonly dailyCostsOptions = signal<DailyCost[]>([]);
  protected readonly isSubmitting = signal<boolean>(false);
  protected readonly isLoadingOptions = signal<boolean>(true);

  protected readonly costAssistanceDaily = computed<CostAssistanceDaily | null>(
    () => this.data?.cost_assistance_daily ?? null
  );
  protected readonly dailyId = computed<number | null>(
    () => this.costAssistanceDaily()?.id ?? null
  );

  // Mapeamento de Mensagens de Erro Tipado
  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    daily_cost_id: [
      { type: 'required', message: 'O tipo de diária é obrigatório.' },
    ],
    amount: [
      { type: 'required', message: 'A quantidade é obrigatória.' },
      { type: 'min', message: 'A quantidade mínima deve ser igual a 1.' },
    ],
  };

  // ==========================================
  // Construtor com Lógica Reativa (Effect)
  // ==========================================
  constructor() {
    effect(() => {
      if (!this.updateCostAssistanceDailyForm) {
        return;
      }

      if (this.isSubmitting()) {
        this.updateCostAssistanceDailyForm.disable({ emitEvent: false });
      } else {
        this.updateCostAssistanceDailyForm.enable({ emitEvent: false });
      }
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.initForm();
    this.fetchDailyCosts();
  }

  ngOnDestroy(): void {
    this.costAssistancesChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onSubmit(): void {
    const dailyId = this.dailyId();

    if (!dailyId) {
      this.messageService.showMessage(COMPONENT_CONFIG.missingIdErrorMessage);
      return;
    }

    if (this.updateCostAssistanceDailyForm.invalid) {
      this.updateCostAssistanceDailyForm.markAllAsTouched();
      return;
    }

    if (this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);

    const payload = this.updateCostAssistanceDailyForm.getRawValue();

    this.costAssistanceService
      .updateCostAssistanceDaily(dailyId, payload)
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

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private initForm(): void {
    const daily = this.costAssistanceDaily();

    this.updateCostAssistanceDailyForm = this.fb.group({
      daily_cost_id: [daily?.daily_cost_id ?? null, [Validators.required]],
      amount: [
        daily?.amount ?? null,
        [Validators.required, Validators.min(COMPONENT_CONFIG.minAmount)],
      ],
    });
  }

  /**
   * Busca as opções de tipos de diária disponíveis no sistema.
   */
  private fetchDailyCosts(): void {
    this.costAssistanceService
      .getDailyCosts()
      .pipe(
        finalize(() => this.isLoadingOptions.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: DailyCost[] | { data?: DailyCost[] }) => {
          const items = Array.isArray(response) ? response : response?.data || [];
          this.dailyCostsOptions.set(items);
        },
        error: () => {
          this.messageService.showMessage(COMPONENT_CONFIG.loadOptionsErrorMessage);
        },
      });
  }
}