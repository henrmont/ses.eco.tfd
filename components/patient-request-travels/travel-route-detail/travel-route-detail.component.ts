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

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  dateTimeFormat: 'dd/MM/yyyy HH:mm',
  distanceDigitsInfo: '1.2-2',
  distanceUnit: 'km',
  fallbackLabel: 'Não informado',
  fallbackShortLabel: 'N/I',
  fallbackAirlineCompany: 'Não informada',
  fallbackDistance: '0,00 km',
  emptyRouteMessage: 'Nenhum dado de rota disponível.',
} as const;

type TravelRouteDetailDialogData = {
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
  protected readonly config = COMPONENT_CONFIG;
  protected readonly route = computed<TravelRoute | null>(() => this.data?.route ?? null);

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected formatText(value?: string | null, fallback: string = COMPONENT_CONFIG.fallbackLabel): string {
    return value?.trim() || fallback;
  }

  /**
   * Converte a chave do Enum vinda do banco (ex: "LATAM") no valor de exibição (ex: "LATAM Airlines").
   */
  protected getAirlineCompanyLabel(key?: string | null): string {
    const normalizedKey = key?.trim();
    if (!normalizedKey) {
      return COMPONENT_CONFIG.fallbackAirlineCompany;
    }

    return TravelCompany[normalizedKey as keyof typeof TravelCompany] ?? normalizedKey;
  }
}