import { HttpErrorResponse } from '@angular/common/http';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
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

// Core, Services & Models
import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import { PatientRequest } from '../../../models/patient-request.model';
import {
  OpinionAreaType,
  PatientRequestOpinionService,
} from '../../../services/patient-request-opinion.service';

// Dialog Components
import { PatientRequestOpinionCreateComponent } from '../patient-request-opinion-create/patient-request-opinion-create.component';
import { PatientRequestOpinionDeleteComponent } from '../patient-request-opinion-delete/patient-request-opinion-delete.component';
import { PatientRequestOpinionDetailComponent } from '../patient-request-opinion-detail/patient-request-opinion-detail.component';
import { PatientRequestOpinionUpdateComponent } from '../patient-request-opinion-update/patient-request-opinion-update.component';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-opinions-channel',
  updateEvent: 'update',
  notInformedLabel: 'Não informado',
  maxNameLength: 30,
  namePrefixLength: 18,
  nameSuffixLength: 5,
  loadErrorMessage: 'Não foi possível carregar os pareceres da solicitação.',
  defaultDialogHeight: 'auto',
  dialogWidths: {
    large: '1200px',
    small: '400px',
  },
} as const;

interface PatientRequestOpinionDialogData {
  opinion?: PatientRequestOpinion;
  patient_request?: PatientRequest;
  roles?: Role[];
  type?: OpinionAreaType;
}

interface OpinionTableRow extends PatientRequestOpinion {
  responsibleName: string;
  rawOpinion: PatientRequestOpinion;
}

@Component({
  selector: 'app-patient-request-opinions',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTableModule,
    MatTooltipModule,
  ],
  templateUrl: './patient-request-opinions.component.html',
  styleUrl: './patient-request-opinions.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestOpinionsComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly opinionsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestOpinionDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialog = inject(MatDialog);
  private readonly overlay = inject(Overlay);
  private readonly opinionService = inject(PatientRequestOpinionService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly displayedColumns: readonly string[] = [
    'name',
    'owner',
    'is_approved',
    'actions',
  ];
  protected readonly dataSource = new MatTableDataSource<OpinionTableRow>([]);
  protected readonly isLoading = signal<boolean>(true);

  protected readonly areaType = computed<OpinionAreaType | null>(() => this.data?.type ?? null);
  private readonly patientRequestId = computed<number | null>(
    () => this.data?.patient_request?.id ?? null
  );

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.listenToBroadcastChannel();
    this.fetchOpinions(true);
  }

  ngOnDestroy(): void {
    try {
      this.opinionsChannel.close();
    } catch {
      // Ignora falhas ao encerrar o canal
    }
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected checkPermissions(permissionName: string): boolean {
    const roles = this.data?.roles || [];
    return !roles.some((role) =>
      role?.permissions?.some((p) => p?.name === permissionName)
    );
  }

  protected opinionCreate(): void {
    this.openDialog(
      PatientRequestOpinionCreateComponent,
      {
        patient_request: this.data?.patient_request,
        type: this.data?.type,
      },
      COMPONENT_CONFIG.dialogWidths.large,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected opinionDetail(row: OpinionTableRow): void {
    this.openDialog(
      PatientRequestOpinionDetailComponent,
      {
        opinion: row.rawOpinion,
        type: this.data?.type,
      },
      COMPONENT_CONFIG.dialogWidths.large,
      COMPONENT_CONFIG.defaultDialogHeight,
      false
    );
  }

  protected opinionUpdate(row: OpinionTableRow): void {
    this.openDialog(
      PatientRequestOpinionUpdateComponent,
      {
        opinion: row.rawOpinion,
        type: this.data?.type,
      },
      COMPONENT_CONFIG.dialogWidths.large,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  protected opinionDelete(row: OpinionTableRow): void {
    this.openDialog(
      PatientRequestOpinionDeleteComponent,
      {
        opinion: row.rawOpinion,
        type: this.data?.type,
      },
      COMPONENT_CONFIG.dialogWidths.small,
      COMPONENT_CONFIG.defaultDialogHeight,
      true
    );
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private fetchOpinions(showLoading = false): void {
    const requestId = this.patientRequestId();
    const requestType = this.areaType();

    if (!requestId || !requestType) {
      this.isLoading.set(false);
      return;
    }

    if (showLoading) {
      this.isLoading.set(true);
    }

    this.opinionService
      .getOpinions(requestType, requestId)
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: PatientRequestOpinion[]) => {
          this.dataSource.data = (response || []).map((item) => this.mapOpinionRow(item));
        },
        error: (err: HttpErrorResponse) => {
          this.dataSource.data = [];
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.loadErrorMessage
          );
        },
      });
  }

  private mapOpinionRow(item: PatientRequestOpinion): OpinionTableRow {
    const rawName = item.name?.trim() || '';
    const rawProfessional = item.professional?.name?.trim() || COMPONENT_CONFIG.notInformedLabel;

    return {
      ...item,
      name: this.formatOpinionName(rawName),
      responsibleName: this.formatResponsibleName(rawProfessional),
      rawOpinion: item,
    };
  }

  private formatOpinionName(name: string): string {
    if (!name || name.length <= COMPONENT_CONFIG.maxNameLength) {
      return name;
    }

    return `${name.slice(0, COMPONENT_CONFIG.namePrefixLength)} ...${name.slice(-COMPONENT_CONFIG.nameSuffixLength)}`;
  }

  private formatResponsibleName(name: string): string {
    if (!name || name === COMPONENT_CONFIG.notInformedLabel) {
      return COMPONENT_CONFIG.notInformedLabel;
    }

    const parts = name.split(/\s+/);
    return parts.length <= 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1]}`;
  }

  private listenToBroadcastChannel(): void {
    this.opinionsChannel.onmessage = (message: MessageEvent<string>) => {
      if (message.data === COMPONENT_CONFIG.updateEvent) {
        this.fetchOpinions(false);
      }
    };
  }

  private openDialog<T>(
    component: ComponentType<T>,
    data: PatientRequestOpinionDialogData,
    width: string = COMPONENT_CONFIG.dialogWidths.large,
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
      .subscribe((result) => {
        if (result && requiresRefresh) {
          this.handleOpinionChange();
        }
      });
  }

  private handleOpinionChange(): void {
    this.fetchOpinions(false);
    this.opinionsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
  }
}