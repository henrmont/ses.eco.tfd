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
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

// Modais do Contexto de Ajudas de Custo
import { CostAssistanceDailiesComponent } from '../cost-assistance-dailies/cost-assistance-dailies.component';
import { PatientRequestCostAssistanceCreateComponent } from '../patient-request-cost-assistance-create/patient-request-cost-assistance-create.component';
import { PatientRequestCostAssistanceDeleteComponent } from '../patient-request-cost-assistance-delete/patient-request-cost-assistance-delete.component';
import { PatientRequestCostAssistanceDetailComponent } from '../patient-request-cost-assistance-detail/patient-request-cost-assistance-detail.component';
import { PatientRequestCostAssistanceRequirementComponent } from '../patient-request-cost-assistance-requirement/patient-request-cost-assistance-requirement.component';
import { PatientRequestCostAssistanceUpdateComponent } from '../patient-request-cost-assistance-update/patient-request-cost-assistance-update.component';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-cost-assistances-channel',
  updateEvent: 'update',
  initialType: 'Inicial',
  loadErrorMessage: 'Não foi possível carregar as ajudas de custo.',
  defaultDialogWidth: '800px',
  defaultDialogHeight: 'auto',
  deleteDialogWidth: '400px',
  dailiesDialogWidth: '1000px',
  requirementDialogWidth: '500px',
} as const;

interface BalanceResponse {
  balance?: number | string;
  total?: number | string;
  value?: number | string;
}

type PatientRequestCostAssistancesDialogData = {
  patient_request?: PatientRequest;
  cost_assistance?: PatientRequestCostAssistance;
  roles?: Role[];
};

@Component({
  selector: 'app-patient-request-cost-assistances',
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
  templateUrl: './patient-request-cost-assistances.component.html',
  styleUrl: './patient-request-cost-assistances.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestCostAssistancesComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly costAssistancesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestCostAssistancesDialogData | null>(
    MAT_DIALOG_DATA,
    { optional: true }
  );
  private readonly dialog = inject(MatDialog);
  private readonly overlay = inject(Overlay);
  private readonly costAssistanceService = inject(PatientRequestCostAssistanceService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly displayedColumns: readonly string[] = [
    'name',
    'type',
    'created_at',
    'dailies',
    'status',
    'actions',
  ];
  protected readonly costAssistancesList = signal<PatientRequestCostAssistance[]>([]);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly totalValue = signal<number>(0);
  protected readonly dataSource = new MatTableDataSource<PatientRequestCostAssistance>([]);

  protected readonly patientRequest = computed<PatientRequest | null>(
    () => this.data?.patient_request ?? null
  );
  protected readonly requestId = computed<number | null>(
    () => this.patientRequest()?.id ?? null
  );
  protected readonly careId = computed<number | null>(
    () => this.patientRequest()?.report?.patient_care?.id ?? null
  );
  protected readonly roles = computed<Role[]>(() => this.data?.roles ?? []);

  // Somatório do total de diárias das ajudas de custo
  protected readonly totalCostAssistances = computed<number>(() =>
    this.costAssistancesList().reduce(
      (acc: number, item: PatientRequestCostAssistance) => acc + (Number(item.total_dailies) || 0),
      0
    )
  );

  // Avalia se existe alguma ajuda de custo cadastrada sem diárias
  protected readonly hasCostAssistanceWithoutDailies = computed<boolean>(() => {
    const list = this.costAssistancesList();
    if (!list || list.length === 0) {
      return false;
    }

    return list.some((item: PatientRequestCostAssistance) => {
      const totalDailies = Number(item.total_dailies) || 0;
      const dailiesArrayLength = Array.isArray(item.dailies) ? item.dailies.length : 0;
      return totalDailies === 0 && dailiesArrayLength === 0;
    });
  });

  // Define dinamicamente as colunas do rodapé
  protected readonly footerColumns = computed<readonly string[]>(() =>
    this.costAssistancesList().length > 0 ? this.displayedColumns : []
  );

  // Verifica se existe ajuda de custo do tipo "Inicial"
  protected readonly hasInitialCostAssistance = computed<boolean>(() =>
    this.costAssistancesList().some(
      (item: PatientRequestCostAssistance) => item.type === COMPONENT_CONFIG.initialType
    )
  );

  // ==========================================
  // Construtor
  // ==========================================
  constructor() {
    effect(() => {
      this.dataSource.data = this.costAssistancesList();
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.setupBroadcastChannel();
    this.fetchCostAssistances(true);
  }

  ngOnDestroy(): void {
    this.costAssistancesChannel.close();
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
  protected patientRequestCostAssistanceCreate(): void {
    this.openDialog(
      PatientRequestCostAssistanceCreateComponent,
      {
        patient_request: {
          ...this.patientRequest(),
          has_initial_cost_assistance: this.hasInitialCostAssistance(),
        },
      },
      COMPONENT_CONFIG.defaultDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected patientRequestCostAssistanceDetail(
    costAssistance: PatientRequestCostAssistance
  ): void {
    this.openDialog(
      PatientRequestCostAssistanceDetailComponent,
      { cost_assistance: costAssistance },
      COMPONENT_CONFIG.defaultDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      false
    );
  }

  protected patientRequestCostAssistanceUpdate(
    costAssistance: PatientRequestCostAssistance
  ): void {
    this.openDialog(
      PatientRequestCostAssistanceUpdateComponent,
      { cost_assistance: costAssistance },
      COMPONENT_CONFIG.defaultDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected patientRequestCostAssistanceDelete(
    costAssistance: PatientRequestCostAssistance
  ): void {
    this.openDialog(
      PatientRequestCostAssistanceDeleteComponent,
      { cost_assistance: costAssistance },
      COMPONENT_CONFIG.deleteDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected costAssistanceDailies(costAssistance: PatientRequestCostAssistance): void {
    this.openDialog(
      CostAssistanceDailiesComponent,
      { cost_assistance: costAssistance, roles: this.roles() },
      COMPONENT_CONFIG.dailiesDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected patientRequestCostAssistanceRequirement(
    costAssistance: PatientRequestCostAssistance
  ): void {
    this.openDialog(
      PatientRequestCostAssistanceRequirementComponent,
      { cost_assistance: costAssistance },
      COMPONENT_CONFIG.requirementDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private fetchCostAssistances(showLoading = false): void {
    const currentRequestId = this.requestId();

    if (!currentRequestId) {
      this.isLoading.set(false);
      return;
    }

    if (showLoading) {
      this.isLoading.set(true);
    }

    this.fetchBalance();

    this.costAssistanceService
      .getCostAssistances(currentRequestId)
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (
          response:
            | PatientRequestCostAssistance[]
            | { data?: PatientRequestCostAssistance[] }
        ) => {
          const items = Array.isArray(response) ? response : response?.data || [];
          this.costAssistancesList.set(items);
        },
        error: (err: HttpErrorResponse) => {
          this.costAssistancesList.set([]);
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

    this.costAssistanceService
      .getBalance(currentCareId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response: number | BalanceResponse | null | undefined) => {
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
    this.costAssistancesChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === COMPONENT_CONFIG.updateEvent) {
        this.fetchCostAssistances(false);
      }
    };
  }

  private openDialog<T>(
    component: ComponentType<T>,
    data: PatientRequestCostAssistancesDialogData,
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
          this.handleCostAssistanceChange();
        }
      });
  }

  private handleCostAssistanceChange(): void {
    this.fetchCostAssistances(false);
    this.costAssistancesChannel.postMessage(COMPONENT_CONFIG.updateEvent);
  }
}