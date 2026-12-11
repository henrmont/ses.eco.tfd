import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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

// Core, Services & Validators
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { CustomValidators } from '../../../../core/validators/custom.validator';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  dateFormat: 'YYYY-MM-DD',
  successMessage: 'Passagens importadas com sucesso!',
  errorMessage: 'Ocorreu um erro ao processar a importação das passagens.',
} as const;

type PatientRequestTravelsImportDialogData = Record<string, unknown>;

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-patient-request-travels-import',
  standalone: true,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatDatepickerModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './patient-request-travels-import.component.html',
  styleUrl: './patient-request-travels-import.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestTravelsImportComponent implements OnInit {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestTravelsImportDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly fb = inject(FormBuilder);
  private readonly travelService = inject(PatientRequestTravelService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<PatientRequestTravelsImportComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected importTicketForm!: FormGroup;
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    import_at: [
      { type: 'required', message: 'A data de importação é obrigatória.' },
      { type: 'invalidDate', message: 'Data de importação inválida.' },
    ],
  };

  constructor() {
    effect(() => {
      if (!this.importTicketForm) {
        return;
      }

      if (this.isSubmitting()) {
        this.importTicketForm.disable({ emitEvent: false });
      } else {
        this.importTicketForm.enable({ emitEvent: false });
      }
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.initForm();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected setImportDate(event: MatDatepickerInputEvent<Moment | Date | null>): void {
    if (event.value) {
      const parsedDate = moment(event.value);
      if (parsedDate.isValid()) {
        const ctrl = this.importTicketForm.get('import_at');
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

  protected onImportTicketSubmit(): void {
    if (this.importTicketForm.invalid) {
      this.importTicketForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);

    const rawValue = this.importTicketForm.getRawValue();
    const payload = {
      ...rawValue,
      import_at:
        rawValue.import_at && moment.isMoment(rawValue.import_at)
          ? rawValue.import_at.format(COMPONENT_CONFIG.dateFormat)
          : rawValue.import_at,
    };

    this.travelService
      .importTravels(payload)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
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
    this.importTicketForm = this.fb.group({
      import_at: [null, [Validators.required, CustomValidators.dateValidator()]],
    });
  }
}