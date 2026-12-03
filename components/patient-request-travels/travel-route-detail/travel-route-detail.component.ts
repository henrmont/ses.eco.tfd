import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

// Enums & Models
import { TravelCompany } from '../../../enums/travel-company';
import { TravelRoute } from '../../../models/travel-route.model';

export type TravelRouteDetailDialogData = {
  route?: TravelRoute;
};

@Component({
  selector: 'app-travel-route-detail',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatIconModule,
  ],
  templateUrl: './travel-route-detail.component.html',
  styleUrl: './travel-route-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TravelRouteDetailComponent {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<TravelRouteDetailDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly route = computed<TravelRoute | null>(() => this.data?.route ?? null);

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  /**
   * Converte a chave do Enum vinda do banco (ex: "LATAM") no valor de exibição (ex: "LATAM Airlines").
   */
  protected getAirlineCompanyLabel(key?: string | null): string {
    if (!key) {
      return 'Não informada';
    }

    return TravelCompany[key as keyof typeof TravelCompany] ?? key;
  }
}