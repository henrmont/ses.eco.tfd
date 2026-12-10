import { HttpErrorResponse } from '@angular/common/http';
import { STEPPER_GLOBAL_OPTIONS } from '@angular/cdk/stepper';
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { saveAs } from 'file-saver';
import moment, { Moment } from 'moment';
import {
  EMPTY,
  catchError,
  debounceTime,
  distinctUntilChanged,
  filter,
  finalize,
  map,
  merge,
  startWith,
  switchMap,
} from 'rxjs';

// Angular Material
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerInputEvent, MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatStepperModule } from '@angular/material/stepper';
import { MatTooltipModule } from '@angular/material/tooltip';

// Bibliotecas de Terceiros
import { NgxMaskDirective } from 'ngx-mask';

// Core, Services & Validators
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { StorageService } from '../../../../core/services/storage.service';
import { ViacepService } from '../../../../core/services/viacep.service';
import { CustomValidators } from '../../../../core/validators/custom.validator';

// Enums & Models
import { Gender } from '../../../enums/gender';
import { Ufs } from '../../../enums/ufs';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientEscort } from '../../../models/patient-escort.model';
import { PatientService } from '../../../services/patient.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-patients-channel',
  updateEvent: 'update',
  storageModule: 'tfd',
  dateFormat: 'DD/MM/YYYY',
  isoDateFormat: 'YYYY-MM-DD',
  cepDebounceMs: 400,
  cepDigitsLength: 8,
  birthDateDigitsLength: 8,
  minValidYear: 1000,
  emptyFileLabel: 'Nenhum arquivo selecionado',
  invalidIdsMessage: 'Identificadores do atendimento ou acompanhante não encontrados.',
  successMessage: 'Acompanhante atualizado com sucesso!',
  updateErrorMessage: 'Erro ao atualizar acompanhante.',
} as const;

type FileType = 'cns' | 'document' | 'address';

type PatientEscortUpdateDialogData = {
  patient_care: PatientCare;
  patient_escort: PatientEscort;
};

interface PersonalForm {
  cns: FormControl<string>;
  file_cns_id: FormControl<number | null>;
  document: FormControl<string>;
  file_document_id: FormControl<number | null>;
  name: FormControl<string>;
  relation: FormControl<string>;
  birth_date: FormControl<Moment | null>;
  gender: FormControl<string>;
  is_same_address: FormControl<boolean>;
}

interface AddressForm {
  cep: FormControl<string>;
  address: FormControl<string>;
  file_address_id: FormControl<number | null>;
  number: FormControl<string>;
  complement: FormControl<string>;
  neighborhood: FormControl<string>;
  city: FormControl<string>;
  state: FormControl<string>;
}

interface AttachedFileState {
  file: File | null;
  label: ReturnType<typeof signal<string>>;
  hasFile: ReturnType<typeof signal<boolean>>;
}

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-patient-escort-update',
  standalone: true,
  imports: [
    MatAutocompleteModule,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatStepperModule,
    MatTooltipModule,
    NgxMaskDirective,
    ReactiveFormsModule,
  ],
  providers: [
    { provide: STEPPER_GLOBAL_OPTIONS, useValue: { showError: true } },
  ],
  templateUrl: './patient-escort-update.component.html',
  styleUrl: './patient-escort-update.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientEscortUpdateComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly patientsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientEscortUpdateDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly viacepService = inject(ViacepService);
  private readonly patientService = inject(PatientService);
  private readonly messageService = inject(MessageService);
  private readonly storageService = inject(StorageService);
  private readonly dialogRef = inject(MatDialogRef<PatientEscortUpdateComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected personalForm!: FormGroup<PersonalForm>;
  protected addressForm!: FormGroup<AddressForm>;

  protected readonly isSubmitting = signal<boolean>(false);
  protected readonly isSameAddress = signal<boolean>(false);
  protected readonly hasAttachedFiles = signal<boolean>(false);
  protected readonly filteredUfsOptions = signal<string[]>(Object.keys(Ufs));

  private readonly formsInvalidOrPending = signal<boolean>(false);
  private readonly formsPristine = signal<boolean>(true);

  protected readonly isFormInvalidOrPending = computed<boolean>(() =>
    this.formsInvalidOrPending()
  );

  protected readonly isFormsPristine = computed<boolean>(
    () => this.formsPristine() && !this.hasAttachedFiles()
  );

  // Opções dos Enums Centralizadas
  protected readonly options = {
    genders: Object.values(Gender),
    ufs: Object.keys(Ufs),
  } as const;

  // Mapeamento de Mensagens de Erro Tipado
  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    cns: [
      { type: 'required', message: 'O número do CNS é obrigatório.' },
      { type: 'cnsInvalid', message: 'Número de CNS inválido.' },
      { type: 'cnsPatientExists', message: 'CNS já está vinculado ao paciente.' },
      { type: 'cnsExists', message: 'CNS já está vinculado a um acompanhante.' },
    ],
    document: [
      { type: 'required', message: 'O CPF é obrigatório.' },
      { type: 'cpfInvalid', message: 'Formato de CPF inválido.' },
      { type: 'documentPatientExists', message: 'CPF já está vinculado ao paciente.' },
      { type: 'documentExists', message: 'CPF já está vinculado a um acompanhante.' },
    ],
    name: [
      { type: 'required', message: 'O nome do acompanhante é obrigatório.' },
    ],
    gender: [
      { type: 'required', message: 'Selecione o gênero.' },
    ],
    birth_date: [
      { type: 'required', message: 'A data de nascimento é obrigatória.' },
      { type: 'invalidDate', message: 'Digite uma data válida.' },
      { type: 'futureDate', message: 'A data de nascimento está no futuro.' },
    ],
    is_same_address: [
      { type: 'required', message: 'Informe se reside no mesmo endereço.' },
    ],
    cep: [
      { type: 'required', message: 'O CEP é obrigatório.' },
      { type: 'pattern', message: 'Formato de CEP inválido (Ex: 00000-000).' },
    ],
    address: [
      { type: 'required', message: 'O endereço é obrigatório.' },
    ],
    number: [
      { type: 'required', message: 'O número residencial é obrigatório.' },
    ],
    neighborhood: [
      { type: 'required', message: 'O bairro é obrigatório.' },
    ],
  };

  // Gerenciamento de Anexos/Arquivos com Signals
  protected readonly files: Record<FileType, AttachedFileState> = {
    cns: { file: null, label: signal(COMPONENT_CONFIG.emptyFileLabel), hasFile: signal(false) },
    document: { file: null, label: signal(COMPONENT_CONFIG.emptyFileLabel), hasFile: signal(false) },
    address: { file: null, label: signal(COMPONENT_CONFIG.emptyFileLabel), hasFile: signal(false) },
  };

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.initForms();
    this.syncFormsState();
    this.setupFormsStateListener();
    this.registerAddressDependency();
    this.registerCepListener();
    this.setupAutocompleteFilters();
  }

  ngOnDestroy(): void {
    this.patientsChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onBirthDateInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const rawValue = input.value.trim();
    const control = this.personalForm.controls.birth_date;

    if (!rawValue) {
      control.setValue(null, { emitEvent: false });
      control.updateValueAndValidity();
      this.syncFormsState();
      return;
    }

    const digitsOnly = rawValue.replace(/\D/g, '');
    if (digitsOnly.length < COMPONENT_CONFIG.birthDateDigitsLength) {
      return;
    }

    const formatted = `${digitsOnly.slice(0, 2)}/${digitsOnly.slice(2, 4)}/${digitsOnly.slice(4, 8)}`;
    const parsed = moment(formatted, COMPONENT_CONFIG.dateFormat, true);

    if (!parsed.isValid() || parsed.year() < COMPONENT_CONFIG.minValidYear) {
      control.setErrors({ ...(control.errors ?? {}), invalidDate: true });
      control.markAsTouched();
      this.syncFormsState();
      return;
    }

    this.clearBirthDateError('invalidDate');
    control.setValue(parsed, { emitEvent: false });
    control.updateValueAndValidity();
    this.personalForm.markAsDirty();
    this.syncFormsState();
  }

  protected setBirthDate(event: MatDatepickerInputEvent<Moment | null>): void {
    const inputEl = event.targetElement as HTMLInputElement | null;
    const rawValue = inputEl?.value.trim() ?? '';
    const control = this.personalForm.controls.birth_date;

    if (!rawValue && !event.value) {
      control.setValue(null, { emitEvent: false });
      control.updateValueAndValidity();
      this.syncFormsState();
      return;
    }

    if (rawValue && !/^\d{2}\/\d{2}\/\d{4}$/.test(rawValue)) {
      control.setErrors({ ...(control.errors ?? {}), invalidDate: true });
      control.markAsTouched();
      if (inputEl) {
        inputEl.value = rawValue;
      }
      this.syncFormsState();
      return;
    }

    const value = event.value;
    if (value && moment.isMoment(value)) {
      if (value.year() < COMPONENT_CONFIG.minValidYear || !value.isValid()) {
        control.setErrors({ ...(control.errors ?? {}), invalidDate: true });
        control.markAsTouched();
        if (inputEl && rawValue) {
          inputEl.value = rawValue;
        }
        this.syncFormsState();
        return;
      }

      this.clearBirthDateError('invalidDate');
      control.setValue(value);
      control.updateValueAndValidity();
      this.personalForm.markAsDirty();
      this.syncFormsState();
    } else if (rawValue) {
      const parsed = moment(rawValue, COMPONENT_CONFIG.dateFormat, true);
      if (!parsed.isValid() || parsed.year() < COMPONENT_CONFIG.minValidYear) {
        control.setErrors({ ...(control.errors ?? {}), invalidDate: true });
        control.markAsTouched();
        if (inputEl) {
          inputEl.value = rawValue;
        }
        this.syncFormsState();
        return;
      }

      this.clearBirthDateError('invalidDate');
      control.setValue(parsed);
      control.updateValueAndValidity();
      this.personalForm.markAsDirty();
      this.syncFormsState();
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

  protected onFileSelected(event: Event, type: FileType): void {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];

    if (file) {
      this.files[type].file = file;
      this.files[type].label.set(file.name);
      this.files[type].hasFile.set(true);
      this.hasAttachedFiles.set(true);

      switch (type) {
        case 'cns':
        case 'document':
          this.personalForm.markAsDirty();
          break;
        case 'address':
          this.addressForm.markAsDirty();
          break;
      }

      this.syncFormsState();
    }
  }

  protected download(archiveId: number | null | undefined, name: string): void {
    if (!archiveId) return;

    this.storageService
      .download(COMPONENT_CONFIG.storageModule, archiveId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (response?.archive) {
            saveAs(response.archive, name);
          }
        },
      });
  }

  protected onSubmit(): void {
    const patientCareId = this.data?.patient_care?.id;
    const patientEscortId = this.data?.patient_escort?.id;

    if (!patientCareId || !patientEscortId) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidIdsMessage);
      return;
    }

    if (this.isFormInvalidOrPending()) {
      this.personalForm.markAllAsTouched();
      if (!this.isSameAddress()) {
        this.addressForm.markAllAsTouched();
      }
      this.syncFormsState();
      return;
    }

    this.isSubmitting.set(true);
    this.setFormsState(false);

    const payload = this.getUpdatePayload();

    this.patientService
      .updatePatientEscort(patientCareId, patientEscortId, payload)
      .pipe(
        finalize(() => {
          this.isSubmitting.set(false);
          this.setFormsState(true);
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.patientsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.dialogRef.close(true);
        },
        error: (err: HttpErrorResponse) => {
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.updateErrorMessage
          );
        },
      });
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private setupFormsStateListener(): void {
    merge(
      this.personalForm.statusChanges,
      this.personalForm.valueChanges,
      this.addressForm.statusChanges,
      this.addressForm.valueChanges
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.syncFormsState();
      });
  }

  private syncFormsState(): void {
    const sameAddress = this.isSameAddress();
    const isPersonalInvalidOrPending =
      this.personalForm.invalid || this.personalForm.pending;
    const isAddressInvalidOrPending =
      !sameAddress && (this.addressForm.invalid || this.addressForm.pending);

    this.formsInvalidOrPending.set(
      isPersonalInvalidOrPending || isAddressInvalidOrPending
    );

    const isPristine = sameAddress
      ? this.personalForm.pristine
      : this.personalForm.pristine && this.addressForm.pristine;

    this.formsPristine.set(isPristine);
  }

  private clearBirthDateError(errorKey: string): void {
    const control = this.personalForm.controls.birth_date;
    if (!control.errors || !(errorKey in control.errors)) {
      return;
    }

    const { [errorKey]: _, ...remainingErrors } = control.errors;
    control.setErrors(Object.keys(remainingErrors).length > 0 ? remainingErrors : null);
  }

  private initForms(): void {
    const patientCare = this.data?.patient_care;
    const patientEscort = this.data?.patient_escort;
    const handleFound = (escort: PatientEscort) => this.populateFromResponse(escort);

    const initialBirthDate = patientEscort?.birth_date
      ? this.parseIsoDate(String(patientEscort.birth_date))
      : null;

    this.personalForm = this.fb.group<PersonalForm>({
      cns: this.fb.control(
        patientEscort?.cns ?? '',
        [Validators.required, CustomValidators.cnsValidator()],
        [
          this.patientService.cnsEscortExistsValidator(
            patientCare,
            patientEscort?.cns ?? null,
            handleFound
          ),
        ]
      ),
      file_cns_id: new FormControl<number | null>(patientEscort?.file_cns_id ?? null),
      document: this.fb.control(
        patientEscort?.document ?? '',
        [Validators.required, CustomValidators.cpfValidator()],
        [
          this.patientService.documentEscortExistsValidator(
            patientCare,
            patientEscort?.document ?? null,
            handleFound
          ),
        ]
      ),
      file_document_id: new FormControl<number | null>(patientEscort?.file_document_id ?? null),
      name: this.fb.control(patientEscort?.name ?? '', [Validators.required]),
      relation: this.fb.control(patientEscort?.relation ?? ''),
      birth_date: new FormControl<Moment | null>(initialBirthDate, [
        Validators.required,
        CustomValidators.dateValidator(),
        CustomValidators.birthDateValidator(),
      ]),
      gender: this.fb.control(patientEscort?.gender ?? '', [Validators.required]),
      is_same_address: this.fb.control(Boolean(patientEscort?.is_same_address), [
        Validators.required,
      ]),
    });

    this.addressForm = this.fb.group<AddressForm>({
      cep: this.fb.control(patientEscort?.cep ?? '', [
        Validators.required,
        Validators.pattern(/^\d{5}-?\d{3}$/),
      ]),
      address: this.fb.control(patientEscort?.address ?? '', [Validators.required]),
      file_address_id: new FormControl<number | null>(patientEscort?.file_address_id ?? null),
      number: this.fb.control(patientEscort?.number ?? '', [Validators.required]),
      complement: this.fb.control(patientEscort?.complement ?? ''),
      neighborhood: this.fb.control(patientEscort?.neighborhood ?? '', [Validators.required]),
      city: this.fb.control(patientEscort?.city ?? ''),
      state: this.fb.control(patientEscort?.state ?? ''),
    });

    const initialSameAddress = Boolean(patientEscort?.is_same_address);
    this.isSameAddress.set(initialSameAddress);

    if (initialSameAddress) {
      this.applyPatientAddress();
      this.addressForm.disable({ emitEvent: false });
    }
  }

  private getUpdatePayload(): PatientEscort {
    if (this.isSameAddress()) {
      this.applyPatientAddress();
    }

    const rawPersonal = this.personalForm.getRawValue();
    const rawAddress = this.addressForm.getRawValue();

    return {
      cns: rawPersonal.cns,
      file_cns_id: rawPersonal.file_cns_id,
      document: rawPersonal.document,
      file_document_id: rawPersonal.file_document_id,
      name: rawPersonal.name,
      relation: rawPersonal.relation,
      birth_date: this.formatDateToIso(rawPersonal.birth_date),
      gender: rawPersonal.gender,
      is_same_address: rawPersonal.is_same_address,
      cep: rawAddress.cep,
      address: rawAddress.address,
      file_address_id: rawAddress.file_address_id,
      number: rawAddress.number,
      complement: rawAddress.complement,
      neighborhood: rawAddress.neighborhood,
      city: rawAddress.city,
      state: rawAddress.state,
      file_cns: this.files.cns.file,
      file_document: this.files.document.file,
      file_address: this.files.address.file,
    } as unknown as PatientEscort;
  }

  private registerAddressDependency(): void {
    this.personalForm.controls.is_same_address.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((isSame) => {
        const checked = Boolean(isSame);
        this.isSameAddress.set(checked);
        this.personalForm.controls.is_same_address.markAsDirty();
        this.personalForm.markAsDirty();

        if (checked) {
          this.addressForm.enable({ emitEvent: false });
          this.applyPatientAddress();
          Object.values(this.addressForm.controls).forEach((ctrl) => {
            ctrl.setErrors(null);
            ctrl.updateValueAndValidity({ emitEvent: false });
          });
          this.addressForm.updateValueAndValidity({ emitEvent: false });
          this.addressForm.disable({ emitEvent: false });
        } else {
          this.addressForm.enable({ emitEvent: false });
          if (this.personalForm.controls.is_same_address.dirty) {
            this.addressForm.reset(undefined, { emitEvent: false });
          }
          this.addressForm.updateValueAndValidity({ emitEvent: false });
        }

        this.syncFormsState();
      });
  }

  private registerCepListener(): void {
    this.addressForm.controls.cep.valueChanges
      .pipe(
        map((val) => (val ? String(val).replace(/\D/g, '') : '')),
        filter((val) => val.length === COMPONENT_CONFIG.cepDigitsLength),
        debounceTime(COMPONENT_CONFIG.cepDebounceMs),
        distinctUntilChanged(),
        switchMap((cleanCep) =>
          this.viacepService.getAddress(cleanCep).pipe(catchError(() => EMPTY))
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((response) => {
        if (response && !('erro' in response)) {
          this.addressForm.patchValue({
            address: response.logradouro || '',
            neighborhood: response.bairro || '',
            city: response.localidade || '',
            state: response.uf || '',
          });
          this.addressForm.markAsDirty();
          this.syncFormsState();
        }
      });
  }

  private setupAutocompleteFilters(): void {
    this.addressForm.controls.state.valueChanges
      .pipe(startWith(''), takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.filteredUfsOptions.set(this.filterOptions(this.options.ufs, value ?? ''));
      });
  }

  private filterOptions(options: readonly string[], value: string): string[] {
    const filterValue = value.toLowerCase();
    return options.filter((option) => option.toLowerCase().includes(filterValue));
  }

  private applyPatientAddress(): void {
    const patientAddress = this.data?.patient_care?.patient;
    if (!patientAddress) return;

    this.addressForm.patchValue(
      {
        cep: patientAddress.cep || '',
        address: patientAddress.address || '',
        number: patientAddress.number || '',
        complement: patientAddress.complement || '',
        neighborhood: patientAddress.neighborhood || '',
        city: patientAddress.city || '',
        state: patientAddress.state || '',
        file_address_id: patientAddress.file_address_id ?? null,
      },
      { emitEvent: false }
    );
  }

  private populateFromResponse(response: PatientEscort): void {
    if (!response) return;

    const cnsCtrl = this.personalForm.controls.cns;
    const docCtrl = this.personalForm.controls.document;

    if (!cnsCtrl.dirty && response.cns) {
      cnsCtrl.setValue(response.cns, { emitEvent: false });
    }

    if (!docCtrl.dirty && response.document) {
      docCtrl.setValue(response.document, { emitEvent: false });
    }

    const isSame = Boolean(response.is_same_address);
    this.isSameAddress.set(isSame);

    this.personalForm.patchValue(
      {
        name: response.name || '',
        file_cns_id: response.file_cns_id ?? null,
        file_document_id: response.file_document_id ?? null,
        gender: response.gender || '',
        relation: response.relation || '',
        is_same_address: isSame,
      },
      { emitEvent: false }
    );

    if (isSame) {
      this.addressForm.enable({ emitEvent: false });
      this.applyPatientAddress();
      this.addressForm.disable({ emitEvent: false });
    } else {
      this.addressForm.enable({ emitEvent: false });
      this.addressForm.patchValue(
        {
          cep: response.cep || '',
          address: response.address || '',
          file_address_id: response.file_address_id ?? null,
          number: response.number || '',
          complement: response.complement || '',
          neighborhood: response.neighborhood || '',
          city: response.city || '',
          state: response.state || '',
        },
        { emitEvent: false }
      );
    }

    if (response.birth_date) {
      const parsedDate = this.parseIsoDate(String(response.birth_date));
      this.personalForm.controls.birth_date.setValue(parsedDate, { emitEvent: false });
    }

    this.personalForm.markAsDirty();
    this.addressForm.markAsDirty();
    this.syncFormsState();
  }

  private parseIsoDate(rawDate: string): Moment | null {
    const cleanDate = rawDate.split(' ')[0].split('T')[0];
    const parsed = moment(cleanDate, COMPONENT_CONFIG.isoDateFormat, true);
    return parsed.isValid() ? parsed : null;
  }

  private formatDateToIso(value: Moment | null): string | null {
    if (!value || !moment.isMoment(value) || !value.isValid()) {
      return null;
    }

    return value.format(COMPONENT_CONFIG.isoDateFormat);
  }

  private setFormsState(enable: boolean): void {
    if (enable) {
      this.personalForm.enable({ emitEvent: false });
      if (this.isSameAddress()) {
        this.addressForm.disable({ emitEvent: false });
      } else {
        this.addressForm.enable({ emitEvent: false });
      }
    } else {
      this.personalForm.disable({ emitEvent: false });
      this.addressForm.disable({ emitEvent: false });
    }
    this.syncFormsState();
  }
}