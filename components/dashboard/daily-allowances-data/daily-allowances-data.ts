// tfd/components/dashboard/daily-allowances-data/daily-allowances-data.ts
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

// Serviços, modelos e utilitários
import { DashboardService } from '../../../services/dashboard.service';
import { DailyAllowancesPoint } from '../../../models/dashboard.model';
import {
  compactCurrencyFormatter,
  currencyFormatter,
  formatMonth,
  numberFormatter,
} from '../shared/dashboard-chart.utils';

// ============================================================================
// CONFIGURAÇÃO DO GRÁFICO
// ============================================================================
/** Quantidade de meses exibidos (contando o mês atual) */
const MONTHS = 12;

const SERIES = {
  costAssistanceDailies: { label: 'Diárias — ajuda de custo', color: '#1565C0' },
  accountabilityDailies: { label: 'Diárias — prestação de contas', color: '#26A69A' },
  costAssistanceValue: { label: 'Valor pago — ajuda de custo (R$)', color: '#43A047' },
  accountabilityValue: { label: 'Valor — prestação de contas (R$)', color: '#FB8C00' },
} as const;

/** Tipos do gráfico misto: barras (quantidade de diárias) + linhas (valores em R$) */
type MixedChartType = 'bar' | 'line';

@Component({
  selector: 'app-daily-allowances-data',
  standalone: true,
  imports: [BaseChartDirective, MatCardModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './daily-allowances-data.html',
  styleUrl: './daily-allowances-data.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyAllowancesData implements OnInit {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  private readonly dashboardService = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Estado Reativo
  // ==========================================
  private readonly points = signal<DailyAllowancesPoint[]>([]);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly hasError = signal<boolean>(false);

  /** true quando todos os meses estão zerados (mostra aviso em vez do gráfico vazio) */
  protected readonly isEmpty = computed(() =>
    this.points().every((p) => !p.cost_assistance_dailies && !p.accountability_dailies)
  );

  // ==========================================
  // Gráfico
  // ==========================================
  /** Tipo base do gráfico misto (tipado para o template aceitar as linhas) */
  protected readonly chartType: MixedChartType = 'bar';

  protected readonly chartPlugins: Plugin<MixedChartType>[] = [ChartDataLabels];

  protected readonly chartData = computed<ChartConfiguration<MixedChartType>['data']>(() => {
    const points = this.points();

    const line = (label: string, color: string, data: number[]) => ({
      type: 'line' as const,
      label,
      data,
      yAxisID: 'yValue',
      order: 0, // linhas por cima das barras
      borderColor: color,
      backgroundColor: color,
      pointBackgroundColor: color,
      pointRadius: 3,
      pointHoverRadius: 5,
      borderWidth: 2,
      tension: 0.3,
      datalabels: { display: false }, // valores em R$ ficam no tooltip (evita poluir o gráfico)
    });

    const bar = (label: string, color: string, data: number[]) => ({
      type: 'bar' as const,
      label,
      data,
      yAxisID: 'y',
      order: 1,
      backgroundColor: color,
      borderColor: color,
      borderWidth: 1,
      maxBarThickness: 28,
      borderRadius: 4,
    });

    return {
      labels: points.map((p) => formatMonth(p.month)),
      datasets: [
        line(
          SERIES.costAssistanceValue.label,
          SERIES.costAssistanceValue.color,
          points.map((p) => p.cost_assistance_value)
        ),
        line(
          SERIES.accountabilityValue.label,
          SERIES.accountabilityValue.color,
          points.map((p) => p.accountability_value)
        ),
        bar(
          SERIES.costAssistanceDailies.label,
          SERIES.costAssistanceDailies.color,
          points.map((p) => p.cost_assistance_dailies)
        ),
        bar(
          SERIES.accountabilityDailies.label,
          SERIES.accountabilityDailies.color,
          points.map((p) => p.accountability_dailies)
        ),
      ],
    };
  });

  protected readonly chartOptions: ChartOptions<MixedChartType> = {
    responsive: true,
    maintainAspectRatio: false, // a altura vem do contêiner (.chart-container)
    interaction: { mode: 'index', intersect: false }, // tooltip mostra as 4 séries do mês
    scales: {
      // Eixo da esquerda: quantidade de diárias (barras)
      y: {
        position: 'left',
        beginAtZero: true,
        grace: '15%',
        ticks: { precision: 0 },
      },
      // Eixo da direita: valores em R$ (linhas)
      yValue: {
        position: 'right',
        beginAtZero: true,
        grace: '15%',
        grid: { drawOnChartArea: false }, // só as linhas de grade do eixo da esquerda
        ticks: { callback: (value) => compactCurrencyFormatter.format(Number(value)) },
      },
      x: {
        grid: { display: false },
      },
    },
    plugins: {
      legend: {
        display: true,
        position: 'top',
      },
      tooltip: {
        callbacks: {
          label: (context) => {
            const value = Number(context.raw);
            const formatted =
              context.dataset.yAxisID === 'yValue'
                ? currencyFormatter.format(value)
                : `${numberFormatter.format(value)} diárias`;
            return ` ${context.dataset.label}: ${formatted}`;
          },
        },
      },
      // Quantidade em cima das barras (as linhas desligam no próprio dataset)
      datalabels: {
        anchor: 'end',
        align: 'top',
        font: { size: 9, weight: 'bold' },
        formatter: (value: number) => numberFormatter.format(value),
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
      .getDailyAllowances(MONTHS)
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