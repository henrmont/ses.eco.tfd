import { HttpErrorResponse } from '@angular/common/http';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import { CommonModule, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  computed,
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

// Core, Enums, Models & Services
import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { TravelCompany } from '../../../enums/travel-company';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

// Dialog Components
import { PatientRequestTravelCreateComponent } from '../patient-request-travel-create/patient-request-travel-create.component';
import { PatientRequestTravelDeleteComponent } from '../patient-request-travel-delete/patient-request-travel-delete.component';
import { PatientRequestTravelDetailComponent } from '../patient-request-travel-detail/patient-request-travel-detail.component';
import { PatientRequestTravelRequirementComponent } from '../patient-request-travel-requirement/patient-request-travel-requirement.component';
import { PatientRequestTravelUpdateComponent } from '../patient-request-travel-update/patient-request-travel-update.component';
import { TravelPassengersComponent } from '../travel-passengers/travel-passengers.component';
import { TravelRoutesComponent } from '../travel-routes/travel-routes.component';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-travels-channel',
  updateEvent: 'update',
  notInformedLabel: 'Não informada',
  loadErrorMessage: 'Não foi possível carregar as passagens da solicitação.',
  defaultDialogWidth: '800px',
  defaultDialogHeight: 'auto',
  detailDialogWidth: '1000px',
  deleteDialogWidth: '400px',
  passengersDialogWidth: '1200px',
  routesDialogWidth: '1000px',
  requirementDialogWidth: '500px',
} as const;

type PatientRequestTravelDialogData = {
  travel?: PatientRequestTravel;
  patient_request?: PatientRequest;
  roles?: Role[];
};

@Component({
  selector: 'app-patient-request-travels',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTableModule,
    MatTooltipModule,
  ],
  templateUrl: './patient-request-travels.component.html',
  styleUrl: './patient-request-travels.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestTravelsComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly travelsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestTravelDialogData | null>(MAT_DIALOG_DATA, {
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
    'os',
    'type',
    'route',
    'company',
    'departure_date',
    'return_date',
    'status',
    'actions',
  ];
  protected readonly dataSource = new MatTableDataSource<PatientRequestTravel>([]);
  protected readonly isLoading = signal<boolean>(true);

  protected readonly patientRequest = computed(() => this.data?.patient_request ?? null);
  protected readonly patientRequestId = computed(() => this.patientRequest()?.id ?? null);
  protected readonly roles = computed(() => this.data?.roles ?? []);

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.setupBroadcastChannel();
    this.fetchTravels(true);
  }

  ngOnDestroy(): void {
    this.travelsChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected checkPermissions(permissionName: string): boolean {
    return !this.roles().some((role) =>
      role?.permissions?.some((p) => p?.name === permissionName)
    );
  }

  /**
   * Converte a Key do Enum vinda do banco (ex: "LATAM") no Value de exibição (ex: "LATAM Airlines").
   */
  protected getAirlineCompanyLabel(key?: string | null): string {
    const normalizedKey = key?.trim();
    if (!normalizedKey) {
      return COMPONENT_CONFIG.notInformedLabel;
    }

    return TravelCompany[normalizedKey as keyof typeof TravelCompany] || normalizedKey;
  }

  protected patientRequestTravelCreate(): void {
    this.openDialog(
      PatientRequestTravelCreateComponent,
      { patient_request: this.patientRequest() ?? undefined },
      COMPONENT_CONFIG.defaultDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected patientRequestTravelDetail(travel: PatientRequestTravel): void {
    this.openDialog(
      PatientRequestTravelDetailComponent,
      { travel },
      COMPONENT_CONFIG.detailDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      false
    );
  }

  protected patientRequestTravelUpdate(travel: PatientRequestTravel): void {
    this.openDialog(
      PatientRequestTravelUpdateComponent,
      { travel },
      COMPONENT_CONFIG.defaultDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected patientRequestTravelDelete(travel: PatientRequestTravel): void {
    this.openDialog(
      PatientRequestTravelDeleteComponent,
      { travel },
      COMPONENT_CONFIG.deleteDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected travelPassengers(travel: PatientRequestTravel): void {
    this.openDialog(
      TravelPassengersComponent,
      { travel },
      COMPONENT_CONFIG.passengersDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      false
    );
  }

  protected travelRoutes(travel: PatientRequestTravel): void {
    this.openDialog(
      TravelRoutesComponent,
      { travel },
      COMPONENT_CONFIG.routesDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      false
    );
  }

  protected patientRequestTravelRequirement(travel: PatientRequestTravel): void {
    this.openDialog(
      PatientRequestTravelRequirementComponent,
      { travel },
      COMPONENT_CONFIG.requirementDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private fetchTravels(showLoading = false): void {
    const requestId = this.patientRequestId();

    if (!requestId) {
      this.isLoading.set(false);
      return;
    }

    if (showLoading) {
      this.isLoading.set(true);
    }

    this.travelService
      .getTravels(requestId)
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: PatientRequestTravel[]) => {
          this.dataSource.data = response || [];
        },
        error: (err: HttpErrorResponse) => {
          this.dataSource.data = [];
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.loadErrorMessage
          );
        },
      });
  }

  private setupBroadcastChannel(): void {
    this.travelsChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === COMPONENT_CONFIG.updateEvent) {
        this.fetchTravels(false);
      }
    };
  }

  private openDialog<T>(
    component: ComponentType<T>,
    data: PatientRequestTravelDialogData,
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
          this.handleTravelChange();
        }
      });
  }

  private handleTravelChange(): void {
    this.fetchTravels(false);
    this.travelsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
  }
}