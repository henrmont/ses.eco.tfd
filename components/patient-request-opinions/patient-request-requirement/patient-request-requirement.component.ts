import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';

// Core, Services & Models
import { PatientRequest } from '../../../models/patient-request.model';
import { OpinionAreaType } from '../../../services/patient-request-opinion.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  areaTypes: {
    medical: 'medical' as OpinionAreaType,
    social: 'social' as OpinionAreaType,
  },
  labels: {
    medicalApproved: 'Parecer médico favorável',
    socialApproved: 'Parecer social favorável',
  },
} as const;

interface PatientRequestRequirementDialogData {
  patient_request?: PatientRequest;
  type?: OpinionAreaType;
}

interface RequirementItem {
  label: string;
  fulfilled: boolean;
}

@Component({
  selector: 'app-patient-request-requirement',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatListModule,
  ],
  templateUrl: './patient-request-requirement.component.html',
  styleUrl: './patient-request-requirement.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestRequirementComponent {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestRequirementDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  private readonly rawData = computed<PatientRequest | null>(
    () => this.data?.patient_request ?? null
  );

  protected readonly requirements = computed<RequirementItem[]>(() => {
    const request = this.rawData();
    if (!request) {
      return [];
    }

    const areaType = this.data?.type;
    const items: RequirementItem[] = [];

    if (areaType === COMPONENT_CONFIG.areaTypes.medical) {
      items.push({
        label: COMPONENT_CONFIG.labels.medicalApproved,
        fulfilled: Boolean(request.medical && request.medical_status),
      });
    } else if (areaType === COMPONENT_CONFIG.areaTypes.social) {
      items.push({
        label: COMPONENT_CONFIG.labels.socialApproved,
        fulfilled: Boolean(request.social && request.social_status),
      });
    }

    return items;
  });
}