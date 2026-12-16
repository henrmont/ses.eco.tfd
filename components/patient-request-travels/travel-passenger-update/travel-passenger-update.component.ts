import { HttpErrorResponse } from '@angular/common/http';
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
  AbstractControl,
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
  updateEvent: 'update',
  discountDefault: 0,
  discountMin: 0,
  discountMax: 100,
  patientLabel: 'Paciente',
  escortLabel: 'Acompanhante',
  notInformedLabel: 'Não informado',
  unknownPassengerLabel: 'Passageiro Desconhecido',
  missingPassengerIdMessage: 'Identificador do passageiro não encontrado.',
  successMessage: 'Passageiro atualizado com sucesso!',
  errorMessage: 'Erro ao processar a atualização do passageiro.',
} as const;

type TravelPassengerUpdateDialogData = {
  passenger?: TravelPassenger;
};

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

  /**
   * Mensagens de erro por campo. A ORDEM define a prioridade:
   * só a primeira mensagem cujo erro estiver presente é exibida.
   */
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
      { type: 'required', message: 'O desconto é obrigatório (use 0 para sem desconto).' },
      { type: 'min', message: 'O desconto não pode ser menor que 0%.' },
      { type: 'max', message: 'O desconto não pode exceder 100%.' },
    ],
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
    try {
      this.travelsChannel.close();
    } catch {
      // Ignora falhas ao encerrar o canal
    }
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  /** Retorna apenas a primeira mensagem de erro aplicável ao controle (ou null). */
  protected getErrorMessage(control: AbstractControl | null, field: string): string | null {
    const errors = control?.errors;
    if (!errors) {
      return null;
    }

    return this.errorMessages[field]?.find((item) => item.type in errors)?.message ?? null;
  }

  protected onSubmit(): void {
    const passengerId = this.data?.passenger?.id;

    if (!passengerId) {
      this.messageService.showMessage(COMPONENT_CONFIG.missingPassengerIdMessage);
      return;
    }

    if (this.passengerForm.invalid) {
      this.passengerForm.markAllAsTouched();
      return;
    }

    const rawValue = this.passengerForm.getRawValue();
    const payload: TravelPassenger = {
      ...rawValue,
      seat: typeof rawValue.seat === 'string' ? rawValue.seat.trim() || null : rawValue.seat,
      ticket:
        typeof rawValue.ticket === 'string' ? rawValue.ticket.trim() || null : rawValue.ticket,
    };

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
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.travelsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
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
    const passenger = this.data?.passenger;

    this.passengerForm = this.fb.group({
      tariff: [passenger?.tariff ?? null, [Validators.required, Validators.min(0)]],
      tax: [passenger?.tax ?? null, [Validators.required, Validators.min(0)]],
      // Passageiros antigos podem ter sido gravados sem desconto: assumem o padrão (0).
      discount: [
        passenger?.discount ?? COMPONENT_CONFIG.discountDefault,
        [
          Validators.required,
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
      this.passengerDisplayName.set(COMPONENT_CONFIG.notInformedLabel);
      return;
    }

    const rawName =
      passenger.patient?.name ??
      passenger.escort?.name ??
      passenger.name ??
      '';
    const name = rawName.trim() || COMPONENT_CONFIG.unknownPassengerLabel;

    const isPatient = Boolean(passenger.is_patient ?? passenger.isPatient ?? false);
    const typeLabel = isPatient ? COMPONENT_CONFIG.patientLabel : COMPONENT_CONFIG.escortLabel;

    this.passengerDisplayName.set(`${name} (${typeLabel})`);
  }
}