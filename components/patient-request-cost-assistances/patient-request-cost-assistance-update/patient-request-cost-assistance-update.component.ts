import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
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
import { MatSelectModule } from '@angular/material/select';

// Services, Models & Interfaces
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-cost-assistances-channel',
  updateEvent: 'update',
  patientLabel: 'Paciente',
  escortLabel: 'Acompanhante',
  passengerFallbackPrefix: 'Passageiro',
  missingIdErrorMessage: 'Identificador da ajuda de custo não encontrado.',
  successMessage: 'Ajuda de custo atualizada com sucesso!',
  errorMessage: 'Ocorreu um erro ao atualizar a ajuda de custo.',
} as const;

interface UnifiedPassengerOption {
  id: number;
  name: string;
  isPatient: boolean;
  typeLabel: string;
}

type PatientRequestCostAssistanceUpdateDialogData = {
  cost_assistance?: PatientRequestCostAssistance;
  patient_request?: PatientRequest;
};

interface ErrorMessage {
  type: string;
  message: string;
}

interface PassengerEntityWithFullName {
  id?: number;
  name?: string;
  full_name?: string;
}

@Component({
  selector: 'app-patient-request-cost-assistance-update',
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
    MatSelectModule,
    MatIconModule,
  ],
  templateUrl: './patient-request-cost-assistance-update.component.html',
  styleUrl: './patient-request-cost-assistance-update.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestCostAssistanceUpdateComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly costAssistancesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestCostAssistanceUpdateDialogData | null>(
    MAT_DIALOG_DATA,
    { optional: true }
  );
  private readonly dialogRef = inject(MatDialogRef<PatientRequestCostAssistanceUpdateComponent>);
  private readonly fb = inject(FormBuilder);
  private readonly costAssistanceService = inject(PatientRequestCostAssistanceService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected updateCostAssistanceForm!: FormGroup;

  protected readonly passengersOptions = signal<UnifiedPassengerOption[]>([]);
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly costAssistance = computed<PatientRequestCostAssistance | null>(
    () => this.data?.cost_assistance ?? null
  );
  protected readonly costAssistanceId = computed<number | null>(
    () => this.costAssistance()?.id ?? null
  );

  // Mapeamento de Mensagens de Erro Tipado
  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    name: [
      { type: 'required', message: 'O nome da ajuda de custo é obrigatório.' },
    ],
    type: [
      { type: 'required', message: 'O tipo da ajuda de custo é obrigatório.' },
    ],
    passenger_id: [],
    bank: [],
    agency: [],
    account: [],
  };

  // ==========================================
  // Construtor com Lógica Reativa (Effect)
  // ==========================================
  constructor() {
    effect(() => {
      if (!this.updateCostAssistanceForm) {
        return;
      }

      if (this.isSubmitting()) {
        this.updateCostAssistanceForm.disable({ emitEvent: false });
      } else {
        this.updateCostAssistanceForm.enable({ emitEvent: false });
        // Mantém o campo de tipo sempre desabilitado
        this.updateCostAssistanceForm.get('type')?.disable({ emitEvent: false });
      }
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.initForm();
    this.extractPassengers();
  }

  ngOnDestroy(): void {
    this.costAssistancesChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onSubmit(): void {
    const costAssistanceId = this.costAssistanceId();

    if (!costAssistanceId) {
      this.messageService.showMessage(COMPONENT_CONFIG.missingIdErrorMessage);
      return;
    }

    if (this.updateCostAssistanceForm.invalid) {
      this.updateCostAssistanceForm.markAllAsTouched();
      return;
    }

    if (this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);

    const payload = this.updateCostAssistanceForm.getRawValue();

    this.costAssistanceService
      .updateCostAssistance(costAssistanceId, payload)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.costAssistancesChannel.postMessage(COMPONENT_CONFIG.updateEvent);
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
    const costAssistance = this.costAssistance();

    this.updateCostAssistanceForm = this.fb.group({
      name: [costAssistance?.name ?? null, [Validators.required]],
      type: [{ value: costAssistance?.type ?? null, disabled: true }, [Validators.required]],
      passenger_id: [costAssistance?.passenger_id ?? null],
      bank: [costAssistance?.bank ?? null],
      agency: [costAssistance?.agency ?? null],
      account: [costAssistance?.account ?? null],
    });
  }

  /**
   * Extrai e desduplica a lista de passageiros vinculados às viagens
   * da solicitação do paciente.
   */
  private extractPassengers(): void {
    const travels =
      this.data?.patient_request?.travels ||
      this.costAssistance()?.patient_request?.travels ||
      [];
    const mapPassengers = new Map<string, UnifiedPassengerOption>();

    for (const travel of travels) {
      const passengers = travel?.passengers || [];

      for (const item of passengers) {
        const isPatient = Boolean(item?.is_patient);
        const entity = (
          isPatient ? item?.patient || item : item?.escort
        ) as PassengerEntityWithFullName | undefined;

        if (entity?.id && typeof item.id === 'number') {
          const mapKey = `${isPatient ? 'patient' : 'escort'}-${entity.id}`;

          if (!mapPassengers.has(mapKey)) {
            mapPassengers.set(mapKey, {
              id: item.id,
              name:
                entity.name ||
                entity.full_name ||
                `${COMPONENT_CONFIG.passengerFallbackPrefix} ${entity.id}`,
              isPatient,
              typeLabel: isPatient
                ? COMPONENT_CONFIG.patientLabel
                : COMPONENT_CONFIG.escortLabel,
            });
          }
        }
      }
    }

    this.passengersOptions.set(Array.from(mapPassengers.values()));
  }
}