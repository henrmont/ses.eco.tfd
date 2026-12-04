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
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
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

const COMPONENT_CONFIG = {
  channelName: 'tfd-payments-channel',
  updateEvent: 'update',
} as const;

export type PaymentUpdateDialogData = {
  payment?: Payment;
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
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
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
  private readonly dialogRef = inject(MatDialogRef<PaymentUpdateComponent>);
  private readonly fb = inject(FormBuilder);
  private readonly paymentService = inject(PaymentService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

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

  protected readonly updatePaymentForm: FormGroup = this.buildForm();

  // ==========================================
  // Construtor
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
    const paymentId = this.data?.payment?.id;

    if (!paymentId) {
      this.messageService.showMessage('Identificador do pagamento não encontrado.');
      return;
    }

    if (this.isSubmitting()) {
      return;
    }

    if (this.updatePaymentForm.invalid) {
      this.updatePaymentForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);

    this.paymentService
      .updatePayment(paymentId, this.updatePaymentForm.getRawValue())
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || 'Pagamento atualizado com sucesso!'
          );
          this.paymentsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
          this.dialogRef.close(true);
        },
        error: (err: { error?: { message?: string } }) => {
          const fallbackError = 'Ocorreu um erro ao atualizar o pagamento.';
          this.messageService.showMessage(err?.error?.message || fallbackError);
        },
      });
  }

  // ==========================================
  // Métodos Auxiliares Privados
  // ==========================================
  private buildForm(): FormGroup {
    const payment = this.data?.payment as
      | (Payment & {
          sigadoc?: string | null;
          creditor?: string | null;
          document_number?: string | null;
        })
      | undefined;

    return this.fb.group({
      sigadoc: [payment?.sigadoc ?? null, [Validators.required]],
      creditor: [payment?.creditor ?? null, [Validators.required]],
      document_number: [payment?.document_number ?? null, [Validators.required]],
    });
  }
}