import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';

// Core, Services & Models
import { Payment } from '../../../models/payment.model';

export type PaymentRequirementDialogData = {
  payment?: Payment;
};

interface RequirementItem {
  label: string;
  fulfilled: boolean;
}

@Component({
  selector: 'app-payment-requirement',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatListModule,
  ],
  templateUrl: './payment-requirement.component.html',
  styleUrl: './payment-requirement.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentRequirementComponent {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PaymentRequirementDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  // ==========================================
  // Computed Properties (Consolidação de Dados)
  // ==========================================
  private readonly rawData = computed<Payment | null>(() => this.data?.payment ?? null);

  protected readonly requirements = computed<RequirementItem[]>(() => {
    const payment = this.rawData();
    if (!payment) {
      return [];
    }

    const paymentRecord = payment as Payment & {
      sigadoc?: unknown;
      creditor?: unknown;
      document_number?: unknown;
    };

    return [
      {
        label: 'Número do Sigadoc',
        fulfilled: this.hasValue(paymentRecord.sigadoc),
      },
      {
        label: 'Registro do Credor (FIPLAN)',
        fulfilled: this.hasValue(paymentRecord.creditor),
      },
      {
        label: 'Número do documento',
        fulfilled: this.hasValue(paymentRecord.document_number),
      },
    ];
  });

  // ==========================================
  // Métodos Auxiliares Privados
  // ==========================================
  private hasValue(value: unknown): boolean {
    if (value === null || value === undefined) {
      return false;
    }

    if (typeof value === 'string') {
      return value.trim() !== '';
    }

    if (typeof value === 'number') {
      return !Number.isNaN(value);
    }

    return true;
  }
}