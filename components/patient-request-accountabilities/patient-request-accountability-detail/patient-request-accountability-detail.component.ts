import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

// Services, Models & Interfaces
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  fallbackValue: 'Não informado',
  currencyCode: 'BRL',
  currencyDisplay: 'symbol',
  currencyDigitsInfo: '1.2-2',
  dateFormat: 'dd/MM/yyyy',
} as const;

type PatientRequestAccountabilityDetailDialogData = {
  accountability?: PatientRequestAccountability;
};

@Component({
  selector: 'app-patient-request-accountability-detail',
  standalone: true,
  imports: [
    CommonModule,
    CurrencyPipe,
    DatePipe,
    MatDialogModule,
    MatButtonModule,
    MatCardModule,
  ],
  templateUrl: './patient-request-accountability-detail.component.html',
  styleUrl: './patient-request-accountability-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestAccountabilityDetailComponent {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestAccountabilityDetailDialogData | null>(
    MAT_DIALOG_DATA,
    { optional: true }
  );

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly fallbackValue = COMPONENT_CONFIG.fallbackValue;
  protected readonly currencyCode = COMPONENT_CONFIG.currencyCode;
  protected readonly currencyDisplay = COMPONENT_CONFIG.currencyDisplay;
  protected readonly currencyDigitsInfo = COMPONENT_CONFIG.currencyDigitsInfo;
  protected readonly dateFormat = COMPONENT_CONFIG.dateFormat;

  // ==========================================
  // Propriedades Computadas
  // ==========================================
  protected readonly accountability = computed<PatientRequestAccountability | null>(
    () => this.data?.accountability ?? null
  );

  protected readonly accountabilityDailies = computed(
    () => this.accountability()?.accountability_dailies ?? []
  );
}