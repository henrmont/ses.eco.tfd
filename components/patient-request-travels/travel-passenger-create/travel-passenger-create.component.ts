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
import { MatSelectModule } from '@angular/material/select';

// Core, Services, Models & Enums
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PassengerType } from '../../../enums/passenger-type';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-travels-channel',
  updateEvent: 'update',
  childMaxAge: 11,
  discountDefault: 0,
  discountMin: 0,
  discountMax: 100,
  patientLabel: 'Paciente',
  escortLabel: 'Acompanhante',
  unnamedPassengerLabel: 'Sem nome',
  successMessage: 'Passageiro adicionado com sucesso!',
  errorMessage: 'Erro ao processar o cadastro do passageiro.',
} as const;

type UnifiedPassengerOption = {
  id?: number;
  name?: string;
  isPatient?: boolean;
  typeLabel?: string;
  birthDate?: string | Date | null;
};

type TravelPassengerCreateDialogData = {
  travel?: PatientRequestTravel;
  currentPassengers?: TravelPassenger[];
  passengers?: TravelPassenger[];
};

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-travel-passenger-create',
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
    MatSelectModule,
  ],
  templateUrl: './travel-passenger-create.component.html',
  styleUrl: './travel-passenger-create.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TravelPassengerCreateComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly travelsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<TravelPassengerCreateDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialogRef = inject(MatDialogRef<TravelPassengerCreateComponent>);
  private readonly fb = inject(FormBuilder);
  private readonly travelService = inject(PatientRequestTravelService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected createPassengerForm!: FormGroup;

  protected readonly isSubmitting = signal<boolean>(false);
  protected readonly passengersOptions = signal<UnifiedPassengerOption[]>([]);

  /**
   * Mensagens de erro por campo. A ORDEM define a prioridade:
   * só a primeira mensagem cujo erro estiver presente é exibida.
   */
  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    passenger: [
      { type: 'required', message: 'A seleção do passageiro é obrigatória.' },
      { type: 'passengerExists', message: 'Este passageiro já está cadastrado nesta viagem.' },
    ],
    tariff: [
      { type: 'required', message: 'O valor é obrigatório.' },
      { type: 'min', message: 'O valor não pode ser negativo.' },
    ],
    tax: [
      { type: 'required', message: 'O valor é obrigatório.' },
      { type: 'min', message: 'O valor não pode ser negativo.' },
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
      if (!this.createPassengerForm) {
        return;
      }

      if (this.isSubmitting()) {
        this.createPassengerForm.disable({ emitEvent: false });
      } else {
        this.createPassengerForm.enable({ emitEvent: false });
      }
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.initForm();
    this.setPassengerOptions();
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
    const travelId = this.data?.travel?.id;
    const selectedOption = this.createPassengerForm.get('passenger')?.value as
      | UnifiedPassengerOption
      | null;

    if (this.createPassengerForm.invalid || !travelId || !selectedOption) {
      this.createPassengerForm.markAllAsTouched();
      return;
    }

    const rawValue = this.createPassengerForm.getRawValue();
    const passengerData: TravelPassenger & { passenger_id?: number } = {
      is_patient: Boolean(selectedOption.isPatient),
      passenger_id: selectedOption.id,
      type: this.calculatePassengerType(selectedOption.birthDate),
      tariff: rawValue.tariff,
      tax: rawValue.tax,
      discount: rawValue.discount,
      seat: typeof rawValue.seat === 'string' ? rawValue.seat.trim() || null : rawValue.seat,
      ticket:
        typeof rawValue.ticket === 'string' ? rawValue.ticket.trim() || null : rawValue.ticket,
    };

    this.isSubmitting.set(true);

    this.travelService
      .createPassenger(travelId, passengerData)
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
    this.createPassengerForm = this.fb.group({
      passenger: [null, [Validators.required]],
      tariff: [null, [Validators.required, Validators.min(0)]],
      tax: [null, [Validators.required, Validators.min(0)]],
      discount: [
        COMPONENT_CONFIG.discountDefault,
        [
          Validators.required,
          Validators.min(COMPONENT_CONFIG.discountMin),
          Validators.max(COMPONENT_CONFIG.discountMax),
        ],
      ],
      seat: [null],
      ticket: [null],
    });
  }

  /**
   * Unifica os candidatos aptos (paciente + acompanhantes ativos) e
   * filtra os que já estão na lista atual de passageiros cadastrados.
   */
  private setPassengerOptions(): void {
    const reportData = this.data?.travel?.patient_request?.report?.patient_care;

    if (!reportData) {
      this.passengersOptions.set([]);
      return;
    }

    const rawList =
      this.data?.currentPassengers ??
      this.data?.passengers ??
      this.data?.travel?.passengers ??
      [];

    const currentList: Array<Record<string, unknown>> = Array.isArray(rawList)
      ? (rawList as Array<Record<string, unknown>>)
      : [];

    const attachedKeys = new Set(
      currentList.map((item) => {
        const isPatient = Boolean(
          item['is_patient'] ??
            item['isPatient'] ??
            item['typeLabel'] === COMPONENT_CONFIG.patientLabel
        );

        const realId = isPatient
          ? (item['patient_id'] ??
            (item['patient'] as { id?: number } | undefined)?.id ??
            item['passenger_id'] ??
            item['id'])
          : (item['escort_id'] ??
            (item['escort'] as { id?: number } | undefined)?.id ??
            item['passenger_id'] ??
            item['id']);

        return `${String(realId)}_${String(isPatient)}`;
      })
    );

    const candidates: UnifiedPassengerOption[] = [];

    if (reportData.patient) {
      const patientName = reportData.patient.name?.trim();
      candidates.push({
        id: reportData.patient.id,
        name: patientName || COMPONENT_CONFIG.unnamedPassengerLabel,
        isPatient: true,
        typeLabel: COMPONENT_CONFIG.patientLabel,
        birthDate: reportData.patient.birth_date ?? null,
      });
    }

    if (Array.isArray(reportData.escorts)) {
      for (const escort of reportData.escorts) {
        if (escort?.status === true) {
          const escortName = escort.name?.trim();
          candidates.push({
            id: escort.id,
            name: escortName || COMPONENT_CONFIG.unnamedPassengerLabel,
            isPatient: false,
            typeLabel: COMPONENT_CONFIG.escortLabel,
            birthDate: escort.birth_date ?? null,
          });
        }
      }
    }

    const availableOptions = candidates.filter((candidate) => {
      const key = `${String(candidate.id)}_${String(Boolean(candidate.isPatient))}`;
      return !attachedKeys.has(key);
    });

    this.passengersOptions.set(availableOptions);
  }

  /**
   * Calcula se o passageiro é ADT (Adulto) ou CHD (Criança)
   * com base na data de nascimento em relação à data atual.
   * Idade maior que 11 anos -> ADT | Idade menor ou igual a 11 anos -> CHD.
   */
  private calculatePassengerType(birthDateInput?: string | Date | null): PassengerType {
    if (!birthDateInput) {
      return PassengerType.ADT;
    }

    const birthDate = new Date(birthDateInput);
    const now = new Date();

    let age = now.getFullYear() - birthDate.getFullYear();
    const monthDiff = now.getMonth() - birthDate.getMonth();

    if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birthDate.getDate())) {
      age--;
    }

    return age > COMPONENT_CONFIG.childMaxAge ? PassengerType.ADT : PassengerType.CHD;
  }
}