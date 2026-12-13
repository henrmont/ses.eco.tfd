import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

// Services, Models & Interfaces
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  notInformedLabel: 'Não informado',
  patientLabel: 'Paciente',
  escortLabel: 'Acompanhante',
} as const;

type PatientRequestCostAssistanceDetailDialogData = {
  cost_assistance?: PatientRequestCostAssistance;
};

interface PassengerEntityWithFullName {
  name?: string;
  full_name?: string;
}

@Component({
  selector: 'app-patient-request-cost-assistance-detail',
  standalone: true,
  imports: [
    CommonModule,
    CurrencyPipe,
    DatePipe,
    MatDialogModule,
    MatButtonModule,
    MatCardModule,
  ],
  templateUrl: './patient-request-cost-assistance-detail.component.html',
  styleUrl: './patient-request-cost-assistance-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestCostAssistanceDetailComponent {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestCostAssistanceDetailDialogData | null>(
    MAT_DIALOG_DATA,
    { optional: true }
  );

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly costAssistance = computed<PatientRequestCostAssistance | null>(
    () => this.data?.cost_assistance ?? null
  );

  /**
   * Obtém o nome formatado do passageiro vinculado (Paciente ou Acompanhante).
   */
  protected readonly passengerName = computed<string>(() => {
    const passengerRelation = this.costAssistance()?.passenger;
    if (!passengerRelation) {
      return COMPONENT_CONFIG.notInformedLabel;
    }

    const isPatient = Boolean(passengerRelation.is_patient);
    const entity = (
      isPatient
        ? passengerRelation.patient || passengerRelation
        : passengerRelation.escort
    ) as PassengerEntityWithFullName | undefined;

    return entity?.name ?? entity?.full_name ?? COMPONENT_CONFIG.notInformedLabel;
  });

  /**
   * Obtém o rótulo do tipo/vínculo do passageiro (Paciente ou Acompanhante).
   */
  protected readonly passengerTypeLabel = computed<string | null>(() => {
    const passengerRelation = this.costAssistance()?.passenger;
    if (!passengerRelation) {
      return null;
    }

    return Boolean(passengerRelation.is_patient)
      ? COMPONENT_CONFIG.patientLabel
      : COMPONENT_CONFIG.escortLabel;
  });
}