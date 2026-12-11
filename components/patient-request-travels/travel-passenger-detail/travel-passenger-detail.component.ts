import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

// Third-Party Libraries
import { NgxMaskPipe } from 'ngx-mask';

// Enums & Models
import { TravelGender } from '../../../enums/travel-gender';
import { TravelPassenger } from '../../../models/travel-passenger.model';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  cpfMask: '000.000.000-00',
  currencyCode: 'BRL',
  currencyDisplay: 'symbol',
  currencyDigitsInfo: '1.2-2',
  fallbackLabel: 'Não informado',
  fallbackGender: 'Não informado',
  fallbackCurrency: 'R$ 0,00',
  fallbackDiscount: '0%',
  emptyPassengerMessage: 'Nenhum dado de passageiro disponível.',
  patientRelationLabel: 'PACIENTE',
  escortRelationLabel: 'ACOMPANHANTE',
  adultTypeLabel: 'Adulto (ADT)',
  childTypeLabel: 'Criança (CHD)',
} as const;

type TravelPassengerDetailDialogData = {
  passenger?: TravelPassenger;
};

type PassengerDetailSource = TravelPassenger & {
  patient?: { name?: string | null; document?: string | null } | null;
  escort?: { name?: string | null; document?: string | null } | null;
  name?: string | null;
};

@Component({
  selector: 'app-travel-passenger-detail',
  standalone: true,
  imports: [
    CurrencyPipe,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatIconModule,
    NgxMaskPipe,
  ],
  templateUrl: './travel-passenger-detail.component.html',
  styleUrl: './travel-passenger-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TravelPassengerDetailComponent {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<TravelPassengerDetailDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly config = COMPONENT_CONFIG;

  protected readonly passenger = computed<PassengerDetailSource | null>(
    () => (this.data?.passenger as PassengerDetailSource | undefined) ?? null
  );

  protected readonly passengerName = computed<string>(() => {
    const currentPassenger = this.passenger();
    if (!currentPassenger) {
      return COMPONENT_CONFIG.fallbackLabel;
    }

    return (
      currentPassenger.patient?.name?.trim() ||
      currentPassenger.escort?.name?.trim() ||
      currentPassenger.name?.trim() ||
      COMPONENT_CONFIG.fallbackLabel
    );
  });

  protected readonly passengerDocument = computed<string | null>(() => {
    const currentPassenger = this.passenger();
    return (
      currentPassenger?.patient?.document?.trim() ||
      currentPassenger?.escort?.document?.trim() ||
      null
    );
  });

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected formatText(value?: string | number | null): string {
    if (value === null || value === undefined) {
      return COMPONENT_CONFIG.fallbackLabel;
    }

    const normalized = String(value).trim();
    return normalized || COMPONENT_CONFIG.fallbackLabel;
  }

  /**
   * Converte a Key do Enum de Sexo vinda do banco (ex: "M") no Value de exibição (ex: "Masculino").
   */
  protected getGenderLabel(key?: string | null): string {
    const normalizedKey = key?.trim();
    if (!normalizedKey) {
      return COMPONENT_CONFIG.fallbackGender;
    }

    return TravelGender[normalizedKey as keyof typeof TravelGender] || normalizedKey;
  }

  /**
   * Converte a sigla do tipo de passageiro (ADT / CHD) para um rótulo legível.
   */
  protected getPassengerTypeLabel(type?: string | null): string {
    const normalizedType = type?.trim().toUpperCase();
    if (!normalizedType) {
      return COMPONENT_CONFIG.fallbackLabel;
    }

    switch (normalizedType) {
      case 'ADT':
        return COMPONENT_CONFIG.adultTypeLabel;
      case 'CHD':
        return COMPONENT_CONFIG.childTypeLabel;
      default:
        return type!.trim();
    }
  }
}