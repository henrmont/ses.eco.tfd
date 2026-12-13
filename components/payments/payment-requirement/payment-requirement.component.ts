import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';

// Core, Services & Models
import { Payment } from '../../../models/payment.model';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
type PaymentRequirementRecord = Payment & {
  sigadoc?: unknown;
  creditor?: unknown;
  document_number?: unknown;
};

const COMPONENT_CONFIG = {
  requirements: [
    { field: 'sigadoc', label: 'Número do Sigadoc' },
    { field: 'creditor', label: 'Registro do Credor (FIPLAN)' },
    { field: 'document_number', label: 'Número do documento' },
  ],
} as const satisfies {
  requirements: ReadonlyArray<{ field: keyof PaymentRequirementRecord; label: string }>;
};

type PaymentRequirementDialogData = {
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
  // Propriedades e Estado Reativo
  // ==========================================
  private readonly payment = computed<PaymentRequirementRecord | null>(
    () => this.data?.payment ?? null
  );

  protected readonly requirements = computed<RequirementItem[]>(() => {
    const payment = this.payment();
    if (!payment) {
      return [];
    }

    return COMPONENT_CONFIG.requirements.map(({ field, label }) => ({
      label,
      fulfilled: this.hasValue(payment[field]),
    }));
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