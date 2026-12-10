import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';

// Models
import { PatientCare } from '../../../models/patient-care.model';

const COMPONENT_CONFIG = {
  requirementLabels: {
    maritalStatus: 'Estado civil',
    contactPhone: 'Telefone ou celular de contato',
    email: 'E-mail',
    motherName: 'Nome da mãe',
    city: 'Cidade',
    state: 'Estado (UF)',
    controlNumber: 'Número de controle',
    hasReports: 'Laudo cadastrado',
    cnsProof: 'Comprovante do CNS',
    documentAttachment: 'Documento anexado (CPF/Certidão)',
    addressProof: 'Comprovante de endereço anexado',
    sigadocAttachment: 'SigaDoc anexado',
  },
} as const;

type PatientRequirementDialogData = {
  patient_care?: PatientCare;
};

interface RequirementItem {
  label: string;
  fulfilled: boolean;
}

@Component({
  selector: 'app-patient-requirement',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatListModule,
  ],
  templateUrl: './patient-requirement.component.html',
  styleUrl: './patient-requirement.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequirementComponent {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequirementDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  private readonly patientCareState = signal<PatientCare | null>(
    this.data?.patient_care ?? null
  );

  protected readonly requirements = computed<RequirementItem[]>(() => {
    const care = this.patientCareState();
    if (!care) return [];

    const patient = care.patient;
    const patientInfo = patient?.patient_info;
    const labels = COMPONENT_CONFIG.requirementLabels;

    return [
      {
        label: labels.maritalStatus,
        fulfilled: this.hasValue(patient?.marital_status),
      },
      {
        label: labels.contactPhone,
        fulfilled: this.hasValue(patient?.phone) || this.hasValue(patient?.cell_phone),
      },
      {
        label: labels.email,
        fulfilled: this.hasValue(patient?.email),
      },
      {
        label: labels.motherName,
        fulfilled: this.hasValue(patient?.mother_name),
      },
      {
        label: labels.city,
        fulfilled: this.hasValue(patient?.city),
      },
      {
        label: labels.state,
        fulfilled: this.hasValue(patient?.state),
      },
      {
        label: labels.controlNumber,
        fulfilled: this.hasValue(patientInfo?.control_number),
      },
      {
        label: labels.hasReports,
        fulfilled: Boolean(care.has_reports),
      },
      {
        label: labels.cnsProof,
        fulfilled: patient?.file_cns_id != null,
      },
      {
        label: labels.documentAttachment,
        fulfilled: patient?.file_document_id != null,
      },
      {
        label: labels.addressProof,
        fulfilled: patient?.file_address_id != null,
      },
      {
        label: labels.sigadocAttachment,
        fulfilled: patientInfo?.file_sigadoc_id != null,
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