import { HttpErrorResponse } from '@angular/common/http';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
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

// Angular Material & CDK
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';

// Core, Models e Serviços
import { Permission } from '../../../../core/models/permission.model';
import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

// Modais do Contexto de Prestações de Contas
import { AccountabilityDailiesComponent } from '../accountability-dailies/accountability-dailies.component';
import { PatientRequestAccountabilityCreateComponent } from '../patient-request-accountability-create/patient-request-accountability-create.component';
import { PatientRequestAccountabilityDeleteComponent } from '../patient-request-accountability-delete/patient-request-accountability-delete.component';
import { PatientRequestAccountabilityDetailComponent } from '../patient-request-accountability-detail/patient-request-accountability-detail.component';
import { PatientRequestAccountabilityRequirementComponent } from '../patient-request-accountability-requirement/patient-request-accountability-requirement.component';
import { PatientRequestAccountabilityUpdateComponent } from '../patient-request-accountability-update/patient-request-accountability-update.component';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-accountabilities-channel',
  updateEvent: 'update',
  defaultDialogWidth: '800px',
  defaultDialogHeight: 'auto',
  smallDialogWidth: '500px',
  deleteDialogWidth: '400px',
  dailiesDialogWidth: '1000px',
  loadErrorMessage: 'Não foi possível carregar as prestações de contas.',
} as const;

type PatientRequestAccountabilitiesDialogData = {
  patient_request?: PatientRequest;
  accountability?: PatientRequestAccountability;
  roles?: Role[];
};

interface MappedAccountability extends PatientRequestAccountability {
  totalDailiesNum: number;
}

type BalanceResponse =
  | number
  | {
      balance?: number | string;
      total?: number | string;
      value?: number | string;
    };

@Component({
  selector: 'app-patient-request-accountabilities',
  standalone: true,
  imports: [
    CommonModule,
    CurrencyPipe,
    DatePipe,
    MatDialogModule,
    MatButtonModule,
    MatTableModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './patient-request-accountabilities.component.html',
  styleUrl: './patient-request-accountabilities.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestAccountabilitiesComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly accountabilitiesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestAccountabilitiesDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialog = inject(MatDialog);
  private readonly overlay = inject(Overlay);
  private readonly accountabilityService = inject(PatientRequestAccountabilityService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly displayedColumns: readonly string[] = [
    'name',
    'created_at',
    'dailies',
    'status',
    'actions',
  ];
  protected readonly accountabilitiesList = signal<PatientRequestAccountability[]>([]);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly totalValue = signal<number>(0);
  protected readonly dataSource = new MatTableDataSource<PatientRequestAccountability>([]);

  private readonly patientRequest = computed<PatientRequest | null>(
    () => this.data?.patient_request ?? null
  );
  private readonly requestId = computed<number | null>(
    () => this.patientRequest()?.id ?? null
  );
  private readonly careId = computed<number | null>(
    () => this.patientRequest()?.report?.patient_care?.id ?? null
  );
  protected readonly roles = computed<Role[]>(() => this.data?.roles ?? []);

  // Somatório do total de diárias das prestações de contas
  protected readonly totalAccountabilities = computed<number>(() =>
    this.accountabilitiesList().reduce(
      (acc: number, item: PatientRequestAccountability) => acc + (Number(item.total_dailies) || 0),
      0
    )
  );

  // Avalia se existe alguma prestação de contas cadastrada sem diárias
  protected readonly hasAccountabilityWithoutDailies = computed<boolean>(() => {
    const list = this.accountabilitiesList();
    if (!list || list.length === 0) {
      return false;
    }

    return list.some((item: PatientRequestAccountability) => {
      const totalDailies = Number(item.total_dailies) || 0;
      const dailiesArrayLength = Array.isArray(item.dailies) ? item.dailies.length : 0;
      return totalDailies === 0 && dailiesArrayLength === 0;
    });
  });

  // Define dinamicamente as colunas do rodapé
  protected readonly footerColumns = computed<readonly string[]>(() =>
    this.accountabilitiesList().length > 0 ? this.displayedColumns : []
  );

  // ==========================================
  // Construtor
  // ==========================================
  constructor() {
    effect(() => {
      this.dataSource.data = this.accountabilitiesList();
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.setupBroadcastChannel();
    this.fetchAccountabilities(true);
  }

  ngOnDestroy(): void {
    this.accountabilitiesChannel.close();
  }

  // ==========================================
  // Avaliação de Permissões
  // ==========================================
  protected checkPermissions(permissionName: string): boolean {
    return !this.roles().some((role: Role) =>
      role?.permissions?.some((p: Permission) => p?.name === permissionName)
    );
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected patientRequestAccountabilityCreate(): void {
    this.openDialog(
      PatientRequestAccountabilityCreateComponent,
      { patient_request: this.patientRequest() ?? undefined },
      COMPONENT_CONFIG.smallDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected patientRequestAccountabilityDetail(
    accountability: PatientRequestAccountability
  ): void {
    this.openDialog(
      PatientRequestAccountabilityDetailComponent,
      { accountability },
      COMPONENT_CONFIG.defaultDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      false
    );
  }

  protected patientRequestAccountabilityUpdate(
    accountability: PatientRequestAccountability
  ): void {
    this.openDialog(
      PatientRequestAccountabilityUpdateComponent,
      { accountability },
      COMPONENT_CONFIG.smallDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected patientRequestAccountabilityDelete(
    accountability: PatientRequestAccountability
  ): void {
    this.openDialog(
      PatientRequestAccountabilityDeleteComponent,
      { accountability },
      COMPONENT_CONFIG.deleteDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected accountabilityDailies(accountability: PatientRequestAccountability): void {
    this.openDialog(
      AccountabilityDailiesComponent,
      { accountability, roles: this.roles() },
      COMPONENT_CONFIG.dailiesDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected patientRequestAccountabilityRequirement(
    accountability: PatientRequestAccountability
  ): void {
    this.openDialog(
      PatientRequestAccountabilityRequirementComponent,
      { accountability },
      COMPONENT_CONFIG.smallDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private fetchAccountabilities(showLoading = false): void {
    const currentRequestId = this.requestId();

    if (!currentRequestId) {
      this.isLoading.set(false);
      return;
    }

    if (showLoading) {
      this.isLoading.set(true);
    }

    this.fetchBalance();

    this.accountabilityService
      .getAccountabilities(currentRequestId)
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (
          response: PatientRequestAccountability[] | { data?: PatientRequestAccountability[] }
        ) => {
          const items = Array.isArray(response) ? response : response?.data || [];
          this.accountabilitiesList.set(items);
        },
        error: (err: HttpErrorResponse) => {
          this.accountabilitiesList.set([]);
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.loadErrorMessage
          );
        },
      });
  }

  private fetchBalance(): void {
    const currentCareId = this.careId();

    if (!currentCareId) {
      return;
    }

    this.accountabilityService
      .getBalance(currentCareId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response: BalanceResponse) => {
          const balanceValue =
            typeof response === 'number'
              ? response
              : response?.balance ?? response?.total ?? response?.value ?? 0;

          this.totalValue.set(Number(balanceValue) || 0);
        },
        error: () => {
          this.totalValue.set(0);
        },
      });
  }

  private setupBroadcastChannel(): void {
    this.accountabilitiesChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === COMPONENT_CONFIG.updateEvent) {
        this.fetchAccountabilities(false);
      }
    };
  }

  private openDialog<T>(
    component: ComponentType<T>,
    data: PatientRequestAccountabilitiesDialogData,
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
      .subscribe((result: unknown) => {
        if (result && requiresRefresh) {
          this.handleAccountabilityChange();
        }
      });
  }

  private handleAccountabilityChange(): void {
    this.fetchAccountabilities(false);
    this.accountabilitiesChannel.postMessage(COMPONENT_CONFIG.updateEvent);
  }
}