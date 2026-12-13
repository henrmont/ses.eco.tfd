import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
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
import {
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { finalize } from 'rxjs';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// Services, Models & Enums
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-accountabilities-channel',
  updateEvent: 'update',
  missingRequestErrorMessage: 'Solicitação não encontrada.',
  successMessage: 'Prestação de contas criada com sucesso!',
  errorMessage: 'Ocorreu um erro ao criar a prestação de contas.',
} as const;

type PatientRequestAccountabilityCreateDialogData = {
  patient_request?: PatientRequest;
};

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-patient-request-accountability-create',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatIconModule,
  ],
  templateUrl: './patient-request-accountability-create.component.html',
  styleUrl: './patient-request-accountability-create.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestAccountabilityCreateComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly accountabilitiesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestAccountabilityCreateDialogData | null>(
    MAT_DIALOG_DATA,
    { optional: true }
  );
  private readonly dialogRef = inject(MatDialogRef<PatientRequestAccountabilityCreateComponent>);
  private readonly fb = inject(FormBuilder);
  private readonly accountabilityService = inject(PatientRequestAccountabilityService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected createAccountabilityForm!: FormGroup;
  protected readonly isSubmitting = signal<boolean>(false);

  private readonly requestId = computed<number | null>(
    () => this.data?.patient_request?.id ?? null
  );

  // Mapeamento de Mensagens de Erro Tipado
  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    name: [
      { type: 'required', message: 'O nome da prestação de contas é obrigatório.' },
    ],
  };

  // ==========================================
  // Construtor com Lógica Reativa (Effect)
  // ==========================================
  constructor() {
    effect(() => {
      const submitting = this.isSubmitting();

      if (!this.createAccountabilityForm) {
        return;
      }

      if (submitting) {
        this.createAccountabilityForm.disable({ emitEvent: false });
      } else {
        this.createAccountabilityForm.enable({ emitEvent: false });
      }
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.initForm();
  }

  ngOnDestroy(): void {
    this.accountabilitiesChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onSubmit(): void {
    if (this.createAccountabilityForm.invalid) {
      this.createAccountabilityForm.markAllAsTouched();
      return;
    }

    const currentRequestId = this.requestId();

    if (!currentRequestId) {
      this.messageService.showMessage(COMPONENT_CONFIG.missingRequestErrorMessage);
      return;
    }

    if (this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);

    const payload = this.createAccountabilityForm.getRawValue();

    this.accountabilityService
      .createAccountability(currentRequestId, payload)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.accountabilitiesChannel.postMessage(COMPONENT_CONFIG.updateEvent);
          this.dialogRef.close(true);
        },
        error: (err: HttpErrorResponse) => {
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.errorMessage
          );
        },
      });
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private initForm(): void {
    this.createAccountabilityForm = this.fb.group({
      name: [null, [Validators.required]],
    });
  }
}