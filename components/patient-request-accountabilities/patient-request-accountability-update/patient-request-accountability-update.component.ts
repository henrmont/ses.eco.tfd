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
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-accountabilities-channel',
  updateEvent: 'update',
  missingIdErrorMessage: 'Identificador da prestação de contas não encontrado.',
  successMessage: 'Prestação de contas atualizada com sucesso!',
  errorMessage: 'Ocorreu um erro ao atualizar a prestação de contas.',
} as const;

type PatientRequestAccountabilityUpdateDialogData = {
  accountability?: PatientRequestAccountability;
};

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-patient-request-accountability-update',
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
  templateUrl: './patient-request-accountability-update.component.html',
  styleUrl: './patient-request-accountability-update.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestAccountabilityUpdateComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly accountabilitiesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestAccountabilityUpdateDialogData | null>(
    MAT_DIALOG_DATA,
    { optional: true }
  );
  private readonly dialogRef = inject(MatDialogRef<PatientRequestAccountabilityUpdateComponent>);
  private readonly fb = inject(FormBuilder);
  private readonly accountabilityService = inject(PatientRequestAccountabilityService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected updateAccountabilityForm!: FormGroup;
  protected readonly isSubmitting = signal<boolean>(false);

  private readonly accountabilityId = computed<number | null>(
    () => this.data?.accountability?.id ?? null
  );
  private readonly initialName = computed<string | null>(
    () => this.data?.accountability?.name ?? null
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

      if (!this.updateAccountabilityForm) {
        return;
      }

      if (submitting) {
        this.updateAccountabilityForm.disable({ emitEvent: false });
      } else {
        this.updateAccountabilityForm.enable({ emitEvent: false });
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
    if (this.updateAccountabilityForm.invalid) {
      this.updateAccountabilityForm.markAllAsTouched();
      return;
    }

    const currentAccountabilityId = this.accountabilityId();

    if (!currentAccountabilityId) {
      this.messageService.showMessage(COMPONENT_CONFIG.missingIdErrorMessage);
      return;
    }

    if (this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);

    const payload = this.updateAccountabilityForm.getRawValue();

    this.accountabilityService
      .updateAccountability(currentAccountabilityId, payload)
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
    this.updateAccountabilityForm = this.fb.group({
      name: [this.initialName(), [Validators.required]],
    });
  }
}