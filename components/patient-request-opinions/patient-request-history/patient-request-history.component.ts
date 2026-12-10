import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ComponentType } from '@angular/cdk/portal';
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
import { PatientRequestOpinionService } from '../../../services/patient-request-opinion.service';

// Componentes Relacionados
import { PatientRequestDetailComponent } from '../../patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequestOpinionDetailComponent } from '../patient-request-opinion-detail/patient-request-opinion-detail.component';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  storageBucket: 'tfd',
  defaultDialogWidth: '1200px',
  defaultDialogHeight: '700px',
  detailDialogWidth: '1000px',
  detailDialogHeight: 'auto',
  historyErrorMessage: 'Erro ao carregar o histórico de solicitações.',
  downloadErrorMessage: 'Erro ao baixar o arquivo.',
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
export class PatientRequestHistoryComponent implements OnInit {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestHistoryDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialog = inject(MatDialog);
  private readonly opinionService = inject(PatientRequestOpinionService);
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

  // ==========================================
  // Métodos Privados Auxiliares
  // ==========================================
  private getHistoryPatientRequests(): void {
    const reportId = this.data?.patient_request?.report?.id;
    const requestId = this.data?.patient_request?.id;

    if (!reportId || !requestId) {
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);

    this.opinionService
      .getHistoryPatientRequests(reportId, requestId)
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: PatientRequest[]) => {
          this.patient_requests.set(response || []);
        },
        error: (err: HttpErrorResponse) => {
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
  ): void {
    this.dialog.open(component, {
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
  protected download(archiveId: number | null | undefined, name: string): void {
    if (!archiveId) {
      return;
    }

    this.storageService
      .download(COMPONENT_CONFIG.storageBucket, archiveId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (response?.archive) {
            saveAs(response.archive, name);
          }
        },
        error: (err: HttpErrorResponse) => {
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.downloadErrorMessage
          );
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
}