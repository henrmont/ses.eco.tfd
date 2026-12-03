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
import moment, { Moment } from 'moment';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerInputEvent, MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// Core, Models, Validators & Services
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { CustomValidators } from '../../../../core/validators/custom.validator';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-travels-channel',
  dateTimeFormat: 'YYYY-MM-DD HH:mm:ss',
  distanceMin: 0,
} as const;

export type TravelRouteCreateDialogData = {
  travel?: PatientRequestTravel;
};

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-travel-route-create',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './travel-route-create.component.html',
  styleUrl: './travel-route-create.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TravelRouteCreateComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly travelsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<TravelRouteCreateDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialogRef = inject(MatDialogRef<TravelRouteCreateComponent>);
  private readonly fb = inject(FormBuilder);
  private readonly travelService = inject(PatientRequestTravelService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected createRouteForm!: FormGroup;
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    origin: [
      { type: 'required', message: 'A cidade de origem é obrigatória.' },
    ],
    destination: [
      { type: 'required', message: 'A cidade de destino é obrigatória.' },
    ],
    distance: [
      { type: 'min', message: 'A distância não pode ser negativa.' },
    ],
    departure: [
      { type: 'invalidDate', message: 'Data de saída inválida.' },
    ],
    arrival: [
      { type: 'invalidDate', message: 'Data de chegada inválida.' },
    ],
    flight: [],
    airplane: [],
    class: [],
    scales: [],
    family: [],
  };

  // ==========================================
  // Construtor com Lógica Reativa (Effect)
  // ==========================================
  constructor() {
    effect(() => {
      if (!this.createRouteForm) {
        return;
      }

      if (this.isSubmitting()) {
        this.createRouteForm.disable({ emitEvent: false });
      } else {
        this.createRouteForm.enable({ emitEvent: false });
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
    this.travelsChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected setDepartureDate(event: MatDatepickerInputEvent<Moment | Date | null>): void {
    if (event.value) {
      const parsedDate = moment(event.value);
      if (parsedDate.isValid()) {
        const ctrl = this.createRouteForm.get('departure');
        ctrl?.setValue(parsedDate, { emitEvent: true });
        ctrl?.markAsDirty();
      }
    }
  }

  protected setArrivalDate(event: MatDatepickerInputEvent<Moment | Date | null>): void {
    if (event.value) {
      const parsedDate = moment(event.value);
      if (parsedDate.isValid()) {
        const ctrl = this.createRouteForm.get('arrival');
        ctrl?.setValue(parsedDate, { emitEvent: true });
        ctrl?.markAsDirty();
      }
    }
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
    const travelId = this.data?.travel?.id;

    if (this.createRouteForm.invalid || !travelId) {
      this.createRouteForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);

    const rawValues = this.createRouteForm.getRawValue();
    const payload = {
      ...rawValues,
      departure:
        rawValues.departure && moment.isMoment(rawValues.departure)
          ? rawValues.departure.format(COMPONENT_CONFIG.dateTimeFormat)
          : rawValues.departure,
      arrival:
        rawValues.arrival && moment.isMoment(rawValues.arrival)
          ? rawValues.arrival.format(COMPONENT_CONFIG.dateTimeFormat)
          : rawValues.arrival,
    };

    this.travelService
      .createRoute(travelId, payload)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(response?.message || 'Rota criada com sucesso!');
          this.travelsChannel.postMessage('update');
          this.dialogRef.close(true);
        },
        error: (err) => {
          const fallbackError = 'Erro ao processar a criação da rota.';
          this.messageService.showMessage(err?.error?.message || fallbackError);
        },
      });
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private initForm(): void {
    this.createRouteForm = this.fb.group({
      flight: [null],
      airplane: [null],
      departure: [null, [CustomValidators.dateValidator()]],
      arrival: [null, [CustomValidators.dateValidator()]],
      origin: [null, [Validators.required]],
      destination: [null, [Validators.required]],
      distance: [null, [Validators.min(COMPONENT_CONFIG.distanceMin)]],
      class: [null],
      scales: [null],
      family: [null],
    });
  }
}