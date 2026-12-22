// tfd/components/dashboard/issued-travels-data/issued-travels-top-destinations/issued-travels-top-destinations.ts
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';

// Gráficos
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartOptions, Plugin } from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';

// Angular Material
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// Serviços, modelos e utilitários
import { IbgeService } from '../../../../../core/services/ibge.service';
import { IssuedTravelsDestination } from '../../../../models/dashboard.model';
import { numberFormatter } from '../../shared/dashboard-chart.utils';

const BAR_COLOR = '#1E88E5';

/** Gráfico de barras horizontais: principais municípios de destino das passagens emitidas */
@Component({
  selector: 'app-issued-travels-top-destinations',
  standalone: true,
  imports: [BaseChartDirective, MatCardModule, MatProgressSpinnerModule],
  templateUrl: './issued-travels-top-destinations.html',
  styleUrl: '../chart-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IssuedTravelsTopDestinations {
  private readonly ibgeService = inject(IbgeService);

  readonly items = input.required<IssuedTravelsDestination[]>();

  /**
   * Nomes dos municípios, na mesma ordem dos itens (ex.: 'Recife/PE').
   * O IbgeService carrega a lista de municípios uma vez por sessão e reaproveita.
   * Se o IBGE não responder, mostra o próprio código no lugar do nome.
   * null enquanto carrega.
   */
  private readonly labels = toSignal(
    toObservable(this.items).pipe(
      switchMap((items) =>
        items.length
          ? forkJoin(
              items.map((item) =>
                this.ibgeService.getMunicipalityByCode(item.city_ibge_code).pipe(
                  map((m) => (m ? `${m.nome}/${m.uf}` : `Município ${item.city_ibge_code}`)),
                  catchError(() => of(`IBGE ${item.city_ibge_code}`))
                )
              )
            )
          : of<string[]>([])
      )
    ),
    { initialValue: null }
  );

  protected readonly isLoadingLabels = computed(() => this.labels() === null);
  protected readonly isEmpty = computed(() => this.items().length === 0);

  protected readonly chartPlugins: Plugin<'bar'>[] = [ChartDataLabels];

  protected readonly barChartData = computed<ChartConfiguration<'bar'>['data']>(() => ({
    labels: this.labels() ?? [],
    datasets: [
      {
        data: this.items().map((item) => item.total),
        label: 'Passagens emitidas',
        backgroundColor: BAR_COLOR,
        borderColor: BAR_COLOR,
        borderWidth: 1,
        borderRadius: 4,
        maxBarThickness: 22,
      },
    ],
  }));

  protected readonly barChartOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y', // barras horizontais
    layout: { padding: { right: 8 } },
    scales: {
      x: {
        beginAtZero: true,
        grace: '15%', // espaço para o valor ao lado da maior barra
        ticks: { precision: 0 },
      },
      y: {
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
        align: 'right',
        offset: 4,
        font: { size: 10, weight: 'bold' },
        formatter: (value: number) => numberFormatter.format(value),
      },
    },
  };
}