import { HttpErrorResponse } from '@angular/common/http';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import { CommonModule } from '@angular/common';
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
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';

// Core & Models (Padrão alias "as User")
import { LoadingComponent } from '../../../core/components/loading-component/loading-component';
import { Permission } from '../../../core/models/permission.model';
import { Role } from '../../../core/models/role.model';
import { MessageService } from '../../../core/services/message.service';
import { PatientCare } from '../../models/patient-care.model';
import { PatientRequest } from '../../models/patient-request.model';
import { TfdUser as User } from '../../models/user.model';

// Services
import { AuthService } from '../../services/auth.service';
import { PatientRequestCostAssistanceService } from '../../services/patient-request-cost-assistance.service';

// Dialog Components
import { PatientRequestCostAssistancesComponent } from '../../components/patient-request-cost-assistances/patient-request-cost-assistances/patient-request-cost-assistances.component';
import { PatientRequestArchiveComponent } from '../../components/patient-request-cost-assistances/patient-request-archive/patient-request-archive.component';
import { PatientRequestFinishBackComponent } from '../../components/patient-request-cost-assistances/patient-request-finish-back/patient-request-finish-back.component';
import { PatientRequestHaltedComponent } from '../../components/patient-request-cost-assistances/patient-request-halted/patient-request-halted.component';
import { PatientRequestHistoryComponent } from '../../components/patient-request-cost-assistances/patient-request-history/patient-request-history.component';
import { PatientRequestMoveFromOthersComponent } from '../../components/patient-request-cost-assistances/patient-request-move-from-others/patient-request-move-from-others.component';
import { PatientRequestProcessComponent } from '../../components/patient-request-cost-assistances/patient-request-process/patient-request-process.component';
import { PatientRequestRequirementComponent } from '../../components/patient-request-cost-assistances/patient-request-requirement/patient-request-requirement.component';
import { PatientRequestUndoComponent } from '../../components/patient-request-cost-assistances/patient-request-undo/patient-request-undo.component';
import { PatientRequestAttachmentsComponent } from '../../components/patient-requests/patient-request-attachments/patient-request-attachments.component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';

// ============================================================================
// CONFIGURAÇÃO DO MÓDULO
// ============================================================================
const PAGE_CONFIG = {
  channelName: 'tfd-cost-assistances-channel',
  updateEvent: 'update',
  permissionPrefix: 'tfd/',
  emptyValue: '-',
  pageSize: 8,
  patientNameMaxLength: 40,
  patientNamePrefixLength: 32,
  patientNameSuffixLength: 5,
  dialogs: {
    loadingHeight: '200px',
    defaultWidth: '400px',
    defaultHeight: 'auto',
    mediumWidth: '500px',
    attachmentsWidth: '600px',
    processWidth: '800px',
    detailWidth: '1000px',
    largeWidth: '1200px',
  },
  messages: {
    loadError: 'Erro ao carregar solicitações de ajuda de custo.',
  },
} as const;

type PatientRequestDialogData = {
  patient_request?: PatientRequest;
  patient_care?: PatientCare;
  roles?: Role[];
};

interface OwnerPatientRequestTableRow extends PatientRequest {
  name: string;
  cns: string;
}

interface OthersPatientRequestTableRow extends PatientRequest {
  name: string;
  cns: string;
  responsible: string;
}

@Component({
  selector: 'app-patient-request-cost-assistance-page',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatSortModule,
    MatTableModule,
    MatTabsModule,
    MatTooltipModule,
    NgxMaskPipe,
  ],
  providers: [provideNgxMask()],
  templateUrl: './patient-request-cost-assistances.page.html',
  styleUrl: './patient-request-cost-assistances.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestCostAssistancesPage implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly costAssistancesChannel = new BroadcastChannel(PAGE_CONFIG.channelName);

  // Injeção de Dependências
  private readonly costAssistanceService = inject(PatientRequestCostAssistanceService);
  private readonly authService = inject(AuthService);
  private readonly messageService = inject(MessageService);
  private readonly dialog = inject(MatDialog);
  private readonly overlay = inject(Overlay);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  // Queries Reativas da View
  private readonly ownerSort = viewChild<MatSort>('ownerSort');
  private readonly othersSort = viewChild<MatSort>('othersSort');
  private readonly ownerPaginator = viewChild<MatPaginator>('ownerPaginator');
  private readonly othersPaginator = viewChild<MatPaginator>('othersPaginator');

  // Estado e Controle Reativo
  private loadingDialog?: MatDialogRef<LoadingComponent>;
  private readonly currentUser = computed(
    () => (this.authService.currentUser?.() ?? this.authService.getCurrentUser?.()) as User | null
  );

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

  protected readonly displayedOwnerColumns: string[] = [
    'bookmark',
    'patient',
    'cns',
    'type',
    'consultation_date',
    'status',
    'actions',
  ];

  protected readonly displayedOthersColumns: string[] = [
    'patient',
    'cns',
    'type',
    'consultation_date',
    'responsible',
    'status',
    'actions',
  ];

  protected readonly ownerDataSource = new MatTableDataSource<OwnerPatientRequestTableRow>([]);
  protected readonly othersDataSource = new MatTableDataSource<OthersPatientRequestTableRow>([]);

  constructor() {
    this.configureDataSources();

    effect(
      () => {
        const ownerSort = this.ownerSort();
        const ownerPaginator = this.ownerPaginator();

        if (ownerSort) this.ownerDataSource.sort = ownerSort;
        if (ownerPaginator) this.ownerDataSource.paginator = ownerPaginator;

        const othersSort = this.othersSort();
        const othersPaginator = this.othersPaginator();

        if (othersSort) this.othersDataSource.sort = othersSort;
        if (othersPaginator) this.othersDataSource.paginator = othersPaginator;
      },
      { injector: this.injector }
    );
  }

  ngOnInit(): void {
    this.fetchPatientRequests(true);
    this.listenToBroadcastChannel();
  }

  ngOnDestroy(): void {
    this.costAssistancesChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis no Template
  // ==========================================
  protected applyOwnerFilter(event: Event): void {
    const filterValue = (event.target as HTMLInputElement).value;
    this.ownerDataSource.filter = filterValue.trim().toLowerCase();

    if (this.ownerDataSource.paginator) {
      this.ownerDataSource.paginator.firstPage();
    }
  }

  protected applyOthersFilter(event: Event): void {
    const filterValue = (event.target as HTMLInputElement).value;
    this.othersDataSource.filter = filterValue.trim().toLowerCase();

    if (this.othersDataSource.paginator) {
      this.othersDataSource.paginator.firstPage();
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

  protected checkStatus(patientRequest: PatientRequest): boolean {
    return Boolean(patientRequest.medical_status && patientRequest.social_status);
  }

  protected patientRequestHalted(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestHaltedComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.dialogs.defaultWidth
    );
  }

  protected patientRequestAttachments(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestAttachmentsComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.dialogs.attachmentsWidth,
      PAGE_CONFIG.dialogs.defaultHeight,
      false
    );
  }

  protected patientRequestUndo(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestUndoComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.dialogs.mediumWidth
    );
  }

  protected patientRequestCostAssistances(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestCostAssistancesComponent,
      { patient_request: patientRequest, roles: this.currentUser()?.roles },
      PAGE_CONFIG.dialogs.largeWidth
    );
  }

  protected patientRequestHistory(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestHistoryComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.dialogs.detailWidth,
      PAGE_CONFIG.dialogs.defaultHeight,
      false
    );
  }

  protected patientRequestDetail(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestDetailComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.dialogs.detailWidth,
      PAGE_CONFIG.dialogs.defaultHeight,
      false
    );
  }

  protected patientRequestMoveFromOthers(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestMoveFromOthersComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.dialogs.defaultWidth
    );
  }

  protected patientRequestFinishBack(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestFinishBackComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.dialogs.defaultWidth
    );
  }

  protected patientRequestProcessToPayment(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestProcessComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.dialogs.processWidth
    );
  }

  protected patientRequestArchive(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestArchiveComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.dialogs.defaultWidth
    );
  }

  protected patientRequestRequirement(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestRequirementComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.dialogs.mediumWidth
    );
  }

  // ==========================================
  // Métodos Privados
  // ==========================================
  private configureDataSources(): void {
    this.ownerDataSource.sortingDataAccessor = (item, property) => {
      switch (property) {
        case 'patient':
        case 'name':
          return item.name;
        case 'cns':
          return item.cns;
        case 'type':
          return item.type ?? '';
        case 'consultation_date':
          return item.consultation_date ?? '';
        default:
          return '';
      }
    };

    this.othersDataSource.sortingDataAccessor = (item, property) => {
      switch (property) {
        case 'patient':
        case 'name':
          return item.name;
        case 'cns':
          return item.cns;
        case 'type':
          return item.type ?? '';
        case 'consultation_date':
          return item.consultation_date ?? '';
        case 'responsible':
          return item.responsible;
        default:
          return '';
      }
    };
  }

  private fetchPatientRequests(showLoading = false): void {
    if (showLoading) this.openLoading();

    this.costAssistanceService
      .getPatientRequests()
      .pipe(
        finalize(() => {
          if (showLoading) {
            this.loadingDialog?.close();
          }
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: PatientRequest[]) => {
          const rawData = response ?? [];

          this.ownerDataSource.data = rawData
            .filter((req) => req.cost_assistance)
            .map((item) => this.mapOwnerPatientRequestRow(item));

          this.othersDataSource.data = rawData
            .filter((req) => !req.cost_assistance)
            .map((item) => this.mapOthersPatientRequestRow(item));
        },
        error: (err: HttpErrorResponse) => {
          this.ownerDataSource.data = [];
          this.othersDataSource.data = [];
          this.messageService.showMessage(
            err?.error?.message || PAGE_CONFIG.messages.loadError
          );
        },
      });
  }

  private listenToBroadcastChannel(): void {
    this.costAssistancesChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === PAGE_CONFIG.updateEvent) {
        this.fetchPatientRequests(false);
      }
    };
  }

  private mapOwnerPatientRequestRow(item: PatientRequest): OwnerPatientRequestTableRow {
    const rawName = item.report?.patient_care?.patient?.name?.trim() || PAGE_CONFIG.emptyValue;

    return {
      ...item,
      name: this.formatPatientName(rawName),
      cns: item.report?.patient_care?.patient?.cns || PAGE_CONFIG.emptyValue,
    };
  }

  private mapOthersPatientRequestRow(item: PatientRequest): OthersPatientRequestTableRow {
    const rawName = item.report?.patient_care?.patient?.name?.trim() || PAGE_CONFIG.emptyValue;
    const rawResponsible = item.owner_professional?.name?.trim() || PAGE_CONFIG.emptyValue;

    return {
      ...item,
      name: this.formatPatientName(rawName),
      cns: item.report?.patient_care?.patient?.cns || PAGE_CONFIG.emptyValue,
      responsible: this.formatResponsibleName(rawResponsible),
    };
  }

  private formatPatientName(name: string): string {
    if (!name || name === PAGE_CONFIG.emptyValue || name.length <= PAGE_CONFIG.patientNameMaxLength) {
      return name || PAGE_CONFIG.emptyValue;
    }
    return `${name.slice(0, PAGE_CONFIG.patientNamePrefixLength)} ...${name.slice(-PAGE_CONFIG.patientNameSuffixLength)}`;
  }

  private formatResponsibleName(name: string): string {
    if (!name || name === PAGE_CONFIG.emptyValue) return PAGE_CONFIG.emptyValue;
    const parts = name.split(/\s+/);
    return parts.length <= 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1]}`;
  }

  private openLoading(): void {
    this.loadingDialog = this.dialog.open(LoadingComponent, {
      height: PAGE_CONFIG.dialogs.loadingHeight,
      disableClose: true,
      autoFocus: false,
    });
  }

  private openDialog<T>(
    component: ComponentType<T>,
    data: PatientRequestDialogData,
    width: string = PAGE_CONFIG.dialogs.largeWidth,
    height: string = PAGE_CONFIG.dialogs.defaultHeight,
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
      .subscribe((result: unknown) => {
        if (result && requiresRefresh) {
          this.handleRequestsChange();
        }
      });
  }

  private handleRequestsChange(): void {
    this.fetchPatientRequests(false);
    this.costAssistancesChannel.postMessage(PAGE_CONFIG.updateEvent);
  }
}