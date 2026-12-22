// tfd/components/dashboard/opinions-data/opinions-data.ts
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
import { OpinionsPoint } from '../../../models/dashboard.model';
import { formatMonth, numberFormatter } from '../shared/dashboard-chart.utils';

// ============================================================================
// CONFIGURAÇÃO DO GRÁFICO
// ============================================================================
/** Quantidade de meses exibidos (contando o mês atual) */
const MONTHS = 12;

// color: linha e pontos | area: preenchimento translúcido (as duas áreas se sobrepõem)
const SERIES = {
  medical: { label: 'Pareceres médicos favoráveis', color: '#1E88E5', area: 'rgba(30, 136, 229, 0.25)' },
  social: { label: 'Pareceres sociais favoráveis', color: '#8E24AA', area: 'rgba(142, 36, 170, 0.25)' },
} as const;

@Component({
  selector: 'app-opinions-data',
  standalone: true,
  imports: [BaseChartDirective, MatCardModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './opinions-data.html',
  styleUrl: './opinions-data.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpinionsData implements OnInit {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  private readonly dashboardService = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Estado Reativo
  // ==========================================
  private readonly points = signal<OpinionsPoint[]>([]);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly hasError = signal<boolean>(false);

  /** true quando todos os meses estão zerados (mostra aviso em vez do gráfico vazio) */
  protected readonly isEmpty = computed(() =>
    this.points().every((p) => !p.medical && !p.social)
  );

  // ==========================================
  // Gráfico
  // ==========================================
  protected readonly chartPlugins: Plugin<'line'>[] = [ChartDataLabels];

  protected readonly lineChartData = computed<ChartConfiguration<'line'>['data']>(() => {
    const points = this.points();

    // Gráfico de área: linha com o espaço até o eixo X preenchido (fill: 'origin')
    const area = (label: string, color: string, areaColor: string, data: number[]) => ({
      label,
      data,
      borderColor: color,
      backgroundColor: areaColor,
      pointBackgroundColor: color,
      pointBorderColor: '#ffffff',
      pointBorderWidth: 1,
      pointRadius: 3,
      pointHoverRadius: 5,
      borderWidth: 2,
      tension: 0.4,
      fill: 'origin' as const,
      datalabels: { color },
    });

    return {
      labels: points.map((p) => formatMonth(p.month)),
      datasets: [
        area(SERIES.medical.label, SERIES.medical.color, SERIES.medical.area, points.map((p) => p.medical)),
        area(SERIES.social.label, SERIES.social.color, SERIES.social.area, points.map((p) => p.social)),
      ],
    };
  });

  protected readonly lineChartOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false, // a altura vem do contêiner (.chart-container)
    interaction: { mode: 'index', intersect: false }, // tooltip mostra as 2 linhas do mês
    layout: { padding: { top: 8, left: 8, right: 8 } },
    scales: {
      y: {
        beginAtZero: true,
        grace: '15%', // espaço para os rótulos acima dos pontos
        ticks: { precision: 0 },
      },
      x: {
        grid: { display: false },
      },
    },
    plugins: {
      legend: {
        display: true,
        position: 'top',
        labels: { usePointStyle: true }, // marcador redondo na legenda, combinando com as áreas
      },
      tooltip: {
        callbacks: {
          label: (context) =>
            ` ${context.dataset.label}: ${numberFormatter.format(Number(context.raw))}`,
        },
      },
      datalabels: {
        anchor: 'end',
        align: 'top',
        offset: 4,
        font: { size: 9, weight: 'bold' },
        formatter: (value: number) => numberFormatter.format(value),
        // Não polui o gráfico com "0" nos meses sem parecer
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
      .getOpinions(MONTHS)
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