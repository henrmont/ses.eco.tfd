import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';

// Core, Enums, Models & Services
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { Professionals } from '../../../enums/professionals';
import { PatientRequest } from '../../../models/patient-request.model';
import { PaymentService } from '../../../services/payment.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-payments-channel',
  updateEvent: 'update',
  fallbackProfessionalName: 'Não informado',
  invalidDataMessage: 'Identificador da solicitação inválido.',
  successMessage: 'Solicitação devolvida com sucesso!',
  errorMessage: 'Erro ao tentar devolver a solicitação.',
} as const;

type PatientRequestUndoDialogData = {
  patient_request?: PatientRequest;
};

interface DestinationOption {
  value: string;
  label: string;
}

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-patient-request-undo',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
  ],
  templateUrl: './patient-request-undo.component.html',
  styleUrl: './patient-request-undo.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestUndoComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly paymentsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestUndoDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly paymentService = inject(PaymentService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<PatientRequestUndoComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly undoForm = this.fb.group({
    to: this.fb.control<string>('', { validators: [Validators.required] }),
    reason: this.fb.control<string>('', { validators: [Validators.required] }),
  });

  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    to: [
      { type: 'required', message: 'A definição do setor de destino é obrigatória.' },
    ],
    reason: [
      { type: 'required', message: 'A justificativa do retorno é obrigatória.' },
    ],
  };

  protected readonly destinationOptions = computed<DestinationOption[]>(() => {
    const request = this.data?.patient_request;
    if (!request) {
      return [];
    }

    const fallbackName = COMPONENT_CONFIG.fallbackProfessionalName;

    return [
      {
        value: 'user',
        label: `${Professionals.CADASTRO} (${request.report?.patient_care?.user?.professional?.name?.trim() || fallbackName})`,
      },
      {
        value: 'owner',
        label: `${Professionals.ADMINISTRATIVO} (${request.owner_professional?.name?.trim() || fallbackName})`,
      },
      {
        value: 'social',
        label: `${Professionals.ASSISTENTE_SOCIAL} (${request.social_professional?.name?.trim() || fallbackName})`,
      },
      {
        value: 'medical',
        label: `${Professionals.MEDICO} (${request.medical_professional?.name?.trim() || fallbackName})`,
      },
      {
        value: 'travel',
        label: `${Professionals.PASSAGEM} (${request.travel_professional?.name?.trim() || fallbackName})`,
      },
      {
        value: 'cost_assistance',
        label: `${Professionals.AJUDA_DE_CUSTO} (${request.cost_assistance_professional?.name?.trim() || fallbackName})`,
      },
    ];
  });

  // ==========================================
  // Construtor com a lógica reativa do Effect
  // ==========================================
  constructor() {
    effect(() => {
      if (this.isSubmitting()) {
        this.undoForm.disable({ emitEvent: false });
      } else {
        this.undoForm.enable({ emitEvent: false });
      }
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnDestroy(): void {
    this.paymentsChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onSubmit(): void {
    if (this.isSubmitting()) {
      return;
    }

    if (this.undoForm.invalid) {
      this.undoForm.markAllAsTouched();
      return;
    }

    const requestId = this.data?.patient_request?.id;

    if (!requestId) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidDataMessage);
      return;
    }

    this.isSubmitting.set(true);
    const payload = this.undoForm.getRawValue();

    this.paymentService
      .undoPatientRequest(requestId, payload)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.paymentsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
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