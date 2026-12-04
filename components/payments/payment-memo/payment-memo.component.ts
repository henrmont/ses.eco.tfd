import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

// Angular Material
import { MatButtonModule, MatIconButton } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';

// Services & Models
import { MessageService } from '../../../../core/services/message.service';
import { Payment } from '../../../models/payment.model';
import { PaymentService } from '../../../services/payment.service';

export type PaymentMemoDialogData = {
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
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatIconButton,
    MatCardModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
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

  // ==========================================
  // Métodos Auxiliares
  // ==========================================
  protected getEscortNames(data: PaymentMemoDialogData | null | undefined): string {
    const passengers = (data?.payment as { travel?: { passengers?: EscortPassenger[] } } | undefined)
      ?.travel?.passengers;

    if (!Array.isArray(passengers) || passengers.length === 0) {
      return 'Não informado';
    }

    const escortNames = passengers
      .filter((p) => Boolean(p?.escort && p?.escort_id))
      .map((p) => p.escort?.name)
      .filter((name): name is string => Boolean(name));

    return escortNames.length > 0 ? escortNames.join(', ') : 'Não informado';
  }

  protected calcDailyTotal(daily: DailyItem | null | undefined): number {
    const amount = daily?.amount ?? 0;
    const value = daily?.daily_cost?.value ?? 0;
    return amount * value;
  }

  // ==========================================
  // Ações do Template
  // ==========================================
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

    // Remove o background de todos os elementos e garante fundo transparente
    const allElements = clone.querySelectorAll<HTMLElement>('*');
    allElements.forEach((el) => {
      el.style.backgroundColor = 'transparent';
    });

    // Aplica estilos inline para a tabela
    const tables = clone.querySelectorAll<HTMLTableElement>('table');
    tables.forEach((table) => {
      table.setAttribute(
        'style',
        'border-collapse: collapse; width: 100%; border: 1px solid #000; background-color: transparent;'
      );
    });

    const cells = clone.querySelectorAll<HTMLTableCellElement>('th, td');
    cells.forEach((cell) => {
      cell.setAttribute(
        'style',
        'border: 1px solid #000000; padding: 6px 10px; text-align: center; font-family: Arial, sans-serif; font-size: 11pt; background-color: transparent;'
      );
    });

    const headers = clone.querySelectorAll<HTMLTableCellElement>('th');
    headers.forEach((header) => {
      header.style.fontWeight = 'bold';
      header.style.backgroundColor = 'transparent';
    });

    // Cria um container temporário fora da tela
    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-9999px';
    container.style.top = '0';
    container.appendChild(clone);
    document.body.appendChild(container);

    // Seleciona e executa a cópia
    const range = document.createRange();
    range.selectNodeContents(container);

    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }

    try {
      const successful = document.execCommand('copy');
      if (successful) {
        this.messageService.showMessage('Memorando copiado para a área de transferência!');
      } else {
        this.copyPlainTextFallback(contentElement.innerText);
      }
    } catch {
      this.copyPlainTextFallback(contentElement.innerText);
    } finally {
      if (selection) {
        selection.removeAllRanges();
      }
      document.body.removeChild(container);
    }
  }

  /**
   * Realiza o download do PDF do memorando.
   */
  protected downloadMemoPdf(): void {
    const paymentId = this.data?.payment?.id;

    if (!paymentId) {
      this.messageService.showMessage('Erro: Identificador do pagamento não encontrado.');
      return;
    }

    if (this.isSubmitting()) {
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
          const file = new Blob([blobData], { type: 'application/pdf' });
          const fileURL = URL.createObjectURL(file);

          const anchor = document.createElement('a');
          anchor.href = fileURL;
          const documentNumber = (this.data?.payment as { document_number?: string } | undefined)
            ?.document_number;
          anchor.download = `memorando_${documentNumber || paymentId}.pdf`;
          anchor.click();

          URL.revokeObjectURL(fileURL);
          this.messageService.showMessage('Download do PDF iniciado com sucesso!');
        },
        error: (err: { error?: { message?: string } }) => {
          const fallbackError = 'Erro ao tentar realizar o download do memorando.';
          this.messageService.showMessage(err?.error?.message || fallbackError);
        },
      });
  }

  // ==========================================
  // Métodos Auxiliares Privados
  // ==========================================
  private copyPlainTextFallback(text: string): void {
    void navigator.clipboard?.writeText(text).then(() => {
      this.messageService.showMessage('Texto do memorando copiado!');
    });
  }
}