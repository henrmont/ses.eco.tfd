import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';

// Models
import { PatientEscort } from '../../../models/patient-escort.model';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  requirementLabels: {
    name: 'Nome Completo',
    relation: 'Grau de Parentesco / Relação',
    city: 'Cidade',
    state: 'Estado (UF)',
    fileCns: 'Comprovante do CNS',
    fileDocument: 'Documento Anexado (CPF/RG)',
    fileAddress: 'Comprovante de Endereço Anexado',
  },
} as const;

type PatientEscortRequirementDialogData = {
  patient_escort?: PatientEscort;
};

interface RequirementItem {
  label: string;
  fulfilled: boolean;
}

@Component({
  selector: 'app-patient-escort-requirement',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatListModule,
  ],
  templateUrl: './patient-escort-requirement.component.html',
  styleUrl: './patient-escort-requirement.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientEscortRequirementComponent {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientEscortRequirementDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly escort = computed<PatientEscort | null>(
    () => this.data?.patient_escort ?? null
  );

  protected readonly requirements = computed<RequirementItem[]>(() => {
    const escort = this.escort();
    if (!escort) return [];

    const { requirementLabels } = COMPONENT_CONFIG;

    return [
      {
        label: requirementLabels.name,
        fulfilled: this.hasValue(escort.name),
      },
      {
        label: requirementLabels.relation,
        fulfilled: this.hasValue(escort.relation),
      },
      {
        label: requirementLabels.city,
        fulfilled: this.hasValue(escort.city),
      },
      {
        label: requirementLabels.state,
        fulfilled: this.hasValue(escort.state),
      },
      {
        label: requirementLabels.fileCns,
        fulfilled: escort.file_cns_id != null,
      },
      {
        label: requirementLabels.fileDocument,
        fulfilled: escort.file_document_id != null,
      },
      {
        label: requirementLabels.fileAddress,
        fulfilled: escort.file_address_id != null,
      },
    ];
  });

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private hasValue(value?: unknown): boolean {
    if (value == null) return false;
    if (typeof value === 'string') return value.trim() !== '';
    if (typeof value === 'number') return !Number.isNaN(value);
    return true;
  }
}