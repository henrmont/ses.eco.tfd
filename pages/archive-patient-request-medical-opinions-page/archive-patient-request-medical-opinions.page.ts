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
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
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
import { MessageService } from '../../../core/services/message.service';
import { PatientRequest } from '../../models/patient-request.model';
import { TfdUser as User } from '../../models/user.model';

// Services
import { AuthService } from '../../services/auth.service';
import {
  OpinionAreaType,
  PatientRequestOpinionService,
} from '../../services/patient-request-opinion.service';

// Dialog Components
import { PatientRequestMoveFromArchiveComponent } from '../../components/patient-request-opinions/patient-request-move-from-archive/patient-request-move-from-archive.component';
import { PatientRequestRequirementComponent } from '../../components/patient-request-opinions/patient-request-requirement/patient-request-requirement.component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';

// ============================================================================
// CONFIGURAÇÃO DO MÓDULO
// ============================================================================
const PAGE_CONFIG = {
  opinionType: 'medical' as OpinionAreaType,
  channelName: 'tfd-opinions-channel',
  updateEvent: 'update',
  permissionPrefix: 'tfd/',
  emptyValue: '-',
  pageSize: 8,
  patientNameMaxLength: 40,
  patientNamePrefixLength: 32,
  patientNameSuffixLength: 5,
  documentTypeCpf: 'CPF',
  masks: {
    cns: '000 0000 0000 0000',
    cpf: '000.000.000-00',
    rg: '000000 00 00 0000 0 00000 000 0000000 00',
  },
  dialogs: {
    loadingHeight: '200px',
    defaultWidth: '400px',
    defaultHeight: 'auto',
    mediumWidth: '500px',
    detailWidth: '1000px',
    largeWidth: '1200px',
    largeHeight: '700px',
  },
  messages: {
    loadError: 'Erro ao carregar solicitações arquivadas de parecer médico.',
  },
} as const;

interface ArchivePatientRequestMedicalOpinionsTableRow extends PatientRequest {
  name: string;
  cns: string;
  document: string;
  document_type: string;
  responsible: string;
  fullResponsible: string;
}

interface PatientRequestDialogData {
  patient_request?: PatientRequest;
  type?: OpinionAreaType;
  permissions?: Role[];
}

@Component({
  selector: 'app-archive-patient-request-medical-opinions-page',
  standalone: true,
  imports: [
    CommonModule,
    MatBadgeModule,
    MatButtonModule,
    MatDialogModule,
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
  templateUrl: './archive-patient-request-medical-opinions.page.html',
  styleUrl: './archive-patient-request-medical-opinions.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArchivePatientRequestMedicalOpinionsPage implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly opinionsChannel = new BroadcastChannel(PAGE_CONFIG.channelName);

  // Injeção de Dependências
  private readonly opinionService = inject(PatientRequestOpinionService);
  private readonly authService = inject(AuthService);
  private readonly messageService = inject(MessageService);
  private readonly dialog = inject(MatDialog);
  private readonly overlay = inject(Overlay);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  // Queries Reativas da View
  private readonly archiveSort = viewChild<MatSort>('archiveSort');
  private readonly archivePaginator = viewChild<MatPaginator>('archivePaginator');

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

  protected readonly config = PAGE_CONFIG;
  protected readonly pageSize = PAGE_CONFIG.pageSize;

  protected readonly displayedColumns: string[] = [
    'name',
    'cns',
    'document',
    'responsible',
    'status',
    'actions',
  ];

  protected readonly archivedDataSource =
    new MatTableDataSource<ArchivePatientRequestMedicalOpinionsTableRow>([]);

  constructor() {
    this.configureDataSource();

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
    this.opinionsChannel.close();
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
      PAGE_CONFIG.dialogs.detailWidth,
      PAGE_CONFIG.dialogs.defaultHeight,
      false
    );
  }

  protected patientRequestMoveFromArchive(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestMoveFromArchiveComponent,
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
  private configureDataSource(): void {
    this.archivedDataSource.sortingDataAccessor = (item, property) => {
      switch (property) {
        case 'name':
          return item.name;
        case 'cns':
          return item.cns;
        case 'document':
          return item.document;
        case 'responsible':
          return item.responsible;
        default:
          return '';
      }
    };
  }

  private fetchArchivePatientRequests(showLoading = false): void {
    if (showLoading) this.openLoading();

    this.opinionService
      .getArchivePatientRequests(PAGE_CONFIG.opinionType)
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
          this.archivedDataSource.data = rawData.map((item) =>
            this.mapArchivedRequestRow(item)
          );
        },
        error: (err: HttpErrorResponse) => {
          this.archivedDataSource.data = [];
          this.messageService.showMessage(
            err?.error?.message || PAGE_CONFIG.messages.loadError
          );
        },
      });
  }

  private listenToBroadcastChannel(): void {
    this.opinionsChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === PAGE_CONFIG.updateEvent) {
        this.fetchArchivePatientRequests(false);
      }
    };
  }

  private mapArchivedRequestRow(
    item: PatientRequest
  ): ArchivePatientRequestMedicalOpinionsTableRow {
    const patient = item.report?.patient_care?.patient;
    const rawName = patient?.name?.trim() || PAGE_CONFIG.emptyValue;
    const rawResponsible = item.medical_professional?.name?.trim() || PAGE_CONFIG.emptyValue;

    return {
      ...item,
      name: this.formatPatientName(rawName),
      cns: patient?.cns || PAGE_CONFIG.emptyValue,
      document: patient?.document || PAGE_CONFIG.emptyValue,
      document_type: patient?.document_type || PAGE_CONFIG.emptyValue,
      responsible: this.formatResponsibleName(rawResponsible),
      fullResponsible: rawResponsible,
    };
  }

  private formatPatientName(name: string): string {
    if (!name || name === PAGE_CONFIG.emptyValue || name.length <= PAGE_CONFIG.patientNameMaxLength) {
      return name || PAGE_CONFIG.emptyValue;
    }
    return `${name.slice(0, PAGE_CONFIG.patientNamePrefixLength)}...${name.slice(-PAGE_CONFIG.patientNameSuffixLength)}`;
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
        data: {
          type: PAGE_CONFIG.opinionType,
          ...data,
        },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result: unknown) => {
        if (result && requiresRefresh) {
          this.handleOpinionChange();
        }
      });
  }

  private handleOpinionChange(): void {
    this.fetchArchivePatientRequests(false);
    this.opinionsChannel.postMessage(PAGE_CONFIG.updateEvent);
  }
}