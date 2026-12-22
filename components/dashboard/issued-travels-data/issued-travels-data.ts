// tfd/components/dashboard/issued-travels-data/issued-travels-data.ts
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
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// Serviços e Modelos
import { DashboardService } from '../../../services/dashboard.service';
import { IssuedTravels } from '../../../models/dashboard.model';

// Gráficos do bloco
import { IssuedTravelsByMonth } from './issued-travels-by-month/issued-travels-by-month';
import { IssuedTravelsByTransportation } from './issued-travels-by-transportation/issued-travels-by-transportation';
import { IssuedTravelsTopDestinations } from './issued-travels-top-destinations/issued-travels-top-destinations';

/**
 * Bloco "Passagens emitidas": busca os 3 datasets em uma única chamada e
 * distribui para os 3 gráficos.
 * Disposição: 1ª linha = por mês (largura toda); 2ª linha = por tipo | destinos.
 */
@Component({
  selector: 'app-issued-travels-data',
  standalone: true,
  imports: [
    MatIconModule,
    MatProgressSpinnerModule,
    IssuedTravelsByMonth,
    IssuedTravelsByTransportation,
    IssuedTravelsTopDestinations,
  ],
  templateUrl: './issued-travels-data.html',
  styleUrl: './issued-travels-data.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IssuedTravelsData implements OnInit {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  private readonly dashboardService = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Estado Reativo
  // ==========================================
  protected readonly data = signal<IssuedTravels | null>(null);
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
      .getIssuedTravels()
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (data) => this.data.set(data),
        error: () => this.hasError.set(true),
      });
  }
}