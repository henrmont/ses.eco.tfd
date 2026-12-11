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
import { finalize } from 'rxjs';
import { saveAs } from 'file-saver';

// Angular Material & CDK
import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';

// Core, Services & Models
import { MessageService } from '../../../../core/services/message.service';
import { StorageService } from '../../../../core/services/storage.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestAttachment } from '../../../models/patient-request-attachment.model';
import { PatientRequestService } from '../../../services/patient-request.service';

// Dialog Components
import { PatientRequestAttachmentCreateComponent } from '../patient-request-attachment-create/patient-request-attachment-create.component';
import { PatientRequestAttachmentDeleteComponent } from '../patient-request-attachment-delete/patient-request-attachment-delete.component';
import { PatientRequestAttachmentUpdateComponent } from '../patient-request-attachment-update/patient-request-attachment-update.component';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelNames: [
    'tfd-patient-requests-channel',
    'tfd-opinions-channel',
    'tfd-travels-channel',
    'tfd-cost-assistances-channel',
    'tfd-accountabilities-channel',
  ] as const,
  updateEvent: 'update',
  storageContext: 'tfd',
  fallbackFileNamePrefix: 'anexo',
  defaultDialogWidth: '400px',
  defaultDialogHeight: 'auto',
  forbiddenDownloadMessage: 'Você não tem permissão para baixar este arquivo.',
  downloadErrorMessage: 'Erro ao realizar o download do arquivo.',
  loadErrorMessage: 'Não foi possível carregar os anexos da solicitação.',
} as const;

interface PatientRequestAttachmentDialogData {
  patient_request?: PatientRequest;
  patient_request_attachment?: PatientRequestAttachment;
}

@Component({
  selector: 'app-patient-request-attachments',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTableModule,
    MatTooltipModule,
  ],
  templateUrl: './patient-request-attachments.component.html',
  styleUrl: './patient-request-attachments.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestAttachmentsComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly channels: BroadcastChannel[] = COMPONENT_CONFIG.channelNames.map(
    (name) => new BroadcastChannel(name)
  );

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestAttachmentDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialog = inject(MatDialog);
  private readonly overlay = inject(Overlay);
  private readonly patientRequestService = inject(PatientRequestService);
  private readonly storageService = inject(StorageService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly displayedColumns: string[] = ['name', 'actions'];
  protected readonly dataSource = new MatTableDataSource<PatientRequestAttachment>([]);

  protected readonly isLoading = signal<boolean>(true);
  protected readonly downloadingArchiveId = signal<number | null>(null);

  private readonly patientRequestId = computed<number | null>(() => {
    const id = this.data?.patient_request?.id;
    return typeof id === 'number' && Number.isFinite(id) ? id : null;
  });

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.setupBroadcastChannels();
    this.fetchPatientRequestAttachments(true);
  }

  ngOnDestroy(): void {
    this.channels.forEach((channel) => {
      try {
        channel.onmessage = null;
        channel.close();
      } catch {
        // Ignora erro ao fechar canal já encerrado
      }
    });
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected download(archiveId: number | null | undefined, name?: string): void {
    if (!archiveId || this.downloadingArchiveId() === archiveId) return;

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

  protected patientRequestAttachmentCreate(): void {
    this.openDialog(PatientRequestAttachmentCreateComponent, this.getBaseDialogData());
  }

  protected patientRequestAttachmentUpdate(patientRequestAttachment: PatientRequestAttachment): void {
    this.openDialog(
      PatientRequestAttachmentUpdateComponent,
      this.getAttachmentDialogData(patientRequestAttachment)
    );
  }

  protected patientRequestAttachmentDelete(patientRequestAttachment: PatientRequestAttachment): void {
    this.openDialog(
      PatientRequestAttachmentDeleteComponent,
      this.getAttachmentDialogData(patientRequestAttachment)
    );
  }

  // ==========================================
  // Métodos Privados / Auxiliares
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

  private getBaseDialogData(): PatientRequestAttachmentDialogData {
    return {
      patient_request: this.data?.patient_request,
    };
  }

  private getAttachmentDialogData(
    patientRequestAttachment: PatientRequestAttachment
  ): PatientRequestAttachmentDialogData {
    return {
      ...this.getBaseDialogData(),
      patient_request_attachment: patientRequestAttachment,
    };
  }

  private fetchPatientRequestAttachments(showLoading = false): void {
    const requestId = this.patientRequestId();

    if (!requestId) {
      this.isLoading.set(false);
      return;
    }

    if (showLoading) {
      this.isLoading.set(true);
    }

    this.patientRequestService
      .getPatientRequestAttachments(requestId)
      .pipe(
        finalize(() => this.isLoading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: PatientRequestAttachment[]) => {
          this.dataSource.data = response || [];
        },
        error: (err: HttpErrorResponse) => {
          this.dataSource.data = [];
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.loadErrorMessage
          );
        },
      });
  }

  private setupBroadcastChannels(): void {
    this.channels.forEach((channel) => {
      channel.onmessage = (message: MessageEvent<string>) => {
        if (message.data === COMPONENT_CONFIG.updateEvent) {
          this.fetchPatientRequestAttachments(false);
        }
      };
    });
  }

  private openDialog<T>(
    component: ComponentType<T>,
    data: PatientRequestAttachmentDialogData,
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
      .subscribe((result) => {
        if (result && requiresRefresh) {
          this.handleAttachmentChange();
        }
      });
  }

  private handleAttachmentChange(): void {
    this.fetchPatientRequestAttachments(false);
    this.notifyAllChannels(COMPONENT_CONFIG.updateEvent);
  }

  private notifyAllChannels(message: string): void {
    this.channels.forEach((channel) => channel.postMessage(message));
  }
}