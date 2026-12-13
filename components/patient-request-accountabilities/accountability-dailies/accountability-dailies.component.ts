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
  effect,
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

// Core, Models e Serviços
import { Permission } from '../../../../core/models/permission.model';
import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { AccountabilityDaily } from '../../../models/accountability-daily.model';
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

// Modais do Contexto de Diárias da Prestação de Contas
import { AccountabilityDailyCreateComponent } from '../accountability-daily-create/accountability-daily-create.component';
import { AccountabilityDailyDeleteComponent } from '../accountability-daily-delete/accountability-daily-delete.component';
import { AccountabilityDailyUpdateComponent } from '../accountability-daily-update/accountability-daily-update.component';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-accountabilities-channel',
  updateEvent: 'update',
  defaultDialogWidth: '500px',
  defaultDialogHeight: 'auto',
  deleteDialogWidth: '400px',
  loadErrorMessage: 'Não foi possível carregar as diárias da prestação de contas.',
} as const;

type AccountabilityDailiesDialogData = {
  accountability?: PatientRequestAccountability;
  accountability_daily?: AccountabilityDaily;
  roles?: Role[];
};

interface MappedAccountabilityDaily extends AccountabilityDaily {
  partial: number;
}

@Component({
  selector: 'app-accountability-dailies',
  standalone: true,
  imports: [
    CommonModule,
    CurrencyPipe,
    MatDialogModule,
    MatButtonModule,
    MatTableModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './accountability-dailies.component.html',
  styleUrl: './accountability-dailies.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountabilityDailiesComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly accountabilitiesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<AccountabilityDailiesDialogData | null>(MAT_DIALOG_DATA, {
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
    'value',
    'amount',
    'partial',
    'actions',
  ];
  protected readonly dailiesList = signal<AccountabilityDaily[]>([]);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly dataSource = new MatTableDataSource<MappedAccountabilityDaily>([]);

  protected readonly accountability = computed<PatientRequestAccountability | null>(
    () => this.data?.accountability ?? null
  );
  protected readonly accountabilityId = computed<number | null>(
    () => this.accountability()?.id ?? null
  );
  protected readonly roles = computed<Role[]>(() => this.data?.roles ?? []);

  protected readonly mappedDailies = computed<MappedAccountabilityDaily[]>(() =>
    this.dailiesList().map((item: AccountabilityDaily) => ({
      ...item,
      partial: (Number(item.amount) || 0) * (Number(item.daily_cost?.value) || 0),
    }))
  );

  protected readonly footerColumns = computed<readonly string[]>(() =>
    this.dailiesList().length > 0 ? this.displayedColumns : []
  );

  protected readonly totalValue = computed<number>(() =>
    this.mappedDailies().reduce(
      (acc: number, item: MappedAccountabilityDaily) => acc + item.partial,
      0
    )
  );

  // ==========================================
  // Construtor
  // ==========================================
  constructor() {
    effect(() => {
      this.dataSource.data = this.mappedDailies();
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.setupBroadcastChannel();
    this.fetchAccountabilityDailies(true);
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
  protected accountabilityDailyCreate(): void {
    this.openDialog(
      AccountabilityDailyCreateComponent,
      { accountability: this.accountability() ?? undefined },
      COMPONENT_CONFIG.defaultDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected accountabilityDailyUpdate(accountabilityDaily: AccountabilityDaily): void {
    this.openDialog(
      AccountabilityDailyUpdateComponent,
      { accountability_daily: accountabilityDaily },
      COMPONENT_CONFIG.defaultDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected accountabilityDailyDelete(accountabilityDaily: AccountabilityDaily): void {
    this.openDialog(
      AccountabilityDailyDeleteComponent,
      { accountability_daily: accountabilityDaily },
      COMPONENT_CONFIG.deleteDialogWidth,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private fetchAccountabilityDailies(showLoading = false): void {
    const currentAccountabilityId = this.accountabilityId();

    if (!currentAccountabilityId) {
      this.isLoading.set(false);
      return;
    }

    if (showLoading) {
      this.isLoading.set(true);
    }

    this.accountabilityService
      .getAccountabilityDailies(currentAccountabilityId)
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: AccountabilityDaily[] | { data?: AccountabilityDaily[] }) => {
          const items = Array.isArray(response) ? response : response?.data || [];
          this.dailiesList.set(items);
        },
        error: (err: HttpErrorResponse) => {
          this.dailiesList.set([]);
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.loadErrorMessage
          );
        },
      });
  }

  private setupBroadcastChannel(): void {
    this.accountabilitiesChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === COMPONENT_CONFIG.updateEvent) {
        this.fetchAccountabilityDailies(false);
      }
    };
  }

  private openDialog<T>(
    component: ComponentType<T>,
    data: AccountabilityDailiesDialogData,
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
          this.handleDailyChange();
        }
      });
  }

  private handleDailyChange(): void {
    this.fetchAccountabilityDailies(false);
    this.accountabilitiesChannel.postMessage(COMPONENT_CONFIG.updateEvent);
  }
}