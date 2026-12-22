// tfd/components/dashboard/specialties-data/specialties-data.ts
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
import { SpecialtyItem } from '../../../models/dashboard.model';
import { numberFormatter } from '../shared/dashboard-chart.utils';
import { Specialty } from '../../../enums/specialties';

const BAR_COLOR = '#00897B';

/** Gráfico de barras horizontais: as 10 especialidades mais requisitadas */
@Component({
  selector: 'app-specialties-data',
  standalone: true,
  imports: [BaseChartDirective, MatCardModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './specialties-data.html',
  styleUrl: './specialties-data.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpecialtiesData implements OnInit {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  private readonly dashboardService = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Estado Reativo
  // ==========================================
  private readonly items = signal<SpecialtyItem[]>([]);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly hasError = signal<boolean>(false);

  protected readonly isEmpty = computed(() => this.items().length === 0);

  // ==========================================
  // Gráfico
  // ==========================================
  protected readonly chartPlugins: Plugin<'bar'>[] = [ChartDataLabels];

  protected readonly barChartData = computed<ChartConfiguration<'bar'>['data']>(() => ({
    labels: this.items().map((item) => Specialty[item.specialty as keyof typeof Specialty] ?? item.specialty),
    datasets: [
      {
        data: this.items().map((item) => item.total),
        label: 'Atendimentos',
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
    maintainAspectRatio: false, // a altura vem do contêiner (.chart-container)
    indexAxis: 'y', // barras horizontais
    layout: { padding: { right: 8 } },
    scales: {
      x: {
        beginAtZero: true,
        grace: '10%', // espaço para o valor ao lado da maior barra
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
          label: (context) => ` ${numberFormatter.format(Number(context.raw))} atendimentos`,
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
      .getSpecialties()
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (items) => this.items.set(items),
        error: () => this.hasError.set(true),
      });
  }
}