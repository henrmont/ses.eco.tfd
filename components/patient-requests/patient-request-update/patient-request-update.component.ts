import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { finalize, forkJoin, merge, startWith } from 'rxjs';
import moment, { Moment } from 'moment';

// Angular Material
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatMomentDateModule } from '@angular/material-moment-adapter';
import { MatDatepickerInputEvent, MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';

// Core, Services & Models
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { CustomValidators } from '../../../../core/validators/custom.validator';
import { HospitalUnity } from '../../../models/hospital-unity.model';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientReport } from '../../../models/patient-report.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestService } from '../../../services/patient-request.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-patient-requests-channel',
  updateEvent: 'update',
  autocompleteLimit: 10,
  dateFormat: 'DD/MM/YYYY',
  minValidYear: 1000,
  requestTypes: {
    schedule: 'Agendamento',
    lawsuit: 'Ação Judicial',
    entrance: 'Entrada',
  },
  invalidIdMessage: 'Identificador da solicitação não encontrado.',
  successMessage: 'Solicitação de paciente atualizada com sucesso!',
  errorMessage: 'Houve um erro operacional ao atualizar a solicitação.',
  loadInitialDataErrorMessage: 'Erro ao carregar dados cadastrais da solicitação.',
  loadCidsErrorMessage: 'Não foi possível carregar os CIDs/Laudos do paciente.',
} as const;

interface OptionItem {
  id?: number;
  name?: string;
  code?: string;
  lawsuit?: boolean;
  has_entrance_or_lawsuit?: boolean;
  has_entrance_or_lawsuit_finished?: boolean;
  status?: boolean;
  is_valid?: boolean;
  patient?: {
    name?: string;
  };
  [key: string]: unknown;
}

interface PatientRequestUpdateDialogData {
  patient_request?: PatientRequest;
}

interface ReportFlags {
  lawsuit: boolean;
  hasEntranceOrLawsuit: boolean;
}

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-patient-request-update',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMomentDateModule,
    MatProgressSpinnerModule,
    MatSelectModule,
  ],
  templateUrl: './patient-request-update.component.html',
  styleUrl: './patient-request-update.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestUpdateComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly requestsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestUpdateDialogData>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialogRef = inject(MatDialogRef<PatientRequestUpdateComponent>);
  private readonly fb = inject(FormBuilder);
  private readonly patientRequestService = inject(PatientRequestService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected patientRequestForm!: FormGroup;

  protected readonly isSubmitting = signal<boolean>(false);
  protected readonly selectedRequestType = signal<string | null>(
    this.data?.patient_request?.type ?? null
  );
  private readonly formStateInvalid = signal<boolean>(true);

  protected readonly isFormInvalidOrPending = computed<boolean>(
    () =>
      this.formStateInvalid() ||
      !this.selectedRequestType() ||
      this.isSubmitting()
  );

  protected readonly isScheduling = computed<boolean>(() => {
    const type = this.selectedRequestType();
    return (
      type === COMPONENT_CONFIG.requestTypes.schedule ||
      type === COMPONENT_CONFIG.requestTypes.lawsuit
    );
  });

  protected readonly patientLoading = signal<boolean>(false);
  protected readonly patientReadOnly = signal<boolean>(true);

  protected readonly cidLoading = signal<boolean>(false);
  protected readonly cidReadOnly = signal<boolean>(true);

  protected readonly hospitalLoading = signal<boolean>(false);
  protected readonly hospitalReadOnly = signal<boolean>(true);

  protected readonly currentReportFlags = signal<ReportFlags | null>(null);

  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    patient_search: [
      { type: 'required', message: 'A seleção do paciente é obrigatória.' },
    ],
    cid_search: [
      { type: 'required', message: 'A seleção de um CID/Laudo é obrigatória.' },
    ],
    hospital_search: [
      { type: 'required', message: 'A unidade hospitalar é obrigatória.' },
    ],
    type: [
      { type: 'required', message: 'Sem solicitação de entrada aprovada.' },
    ],
    consultation_date: [
      { type: 'required', message: 'A data do agendamento é obrigatória.' },
      { type: 'invalidDate', message: 'Digite uma data válida.' },
    ],
    observation: [
      { type: 'required', message: 'Insira uma observação para a solicitação.' },
    ],
  };

  private readonly patientOptions = signal<OptionItem[]>([]);
  protected readonly filteredPatientOptions = signal<OptionItem[]>([]);

  private readonly cidOptions = signal<OptionItem[]>([]);
  protected readonly filteredCidOptions = signal<OptionItem[]>([]);

  private readonly hospitalOptions = signal<OptionItem[]>([]);
  protected readonly filteredHospitalOptions = signal<OptionItem[]>([]);

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.initForm();
    this.syncFormState();
    this.setupFormStateListener();
    this.setupAutocompleteFilters();
    this.registerCleaners();
    this.loadInitialDialogData();
  }

  ngOnDestroy(): void {
    this.requestsChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected displayPatient(patient?: OptionItem | null): string {
    return patient?.name || '';
  }

  protected displayCid(report?: OptionItem | null): string {
    return report?.code && report?.name ? `${report.code} - ${report.name}` : '';
  }

  protected displayHospitalUnity(hospitalUnity?: OptionItem | null): string {
    return hospitalUnity?.name || '';
  }

  protected setPatient(patientCare: OptionItem): void {
    if (!patientCare?.id) return;

    this.patientRequestForm.patchValue({
      cid_search: '',
      report_id: null,
    });
    this.patientRequestForm.get('report_id')?.markAsDirty();

    this.currentReportFlags.set(null);
    this.resetTypeSelection();
    this.fetchCidsForPatient(patientCare.id);
    this.syncFormState();
  }

  protected setCid(report: OptionItem): void {
    if (!report?.id) return;

    const originalRequest = this.data?.patient_request;
    const reportIdCtrl = this.patientRequestForm.get('report_id');
    reportIdCtrl?.setValue(report.id);
    reportIdCtrl?.markAsDirty();

    const lawsuit = Boolean(report.lawsuit);
    const hasEntranceOrLawsuit = Boolean(report.has_entrance_or_lawsuit);
    const hasEntranceOrLawsuitFinished = Boolean(report.has_entrance_or_lawsuit_finished);

    this.currentReportFlags.set({ lawsuit, hasEntranceOrLawsuit });

    const typeCtrl = this.patientRequestForm.get('type');

    if (report.id !== originalRequest?.report_id) {
      let autoValue: string | null = null;

      if (hasEntranceOrLawsuitFinished) {
        autoValue = COMPONENT_CONFIG.requestTypes.schedule;
      } else if (!hasEntranceOrLawsuit) {
        autoValue = lawsuit
          ? COMPONENT_CONFIG.requestTypes.lawsuit
          : COMPONENT_CONFIG.requestTypes.entrance;
      }

      if (autoValue) {
        typeCtrl?.setValue(autoValue);
        typeCtrl?.markAsDirty();
        this.setType(autoValue);
      } else {
        this.resetTypeSelection();
      }
    } else {
      typeCtrl?.setValue(originalRequest?.type ?? null);
      this.setType(originalRequest?.type);
    }

    this.syncFormState();
  }

  protected setHospitalUnity(hospital: OptionItem): void {
    if (!hospital?.id) return;

    const hospitalIdCtrl = this.patientRequestForm.get('hospital_unity_id');
    hospitalIdCtrl?.setValue(hospital.id);
    hospitalIdCtrl?.markAsDirty();
    this.syncFormState();
  }

  protected setType(value?: string | null): void {
    const normalizedType = value ?? null;
    this.selectedRequestType.set(normalizedType);

    const isSched =
      normalizedType === COMPONENT_CONFIG.requestTypes.schedule ||
      normalizedType === COMPONENT_CONFIG.requestTypes.lawsuit;

    const dateControl = this.patientRequestForm.get('consultation_date');
    if (!dateControl) return;

    if (isSched && !this.isSubmitting()) {
      dateControl.enable();
      dateControl.setValidators([Validators.required, CustomValidators.dateValidator()]);
    } else {
      dateControl.disable();
      dateControl.setValue(null);
      dateControl.clearValidators();
    }
    dateControl.updateValueAndValidity();
    this.syncFormState();
  }

  protected onConsultationDateInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const rawValue = input.value.trim();
    const control = this.patientRequestForm.get('consultation_date');
    if (!control) return;

    if (!rawValue) {
      control.setValue(null, { emitEvent: false });
      control.updateValueAndValidity();
      this.syncFormState();
      return;
    }

    const digitsOnly = rawValue.replace(/\D/g, '');
    if (digitsOnly.length < 8) return;

    const formatted = `${digitsOnly.slice(0, 2)}/${digitsOnly.slice(2, 4)}/${digitsOnly.slice(4, 8)}`;
    const parsed = moment(formatted, COMPONENT_CONFIG.dateFormat, true);

    if (!parsed.isValid() || parsed.year() < COMPONENT_CONFIG.minValidYear) {
      control.setErrors({ ...(control.errors ?? {}), invalidDate: true });
      control.markAsTouched();
      this.syncFormState();
      return;
    }

    this.clearDateError(control, 'invalidDate');
    control.setValue(parsed, { emitEvent: false });
    control.updateValueAndValidity();
    this.patientRequestForm.markAsDirty();
    this.syncFormState();
  }

  protected setConsultationDate(event: MatDatepickerInputEvent<Moment | null>): void {
    const control = this.patientRequestForm.get('consultation_date');
    if (!control) return;

    if (event.value && moment.isMoment(event.value) && event.value.isValid()) {
      if (event.value.year() < COMPONENT_CONFIG.minValidYear) {
        control.setErrors({ ...(control.errors ?? {}), invalidDate: true });
        control.markAsTouched();
        this.syncFormState();
        return;
      }

      this.clearDateError(control, 'invalidDate');
      control.setValue(event.value, { emitEvent: true });
      control.markAsDirty();
      this.syncFormState();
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
    const patientRequestId = this.data?.patient_request?.id;
    if (!patientRequestId) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidIdMessage);
      return;
    }

    const rawValue = this.patientRequestForm.getRawValue() as PatientRequest;

    if (this.patientRequestForm.invalid || !rawValue.type) {
      this.patientRequestForm.markAllAsTouched();
      this.patientRequestForm.get('type')?.markAsTouched();
      this.syncFormState();
      return;
    }

    this.isSubmitting.set(true);
    this.patientRequestForm.disable({ emitEvent: false });

    this.patientRequestService
      .updatePatientRequest(patientRequestId, rawValue)
      .pipe(
        finalize(() => {
          this.isSubmitting.set(false);
          this.restoreFormStateAfterSubmit();
          this.syncFormState();
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.requestsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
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
    const request = this.data?.patient_request;
    const initialDate = request?.consultation_date ? moment(request.consultation_date) : null;

    this.patientRequestForm = this.fb.group({
      patient_search: [{ value: null, disabled: true }, [Validators.required]],
      report_id: [request?.report_id ?? null, [Validators.required]],
      cid_search: [{ value: null, disabled: true }, [Validators.required]],
      type: [{ value: request?.type ?? null, disabled: true }, [Validators.required]],
      consultation_date: [{ value: initialDate, disabled: true }],
      hospital_unity_id: [request?.hospital_unity_id ?? null, [Validators.required]],
      hospital_search: [{ value: null, disabled: true }, [Validators.required]],
      observation: [request?.observation ?? '', [Validators.required]],
    });
  }

  private setupFormStateListener(): void {
    merge(this.patientRequestForm.statusChanges, this.patientRequestForm.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncFormState());
  }

  private syncFormState(): void {
    this.formStateInvalid.set(
      !this.patientRequestForm ||
        this.patientRequestForm.invalid ||
        this.patientRequestForm.pending ||
        this.patientRequestForm.pristine
    );
  }

  private setupAutocompleteFilters(): void {
    const patientCtrl = this.patientRequestForm.get('patient_search');
    if (patientCtrl) {
      patientCtrl.valueChanges
        .pipe(startWith(''), takeUntilDestroyed(this.destroyRef))
        .subscribe((value) => {
          const term = typeof value === 'string' ? value : this.displayPatient(value);
          this.filteredPatientOptions.set(this.filterPatient(term));
        });
    }

    const cidCtrl = this.patientRequestForm.get('cid_search');
    if (cidCtrl) {
      cidCtrl.valueChanges
        .pipe(startWith(''), takeUntilDestroyed(this.destroyRef))
        .subscribe((value) => {
          const term = typeof value === 'string' ? value : this.displayCid(value);
          this.filteredCidOptions.set(this.filterCid(term));
        });
    }

    const hospitalCtrl = this.patientRequestForm.get('hospital_search');
    if (hospitalCtrl) {
      hospitalCtrl.valueChanges
        .pipe(startWith(''), takeUntilDestroyed(this.destroyRef))
        .subscribe((value) => {
          const term = typeof value === 'string' ? value : this.displayHospitalUnity(value);
          this.filteredHospitalOptions.set(this.filterHospital(term));
        });
    }
  }

  private registerCleaners(): void {
    this.patientRequestForm
      .get('patient_search')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        if (!value || typeof value !== 'object') {
          this.patientRequestForm.patchValue({
            cid_search: '',
            report_id: null,
          });
          this.patientRequestForm.get('report_id')?.markAsDirty();

          this.cidOptions.set([]);
          this.filteredCidOptions.set([]);
          this.setControlDisabled('cid_search', true);
          this.cidReadOnly.set(true);
          this.currentReportFlags.set(null);
          this.resetTypeSelection();
        }
      });

    this.patientRequestForm
      .get('cid_search')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        if (!value || typeof value !== 'object') {
          this.patientRequestForm.get('report_id')?.setValue(null);
          this.patientRequestForm.get('report_id')?.markAsDirty();

          this.currentReportFlags.set(null);
          this.resetTypeSelection();
        }
      });

    this.patientRequestForm
      .get('hospital_search')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        if (!value || typeof value !== 'object') {
          this.patientRequestForm.get('hospital_unity_id')?.setValue(null);
          this.patientRequestForm.get('hospital_unity_id')?.markAsDirty();
        }
      });
  }

  private loadInitialDialogData(): void {
    this.patientLoading.set(true);
    this.hospitalLoading.set(true);
    this.cidLoading.set(true);

    this.setControlDisabled('patient_search', true);
    this.setControlDisabled('hospital_search', true);
    this.setControlDisabled('cid_search', true);

    const request = this.data?.patient_request;
    const currentPatientCareId = request?.report?.patient_care?.id;

    forkJoin({
      patients: this.patientRequestService.getPatients(),
      hospitals: this.patientRequestService.getHospitalUnities(),
      cids: currentPatientCareId
        ? this.patientRequestService.getReports(currentPatientCareId)
        : ([] as PatientReport[]),
    })
      .pipe(
        finalize(() => {
          this.patientLoading.set(false);
          this.hospitalLoading.set(false);
          this.cidLoading.set(false);
          this.syncFormState();
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (res) => {
          const mappedPatients: OptionItem[] = ((res.patients || []) as (PatientCare & OptionItem)[])
            .filter((item) => {
              const hasStatusFlag = 'status' in item ? Boolean(item.status) : true;
              const hasValidFlag = 'is_valid' in item ? Boolean(item.is_valid) : true;
              return hasStatusFlag && hasValidFlag;
            })
            .map((item) => ({
              ...item,
              name: item.patient?.name || item.name || '',
            }));

          this.patientOptions.set(mappedPatients);
          const initialPatient = request?.report?.patient_care?.patient as OptionItem | undefined;
          if (initialPatient) {
            this.patientRequestForm.get('patient_search')?.setValue(initialPatient);
          }
          const patientTerm =
            typeof this.patientRequestForm.get('patient_search')?.value === 'string'
              ? (this.patientRequestForm.get('patient_search')?.value as string)
              : this.displayPatient(initialPatient);
          this.filteredPatientOptions.set(this.filterPatient(patientTerm));
          this.patientReadOnly.set(false);
          this.setControlDisabled('patient_search', false);

          const mappedHospitals: OptionItem[] = ((res.hospitals || []) as HospitalUnity[]).map(
            (item) => ({ ...item })
          );
          this.hospitalOptions.set(mappedHospitals);
          const initialHospital = request?.hospital_unity as OptionItem | undefined;
          if (initialHospital) {
            this.patientRequestForm.get('hospital_search')?.setValue(initialHospital);
          }
          const hospitalTerm =
            typeof this.patientRequestForm.get('hospital_search')?.value === 'string'
              ? (this.patientRequestForm.get('hospital_search')?.value as string)
              : this.displayHospitalUnity(initialHospital);
          this.filteredHospitalOptions.set(this.filterHospital(hospitalTerm));
          this.hospitalReadOnly.set(false);
          this.setControlDisabled('hospital_search', false);

          if (currentPatientCareId) {
            const mappedCids: OptionItem[] = ((res.cids || []) as PatientReport[]).map((item) => ({
              ...item.cid,
              ...item,
            }));
            this.cidOptions.set(mappedCids);

            let reportToUse: OptionItem | undefined;
            if (request?.report?.cid) {
              const currentCid = mappedCids.find((c) => c.code === request?.report?.cid?.code);
              reportToUse = currentCid || (request.report as OptionItem);
              this.patientRequestForm.get('cid_search')?.setValue(reportToUse);

              const lawsuit = Boolean(reportToUse.lawsuit);
              const hasEntranceOrLawsuit = Boolean(reportToUse.has_entrance_or_lawsuit);
              this.currentReportFlags.set({ lawsuit, hasEntranceOrLawsuit });

              this.setType(request?.type);
            }

            const cidTerm =
              typeof this.patientRequestForm.get('cid_search')?.value === 'string'
                ? (this.patientRequestForm.get('cid_search')?.value as string)
                : this.displayCid(reportToUse);
            this.filteredCidOptions.set(this.filterCid(cidTerm));
            this.cidReadOnly.set(false);
            this.setControlDisabled('cid_search', false);
          } else {
            this.cidReadOnly.set(true);
            this.setControlDisabled('cid_search', true);
          }
        },
        error: (err: HttpErrorResponse) => {
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.loadInitialDataErrorMessage
          );
          this.patientReadOnly.set(true);
          this.hospitalReadOnly.set(true);
          this.cidReadOnly.set(true);
          this.setControlDisabled('patient_search', true);
          this.setControlDisabled('hospital_search', true);
          this.setControlDisabled('cid_search', true);
        },
      });
  }

  private fetchCidsForPatient(patientCareId: number): void {
    this.cidLoading.set(true);
    this.cidReadOnly.set(true);
    this.setControlDisabled('cid_search', true);

    this.patientRequestService
      .getReports(patientCareId)
      .pipe(
        finalize(() => {
          this.cidLoading.set(false);
          this.syncFormState();
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: PatientReport[]) => {
          const mapped: OptionItem[] = (response || []).map((item) => ({
            ...item.cid,
            ...item,
          }));
          this.cidOptions.set(mapped);

          const currentValue = this.patientRequestForm.get('cid_search')?.value;
          const term =
            typeof currentValue === 'string'
              ? currentValue
              : this.displayCid(currentValue as OptionItem);
          this.filteredCidOptions.set(this.filterCid(term));

          this.cidReadOnly.set(false);
          this.setControlDisabled('cid_search', false);
        },
        error: (err: HttpErrorResponse) => {
          this.cidReadOnly.set(true);
          this.cidOptions.set([]);
          this.filteredCidOptions.set([]);
          this.setControlDisabled('cid_search', true);
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.loadCidsErrorMessage
          );
        },
      });
  }

  private resetTypeSelection(): void {
    const typeControl = this.patientRequestForm.get('type');
    const dateControl = this.patientRequestForm.get('consultation_date');

    if (typeControl) {
      typeControl.setValue(null);
      typeControl.disable({ emitEvent: false });
      typeControl.markAsUntouched();
    }

    if (dateControl) {
      dateControl.setValue(null);
      dateControl.disable({ emitEvent: false });
      dateControl.clearValidators();
      dateControl.updateValueAndValidity();
    }

    this.selectedRequestType.set(null);
    this.syncFormState();
  }

  private restoreFormStateAfterSubmit(): void {
    this.patientRequestForm.enable({ emitEvent: false });
    this.setControlDisabled('patient_search', this.patientReadOnly() || this.patientLoading());
    this.setControlDisabled('cid_search', this.cidReadOnly() || this.cidLoading());
    this.setControlDisabled('hospital_search', this.hospitalReadOnly() || this.hospitalLoading());
    this.patientRequestForm.get('type')?.disable({ emitEvent: false });

    const dateControl = this.patientRequestForm.get('consultation_date');
    if (dateControl && !this.isScheduling()) {
      dateControl.disable({ emitEvent: false });
    }
  }

  private setControlDisabled(controlName: string, disabled: boolean): void {
    const ctrl = this.patientRequestForm.get(controlName);
    if (!ctrl) return;
    if (disabled) {
      ctrl.disable({ emitEvent: false });
    } else {
      ctrl.enable({ emitEvent: false });
    }
  }

  private clearDateError(control: ReturnType<FormGroup['get']>, errorKey: string): void {
    if (!control?.errors || !(errorKey in control.errors)) return;
    const { [errorKey]: _, ...remainingErrors } = control.errors;
    control.setErrors(Object.keys(remainingErrors).length > 0 ? remainingErrors : null);
  }

  private filterPatient(term: string): OptionItem[] {
    const filterValue = term.trim().toLowerCase();
    const list = this.patientOptions();
    if (!filterValue) return list.slice(0, COMPONENT_CONFIG.autocompleteLimit);

    return list
      .filter((opt) => this.displayPatient(opt).toLowerCase().includes(filterValue))
      .slice(0, COMPONENT_CONFIG.autocompleteLimit);
  }

  private filterCid(term: string): OptionItem[] {
    const filterValue = term.trim().toLowerCase();
    const list = this.cidOptions();
    if (!filterValue) return list.slice(0, COMPONENT_CONFIG.autocompleteLimit);

    return list
      .filter(
        (opt) =>
          opt.name?.toLowerCase().includes(filterValue) ||
          opt.code?.toLowerCase().includes(filterValue)
      )
      .slice(0, COMPONENT_CONFIG.autocompleteLimit);
  }

  private filterHospital(term: string): OptionItem[] {
    const filterValue = term.trim().toLowerCase();
    const list = this.hospitalOptions();
    if (!filterValue) return list.slice(0, COMPONENT_CONFIG.autocompleteLimit);

    return list
      .filter((opt) => this.displayHospitalUnity(opt).toLowerCase().includes(filterValue))
      .slice(0, COMPONENT_CONFIG.autocompleteLimit);
  }
}