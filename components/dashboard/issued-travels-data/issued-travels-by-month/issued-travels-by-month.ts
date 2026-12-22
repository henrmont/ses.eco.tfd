// tfd/components/dashboard/issued-travels-data/issued-travels-by-month/issued-travels-by-month.ts
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

// Gráficos
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartOptions, Plugin } from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';

// Angular Material
import { MatCardModule } from '@angular/material/card';

// Modelos e utilitários
import { IssuedTravelsByMonthPoint } from '../../../../models/dashboard.model';
import { formatMonth, numberFormatter } from '../../shared/dashboard-chart.utils';

const LINE_COLOR = '#1E88E5';

/** Gráfico de linha: passagens emitidas por mês (últimos 12 meses) */
@Component({
  selector: 'app-issued-travels-by-month',
  standalone: true,
  imports: [BaseChartDirective, MatCardModule],
  templateUrl: './issued-travels-by-month.html',
  styleUrl: '../chart-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IssuedTravelsByMonth {
  readonly points = input.required<IssuedTravelsByMonthPoint[]>();

  protected readonly isEmpty = computed(() => this.points().every((p) => !p.total));

  protected readonly chartPlugins: Plugin<'line'>[] = [ChartDataLabels];

  protected readonly lineChartData = computed<ChartConfiguration<'line'>['data']>(() => ({
    labels: this.points().map((p) => formatMonth(p.month)),
    datasets: [
      {
        data: this.points().map((p) => p.total),
        label: 'Passagens emitidas',
        borderColor: LINE_COLOR,
        backgroundColor: LINE_COLOR,
        pointBackgroundColor: LINE_COLOR,
        pointRadius: 4,
        pointHoverRadius: 6,
        borderWidth: 2,
        tension: 0.3,
        fill: false,
      },
    ],
  }));

  protected readonly lineChartOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { top: 8, left: 8, right: 8 } },
    scales: {
      y: {
        beginAtZero: true,
        grace: '15%',
        ticks: { precision: 0 },
      },
      x: {
        grid: { display: false },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => ` ${numberFormatter.format(Number(context.raw))} passagens`,
        },
      },
      datalabels: {
        anchor: 'end',
        align: 'top',
        offset: 4,
        font: { size: 10, weight: 'bold' },
        formatter: (value: number) => numberFormatter.format(value),
      },
    },
  };
}