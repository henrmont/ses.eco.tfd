import { CommonModule } from '@angular/common';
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
import { finalize } from 'rxjs';
import { saveAs } from 'file-saver';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';

// Core, Services & Models
import { StorageService } from '../../../../core/services/storage.service';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import { PatientRequest } from '../../../models/patient-request.model';
import {
  OpinionAreaType,
  PatientRequestOpinionService,
} from '../../../services/patient-request-opinion.service';

// Dialog Components
import { PatientRequestDetailComponent } from '../../patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequestOpinionDetailComponent } from '../patient-request-opinion-detail/patient-request-opinion-detail.component';

export interface PatientRequestHistoryDialogData {
  patient_request?: PatientRequest;
  type?: OpinionAreaType;
}

interface HistoryDialogOptions {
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
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected download(archiveId: number | null | undefined, name: string): void {
    if (!archiveId) return;

    this.storageService
      .download('tfd', archiveId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (response?.archive) {
            saveAs(response.archive, name);
          }
        },
        error: () => {},
      });
  }

  protected clickEvent(event: MouseEvent): void {
    event.stopPropagation();
  }

  protected showPatientRequest(patient_request: PatientRequest): void {
    this.openDialog(
      PatientRequestDetailComponent,
      { patient_request },
      { width: '1000px', height: 'auto' }
    );
  }

  protected showOpinion(opinion: PatientRequestOpinion): void {
    this.openDialog(PatientRequestOpinionDetailComponent, { opinion });
  }

  // ==========================================
  // Métodos Privados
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
        next: (response) => {
          this.patient_requests.set(response || []);
        },
        error: () => {
          this.patient_requests.set([]);
        },
      });
  }

  private openDialog<T, D>(
    component: ComponentType<T>,
    data: D,
    options: HistoryDialogOptions = {}
  ): void {
    this.dialog.open(component, {
      width: options.width || '1200px',
      height: options.height || '700px',
      disableClose: true,
      autoFocus: false,
      data,
    });
  }
}