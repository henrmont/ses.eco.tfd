import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';

// Core, Services & Models
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  creditorLabel: 'Credor (Paciente ou Acompanhante)',
  bankLabel: 'Banco',
  agencyLabel: 'Agência',
  accountLabel: 'Conta',
  dailiesLabel: 'Diárias cadastradas',
} as const;

type PatientRequestCostAssistanceRequirementDialogData = {
  cost_assistance?: PatientRequestCostAssistance;
};

interface RequirementItem {
  label: string;
  fulfilled: boolean;
}

@Component({
  selector: 'app-patient-request-cost-assistance-requirement',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatListModule,
  ],
  templateUrl: './patient-request-cost-assistance-requirement.component.html',
  styleUrl: './patient-request-cost-assistance-requirement.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestCostAssistanceRequirementComponent {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestCostAssistanceRequirementDialogData | null>(
    MAT_DIALOG_DATA,
    { optional: true }
  );

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  private readonly costAssistance = computed<PatientRequestCostAssistance | null>(
    () => this.data?.cost_assistance ?? null
  );

  protected readonly requirements = computed<RequirementItem[]>(() => {
    const costAssistance = this.costAssistance();
    if (!costAssistance) {
      return [];
    }

    return [
      {
        label: COMPONENT_CONFIG.creditorLabel,
        fulfilled: this.hasValue(costAssistance.passenger),
      },
      {
        label: COMPONENT_CONFIG.bankLabel,
        fulfilled: this.hasValue(costAssistance.bank),
      },
      {
        label: COMPONENT_CONFIG.agencyLabel,
        fulfilled: this.hasValue(costAssistance.agency),
      },
      {
        label: COMPONENT_CONFIG.accountLabel,
        fulfilled: this.hasValue(costAssistance.account),
      },
      {
        label: COMPONENT_CONFIG.dailiesLabel,
        fulfilled:
          Array.isArray(costAssistance.cost_assistance_dailies) &&
          costAssistance.cost_assistance_dailies.length > 0,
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