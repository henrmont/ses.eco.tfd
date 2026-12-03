import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';

// Models
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';

export type PatientRequestTravelRequirementDialogData = {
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
        label: 'Tipo de passagem',
        fulfilled: this.hasValue(travelItem.type),
      },
      {
        label: 'Origem',
        fulfilled: this.hasValue(travelItem.origin),
      },
      {
        label: 'Destino',
        fulfilled: this.hasValue(travelItem.destination),
      },
      {
        label: 'Data de ida ou data de volta',
        fulfilled:
          this.hasValue(travelItem.departure_date) || this.hasValue(travelItem.return_date),
      },
      {
        label: 'Descrição',
        fulfilled: this.hasValue(travelItem.description),
      },
      {
        label: 'Tem passageiros cadastrados',
        fulfilled: Array.isArray(travelItem.passengers) && travelItem.passengers.length > 0,
      },
      {
        label: 'Tem rotas cadastradas',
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