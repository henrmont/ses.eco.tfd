import { ComponentType } from '@angular/cdk/portal';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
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
import { saveAs } from 'file-saver';
import { finalize } from 'rxjs';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';

// Core, Services & Models
import { MessageService } from '../../../../core/services/message.service';
import { StorageService } from '../../../../core/services/storage.service';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

// Componentes Relacionados
import { PatientRequestOpinionDetailComponent } from '../../patient-request-opinions/patient-request-opinion-detail/patient-request-opinion-detail.component';
import { PatientRequestDetailComponent } from '../../patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequestMoveFromHistoryComponent } from '../patient-request-move-from-history/patient-request-move-from-history.component';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-cost-assistances-channel',
  updateEvent: 'update',
  storageContext: 'tfd',
  fallbackFileNamePrefix: 'anexo',
  defaultDialogWidth: '1200px',
  defaultDialogHeight: '700px',
  detailDialogWidth: '1000px',
  detailDialogHeight: 'auto',
  moveDialogWidth: '400px',
  moveDialogHeight: 'auto',
  forbiddenDownloadMessage: 'Você não tem permissão para baixar este arquivo.',
  downloadErrorMessage: 'Erro ao realizar o download do arquivo.',
  historyErrorMessage: 'Erro ao carregar o histórico de solicitações.',
} as const;

interface PatientRequestHistoryDialogData {
  patient_request?: PatientRequest;
}

interface DialogSizeOptions {
  width?: string;
  height?: string;
}

@Component({
  selector: 'app-patient-request-history',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatExpansionModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
  ],
  templateUrl: './patient-request-history.component.html',
  styleUrl: './patient-request-history.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestHistoryComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly costAssistancesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestHistoryDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialog = inject(MatDialog);
  private readonly costAssistanceService = inject(PatientRequestCostAssistanceService);
  private readonly storageService = inject(StorageService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isLoading = signal<boolean>(true);
  protected readonly downloadingArchiveId = signal<number | null>(null);
  protected readonly patient_requests = signal<PatientRequest[]>([]);

  private readonly reportId = computed<number | null>(
    () => this.data?.patient_request?.report?.id ?? null
  );
  private readonly requestId = computed<number | null>(
    () => this.data?.patient_request?.id ?? null
  );

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.getHistoryPatientRequests();
  }

  ngOnDestroy(): void {
    this.costAssistancesChannel.close();
  }

  // ==========================================
  // Métodos Privados Auxiliares
  // ==========================================
  private async handleDownloadError(err: HttpErrorResponse): Promise<void> {
    const parsedMessage = await this.extractErrorMessage(err);

    if (err.status === 403) {
      this.messageService.showMessage(parsedMessage || COMPONENT_CONFIG.forbiddenDownloadMessage);
      return;
    }

    this.messageService.showMessage(parsedMessage || COMPONENT_CONFIG.downloadErrorMessage);
  }

  private async extractErrorMessage(err: HttpErrorResponse): Promise<string | undefined> {
    if (err?.error instanceof Blob) {
      try {
        const text = await err.error.text();
        const json = JSON.parse(text) as { message?: string };
        return json?.message || text || undefined;
      } catch {
        return undefined;
      }
    }

    if (typeof err?.error === 'object' && err.error !== null && 'message' in err.error) {
      const msg = (err.error as { message?: unknown }).message;
      return typeof msg === 'string' ? msg : undefined;
    }

    return undefined;
  }

  private getHistoryPatientRequests(): void {
    const currentReportId = this.reportId();
    const currentRequestId = this.requestId();

    if (!currentReportId || !currentRequestId) {
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);

    this.costAssistanceService
      .getHistoryPatientRequests(currentReportId, currentRequestId)
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: PatientRequest[] | { data?: PatientRequest[] }) => {
          const items = Array.isArray(response) ? response : response?.data || [];
          this.patient_requests.set(items);
        },
        error: (err: HttpErrorResponse) => {
          this.patient_requests.set([]);
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.historyErrorMessage
          );
        },
      });
  }

  private openDialog<TData>(
    component: ComponentType<unknown>,
    dialogData: TData,
    options: DialogSizeOptions = {}
  ) {
    return this.dialog.open(component, {
      width: options.width || COMPONENT_CONFIG.defaultDialogWidth,
      height: options.height || COMPONENT_CONFIG.defaultDialogHeight,
      disableClose: true,
      autoFocus: false,
      data: dialogData,
    });
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected download(archiveId: number | null | undefined, name?: string): void {
    if (!archiveId || this.downloadingArchiveId() === archiveId) {
      return;
    }

    this.downloadingArchiveId.set(archiveId);

    const fileName = name?.trim() || `${COMPONENT_CONFIG.fallbackFileNamePrefix}-${archiveId}`;

    this.storageService
      .download(COMPONENT_CONFIG.storageContext, archiveId)
      .pipe(
        finalize(() => this.downloadingArchiveId.set(null)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response) => {
          if (response?.archive) {
            saveAs(response.archive, fileName);
          }
        },
        error: (err: HttpErrorResponse) => {
          void this.handleDownloadError(err);
        },
      });
  }

  protected clickEvent(event: MouseEvent): void {
    event.stopPropagation();
  }

  protected showPatientRequest(patient_request: PatientRequest): void {
    this.openDialog(
      PatientRequestDetailComponent,
      { patient_request },
      {
        width: COMPONENT_CONFIG.detailDialogWidth,
        height: COMPONENT_CONFIG.detailDialogHeight,
      }
    );
  }

  protected showOpinion(opinion: PatientRequestOpinion): void {
    this.openDialog(PatientRequestOpinionDetailComponent, { opinion });
  }

  protected movePatientRequestFromHistory(patient_request: PatientRequest): void {
    this.openDialog(
      PatientRequestMoveFromHistoryComponent,
      { patient_request },
      {
        width: COMPONENT_CONFIG.moveDialogWidth,
        height: COMPONENT_CONFIG.moveDialogHeight,
      }
    )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result: boolean | undefined) => {
        if (result) {
          this.getHistoryPatientRequests();
          this.costAssistancesChannel.postMessage(COMPONENT_CONFIG.updateEvent);
        }
      });
  }
}