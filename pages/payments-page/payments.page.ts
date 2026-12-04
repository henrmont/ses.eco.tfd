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
import { BudgetAllocation } from '../../models/budget-allocation.model';
import { PatientRequest } from '../../models/patient-request.model';
import { Payment } from '../../models/payment.model';
import { TfdUser as User } from '../../models/user.model';

// Services
import { AuthService } from '../../services/auth.service';
import { PaymentService, PaymentsListResponse } from '../../services/payment.service';

// Dialog Components
import { PatientRequestUndoComponent } from '../../components/payments/patient-request-undo/patient-request-undo.component';
import { PaymentArchiveComponent } from '../../components/payments/payment-archive/payment-archive.component';
import { PaymentHaltedComponent } from '../../components/payments/payment-halted/payment-halted.component';
import { PaymentMemoComponent } from '../../components/payments/payment-memo/payment-memo.component';
import { PaymentMoveFromOthersComponent } from '../../components/payments/payment-move-from-others/payment-move-from-others.component';
import { PaymentRequirementComponent } from '../../components/payments/payment-requirement/payment-requirement.component';
import { PaymentUpdateComponent } from '../../components/payments/payment-update/payment-update.component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';

// ============================================================================
// CONFIGURAÇÃO DO MÓDULO
// ============================================================================
const PAGE_CONFIG = {
  channelName: 'tfd-payments-channel',
  updateEvent: 'update',
  permissionPrefix: 'tfd/',
  pageSize: 8,
  patientNameMaxLength: 40,
  patientNamePrefixLength: 32,
  patientNameSuffixLength: 5,
  loadingDialogHeight: '200px',
  defaultDialogWidth: '400px',
  defaultDialogHeight: 'auto',
  mediumDialogWidth: '500px',
  memoDialogSize: '800px',
  detailDialogWidth: '1000px',
} as const;

type PaymentDialogData = {
  patient_request?: PatientRequest;
  payment?: Payment;
};

interface PaymentRow extends Payment {
  name: string;
  cns: string;
  type?: string;
  consultation_date?: string;
  responsible?: string;
  payment_professional_id?: number | null;
}

type OwnerPaymentTableRow = PaymentRow;

interface OthersPaymentTableRow extends PaymentRow {
  responsible: string;
}

@Component({
  selector: 'app-payments-page',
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
  templateUrl: './payments.page.html',
  styleUrl: './payments.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentsPage implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly paymentsChannel = new BroadcastChannel(PAGE_CONFIG.channelName);

  // Injeção de Dependências
  private readonly paymentService = inject(PaymentService);
  private readonly authService = inject(AuthService);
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
    () => (this.authService.currentUser?.() ?? this.authService.getCurrentUser()) as User | null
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
    'actions',
  ];

  protected readonly ownerDataSource = new MatTableDataSource<OwnerPaymentTableRow>([]);
  protected readonly othersDataSource = new MatTableDataSource<OthersPaymentTableRow>([]);

  constructor() {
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
    this.fetchPayments(true);
    this.listenToBroadcastChannel();
  }

  ngOnDestroy(): void {
    this.loadingDialog?.close();
    this.paymentsChannel.close();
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

  protected downloadMergedPdf(patientRequest: PatientRequest): void {
    if (!patientRequest.id) return;

    this.openLoading();

    this.paymentService
      .downloadMergedPdf(patientRequest.id)
      .pipe(
        finalize(() => {
          this.loadingDialog?.close();
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (blobData: Blob) => {
          const file = new Blob([blobData], { type: 'application/pdf' });
          const fileURL = URL.createObjectURL(file);

          const anchor = document.createElement('a');
          anchor.href = fileURL;
          anchor.download = `processo_${patientRequest.id}_completo.pdf`;
          anchor.click();

          URL.revokeObjectURL(fileURL);
        },
        error: (err: unknown) => {
          console.error('Erro ao realizar o download do arquivo mesclado:', err);
        },
      });
  }

  protected patientRequestDetail(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestDetailComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.detailDialogWidth,
      PAGE_CONFIG.defaultDialogHeight,
      false
    );
  }

  protected paymentUpdate(payment: Payment): void {
    this.openDialog(PaymentUpdateComponent, { payment }, PAGE_CONFIG.defaultDialogWidth);
  }

  protected paymentMemo(payment: Payment): void {
    this.openDialog(
      PaymentMemoComponent,
      { payment },
      PAGE_CONFIG.memoDialogSize,
      PAGE_CONFIG.memoDialogSize
    );
  }

  protected patientRequestUndo(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestUndoComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.mediumDialogWidth
    );
  }

  protected paymentArchive(payment: Payment): void {
    this.openDialog(PaymentArchiveComponent, { payment }, PAGE_CONFIG.defaultDialogWidth);
  }

  protected paymentHalted(payment: Payment): void {
    this.openDialog(PaymentHaltedComponent, { payment }, PAGE_CONFIG.defaultDialogWidth);
  }

  protected paymentMoveFromOthers(payment: Payment): void {
    this.openDialog(PaymentMoveFromOthersComponent, { payment }, PAGE_CONFIG.defaultDialogWidth);
  }

  protected paymentRequirement(payment: Payment): void {
    this.openDialog(
      PaymentRequirementComponent,
      { payment },
      PAGE_CONFIG.mediumDialogWidth
    );
  }

  // ==========================================
  // Métodos Privados
  // ==========================================
  private fetchPayments(showLoading = false): void {
    if (showLoading) this.openLoading();

    this.paymentService
      .getPayments()
      .pipe(
        finalize(() => {
          if (showLoading) {
            this.loadingDialog?.close();
          }
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: PaymentsListResponse) => {
          const rawList = response?.payments ?? [];
          const budgetAllocation = response?.budget_allocation ?? undefined;

          const normalizedRows = rawList.map((item) =>
            this.mapPaymentRow(item, budgetAllocation)
          );

          this.ownerDataSource.data = normalizedRows.filter((row) =>
            Boolean(row.payment_professional_id || row.payment_professional)
          );

          this.othersDataSource.data = normalizedRows
            .filter((row) => !row.payment_professional_id && !row.payment_professional)
            .map((row) => ({
              ...row,
              responsible: row.responsible ?? '-',
            }));
        },
        error: () => {
          this.ownerDataSource.data = [];
          this.othersDataSource.data = [];
        },
      });
  }

  private listenToBroadcastChannel(): void {
    this.paymentsChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === PAGE_CONFIG.updateEvent) {
        this.fetchPayments(false);
      }
    };
  }

  private mapPaymentRow(item: Payment, budgetAllocation?: BudgetAllocation): PaymentRow {
    const rawName = item.patient_request?.report?.patient_care?.patient?.name?.trim() || '-';
    const rawResponsible = item.payment_professional?.name?.trim() || '-';

    return {
      ...item,
      name: this.formatPatientName(rawName),
      cns: item.patient_request?.report?.patient_care?.patient?.cns || '-',
      type: item.patient_request?.type,
      consultation_date: item.patient_request?.consultation_date,
      responsible: this.formatResponsibleName(rawResponsible),
      budget_allocation: budgetAllocation ?? item.budget_allocation,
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
    data: PaymentDialogData,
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
      .subscribe((result: unknown) => {
        if (result && requiresRefresh) {
          this.handleRequestsChange();
        }
      });
  }

  private handleRequestsChange(): void {
    this.fetchPayments(false);
    this.paymentsChannel.postMessage(PAGE_CONFIG.updateEvent);
  }
}