// tfd/components/dashboard/issued-travels-data/issued-travels-by-transportation/issued-travels-by-transportation.ts
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

// Gráficos
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartOptions } from 'chart.js';

// Angular Material
import { MatCardModule } from '@angular/material/card';

// Modelos e utilitários
import { IssuedTravelsByTransportation as TransportationItem } from '../../../../models/dashboard.model';
import { formatPercentage, numberFormatter } from '../../shared/dashboard-chart.utils';

/** Cor de cada meio de transporte (chave em minúsculas, sem acento) */
const TRANSPORTATION_COLORS: Record<string, string> = {
  aereo: '#1E88E5',
  terrestre: '#43A047',
  rodoviario: '#43A047',
};
/** Cores de reserva para meios de transporte não mapeados acima */
const FALLBACK_COLORS = ['#FB8C00', '#8E24AA', '#00897B', '#757575'];

function colorFor(transportation: string, index: number): string {
  const key = transportation
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  return TRANSPORTATION_COLORS[key] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

/** Gráfico de rosca: passagens emitidas por tipo (Aéreo / Terrestre) */
@Component({
  selector: 'app-issued-travels-by-transportation',
  standalone: true,
  imports: [BaseChartDirective, MatCardModule],
  templateUrl: './issued-travels-by-transportation.html',
  styleUrls: ['../chart-card.scss', './issued-travels-by-transportation.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IssuedTravelsByTransportation {
  readonly items = input.required<TransportationItem[]>();

  private readonly total = computed(() => this.items().reduce((sum, item) => sum + item.total, 0));

  protected readonly isEmpty = computed(() => this.total() === 0);

  /** Legenda ao lado da rosca: nome, quantidade e percentual */
  protected readonly legend = computed(() =>
    this.items().map((item, index) => ({
      label: item.transportation,
      color: colorFor(item.transportation, index),
      value: numberFormatter.format(item.total),
      percentage: formatPercentage(item.total, this.total()),
    }))
  );

  protected readonly doughnutChartData = computed<ChartConfiguration<'doughnut'>['data']>(() => ({
    labels: this.items().map((item) => item.transportation),
    datasets: [
      {
        data: this.items().map((item) => item.total),
        backgroundColor: this.items().map((item, index) => colorFor(item.transportation, index)),
        borderWidth: 2,
        borderColor: '#ffffff',
        hoverOffset: 6,
      },
    ],
  }));

  protected readonly doughnutChartOptions: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '65%',
    radius: '90%', // folga para o hoverOffset não cortar a rosca na borda do canvas
    layout: { padding: 4 },
    plugins: {
      // A legenda é montada no HTML, ao lado do gráfico
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => {
            const value = Number(context.raw);
            return ` ${numberFormatter.format(value)} (${formatPercentage(value, this.total())})`;
          },
        },
      },
    },
  };
}