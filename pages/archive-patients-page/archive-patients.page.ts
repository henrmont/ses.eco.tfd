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
import { PatientCare } from '../../models/patient-care.model';
import { Patient } from '../../models/patient.model';
import { TfdUser as User } from '../../models/user.model';

// Services
import { AuthService } from '../../services/auth.service';
import { PatientService } from '../../services/patient.service';

// Dialog Components
import { PatientDetailComponent } from '../../components/patients/patient-detail/patient-detail.component';
import { PatientMoveFromArchiveComponent } from '../../components/patients/patient-move-from-archive/patient-move-from-archive.component';
import { PatientRequirementComponent } from '../../components/patients/patient-requirement/patient-requirement.component';

// ============================================================================
// CONFIGURAÇÃO DO MÓDULO
// ============================================================================
const PAGE_CONFIG = {
  channelName: 'tfd-patients-channel',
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
    largeWidth: '1200px',
    largeHeight: '700px',
  },
  messages: {
    loadError: 'Erro ao carregar pacientes arquivados.',
  },
} as const;

interface ArchivePatientTableRow extends PatientCare {
  name: string;
  cns: string;
  document: string;
  document_type: string;
  responsible: string;
}

interface PatientDialogData {
  patient?: Patient;
  patient_care?: PatientCare;
}

@Component({
  selector: 'app-archive-patients-page',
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
  templateUrl: './archive-patients.page.html',
  styleUrl: './archive-patients.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArchivePatientsPage implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly patientsChannel = new BroadcastChannel(PAGE_CONFIG.channelName);

  // Injeção de Dependências
  private readonly patientService = inject(PatientService);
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

  protected readonly archivedDataSource = new MatTableDataSource<ArchivePatientTableRow>([]);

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
    this.fetchArchivePatients(true);
    this.listenToBroadcastChannel();
  }

  ngOnDestroy(): void {
    this.loadingDialog?.close();
    this.patientsChannel.close();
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
  protected patientDetail(patientCare: PatientCare): void {
    this.openDialog(
      PatientDetailComponent,
      { patient_care: patientCare },
      PAGE_CONFIG.dialogs.largeWidth,
      PAGE_CONFIG.dialogs.largeHeight,
      false
    );
  }

  protected patientMoveFromArchive(patientCare: PatientCare): void {
    this.openDialog(
      PatientMoveFromArchiveComponent,
      { patient_care: patientCare },
      PAGE_CONFIG.dialogs.defaultWidth
    );
  }

  protected patientRequirement(patientCare: PatientCare): void {
    this.openDialog(
      PatientRequirementComponent,
      { patient_care: patientCare },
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

  private fetchArchivePatients(showLoading = false): void {
    if (showLoading) this.openLoading();

    this.patientService
      .getArchivePatients()
      .pipe(
        finalize(() => {
          if (showLoading) {
            this.loadingDialog?.close();
          }
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: PatientCare[]) => {
          const rawData = response ?? [];
          this.archivedDataSource.data = rawData.map((item) => this.mapArchivedPatientRow(item));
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
    this.patientsChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === PAGE_CONFIG.updateEvent) {
        this.fetchArchivePatients(false);
      }
    };
  }

  private mapArchivedPatientRow(item: PatientCare): ArchivePatientTableRow {
    const rawName = item.patient?.name?.trim() || PAGE_CONFIG.emptyValue;
    const rawResponsible = item.user?.professional?.name?.trim() || PAGE_CONFIG.emptyValue;

    return {
      ...item,
      name: this.formatPatientName(rawName),
      cns: item.patient?.cns || PAGE_CONFIG.emptyValue,
      document: item.patient?.document || PAGE_CONFIG.emptyValue,
      document_type: item.patient?.document_type || PAGE_CONFIG.emptyValue,
      responsible: this.formatResponsibleName(rawResponsible),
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
    data: PatientDialogData,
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
          this.handlePatientChange();
        }
      });
  }

  private handlePatientChange(): void {
    this.fetchArchivePatients(false);
    this.patientsChannel.postMessage(PAGE_CONFIG.updateEvent);
  }
}