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
    memoWidth: '800px',
    memoHeight: 'auto',
    detailWidth: '1000px',
  },
  files: {
    pdfMimeType: 'application/pdf',
    mergedPdfName: (id: number | string) => `processo_${id}_completo.pdf`,
  },
  messages: {
    loadError: 'Erro ao carregar pagamentos.',
    downloadError: 'Erro ao realizar o download do processo completo.',
  },
} as const;

type PaymentDialogData = {
  patient_request?: PatientRequest;
  payment?: Payment;
};

type PaymentWithProfessionalId = Payment & {
  payment_professional_id?: number | null;
};

interface OwnerPaymentTableRow extends PaymentWithProfessionalId {
  name: string;
  cns: string;
  type?: string;
  consultation_date?: string;
}

interface OthersPaymentTableRow extends OwnerPaymentTableRow {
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
    'actions',
  ];

  protected readonly ownerDataSource = new MatTableDataSource<OwnerPaymentTableRow>([]);
  protected readonly othersDataSource = new MatTableDataSource<OthersPaymentTableRow>([]);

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

  /**
   * Download do processo completo. A rota é /payments/{id}: precisa do ID do PAGAMENTO,
   * não da solicitação.
   */
  protected downloadMergedPdf(payment: Payment): void {
    const paymentId = payment.id;
    if (!paymentId) return;

    this.openLoading();

    this.paymentService
      .downloadMergedPdf(paymentId)
      .pipe(
        finalize(() => this.loadingDialog?.close()),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (blobData: Blob) => {
          this.triggerFileDownload(blobData, PAGE_CONFIG.files.mergedPdfName(paymentId));
        },
        error: async (err: HttpErrorResponse) => {
          this.messageService.showMessage(
            (await this.extractBlobErrorMessage(err)) || PAGE_CONFIG.messages.downloadError
          );
        },
      });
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

  protected patientRequestUndo(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestUndoComponent,
      { patient_request: patientRequest },
      PAGE_CONFIG.dialogs.mediumWidth
    );
  }

  protected paymentUpdate(payment: Payment): void {
    this.openDialog(
      PaymentUpdateComponent,
      { payment },
      PAGE_CONFIG.dialogs.defaultWidth
    );
  }

  protected paymentMemo(payment: Payment): void {
    this.openDialog(
      PaymentMemoComponent,
      { payment },
      PAGE_CONFIG.dialogs.memoWidth,
      PAGE_CONFIG.dialogs.memoHeight
    );
  }

  protected paymentArchive(payment: Payment): void {
    this.openDialog(
      PaymentArchiveComponent,
      { payment },
      PAGE_CONFIG.dialogs.defaultWidth
    );
  }

  protected paymentHalted(payment: Payment): void {
    this.openDialog(
      PaymentHaltedComponent,
      { payment },
      PAGE_CONFIG.dialogs.defaultWidth
    );
  }

  protected paymentMoveFromOthers(payment: Payment): void {
    this.openDialog(
      PaymentMoveFromOthersComponent,
      { payment },
      PAGE_CONFIG.dialogs.defaultWidth
    );
  }

  protected paymentRequirement(payment: Payment): void {
    this.openDialog(
      PaymentRequirementComponent,
      { payment },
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
          const rawData = (response?.payments ?? []) as PaymentWithProfessionalId[];
          const budgetAllocation = response?.budget_allocation ?? undefined;

          this.ownerDataSource.data = rawData
            .filter((item) => this.hasPaymentProfessional(item))
            .map((item) => this.mapOwnerPaymentRow(item, budgetAllocation));

          this.othersDataSource.data = rawData
            .filter((item) => !this.hasPaymentProfessional(item))
            .map((item) => this.mapOthersPaymentRow(item, budgetAllocation));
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
    this.paymentsChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === PAGE_CONFIG.updateEvent) {
        this.fetchPayments(false);
      }
    };
  }

  private hasPaymentProfessional(item: PaymentWithProfessionalId): boolean {
    return Boolean(item.payment_professional_id || item.payment_professional);
  }

  private mapOwnerPaymentRow(
    item: PaymentWithProfessionalId,
    budgetAllocation?: BudgetAllocation
  ): OwnerPaymentTableRow {
    const patient = item.patient_request?.report?.patient_care?.patient;
    const rawName = patient?.name?.trim() || PAGE_CONFIG.emptyValue;

    return {
      ...item,
      name: this.formatPatientName(rawName),
      cns: patient?.cns || PAGE_CONFIG.emptyValue,
      type: item.patient_request?.type,
      consultation_date: item.patient_request?.consultation_date,
      budget_allocation: budgetAllocation ?? item.budget_allocation,
    };
  }

  private mapOthersPaymentRow(
    item: PaymentWithProfessionalId,
    budgetAllocation?: BudgetAllocation
  ): OthersPaymentTableRow {
    const rawResponsible = item.payment_professional?.name?.trim() || PAGE_CONFIG.emptyValue;

    return {
      ...this.mapOwnerPaymentRow(item, budgetAllocation),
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

  /**
   * Com responseType 'blob' o corpo do erro também chega como Blob:
   * é preciso ler o JSON para obter a mensagem do backend.
   */
  private async extractBlobErrorMessage(err: HttpErrorResponse): Promise<string | null> {
    const body: unknown = err?.error;

    if (body instanceof Blob) {
      try {
        const parsed = JSON.parse(await body.text()) as { message?: string };
        return parsed?.message ?? null;
      } catch {
        return null;
      }
    }

    return (body as { message?: string } | null)?.message ?? null;
  }

  private triggerFileDownload(blobData: Blob, fileName: string): void {
    const file = new Blob([blobData], { type: PAGE_CONFIG.files.pdfMimeType });
    const fileURL = URL.createObjectURL(file);

    const anchor = document.createElement('a');
    anchor.href = fileURL;
    anchor.download = fileName;
    anchor.click();

    URL.revokeObjectURL(fileURL);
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
    data: PaymentDialogData,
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
          this.handleRequestsChange();
        }
      });
  }

  private handleRequestsChange(): void {
    this.fetchPayments(false);
    this.paymentsChannel.postMessage(PAGE_CONFIG.updateEvent);
  }
}