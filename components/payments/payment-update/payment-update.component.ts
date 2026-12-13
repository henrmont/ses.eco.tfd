import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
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
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// Core, Services & Models
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { Payment } from '../../../models/payment.model';
import { PaymentService } from '../../../services/payment.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-payments-channel',
  updateEvent: 'update',
  invalidIdMessage: 'Identificador do pagamento inválido.',
  successMessage: 'Pagamento atualizado com sucesso!',
  errorMessage: 'Ocorreu um erro ao atualizar o pagamento.',
} as const;

type PaymentUpdateDialogData = {
  payment?: Payment & {
    sigadoc?: string | null;
    creditor?: string | null;
    document_number?: string | null;
  };
};

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-payment-update',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './payment-update.component.html',
  styleUrl: './payment-update.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentUpdateComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly paymentsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PaymentUpdateDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly paymentService = inject(PaymentService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<PaymentUpdateComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly updatePaymentForm = this.fb.group({
    sigadoc: this.fb.control<string>(this.data?.payment?.sigadoc ?? '', {
      validators: [Validators.required],
    }),
    creditor: this.fb.control<string>(this.data?.payment?.creditor ?? '', {
      validators: [Validators.required],
    }),
    document_number: this.fb.control<string>(this.data?.payment?.document_number ?? '', {
      validators: [Validators.required],
    }),
  });

  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    sigadoc: [
      { type: 'required', message: 'O número do SIGADOC é obrigatório.' },
    ],
    creditor: [
      { type: 'required', message: 'O código do credor é obrigatório.' },
    ],
    document_number: [
      { type: 'required', message: 'O número do documento é obrigatório.' },
    ],
  };

  // ==========================================
  // Construtor com a lógica reativa do Effect
  // ==========================================
  constructor() {
    effect(() => {
      if (this.isSubmitting()) {
        this.updatePaymentForm.disable({ emitEvent: false });
      } else {
        this.updatePaymentForm.enable({ emitEvent: false });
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

    if (this.updatePaymentForm.invalid) {
      this.updatePaymentForm.markAllAsTouched();
      return;
    }

    const paymentId = this.data?.payment?.id;

    if (!paymentId) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidIdMessage);
      return;
    }

    this.isSubmitting.set(true);
    const payload = this.updatePaymentForm.getRawValue();

    this.paymentService
      .updatePayment(paymentId, payload)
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