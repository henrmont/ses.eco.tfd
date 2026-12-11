import { HttpErrorResponse } from '@angular/common/http';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import { CommonModule, CurrencyPipe, PercentPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';

// Core, Models & Services
import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

// Modais do Contexto de Passageiros
import { TravelPassengerCreateComponent } from '../travel-passenger-create/travel-passenger-create.component';
import { TravelPassengerDeleteComponent } from '../travel-passenger-delete/travel-passenger-delete.component';
import { TravelPassengerDetailComponent } from '../travel-passenger-detail/travel-passenger-detail.component';
import { TravelPassengerUpdateComponent } from '../travel-passenger-update/travel-passenger-update.component';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-travels-channel',
  updateEvent: 'update',
  loadErrorMessage: 'Não foi possível carregar os passageiros da viagem.',
  defaultDialogWidth: '800px',
  defaultDialogHeight: 'auto',
  deleteDialogWidth: '400px',
  percentageDivisor: 100,
} as const;

type TravelPassengersDialogData = {
  travel?: PatientRequestTravel;
  passenger?: TravelPassenger;
  roles?: Role[];
  currentPassengers?: TravelPassenger[];
};

interface MappedTravelPassenger extends TravelPassenger {
  total: number;
}

@Component({
  selector: 'app-travel-passengers',
  standalone: true,
  imports: [
    CommonModule,
    CurrencyPipe,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTableModule,
    MatTooltipModule,
    PercentPipe,
  ],
  templateUrl: './travel-passengers.component.html',
  styleUrl: './travel-passengers.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TravelPassengersComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly travelsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<TravelPassengersDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialog = inject(MatDialog);
  private readonly overlay = inject(Overlay);
  private readonly travelService = inject(PatientRequestTravelService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly displayedColumns: readonly string[] = [
    'passenger',
    'is_patient',
    'tariff',
    'tax',
    'discount',
    'total',
    'actions',
  ];

  protected readonly passengersList = signal<TravelPassenger[]>([]);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly dataSource = new MatTableDataSource<MappedTravelPassenger>([]);

  protected readonly travelId = computed<number | null>(() => this.data?.travel?.id ?? null);
  protected readonly roles = computed<Role[]>(() => this.data?.roles ?? []);

  // Define dinamicamente as colunas do rodapé para garantir a reatividade ao adicionar/remover itens
  protected readonly footerColumns = computed<readonly string[]>(() =>
    this.passengersList().length > 0 ? this.displayedColumns : []
  );

  // Mapeia a lista calculando o valor total individual: (Tarifa + Taxa) - Desconto%
  protected readonly mappedPassengers = computed<MappedTravelPassenger[]>(() =>
    this.passengersList().map((item) => {
      const tariff = Number(item.tariff) || 0;
      const tax = Number(item.tax) || 0;
      const discountPercent = Number(item.discount) || 0;

      const baseAmount = tariff + tax;
      const discountAmount = baseAmount * (discountPercent / COMPONENT_CONFIG.percentageDivisor);
      const total = baseAmount - discountAmount;

      return {
        ...item,
        total,
      };
    })
  );

  // Calcula o valor total global exibido no rodapé/somatório
  protected readonly totalValue = computed<number>(() =>
    this.mappedPassengers().reduce((acc, item) => acc + item.total, 0)
  );

  // ==========================================
  // Construtor com a lógica reativa do Effect
  // ==========================================
  constructor() {
    effect(() => {
      this.dataSource.data = this.mappedPassengers();
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.setupBroadcastChannel();
    this.fetchPassengers(true);
  }

  ngOnDestroy(): void {
    try {
      this.travelsChannel.close();
    } catch {
      // Ignora falhas ao encerrar o canal
    }
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected checkPermissions(permissionName: string): boolean {
    return !this.roles().some((role) =>
      role?.permissions?.some((p) => p?.name === permissionName)
    );
  }

  protected travelPassengerCreate(): void {
    this.openDialog(
      TravelPassengerCreateComponent,
      {
        travel: this.data?.travel,
        currentPassengers: this.dataSource.data,
      },
      COMPONENT_CONFIG.defaultDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected travelPassengerDetail(passenger: TravelPassenger): void {
    this.openDialog(
      TravelPassengerDetailComponent,
      { passenger },
      COMPONENT_CONFIG.defaultDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      false
    );
  }

  protected travelPassengerUpdate(passenger: TravelPassenger): void {
    this.openDialog(
      TravelPassengerUpdateComponent,
      { passenger },
      COMPONENT_CONFIG.defaultDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected travelPassengerDelete(passenger: TravelPassenger): void {
    this.openDialog(
      TravelPassengerDeleteComponent,
      { passenger },
      COMPONENT_CONFIG.deleteDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private fetchPassengers(showLoading = false): void {
    const currentTravelId = this.travelId();

    if (!currentTravelId) {
      this.isLoading.set(false);
      return;
    }

    if (showLoading) {
      this.isLoading.set(true);
    }

    this.travelService
      .getPassengers(currentTravelId)
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: TravelPassenger[]) => {
          this.passengersList.set(response || []);
        },
        error: (err: HttpErrorResponse) => {
          this.passengersList.set([]);
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.loadErrorMessage
          );
        },
      });
  }

  private setupBroadcastChannel(): void {
    this.travelsChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === COMPONENT_CONFIG.updateEvent) {
        this.fetchPassengers(false);
      }
    };
  }

  private openDialog<T>(
    component: ComponentType<T>,
    data: TravelPassengersDialogData,
    width: string = COMPONENT_CONFIG.defaultDialogWidth,
    height: string = COMPONENT_CONFIG.defaultDialogHeight,
    requiresRefresh = true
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
      .subscribe((result) => {
        if (result && requiresRefresh) {
          this.handlePassengerChange();
        }
      });
  }

  private handlePassengerChange(): void {
    this.fetchPassengers(false);
    this.travelsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
  }
}