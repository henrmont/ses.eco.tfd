import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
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

// Angular Material & Bibliotecas Externas
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { NgxMaskDirective } from 'ngx-mask';

// Core, Models & Serviços
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { DailyCost } from '../../../models/daily-cost.model';
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-accountabilities-channel',
  updateEvent: 'update',
  minAmount: 1,
  missingAccountabilityErrorMessage: 'Prestação de contas não encontrada.',
  successMessage: 'Diária adicionada com sucesso!',
  errorMessage: 'Ocorreu um erro ao vincular a diária.',
  loadOptionsErrorMessage: 'Falha ao carregar as opções de diária.',
} as const;

type AccountabilityDailyCreateDialogData = {
  accountability?: PatientRequestAccountability;
};

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-accountability-daily-create',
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
  templateUrl: './accountability-daily-create.component.html',
  styleUrl: './accountability-daily-create.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountabilityDailyCreateComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly accountabilitiesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<AccountabilityDailyCreateDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialogRef = inject(MatDialogRef<AccountabilityDailyCreateComponent>);
  private readonly fb = inject(FormBuilder);
  private readonly accountabilityService = inject(PatientRequestAccountabilityService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected createAccountabilityDailyForm!: FormGroup;

  protected readonly dailyCostsOptions = signal<DailyCost[]>([]);
  protected readonly isSubmitting = signal<boolean>(false);
  protected readonly isLoadingOptions = signal<boolean>(true);

  private readonly accountabilityId = computed<number | null>(
    () => this.data?.accountability?.id ?? null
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
      const submitting = this.isSubmitting();

      if (!this.createAccountabilityDailyForm) {
        return;
      }

      if (submitting) {
        this.createAccountabilityDailyForm.disable({ emitEvent: false });
      } else {
        this.createAccountabilityDailyForm.enable({ emitEvent: false });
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
    this.accountabilitiesChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onSubmit(): void {
    if (this.createAccountabilityDailyForm.invalid) {
      this.createAccountabilityDailyForm.markAllAsTouched();
      return;
    }

    const currentAccountabilityId = this.accountabilityId();

    if (!currentAccountabilityId) {
      this.messageService.showMessage(COMPONENT_CONFIG.missingAccountabilityErrorMessage);
      return;
    }

    if (this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);

    const payload = this.createAccountabilityDailyForm.getRawValue();

    this.accountabilityService
      .createAccountabilityDaily(currentAccountabilityId, payload)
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

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private initForm(): void {
    this.createAccountabilityDailyForm = this.fb.group({
      daily_cost_id: [null, [Validators.required]],
      amount: [
        null,
        [Validators.required, Validators.min(COMPONENT_CONFIG.minAmount)],
      ],
    });
  }

  /**
   * Busca as opções de tipos de diária disponíveis no sistema.
   */
  private fetchDailyCosts(): void {
    this.accountabilityService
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
        error: (err: HttpErrorResponse) => {
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.loadOptionsErrorMessage
          );
        },
      });
  }
}