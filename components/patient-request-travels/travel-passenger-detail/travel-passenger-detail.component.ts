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

export type TravelPassengerDetailDialogData = {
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
  protected readonly passenger = computed<PassengerDetailSource | null>(
    () => (this.data?.passenger as PassengerDetailSource | undefined) ?? null
  );

  protected readonly passengerName = computed<string>(() => {
    const currentPassenger = this.passenger();
    if (!currentPassenger) {
      return 'Não informado';
    }
    return (
      currentPassenger.patient?.name ??
      currentPassenger.escort?.name ??
      currentPassenger.name ??
      'Não informado'
    );
  });

  protected readonly passengerDocument = computed<string | null>(() => {
    const currentPassenger = this.passenger();
    return currentPassenger?.patient?.document ?? currentPassenger?.escort?.document ?? null;
  });

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  /**
   * Converte a Key do Enum de Sexo vinda do banco (ex: "M") no Value de exibição (ex: "Masculino").
   */
  protected getGenderLabel(key?: string | null): string {
    if (!key) {
      return 'Não informado';
    }
    return TravelGender[key as keyof typeof TravelGender] || key;
  }

  /**
   * Converte a sigla do tipo de passageiro (ADT / CHD) para um rótulo legível.
   */
  protected getPassengerTypeLabel(type?: string | null): string {
    if (!type) {
      return 'Não informado';
    }

    switch (type.toUpperCase()) {
      case 'ADT':
        return 'Adulto (ADT)';
      case 'CHD':
        return 'Criança (CHD)';
      default:
        return type;
    }
  }
}