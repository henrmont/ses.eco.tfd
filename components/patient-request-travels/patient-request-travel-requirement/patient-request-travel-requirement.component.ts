import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';

// Models
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  typeLabel: 'Tipo de passagem',
  originLabel: 'Origem',
  destinationLabel: 'Destino',
  datesLabel: 'Data de ida ou data de volta',
  descriptionLabel: 'Descrição',
  passengersLabel: 'Tem passageiros cadastrados',
  routesLabel: 'Tem rotas cadastradas',
} as const;

type PatientRequestTravelRequirementDialogData = {
  travel?: PatientRequestTravel;
};

interface RequirementItem {
  label: string;
  fulfilled: boolean;
}

@Component({
  selector: 'app-patient-request-travel-requirement',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatListModule,
  ],
  templateUrl: './patient-request-travel-requirement.component.html',
  styleUrl: './patient-request-travel-requirement.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestTravelRequirementComponent {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestTravelRequirementDialogData | null>(
    MAT_DIALOG_DATA,
    { optional: true }
  );

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  private readonly travel = computed(() => this.data?.travel ?? null);

  protected readonly requirements = computed<RequirementItem[]>(() => {
    const travelItem = this.travel();
    if (!travelItem) {
      return [];
    }

    return [
      {
        label: COMPONENT_CONFIG.typeLabel,
        fulfilled: this.hasValue(travelItem.type),
      },
      {
        label: COMPONENT_CONFIG.originLabel,
        fulfilled: this.hasValue(travelItem.origin),
      },
      {
        label: COMPONENT_CONFIG.destinationLabel,
        fulfilled: this.hasValue(travelItem.destination),
      },
      {
        label: COMPONENT_CONFIG.datesLabel,
        fulfilled:
          this.hasValue(travelItem.departure_date) || this.hasValue(travelItem.return_date),
      },
      {
        label: COMPONENT_CONFIG.descriptionLabel,
        fulfilled: this.hasValue(travelItem.description),
      },
      {
        label: COMPONENT_CONFIG.passengersLabel,
        fulfilled: Array.isArray(travelItem.passengers) && travelItem.passengers.length > 0,
      },
      {
        label: COMPONENT_CONFIG.routesLabel,
        fulfilled: Array.isArray(travelItem.routes) && travelItem.routes.length > 0,
      },
    ];
  });

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private hasValue(value?: unknown): boolean {
    if (value == null) {
      return false;
    }
    if (typeof value === 'string') {
      return value.trim() !== '';
    }
    if (typeof value === 'number') {
      return !Number.isNaN(value);
    }
    return true;
  }
}