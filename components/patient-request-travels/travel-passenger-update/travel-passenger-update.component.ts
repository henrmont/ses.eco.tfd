import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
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

// Core, Services & Models
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-travels-channel',
  discountMin: 0,
  discountMax: 100,
} as const;

export interface TravelPassengerUpdateDialogData {
  passenger?: TravelPassenger;
}

interface ErrorMessage {
  type: string;
  message: string;
}

type PassengerUpdateSource = TravelPassenger & {
  patient?: { name?: string | null } | null;
  escort?: { name?: string | null } | null;
  name?: string | null;
  isPatient?: boolean;
};

@Component({
  selector: 'app-travel-passenger-update',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './travel-passenger-update.component.html',
  styleUrl: './travel-passenger-update.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TravelPassengerUpdateComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly travelsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<TravelPassengerUpdateDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialogRef = inject(MatDialogRef<TravelPassengerUpdateComponent>);
  private readonly fb = inject(FormBuilder);
  private readonly travelService = inject(PatientRequestTravelService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected passengerForm!: FormGroup;

  protected readonly isSubmitting = signal<boolean>(false);
  protected readonly passengerDisplayName = signal<string>('');

  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    tariff: [
      { type: 'required', message: 'O valor da tarifa é obrigatório.' },
      { type: 'min', message: 'O valor da tarifa não pode ser negativo.' },
    ],
    tax: [
      { type: 'required', message: 'O valor da taxa é obrigatório.' },
      { type: 'min', message: 'O valor da taxa não pode ser negativo.' },
    ],
    discount: [
      { type: 'min', message: 'O desconto não pode ser menor que 0%.' },
      { type: 'max', message: 'O desconto não pode exceder 100%.' },
    ],
    seat: [],
    ticket: [],
  };

  // ==========================================
  // Construtor com a lógica reativa do Effect
  // ==========================================
  constructor() {
    effect(() => {
      if (!this.passengerForm) {
        return;
      }

      if (this.isSubmitting()) {
        this.passengerForm.disable({ emitEvent: false });
      } else {
        this.passengerForm.enable({ emitEvent: false });
      }
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.initForm();
    this.setPassengerDisplayName();
  }

  ngOnDestroy(): void {
    this.travelsChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onSubmit(): void {
    const passengerId = this.data?.passenger?.id;

    if (!passengerId) {
      this.messageService.showMessage('Identificador do passageiro não encontrado.');
      return;
    }

    if (this.passengerForm.invalid) {
      this.passengerForm.markAllAsTouched();
      return;
    }

    const payload: TravelPassenger = this.passengerForm.getRawValue();

    this.isSubmitting.set(true);

    this.travelService
      .updatePassenger(passengerId, payload)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || 'Passageiro atualizado com sucesso!'
          );
          this.travelsChannel.postMessage('update');
          this.dialogRef.close(true);
        },
        error: (err) => {
          const fallbackError = 'Erro ao processar a atualização do passageiro.';
          this.messageService.showMessage(err?.error?.message || fallbackError);
        },
      });
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private initForm(): void {
    const passenger = this.data?.passenger;

    this.passengerForm = this.fb.group({
      tariff: [passenger?.tariff ?? null, [Validators.required, Validators.min(0)]],
      tax: [passenger?.tax ?? null, [Validators.required, Validators.min(0)]],
      discount: [
        passenger?.discount ?? null,
        [
          Validators.min(COMPONENT_CONFIG.discountMin),
          Validators.max(COMPONENT_CONFIG.discountMax),
        ],
      ],
      seat: [passenger?.seat ?? null],
      ticket: [passenger?.ticket ?? null],
    });
  }

  /**
   * Formata o nome do passageiro (Paciente ou Acompanhante) para exibição read-only.
   */
  private setPassengerDisplayName(): void {
    const passenger = this.data?.passenger as PassengerUpdateSource | undefined;

    if (!passenger) {
      this.passengerDisplayName.set('Não informado');
      return;
    }

    const name =
      passenger.patient?.name ??
      passenger.escort?.name ??
      passenger.name ??
      'Passageiro Desconhecido';

    const isPatient = Boolean(passenger.is_patient ?? passenger.isPatient ?? false);
    const typeLabel = isPatient ? 'Paciente' : 'Acompanhante';

    this.passengerDisplayName.set(`${name} (${typeLabel})`);
  }
}