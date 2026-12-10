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
import { MatTabsModule } from '@angular/material/tabs';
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
import { PatientArchiveComponent } from '../../components/patients/patient-archive/patient-archive.component';
import { PatientDetailComponent } from '../../components/patients/patient-detail/patient-detail.component';
import { PatientEscortsComponent } from '../../components/patients/patient-escorts/patient-escorts.component';
import { PatientFinishBackComponent } from '../../components/patients/patient-finish-back/patient-finish-back.component';
import { PatientMoveFromOthersComponent } from '../../components/patients/patient-move-from-others/patient-move-from-others.component';
import { PatientReportsComponent } from '../../components/patients/patient-reports/patient-reports.component';
import { PatientRequirementComponent } from '../../components/patients/patient-requirement/patient-requirement.component';
import { PatientUpdateComponent } from '../../components/patients/patient-update/patient-update.component';
import { PatientValidateComponent } from '../../components/patients/patient-validate/patient-validate.component';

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
    loadError: 'Erro ao carregar pacientes.',
  },
} as const;

interface OwnerPatientTableRow extends PatientCare {
  name: string;
  cns: string;
  document: string;
  document_type: string;
}

interface OthersPatientTableRow extends PatientCare {
  name: string;
  cns: string;
  document: string;
  document_type: string;
  professional: string;
  fullProfessional: string;
}

interface PatientDialogData {
  patient?: Patient;
  patient_care?: PatientCare;
}

@Component({
  selector: 'app-patients-page',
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
    MatTabsModule,
    MatTooltipModule,
    NgxMaskPipe,
  ],
  providers: [provideNgxMask()],
  templateUrl: './patients.page.html',
  styleUrl: './patients.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientsPage implements OnInit, OnDestroy {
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

  protected readonly config = PAGE_CONFIG;
  protected readonly pageSize = PAGE_CONFIG.pageSize;

  protected readonly displayedOwnerColumns: string[] = [
    'name',
    'cns',
    'document',
    'status',
    'actions',
  ];

  protected readonly displayedOthersColumns: string[] = [
    'name',
    'cns',
    'document',
    'responsible',
    'status',
    'actions',
  ];

  protected readonly ownerDataSource = new MatTableDataSource<OwnerPatientTableRow>([]);
  protected readonly othersDataSource = new MatTableDataSource<OthersPatientTableRow>([]);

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
    this.fetchPatients(true);
    this.listenToBroadcastChannel();
  }

  ngOnDestroy(): void {
    this.loadingDialog?.close();
    this.patientsChannel.close();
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

  // Ações da Tabela
  protected patientDetail(patientCare: PatientCare): void {
    this.openDialog(
      PatientDetailComponent,
      { patient_care: patientCare },
      PAGE_CONFIG.dialogs.largeWidth,
      PAGE_CONFIG.dialogs.largeHeight,
      false
    );
  }

  protected patientUpdate(patientCare: PatientCare): void {
    this.openDialog(
      PatientUpdateComponent,
      { patient_care: patientCare },
      PAGE_CONFIG.dialogs.largeWidth,
      PAGE_CONFIG.dialogs.largeHeight
    );
  }

  protected patientEscorts(patientCare: PatientCare): void {
    this.openDialog(
      PatientEscortsComponent,
      { patient_care: patientCare },
      PAGE_CONFIG.dialogs.largeWidth,
      PAGE_CONFIG.dialogs.defaultHeight,
      false
    );
  }

  protected patientReports(patientCare: PatientCare): void {
    this.openDialog(
      PatientReportsComponent,
      { patient_care: patientCare },
      PAGE_CONFIG.dialogs.largeWidth,
      PAGE_CONFIG.dialogs.defaultHeight,
      false
    );
  }

  protected patientArchive(patientCare: PatientCare): void {
    this.openDialog(
      PatientArchiveComponent,
      { patient_care: patientCare },
      PAGE_CONFIG.dialogs.defaultWidth
    );
  }

  protected patientMoveFromOthers(patientCare: PatientCare): void {
    this.openDialog(
      PatientMoveFromOthersComponent,
      { patient_care: patientCare },
      PAGE_CONFIG.dialogs.defaultWidth
    );
  }

  protected patientValidate(patientCare: PatientCare): void {
    this.openDialog(
      PatientValidateComponent,
      { patient_care: patientCare },
      PAGE_CONFIG.dialogs.defaultWidth
    );
  }

  protected patientFinishBack(patientCare: PatientCare): void {
    this.openDialog(
      PatientFinishBackComponent,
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
  private configureDataSources(): void {
    this.ownerDataSource.sortingDataAccessor = (item, property) => {
      switch (property) {
        case 'name':
          return item.name;
        case 'cns':
          return item.cns;
        case 'document':
          return item.document;
        default:
          return '';
      }
    };

    this.othersDataSource.sortingDataAccessor = (item, property) => {
      switch (property) {
        case 'name':
          return item.name;
        case 'cns':
          return item.cns;
        case 'document':
          return item.document;
        case 'responsible':
          return item.professional;
        default:
          return '';
      }
    };
  }

  private fetchPatients(showLoading = false): void {
    if (showLoading) this.openLoading();

    this.patientService
      .getPatients()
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

          this.ownerDataSource.data = rawData
            .filter((item) => item.owner)
            .map((item) => this.mapOwnerPatientRow(item));

          this.othersDataSource.data = rawData
            .filter((item) => !item.owner)
            .map((item) => this.mapOthersPatientRow(item));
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
    this.patientsChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === PAGE_CONFIG.updateEvent) {
        this.fetchPatients(false);
      }
    };
  }

  private mapOwnerPatientRow(item: PatientCare): OwnerPatientTableRow {
    const rawName = item.patient?.name?.trim() || PAGE_CONFIG.emptyValue;

    return {
      ...item,
      name: this.formatPatientName(rawName),
      cns: item.patient?.cns || PAGE_CONFIG.emptyValue,
      document: item.patient?.document || PAGE_CONFIG.emptyValue,
      document_type: item.patient?.document_type || PAGE_CONFIG.emptyValue,
    };
  }

  private mapOthersPatientRow(item: PatientCare): OthersPatientTableRow {
    const rawName = item.patient?.name?.trim() || PAGE_CONFIG.emptyValue;
    const rawProfessional = item.user?.professional?.name?.trim() || PAGE_CONFIG.emptyValue;

    return {
      ...item,
      name: this.formatPatientName(rawName),
      cns: item.patient?.cns || PAGE_CONFIG.emptyValue,
      document: item.patient?.document || PAGE_CONFIG.emptyValue,
      document_type: item.patient?.document_type || PAGE_CONFIG.emptyValue,
      professional: this.formatResponsibleName(rawProfessional),
      fullProfessional: rawProfessional,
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
    data: PatientDialogData,
    width: string = PAGE_CONFIG.dialogs.defaultWidth,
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
    this.fetchPatients(false);
    this.patientsChannel.postMessage(PAGE_CONFIG.updateEvent);
  }
}