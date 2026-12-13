import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';

// Core, Services & Models
import { MessageService } from '../../../../core/services/message.service';
import { Payment } from '../../../models/payment.model';
import { PaymentService } from '../../../services/payment.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  fallbackName: 'Não informado',
  fallbackCity: 'Não informada',
  fallbackState: 'Não informado',
  invalidIdMessage: 'Identificador do pagamento inválido.',
  copySuccessMessage: 'Memorando copiado para a área de transferência!',
  copyPlainTextSuccessMessage: 'Texto do memorando copiado!',
  downloadSuccessMessage: 'Download do PDF iniciado com sucesso!',
  downloadErrorMessage: 'Erro ao tentar realizar o download do memorando.',
  pdfMimeType: 'application/pdf',
  pdfFilePrefix: 'memorando_',
} as const;

const COPY_STYLES = {
  table:
    'border-collapse: collapse; width: 100%; border: 1px solid #000; background-color: transparent;',
  cell:
    'border: 1px solid #000000; padding: 6px 10px; text-align: center; font-family: Arial, sans-serif; font-size: 11pt; background-color: transparent;',
} as const;

type PaymentMemoDialogData = {
  payment?: Payment;
};

interface EscortPassenger {
  escort_id?: number | null;
  escort?: {
    name?: string | null;
  } | null;
}

interface DailyItem {
  amount?: number | null;
  daily_cost?: {
    name?: string | null;
    value?: number | null;
  } | null;
}

@Component({
  selector: 'app-payment-memo',
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
  ],
  templateUrl: './payment-memo.component.html',
  styleUrl: './payment-memo.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentMemoComponent {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PaymentMemoDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly paymentService = inject(PaymentService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Views e Elementos do Template
  // ==========================================
  private readonly memoContent = viewChild<ElementRef<HTMLElement>>('memoContent');

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly payment = computed(() => this.data?.payment ?? null);

  protected readonly patientName = computed<string>(
    () =>
      this.payment()?.patient_request?.report?.patient_care?.patient?.name?.trim() ||
      COMPONENT_CONFIG.fallbackName
  );

  protected readonly hospitalLocation = computed<string>(() => {
    const hospital = this.payment()?.patient_request?.hospital_unity;
    const city = hospital?.city?.trim() || COMPONENT_CONFIG.fallbackCity;
    const state = hospital?.state?.trim() || COMPONENT_CONFIG.fallbackState;
    return `${city} - ${state}`;
  });

  protected readonly escortNames = computed<string>(() => {
    const passengers = (
      this.payment() as { travel?: { passengers?: EscortPassenger[] } } | null
    )?.travel?.passengers;

    if (!Array.isArray(passengers) || passengers.length === 0) {
      return COMPONENT_CONFIG.fallbackName;
    }

    const names = passengers
      .filter((passenger) => Boolean(passenger?.escort && passenger?.escort_id))
      .map((passenger) => passenger.escort?.name?.trim())
      .filter((name): name is string => Boolean(name));

    return names.length > 0 ? names.join(', ') : COMPONENT_CONFIG.fallbackName;
  });

  protected readonly dailies = computed<DailyItem[]>(
    () => this.payment()?.cost_assistance?.cost_assistance_dailies ?? []
  );

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected calcDailyTotal(daily: DailyItem | null | undefined): number {
    const amount = daily?.amount ?? 0;
    const value = daily?.daily_cost?.value ?? 0;
    return amount * value;
  }

  /**
   * Copia o conteúdo do memorando mantendo a formatação rica de tabela (HTML)
   * e um fallback legível em texto puro.
   */
  protected onCopyText(): void {
    const contentElement = this.memoContent()?.nativeElement;
    if (!contentElement) {
      return;
    }

    // Clona o conteúdo para não afetar a interface
    const clone = contentElement.cloneNode(true) as HTMLElement;

    clone.querySelectorAll<HTMLElement>('*').forEach((el) => {
      el.style.backgroundColor = 'transparent';
    });

    clone.querySelectorAll<HTMLTableElement>('table').forEach((table) => {
      table.setAttribute('style', COPY_STYLES.table);
    });

    clone.querySelectorAll<HTMLTableCellElement>('th, td').forEach((cell) => {
      cell.setAttribute('style', COPY_STYLES.cell);
    });

    clone.querySelectorAll<HTMLTableCellElement>('th').forEach((header) => {
      header.style.fontWeight = 'bold';
    });

    // Container temporário fora da tela
    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-9999px';
    container.style.top = '0';
    container.appendChild(clone);
    document.body.appendChild(container);

    const range = document.createRange();
    range.selectNodeContents(container);

    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);

    try {
      const successful = document.execCommand('copy');
      if (successful) {
        this.messageService.showMessage(COMPONENT_CONFIG.copySuccessMessage);
      } else {
        this.copyPlainTextFallback(contentElement.innerText);
      }
    } catch {
      this.copyPlainTextFallback(contentElement.innerText);
    } finally {
      selection?.removeAllRanges();
      document.body.removeChild(container);
    }
  }

  protected downloadMemoPdf(): void {
    if (this.isSubmitting()) {
      return;
    }

    const paymentId = this.payment()?.id;

    if (!paymentId) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidIdMessage);
      return;
    }

    this.isSubmitting.set(true);

    this.paymentService
      .downloadMemoPdf(paymentId)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (blobData: Blob) => {
          const documentNumber = (this.payment() as { document_number?: string } | null)
            ?.document_number;
          this.triggerFileDownload(
            blobData,
            `${COMPONENT_CONFIG.pdfFilePrefix}${documentNumber || paymentId}.pdf`
          );
          this.messageService.showMessage(COMPONENT_CONFIG.downloadSuccessMessage);
        },
        error: (err: HttpErrorResponse) => {
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.downloadErrorMessage
          );
        },
      });
  }

  // ==========================================
  // Métodos Auxiliares Privados
  // ==========================================
  private triggerFileDownload(blobData: Blob, fileName: string): void {
    const file = new Blob([blobData], { type: COMPONENT_CONFIG.pdfMimeType });
    const fileURL = URL.createObjectURL(file);

    const anchor = document.createElement('a');
    anchor.href = fileURL;
    anchor.download = fileName;
    anchor.click();

    URL.revokeObjectURL(fileURL);
  }

  private copyPlainTextFallback(text: string): void {
    void navigator.clipboard?.writeText(text).then(() => {
      this.messageService.showMessage(COMPONENT_CONFIG.copyPlainTextSuccessMessage);
    });
  }
}