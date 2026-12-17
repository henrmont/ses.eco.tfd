// tfd/components/dashboard/cost-assistance-vs-accountability-data/cost-assistance-vs-accountability-data.ts
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

// Gráficos
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartOptions, Plugin } from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';

// Angular Material
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// Serviços e Modelos
import { DashboardService } from '../../../services/dashboard.service';
import { CostAssistanceVsAccountabilityPoint } from '../../../models/dashboard.model';

// ============================================================================
// CONFIGURAÇÃO DO GRÁFICO
// ============================================================================
/** Quantidade de meses exibidos (contando o mês atual) */
const MONTHS = 6;

const SERIES = {
  costAssistances: { label: 'Ajuda de Custo', color: '#36A2EB' },
  accountabilities: { label: 'Prestação de Contas', color: '#FF6384' },
} as const;

/** 'YYYY-MM' -> 'Dez/26' */
const MONTH_NAMES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
function formatMonth(month: string): string {
  const [year, monthNumber] = month.split('-');
  return `${MONTH_NAMES[Number(monthNumber) - 1] ?? monthNumber}/${year.slice(-2)}`;
}

@Component({
  selector: 'app-cost-assistance-vs-accountability-data',
  standalone: true,
  imports: [BaseChartDirective, MatCardModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './cost-assistance-vs-accountability-data.html',
  styleUrl: './cost-assistance-vs-accountability-data.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CostAssistanceVsAccountabilityData implements OnInit {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  private readonly dashboardService = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Estado Reativo
  // ==========================================
  private readonly points = signal<CostAssistanceVsAccountabilityPoint[]>([]);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly hasError = signal<boolean>(false);

  /** true quando todos os meses estão zerados (mostra aviso em vez do gráfico vazio) */
  protected readonly isEmpty = computed(() =>
    this.points().every((p) => !p.cost_assistances && !p.accountabilities)
  );

  // ==========================================
  // Gráfico
  // ==========================================
  protected readonly chartPlugins: Plugin<'bar'>[] = [ChartDataLabels];

  protected readonly barChartData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const points = this.points();

    return {
      labels: points.map((p) => formatMonth(p.month)),
      datasets: [
        {
          data: points.map((p) => p.cost_assistances),
          label: SERIES.costAssistances.label,
          backgroundColor: SERIES.costAssistances.color,
          borderColor: SERIES.costAssistances.color,
          borderWidth: 1,
          maxBarThickness: 40,
          borderRadius: 5,
        },
        {
          data: points.map((p) => p.accountabilities),
          label: SERIES.accountabilities.label,
          backgroundColor: SERIES.accountabilities.color,
          borderColor: SERIES.accountabilities.color,
          borderWidth: 1,
          maxBarThickness: 40,
          borderRadius: 5,
        },
      ],
    };
  });

  protected readonly barChartOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false, // a altura vem do contêiner (.chart-container)
    scales: {
      y: {
        beginAtZero: true,
        grace: '10%', // espaço para o rótulo da barra mais alta
        ticks: { precision: 0 },
      },
    },
    plugins: {
      legend: {
        display: true,
        position: 'top',
      },
      datalabels: {
        anchor: 'end',
        align: 'top',
        font: { size: 10, weight: 'bold' },
        // Não polui o gráfico com "0" em cima de barras vazias
        display: (context) => Number(context.dataset.data[context.dataIndex]) > 0,
      },
    },
  };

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
      .getCostAssistanceVsAccountability(MONTHS)
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (points) => this.points.set(points),
        error: () => this.hasError.set(true),
      });
  }
}