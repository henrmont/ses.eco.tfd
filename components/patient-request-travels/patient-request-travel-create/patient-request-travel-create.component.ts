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
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { finalize } from 'rxjs';
import moment from 'moment';

// Angular Material
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';

// Core, Services, Enums & Validators
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { CustomValidators } from '../../../../core/validators/custom.validator';
import { TravelCompany } from '../../../enums/travel-company';
import { TravelTransportation } from '../../../enums/travel-transportation';
import { TravelType } from '../../../enums/travel-type';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-travels-channel',
  updateEvent: 'update',
  dateFormat: 'YYYY-MM-DD',
  minTravelDate: '1900-01-01',
  oneWayType: 'Ida',
  returnType: 'Volta',
  roundTripType: 'Ida e Volta',
  successMessage: 'Viagem criada com sucesso!',
  errorMessage: 'Erro ao processar a criação da viagem.',
} as const;

interface PatientRequestTravelCreateDialogData {
  patient_request?: PatientRequest;
}

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-patient-request-travel-create',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatChipsModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
  ],
  templateUrl: './patient-request-travel-create.component.html',
  styleUrl: './patient-request-travel-create.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestTravelCreateComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly travelsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestTravelCreateDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialogRef = inject(MatDialogRef<PatientRequestTravelCreateComponent>);
  private readonly fb = inject(FormBuilder);
  private readonly travelService = inject(PatientRequestTravelService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // Data de referência vinda da requisição do paciente
  private readonly consultationDate = this.data?.patient_request?.consultation_date;

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected createTravelForm!: FormGroup;

  protected readonly isSubmitting = signal<boolean>(false);
  protected readonly disableDepartureDate = signal<boolean>(true);
  protected readonly disableReturnDate = signal<boolean>(true);
  protected readonly minTravelDate = moment(COMPONENT_CONFIG.minTravelDate, COMPONENT_CONFIG.dateFormat);

  // Listagens Estáticas (Enums)
  protected readonly transportations = Object.values(TravelTransportation);
  protected readonly types = Object.values(TravelType);
  protected readonly airlines = Object.entries(TravelCompany).map(([key, value]) => ({ key, value }));

  /**
   * Mensagens de erro por campo. A ORDEM define a prioridade:
   * só a primeira mensagem cujo erro estiver presente é exibida.
   */
  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    transportation: [
      { type: 'required', message: 'O meio de transporte é obrigatório.' },
    ],
    departure_date: [
      // Texto digitado que não é uma data DD/MM/AAAA válida (vem antes de "required",
      // porque nesse caso o datepicker também zera o valor do controle).
      { type: 'matDatepickerParse', message: 'Digite uma data de partida válida (DD/MM/AAAA).' },
      { type: 'invalidDate', message: 'Data de partida inválida.' },
      { type: 'required', message: 'A data de partida é obrigatória.' },
      { type: 'matDatepickerMin', message: 'A data de partida deve ser a partir de 01/01/1900.' },
      { type: 'dateBefore', message: 'A data de partida é posterior à data da consulta.' },
    ],
    return_date: [
      { type: 'matDatepickerParse', message: 'Digite uma data de retorno válida (DD/MM/AAAA).' },
      { type: 'invalidDate', message: 'Data de retorno inválida.' },
      { type: 'required', message: 'A data de retorno é obrigatória.' },
      { type: 'matDatepickerMin', message: 'A data de retorno deve ser a partir de 01/01/1900.' },
      { type: 'dateAfter', message: 'A data de retorno é anterior à data da consulta.' },
    ],
  };

  // ==========================================
  // Construtor com a lógica reativa do Effect
  // ==========================================
  constructor() {
    effect(() => {
      const submitting = this.isSubmitting();
      const disableDep = this.disableDepartureDate();
      const disableRet = this.disableReturnDate();

      if (!this.createTravelForm) {
        return;
      }

      if (submitting) {
        this.createTravelForm.disable({ emitEvent: false });
        return;
      }

      this.createTravelForm.enable({ emitEvent: false });

      this.applyDateControlState(
        'departure_date',
        disableDep,
        [CustomValidators.dateValidator(), CustomValidators.dateBeforeValidator(this.consultationDate)]
      );

      this.applyDateControlState(
        'return_date',
        disableRet,
        [CustomValidators.dateValidator(), CustomValidators.dateAfterValidator(this.consultationDate)]
      );
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.initForm();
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
  protected onSelection(event: MatSelectChange): void {
    this.setType(event.value);
  }

  /** Retorna apenas a primeira mensagem de erro aplicável ao controle (ou null). */
  protected getErrorMessage(control: AbstractControl | null, field: string): string | null {
    const errors = control?.errors;
    if (!errors) {
      return null;
    }

    return this.errorMessages[field]?.find((item) => item.type in errors)?.message ?? null;
  }

  protected onlyNumbersAndSlashes(event: KeyboardEvent): boolean {
    const allowedCharacters = /^[0-9/]$/;
    if (!allowedCharacters.test(event.key)) {
      event.preventDefault();
      return false;
    }
    return true;
  }

  protected onSubmit(): void {
    const requestId = this.data?.patient_request?.id;

    if (this.createTravelForm.invalid || !requestId) {
      this.createTravelForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);

    const rawValue = this.createTravelForm.getRawValue();
    const payload = {
      ...rawValue,
      departure_date:
        rawValue.departure_date && moment.isMoment(rawValue.departure_date)
          ? rawValue.departure_date.format(COMPONENT_CONFIG.dateFormat)
          : rawValue.departure_date,
      return_date:
        rawValue.return_date && moment.isMoment(rawValue.return_date)
          ? rawValue.return_date.format(COMPONENT_CONFIG.dateFormat)
          : rawValue.return_date,
    };

    this.travelService
      .createTravel(requestId, payload)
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
    this.createTravelForm = this.fb.group({
      transportation: [null, [Validators.required]],
      type: [null],
      company: [null],
      origin: [null],
      destination: [null],
      departure_date: [
        { value: null, disabled: true },
        [
          CustomValidators.dateValidator(),
          CustomValidators.dateBeforeValidator(this.consultationDate),
        ],
      ],
      return_date: [
        { value: null, disabled: true },
        [
          CustomValidators.dateValidator(),
          CustomValidators.dateAfterValidator(this.consultationDate),
        ],
      ],
      description: [null],
      os: [null],
      locator: [null],
    });
  }

  private setType(type: string): void {
    if (type === COMPONENT_CONFIG.oneWayType) {
      this.disableDepartureDate.set(false);
      this.disableReturnDate.set(true);
    } else if (type === COMPONENT_CONFIG.returnType) {
      this.disableDepartureDate.set(true);
      this.disableReturnDate.set(false);
    } else if (type === COMPONENT_CONFIG.roundTripType) {
      this.disableDepartureDate.set(false);
      this.disableReturnDate.set(false);
    } else {
      this.disableDepartureDate.set(true);
      this.disableReturnDate.set(true);
    }
  }

  private applyDateControlState(
    controlName: string,
    disabled: boolean,
    baseValidators: ValidatorFn[]
  ): void {
    const control = this.createTravelForm.get(controlName);
    if (!control) {
      return;
    }

    if (disabled) {
      control.disable({ emitEvent: false });
      control.setValue(null, { emitEvent: false });
      control.setValidators(baseValidators);
    } else {
      control.enable({ emitEvent: false });
      control.setValidators([Validators.required, ...baseValidators]);
    }
    control.updateValueAndValidity({ emitEvent: false });
  }
}