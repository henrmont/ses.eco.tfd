// tfd/components/dashboard/requests-flow-data/requests-flow-data.ts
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
import { RequestsFlow } from '../../../models/dashboard.model';

// ============================================================================
// CONFIGURAÇÃO DO GRÁFICO (uma barra por etapa, na ordem do fluxo)
// ============================================================================
const STAGES: { key: keyof RequestsFlow; label: string; color: string }[] = [
  { key: 'total', label: 'Solicitações realizadas', color: '#1E88E5' },
  { key: 'approved', label: 'Aprovadas', color: '#43A047' },
  { key: 'open', label: 'Em aberto', color: '#E53935' },
  { key: 'finished', label: 'Finalizadas', color: '#1B5E20' },
];

const numberFormatter = new Intl.NumberFormat('pt-BR');
const percentFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

@Component({
  selector: 'app-requests-flow-data',
  standalone: true,
  imports: [BaseChartDirective, MatCardModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './requests-flow-data.html',
  styleUrl: './requests-flow-data.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequestsFlowData implements OnInit {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  private readonly dashboardService = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Estado Reativo
  // ==========================================
  private readonly flow = signal<RequestsFlow | null>(null);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly hasError = signal<boolean>(false);

  /** true quando não há nenhuma solicitação (mostra aviso em vez do gráfico vazio) */
  protected readonly isEmpty = computed(() => !this.flow()?.total);

  // ==========================================
  // Gráfico
  // ==========================================
  protected readonly chartPlugins: Plugin<'bar'>[] = [ChartDataLabels];

  protected readonly barChartData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const flow = this.flow();

    return {
      labels: STAGES.map((stage) => stage.label),
      datasets: [
        {
          data: STAGES.map((stage) => flow?.[stage.key] ?? 0),
          backgroundColor: STAGES.map((stage) => stage.color),
          borderColor: STAGES.map((stage) => stage.color),
          borderWidth: 1,
          maxBarThickness: 80,
          borderRadius: 5,
        },
      ],
    };
  });

  protected readonly barChartOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false, // a altura vem do contêiner (.chart-container)
    layout: {
      padding: { top: 8 },
    },
    scales: {
      y: {
        beginAtZero: true,
        grace: '15%', // espaço para o valor e o percentual em cima da barra mais alta
        ticks: { precision: 0 },
      },
      x: {
        grid: { display: false },
      },
    },
    plugins: {
      // Uma série só: as etapas já estão nos rótulos do eixo X
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => {
            const value = Number(context.raw);
            const percentage = this.percentageOfTotal(value);
            return context.dataIndex === 0
              ? ` ${numberFormatter.format(value)} solicitações`
              : ` ${numberFormatter.format(value)} (${percentage} do total)`;
          },
        },
      },
      datalabels: {
        anchor: 'end',
        align: 'top',
        textAlign: 'center',
        font: { size: 11, weight: 'bold' },
        // Valor + percentual em relação ao total (exceto na barra do próprio total)
        formatter: (value: number, context) => {
          const formatted = numberFormatter.format(value);
          return context.dataIndex === 0 ? formatted : `${formatted}\n${this.percentageOfTotal(value)}`;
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
      .getRequestsFlow()
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (flow) => this.flow.set(flow),
        error: () => this.hasError.set(true),
      });
  }

  // ==========================================
  // Métodos Privados Auxiliares
  // ==========================================

  /** Percentual do valor em relação ao total de solicitações (ex.: '62,2%') */
  private percentageOfTotal(value: number): string {
    const total = this.flow()?.total ?? 0;
    if (!total) return '0,0%';
    return `${percentFormatter.format((value / total) * 100)}%`;
  }
}