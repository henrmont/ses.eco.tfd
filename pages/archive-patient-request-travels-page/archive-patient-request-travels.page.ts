import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { NgxMaskPipe, provideNgxMask } from 'ngx-mask';

// Angular Material Modules
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';

// Core & Models (Padrão alias "as User")
import { LoadingComponent } from '../../../core/components/loading-component/loading-component';
import { Permission } from '../../../core/models/permission.model';
import { Role } from '../../../core/models/role.model';
import { PatientRequest } from '../../models/patient-request.model';
import { TfdUser as User } from '../../models/user.model';

// Services
import { AuthService } from '../../services/auth.service';
import { PatientRequestTravelService } from '../../services/patient-request-travel.service';

// Dialog Components
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequestMoveFromArchiveComponent } from '../../components/patient-request-travels/patient-request-move-from-archive/patient-request-move-from-archive.component';
import { PatientRequestRequirementComponent } from '../../components/patient-request-travels/patient-request-requirement/patient-request-requirement.component';

// ============================================================================
// CONFIGURAÇÃO DO MÓDULO (Único bloco a ajustar ao replicar para outro módulo)
// ============================================================================
const PAGE_CONFIG = {
  channelName: 'tfd-travels-channel',
  permissionPrefix: 'tfd/',
  pageSize: 8,
  patientNameMaxLength: 40,
  patientNamePrefixLength: 32,
  patientNameSuffixLength: 5,
  loadingDialogHeight: '200px',
  defaultDialogWidth: '1200px',
  defaultDialogHeight: 'auto',
  detailDialogHeight: '700px',
  moveDialogWidth: '400px',
  requirementDialogWidth: '500px',
} as const;

interface PatientRequestDialogData {
  patient_request?: PatientRequest;
}

interface ArchivePatientRequestTravelTableRow extends PatientRequest {
  name: string;
  cns: string;
  type: string;
  responsible: string;
}

@Component({
  selector: 'app-archive-patient-request-travels-page',
  standalone: true,
  imports: [
    MatBadgeModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatSortModule,
    MatTableModule,
    MatTooltipModule,
    NgxMaskPipe,
  ],
  providers: [provideNgxMask()],
  templateUrl: './archive-patient-request-travels.page.html',
  styleUrl: './archive-patient-request-travels.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArchivePatientRequestTravelsPage implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly travelsChannel = new BroadcastChannel(PAGE_CONFIG.channelName);

  // Injeção de Dependências
  private readonly travelService = inject(PatientRequestTravelService);
  private readonly authService = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly overlay = inject(Overlay);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  // Queries Reativas da View
  private readonly archiveSort = viewChild<MatSort>('archiveSort');
  private readonly archivePaginator = viewChild<MatPaginator>('archivePaginator');

  // Estado e Controle Reativo
  private loadingDialog?: MatDialogRef<LoadingComponent>;
  private readonly currentUser = computed(() => this.authService.currentUser() as User | null);

  private readonly userPermissions = computed<Set<string>>(() => {
    const roles = this.currentUser()?.roles || [];
    return new Set<string>(
      roles
        .flatMap((role: Role) => role.permissions || [])
        .map((perm: Permission) => perm.name?.trim().toLowerCase())
        .filter((name): name is string => Boolean(name))
    );
  });

  protected readonly pageSize = PAGE_CONFIG.pageSize;

  protected readonly displayedColumns: string[] = [
    'name',
    'cns',
    'type',
    'responsible',
    'status',
    'actions',
  ];

  protected readonly archivedDataSource = new MatTableDataSource<ArchivePatientRequestTravelTableRow>([]);

  constructor() {
    effect(
      () => {
        const archiveSort = this.archiveSort();
        const archivePaginator = this.archivePaginator();

        if (archiveSort) this.archivedDataSource.sort = archiveSort;
        if (archivePaginator) this.archivedDataSource.paginator = archivePaginator;
      },
      { injector: this.injector }
    );
  }

  ngOnInit(): void {
    this.fetchArchivePatientRequests(true);
    this.listenToBroadcastChannel();
  }

  ngOnDestroy(): void {
    this.loadingDialog?.close();
    this.travelsChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis no Template
  // ==========================================
  protected applyFilter(event: Event): void {
    const filterValue = (event.target as HTMLInputElement).value;
    this.archivedDataSource.filter = filterValue.trim().toLowerCase();

    if (this.archivedDataSource.paginator) {
      this.archivedDataSource.paginator.firstPage();
    }
  }

  /**
   * Retorna `true` quando o botão deve ficar DESABILITADO (`[disabled]="checkPermissions('...')"`)
   */
  protected checkPermissions(permissionName: string): boolean {
    const permissions = this.userPermissions();
    if (permissions.size === 0) return true;

    const target = permissionName.trim().toLowerCase();
    const hasPermission =
      permissions.has(target) ||
      permissions.has(`${PAGE_CONFIG.permissionPrefix}${target}`);

    return !hasPermission;
  }

  // Ações disparadas pelos botões da tabela
  protected patientRequestDetail(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestDetailComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.defaultDialogWidth,
      PAGE_CONFIG.detailDialogHeight,
      false
    );
  }

  protected patientRequestMoveFromArchive(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestMoveFromArchiveComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.moveDialogWidth
    );
  }

  protected patientRequestRequirement(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestRequirementComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.requirementDialogWidth
    );
  }

  // ==========================================
  // Métodos Privados
  // ==========================================
  private fetchArchivePatientRequests(showLoading = false): void {
    if (showLoading) this.openLoading();

    this.travelService
      .getArchivePatientRequests()
      .pipe(
        finalize(() => {
          if (showLoading && this.loadingDialog) {
            this.loadingDialog.close();
          }
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: PatientRequest[]) => {
          const rawData = response || [];
          this.archivedDataSource.data = rawData.map((item) => this.mapPatientRequestRow(item));
        },
        error: () => {
          this.archivedDataSource.data = [];
        },
      });
  }

  private listenToBroadcastChannel(): void {
    this.travelsChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === 'update') {
        this.fetchArchivePatientRequests(false);
      }
    };
  }

  private mapPatientRequestRow(item: PatientRequest): ArchivePatientRequestTravelTableRow {
    const rawName = item.report?.patient_care?.patient?.name?.trim() || '-';
    const rawResponsible = item.travel_professional?.name?.trim() || '-';

    return {
      ...item,
      name: this.formatPatientName(rawName),
      cns: item.report?.patient_care?.patient?.cns || '-',
      type: item.type || '-',
      responsible: this.formatResponsibleName(rawResponsible),
    };
  }

  private formatPatientName(name: string): string {
    if (name === '-' || name.length <= PAGE_CONFIG.patientNameMaxLength) {
      return name;
    }
    return `${name.slice(0, PAGE_CONFIG.patientNamePrefixLength)} ...${name.slice(-PAGE_CONFIG.patientNameSuffixLength)}`;
  }

  private formatResponsibleName(name: string): string {
    if (name === '-') return name;
    const parts = name.split(/\s+/);
    return parts.length <= 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1]}`;
  }

  private openLoading(): void {
    this.loadingDialog = this.dialog.open(LoadingComponent, {
      height: PAGE_CONFIG.loadingDialogHeight,
      disableClose: true,
      autoFocus: false,
    });
  }

  private openDialog<T>(
    component: ComponentType<T>,
    data: PatientRequestDialogData,
    width: string = PAGE_CONFIG.defaultDialogWidth,
    height: string = PAGE_CONFIG.defaultDialogHeight,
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
          this.handleRequestsChange();
        }
      });
  }

  private handleRequestsChange(): void {
    this.fetchArchivePatientRequests(false);
    this.travelsChannel.postMessage('update');
  }
}