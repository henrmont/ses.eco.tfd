import { HttpErrorResponse } from '@angular/common/http';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import { CommonModule, CurrencyPipe } from '@angular/common';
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

// Core, Models & Services
import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { CostAssistanceDaily } from '../../../models/cost-assistance-daily.model';
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

// Dialog Components
import { CostAssistanceDailyCreateComponent } from '../cost-assistance-daily-create/cost-assistance-daily-create.component';
import { CostAssistanceDailyDeleteComponent } from '../cost-assistance-daily-delete/cost-assistance-daily-delete.component';
import { CostAssistanceDailyUpdateComponent } from '../cost-assistance-daily-update/cost-assistance-daily-update.component';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-cost-assistances-channel',
  updateEvent: 'update',
  loadErrorMessage: 'Não foi possível carregar as diárias da ajuda de custo.',
  defaultDialogWidth: '500px',
  defaultDialogHeight: 'auto',
  deleteDialogWidth: '400px',
} as const;

type CostAssistanceDailiesDialogData = {
  cost_assistance?: PatientRequestCostAssistance;
  cost_assistance_daily?: CostAssistanceDaily;
  roles?: Role[];
};

interface MappedCostAssistanceDaily extends CostAssistanceDaily {
  partial: number;
}

@Component({
  selector: 'app-cost-assistance-dailies',
  standalone: true,
  imports: [
    CommonModule,
    CurrencyPipe,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTableModule,
    MatTooltipModule,
  ],
  templateUrl: './cost-assistance-dailies.component.html',
  styleUrl: './cost-assistance-dailies.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CostAssistanceDailiesComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly costAssistancesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<CostAssistanceDailiesDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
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
    'value',
    'amount',
    'partial',
    'actions',
  ];
  private readonly dailiesRows = signal<MappedCostAssistanceDaily[]>([]);
  protected readonly dataSource = new MatTableDataSource<MappedCostAssistanceDaily>([]);
  protected readonly isLoading = signal<boolean>(true);

  protected readonly costAssistance = computed(() => this.data?.cost_assistance ?? null);
  protected readonly costAssistanceId = computed<number | null>(
    () => this.costAssistance()?.id ?? null
  );
  protected readonly roles = computed<Role[]>(() => this.data?.roles ?? []);

  protected readonly footerColumns = computed<readonly string[]>(() =>
    this.dailiesRows().length > 0 ? this.displayedColumns : []
  );

  protected readonly totalValue = computed<number>(() =>
    this.dailiesRows().reduce(
      (acc: number, item: MappedCostAssistanceDaily) => acc + item.partial,
      0
    )
  );

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.setupBroadcastChannel();
    this.fetchCostAssistanceDailies(true);
  }

  ngOnDestroy(): void {
    this.costAssistancesChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected checkPermissions(permissionName: string): boolean {
    return !this.roles().some((role: Role) =>
      role?.permissions?.some((p) => p?.name === permissionName)
    );
  }

  protected costAssistanceDailyCreate(): void {
    this.openDialog(
      CostAssistanceDailyCreateComponent,
      { cost_assistance: this.costAssistance() ?? undefined },
      COMPONENT_CONFIG.defaultDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected costAssistanceDailyUpdate(costAssistanceDaily: CostAssistanceDaily): void {
    this.openDialog(
      CostAssistanceDailyUpdateComponent,
      { cost_assistance_daily: costAssistanceDaily },
      COMPONENT_CONFIG.defaultDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected costAssistanceDailyDelete(costAssistanceDaily: CostAssistanceDaily): void {
    this.openDialog(
      CostAssistanceDailyDeleteComponent,
      { cost_assistance_daily: costAssistanceDaily },
      COMPONENT_CONFIG.deleteDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private fetchCostAssistanceDailies(showLoading = false): void {
    const currentCostAssistanceId = this.costAssistanceId();

    if (!currentCostAssistanceId) {
      this.isLoading.set(false);
      return;
    }

    if (showLoading) {
      this.isLoading.set(true);
    }

    this.costAssistanceService
      .getCostAssistanceDailies(currentCostAssistanceId)
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: CostAssistanceDaily[] | { data?: CostAssistanceDaily[] }) => {
          const items = Array.isArray(response) ? response : response?.data || [];
          const mapped = this.mapDailies(items);
          this.dailiesRows.set(mapped);
          this.dataSource.data = [...mapped];
        },
        error: (err: HttpErrorResponse) => {
          this.dailiesRows.set([]);
          this.dataSource.data = [];
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.loadErrorMessage
          );
        },
      });
  }

  private mapDailies(items: CostAssistanceDaily[]): MappedCostAssistanceDaily[] {
    return items.map((item: CostAssistanceDaily) => ({
      ...item,
      partial: (Number(item.amount) || 0) * (Number(item.daily_cost?.value) || 0),
    }));
  }

  private setupBroadcastChannel(): void {
    this.costAssistancesChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === COMPONENT_CONFIG.updateEvent) {
        this.fetchCostAssistanceDailies(false);
      }
    };
  }

  private openDialog<T>(
    component: ComponentType<T>,
    data: CostAssistanceDailiesDialogData,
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
        if (result !== false && result !== undefined && requiresRefresh) {
          this.handleDailyChange();
        }
      });
  }

  private handleDailyChange(): void {
    this.fetchCostAssistanceDailies(false);
    this.costAssistancesChannel.postMessage(COMPONENT_CONFIG.updateEvent);
  }
}