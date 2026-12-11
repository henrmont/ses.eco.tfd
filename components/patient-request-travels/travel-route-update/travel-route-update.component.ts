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
import { TravelRoute } from '../../../models/travel-route.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-travels-channel',
  updateEvent: 'update',
  dateTimeFormat: 'YYYY-MM-DD HH:mm:ss',
  distanceMin: 0,
  missingRouteIdMessage: 'Identificador da rota não encontrado.',
  successMessage: 'Rota atualizada com sucesso!',
  errorMessage: 'Erro ao processar a atualização da rota.',
} as const;

type TravelRouteUpdateDialogData = {
  route?: TravelRoute;
};

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-travel-route-update',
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
  templateUrl: './travel-route-update.component.html',
  styleUrl: './travel-route-update.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TravelRouteUpdateComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly travelsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<TravelRouteUpdateDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialogRef = inject(MatDialogRef<TravelRouteUpdateComponent>);
  private readonly fb = inject(FormBuilder);
  private readonly travelService = inject(PatientRequestTravelService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected updateRouteForm!: FormGroup;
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
      if (!this.updateRouteForm) {
        return;
      }

      if (this.isSubmitting()) {
        this.updateRouteForm.disable({ emitEvent: false });
      } else {
        this.updateRouteForm.enable({ emitEvent: false });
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
    try {
      this.travelsChannel.close();
    } catch {
      // Ignora falhas ao encerrar o canal
    }
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected setDepartureDate(event: MatDatepickerInputEvent<Moment | Date | null>): void {
    if (event.value) {
      const parsedDate = moment(event.value);
      if (parsedDate.isValid()) {
        const ctrl = this.updateRouteForm.get('departure');
        ctrl?.setValue(parsedDate, { emitEvent: true });
        ctrl?.markAsDirty();
      }
    }
  }

  protected setArrivalDate(event: MatDatepickerInputEvent<Moment | Date | null>): void {
    if (event.value) {
      const parsedDate = moment(event.value);
      if (parsedDate.isValid()) {
        const ctrl = this.updateRouteForm.get('arrival');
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
    const routeId = this.data?.route?.id;

    if (!routeId) {
      this.messageService.showMessage(COMPONENT_CONFIG.missingRouteIdMessage);
      return;
    }

    if (this.updateRouteForm.invalid) {
      this.updateRouteForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);

    const rawValues = this.updateRouteForm.getRawValue();
    const payload = {
      ...rawValues,
      flight: typeof rawValues.flight === 'string' ? rawValues.flight.trim() || null : rawValues.flight,
      airplane:
        typeof rawValues.airplane === 'string' ? rawValues.airplane.trim() || null : rawValues.airplane,
      origin: typeof rawValues.origin === 'string' ? rawValues.origin.trim() : rawValues.origin,
      destination:
        typeof rawValues.destination === 'string'
          ? rawValues.destination.trim()
          : rawValues.destination,
      class: typeof rawValues.class === 'string' ? rawValues.class.trim() || null : rawValues.class,
      scales: typeof rawValues.scales === 'string' ? rawValues.scales.trim() || null : rawValues.scales,
      family: typeof rawValues.family === 'string' ? rawValues.family.trim() || null : rawValues.family,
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
      .updateRoute(routeId, payload)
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
    const route = this.data?.route;

    const departureVal = route?.departure ? moment(route.departure) : null;
    const arrivalVal = route?.arrival ? moment(route.arrival) : null;

    this.updateRouteForm = this.fb.group({
      flight: [route?.flight ?? null],
      airplane: [route?.airplane ?? null],
      departure: [departureVal, [CustomValidators.dateValidator()]],
      arrival: [arrivalVal, [CustomValidators.dateValidator()]],
      origin: [route?.origin ?? null, [Validators.required]],
      destination: [route?.destination ?? null, [Validators.required]],
      distance: [route?.distance ?? null, [Validators.min(COMPONENT_CONFIG.distanceMin)]],
      class: [route?.class ?? null],
      scales: [route?.scales ?? null],
      family: [route?.family ?? null],
    });
  }
}