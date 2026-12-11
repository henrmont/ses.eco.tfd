import { ComponentType, Overlay } from '@angular/cdk/overlay';
import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

// Third-Party Libraries
import { NgxMaskPipe } from 'ngx-mask';

// Enums, Models & Sub-Dialogs
import { TravelCompany } from '../../../enums/travel-company';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { TravelRoute } from '../../../models/travel-route.model';
import { TravelPassengerDetailComponent } from '../travel-passenger-detail/travel-passenger-detail.component';
import { TravelRouteDetailComponent } from '../travel-route-detail/travel-route-detail.component';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  subDialogWidth: '800px',
  subDialogHeight: 'auto',
  fallbackValue: 'Não informado',
  fallbackAirlineCompany: 'Não informada',
  fallbackDescription: 'Nenhuma descrição informada.',
} as const;

type PatientRequestTravelDetailDialogData = {
  travel?: PatientRequestTravel;
};

type TravelSubDialogData = {
  passenger?: TravelPassenger;
  route?: TravelRoute;
};

@Component({
  selector: 'app-patient-request-travel-detail',
  standalone: true,
  imports: [
    DatePipe,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatIconModule,
    MatTooltipModule,
    NgxMaskPipe,
  ],
  templateUrl: './patient-request-travel-detail.component.html',
  styleUrl: './patient-request-travel-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestTravelDetailComponent {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestTravelDetailDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialog = inject(MatDialog);
  private readonly overlay = inject(Overlay);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly travel = computed(() => this.data?.travel ?? null);
  protected readonly passengers = computed(() => this.travel()?.passengers ?? []);
  protected readonly routes = computed(() => this.travel()?.routes ?? []);

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected formatText(value?: string | null, fallback: string = COMPONENT_CONFIG.fallbackValue): string {
    return value?.trim() || fallback;
  }

  /**
   * Converte a Key do Enum vinda do banco (ex: "LATAM") no Value de exibição (ex: "LATAM Airlines").
   */
  protected getAirlineCompanyLabel(key?: string | null): string {
    const normalizedKey = key?.trim();
    if (!normalizedKey) {
      return COMPONENT_CONFIG.fallbackAirlineCompany;
    }

    return TravelCompany[normalizedKey as keyof typeof TravelCompany] || normalizedKey;
  }

  protected showPassengerDetail(passenger: TravelPassenger): void {
    if (!passenger) {
      return;
    }

    this.openSubDialog(
      TravelPassengerDetailComponent,
      { passenger },
      COMPONENT_CONFIG.subDialogWidth,
      COMPONENT_CONFIG.subDialogHeight
    );
  }

  protected showRouteDetail(route: TravelRoute): void {
    if (!route) {
      return;
    }

    this.openSubDialog(
      TravelRouteDetailComponent,
      { route },
      COMPONENT_CONFIG.subDialogWidth,
      COMPONENT_CONFIG.subDialogHeight
    );
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private openSubDialog<T>(
    component: ComponentType<T>,
    data: TravelSubDialogData,
    width: string = COMPONENT_CONFIG.subDialogWidth,
    height: string = COMPONENT_CONFIG.subDialogHeight
  ): void {
    this.dialog
      .open(component, {
        width,
        height,
        disableClose: true,
        autoFocus: false,
        scrollStrategy: this.overlay.scrollStrategies.noop(),
        data,
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }
}