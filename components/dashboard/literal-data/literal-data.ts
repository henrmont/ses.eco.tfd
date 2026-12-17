// tfd/components/dashboard/literal-data/literal-data.ts
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

// Angular Material
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// Serviços e Modelos
import { DashboardService } from '../../../services/dashboard.service';
import {
  DashboardCard,
  LiteralDataKey,
  LiteralDataMetric,
  MetricFormat,
} from '../../../models/dashboard.model';

// ============================================================================
// APRESENTAÇÃO DOS CARDS (título, ícone, cor e formato ficam no front;
// a API manda só os números). A ordem deste objeto é a ordem na tela.
// ============================================================================
const CARD_CONFIG: Record<
  LiteralDataKey,
  { title: string; icon: string; iconColor: string; format: MetricFormat }
> = {
  open_requests: {
    title: 'SOLICITAÇÕES EM ABERTO',
    icon: 'assignment',
    iconColor: 'rgb(178,102,255)',
    format: 'number',
  },
  completed_requests: {
    title: 'SOLICITAÇÕES REALIZADAS',
    icon: 'assignment_turned_in',
    iconColor: 'rgb(102,178,255)',
    format: 'number',
  },
  issued_tickets: {
    title: 'PASSAGENS EMITIDAS',
    icon: 'airplane_ticket',
    iconColor: 'rgb(255,125,51)',
    format: 'number',
  },
  cost_assistances: {
    title: 'AJUDA DE CUSTOS REALIZADAS',
    icon: 'volunteer_activism',
    iconColor: 'rgb(255,51,153)',
    format: 'number',
  },
  accountabilities: {
    title: 'PRESTAÇÃO DE CONTAS',
    icon: 'price_check',
    iconColor: 'rgb(178,102,255)',
    format: 'number',
  },
  total_daily_allowances: {
    title: 'TOTAL DE DIÁRIAS',
    icon: 'luggage',
    iconColor: 'rgb(102,178,255)',
    format: 'number',
  },
  paid_daily_allowances: {
    title: 'VALOR PAGO EM DIÁRIAS',
    icon: 'monetization_on',
    iconColor: 'rgb(255,125,51)',
    format: 'currency',
  },
  appointments: {
    title: 'ATENDIMENTOS REALIZADOS',
    icon: 'medical_information',
    iconColor: 'rgb(255,51,153)',
    format: 'number',
  },
};

const numberFormatter = new Intl.NumberFormat('pt-BR');
const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});
const percentFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});

@Component({
  selector: 'app-literal-data',
  standalone: true,
  imports: [CommonModule, MatCardModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './literal-data.html',
  styleUrl: './literal-data.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LiteralData implements OnInit {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  private readonly dashboardService = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Estado Reativo
  // ==========================================
  protected readonly dashboardCards = signal<DashboardCard[]>([]);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly hasError = signal<boolean>(false);

  // ==========================================
  // Ciclo de Vida
  // ==========================================
  ngOnInit(): void {
    this.load();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template
  // ==========================================
  protected load(): void {
    this.isLoading.set(true);
    this.hasError.set(false);

    this.dashboardService
      .getLiteralData()
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (metrics) => this.dashboardCards.set(this.toCards(metrics)),
        error: () => this.hasError.set(true),
      });
  }

  // ==========================================
  // Métodos Privados Auxiliares
  // ==========================================

  /** Converte os indicadores da API em cards, na ordem do CARD_CONFIG */
  private toCards(metrics: LiteralDataMetric[]): DashboardCard[] {
    const byKey = new Map(metrics.map((m) => [m.key, m]));

    return (Object.keys(CARD_CONFIG) as LiteralDataKey[])
      .filter((key) => byKey.has(key))
      .map((key) => {
        const metric = byKey.get(key)!;
        const config = CARD_CONFIG[key];
        const variation = this.calculateVariation(metric.current, metric.previous);

        return {
          key,
          title: config.title,
          icon: config.icon,
          iconColor: config.iconColor,
          value:
            config.format === 'currency'
              ? currencyFormatter.format(metric.current)
              : numberFormatter.format(metric.current),
          percentage: variation === null ? null : `${percentFormatter.format(variation)}%`,
          isUp: (variation ?? 0) >= 0,
        };
      });
  }

  /** Variação percentual em relação ao mês anterior (null se não houver base) */
  private calculateVariation(current: number, previous: number): number | null {
    if (!previous) return null;
    return ((current - previous) / previous) * 100;
  }
}