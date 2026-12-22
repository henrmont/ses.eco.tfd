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

// Serviços, modelos e utilitários
import { DashboardService } from '../../../services/dashboard.service';
import { CostAssistanceVsAccountabilityPoint } from '../../../models/dashboard.model';
import { formatMonth, numberFormatter } from '../shared/dashboard-chart.utils';

// ============================================================================
// CONFIGURAÇÃO DO GRÁFICO
// ============================================================================
/** Quantidade de meses exibidos (contando o mês atual) */
const MONTHS = 12;

const SERIES = {
  costAssistances: { label: 'Ajuda de custo realizada', color: '#1E88E5' },
  accountabilities: { label: 'Prestações de contas', color: '#43A047' },
  percentage: { label: '% Prestação de contas', color: '#1A237E' },
} as const;

/** Tipos do gráfico misto: barras (quantidades) + linha (percentual) */
type MixedChartType = 'bar' | 'line';

const percentFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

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
  /**
   * Tipo base do gráfico misto. Declarado como MixedChartType (e não o literal 'bar')
   * para o template tipar data/options/plugins de forma coerente com a linha.
   */
  protected readonly chartType: MixedChartType = 'bar';

  protected readonly chartPlugins: Plugin<MixedChartType>[] = [ChartDataLabels];

  protected readonly chartData = computed<ChartConfiguration<MixedChartType>['data']>(() => {
    const points = this.points();

    return {
      labels: points.map((p) => formatMonth(p.month)),
      datasets: [
        // Linha do percentual: desenhada por cima das barras, no eixo da direita
        {
          type: 'line',
          label: SERIES.percentage.label,
          data: points.map((p) => this.accountabilityPercentage(p)),
          yAxisID: 'yPercentage',
          order: 0,
          borderColor: SERIES.percentage.color,
          backgroundColor: SERIES.percentage.color,
          pointBackgroundColor: SERIES.percentage.color,
          pointRadius: 4,
          pointHoverRadius: 6,
          borderWidth: 2,
          tension: 0.3,
          spanGaps: true, // liga os pontos mesmo com meses sem ajuda de custo (sem percentual)
          datalabels: {
            align: 'top',
            anchor: 'end',
            offset: 6,
            color: SERIES.percentage.color,
            formatter: (value: number | null) =>
              value === null ? '' : `${percentFormatter.format(value)}%`,
          },
        },
        {
          type: 'bar',
          label: SERIES.costAssistances.label,
          data: points.map((p) => p.cost_assistances),
          yAxisID: 'y',
          order: 1,
          backgroundColor: SERIES.costAssistances.color,
          borderColor: SERIES.costAssistances.color,
          borderWidth: 1,
          maxBarThickness: 28,
          borderRadius: 4,
        },
        {
          type: 'bar',
          label: SERIES.accountabilities.label,
          data: points.map((p) => p.accountabilities),
          yAxisID: 'y',
          order: 1,
          backgroundColor: SERIES.accountabilities.color,
          borderColor: SERIES.accountabilities.color,
          borderWidth: 1,
          maxBarThickness: 28,
          borderRadius: 4,
        },
      ],
    };
  });

  protected readonly chartOptions: ChartOptions<MixedChartType> = {
    responsive: true,
    maintainAspectRatio: false, // a altura vem do contêiner (.chart-container)
    interaction: { mode: 'index', intersect: false }, // tooltip mostra as 3 séries do mês
    scales: {
      // Eixo da esquerda: quantidades (barras)
      y: {
        position: 'left',
        beginAtZero: true,
        grace: '20%', // espaço para os rótulos e para a linha passar por cima
        ticks: { precision: 0 },
      },
      // Eixo da direita: percentual (linha)
      yPercentage: {
        position: 'right',
        beginAtZero: true,
        suggestedMax: 100,
        grace: '15%',
        grid: { drawOnChartArea: false }, // só as linhas de grade do eixo da esquerda
        ticks: { callback: (value) => `${value}%` },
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
            const value = context.raw as number | null;
            if (context.dataset.yAxisID === 'yPercentage') {
              return value === null
                ? ` ${context.dataset.label}: sem ajuda de custo no mês`
                : ` ${context.dataset.label}: ${percentFormatter.format(value)}%`;
            }
            return ` ${context.dataset.label}: ${numberFormatter.format(Number(value))}`;
          },
        },
      },
      // Padrão para as barras (a linha tem a configuração própria no dataset)
      datalabels: {
        anchor: 'end',
        align: 'top',
        font: { size: 9, weight: 'bold' },
        // Não polui o gráfico com "0" em cima de barras vazias
        display: (context) => {
          const value = context.dataset.data[context.dataIndex];
          return value !== null && Number(value) > 0;
        },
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

  // ==========================================
  // Métodos Privados Auxiliares
  // ==========================================

  /**
   * Avanço da prestação de contas no mês: prestações / ajudas de custo × 100.
   * null quando não há ajuda de custo no mês (não dá para calcular o percentual).
   */
  private accountabilityPercentage(point: CostAssistanceVsAccountabilityPoint): number | null {
    if (!point.cost_assistances) return null;
    return (point.accountabilities / point.cost_assistances) * 100;
  }
}