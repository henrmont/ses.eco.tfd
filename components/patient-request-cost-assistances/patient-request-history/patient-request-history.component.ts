import { ComponentType } from '@angular/cdk/portal';
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { saveAs } from 'file-saver';
import { finalize } from 'rxjs';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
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

// Modais e Componentes Relacionados
import { PatientRequestOpinionDetailComponent } from '../../patient-request-opinions/patient-request-opinion-detail/patient-request-opinion-detail.component';
import { PatientRequestDetailComponent } from '../../patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequestMoveFromHistoryComponent } from '../patient-request-move-from-history/patient-request-move-from-history.component';

const COMPONENT_CONFIG = {
  channelName: 'tfd-cost-assistances-channel',
  updateEvent: 'update',
  storageContext: 'tfd',
} as const;

export type PatientRequestHistoryDialogData = {
  patient_request?: PatientRequest;
};

interface DialogDimensions {
  width?: string;
  height?: string;
}

interface DownloadArchiveResponse {
  archive?: Blob | string;
}

@Component({
  selector: 'app-patient-request-history',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    MatExpansionModule,
    MatCardModule,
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
  protected readonly patient_requests = signal<PatientRequest[]>([]);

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
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected download(archiveId: number | null | undefined, name: string): void {
    if (!archiveId) {
      return;
    }

    this.storageService
      .download(COMPONENT_CONFIG.storageContext, archiveId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response: DownloadArchiveResponse) => {
          if (response?.archive) {
            saveAs(response.archive, name);
          }
        },
        error: (err: { error?: { message?: string } }) => {
          const fallbackError = 'Não foi possível baixar o arquivo.';
          this.messageService.showMessage(err?.error?.message || fallbackError);
        },
      });
  }

  protected clickEvent(event: MouseEvent): void {
    event.stopPropagation();
  }

  protected showPatientRequest(patientRequest: PatientRequest): void {
    this.openDialog(
      PatientRequestDetailComponent,
      { patient_request: patientRequest },
      { width: '1000px', height: 'auto' }
    );
  }

  protected showOpinion(opinion: PatientRequestOpinion): void {
    this.openDialog(PatientRequestOpinionDetailComponent, { opinion });
  }

  protected movePatientRequestFromHistory(patientRequest: PatientRequest): void {
    this.openDialog<
      PatientRequestMoveFromHistoryComponent,
      { patient_request: PatientRequest },
      boolean
    >(
      PatientRequestMoveFromHistoryComponent,
      { patient_request: patientRequest },
      { width: '400px', height: 'auto' }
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

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================

  /**
   * Busca o histórico de requisições de forma reativa e segura.
   */
  private getHistoryPatientRequests(): void {
    const reportId = this.data?.patient_request?.report?.id;
    const requestId = this.data?.patient_request?.id;

    if (!reportId || !requestId) {
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);

    this.costAssistanceService
      .getHistoryPatientRequests(reportId, requestId)
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: PatientRequest[] | { data?: PatientRequest[] }) => {
          const items = Array.isArray(response) ? response : response?.data || [];
          this.patient_requests.set(items);
        },
        error: (err: { error?: { message?: string } }) => {
          this.patient_requests.set([]);
          const fallbackError = 'Não foi possível carregar o histórico de solicitações.';
          this.messageService.showMessage(err?.error?.message || fallbackError);
        },
      });
  }

  /**
   * Centraliza a abertura de modais com tipagem genérica para reutilização limpa.
   */
  private openDialog<T, D = Record<string, unknown>, R = unknown>(
    component: ComponentType<T>,
    data: D,
    options: DialogDimensions = {}
  ): MatDialogRef<T, R> {
    return this.dialog.open<T, D, R>(component, {
      width: options.width || '1200px',
      height: options.height || '700px',
      disableClose: true,
      autoFocus: false,
      data,
    });
  }
}