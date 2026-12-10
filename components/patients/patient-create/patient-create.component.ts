import { STEPPER_GLOBAL_OPTIONS } from '@angular/cdk/stepper';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import moment, { Moment } from 'moment';
import { NgxMaskDirective } from 'ngx-mask';
import {
  EMPTY,
  catchError,
  debounceTime,
  distinctUntilChanged,
  filter,
  finalize,
  map,
  startWith,
  switchMap,
} from 'rxjs';

// Angular Material
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerInputEvent, MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatStepperModule } from '@angular/material/stepper';
import { MatTooltipModule } from '@angular/material/tooltip';

// Core, Services & Validators
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { ViacepService } from '../../../../core/services/viacep.service';
import { CustomValidators } from '../../../../core/validators/custom.validator';

// Enums & Models
import { Deficiency } from '../../../enums/deficiency';
import { Ethnicity } from '../../../enums/ethnicity';
import { Gender } from '../../../enums/gender';
import { MaritalStatus } from '../../../enums/marital-status';
import { PatientDocumentType } from '../../../enums/patient-document-type';
import { Race } from '../../../enums/race';
import { Ufs } from '../../../enums/ufs';
import { Patient } from '../../../models/patient.model';
import { PatientService } from '../../../services/patient.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-patients-channel',
  updateEvent: 'update',
  dateFormat: 'DD/MM/YYYY',
  isoDateFormat: 'YYYY-MM-DD',
  cpfMask: '000.000.000-00',
  birthCertificateMask: '000000 00 00 0000 0 00000 000 0000000 00',
  birthCertificateDigitsLength: 32,
  emptyFileLabel: 'Nenhum arquivo selecionado',
  successMessage: 'Paciente cadastrado com sucesso!',
  createErrorMessage: 'Erro ao salvar paciente.',
} as const;

type FileType = 'cns' | 'document' | 'deficiency' | 'address' | 'sigadoc';

interface IdentificationForm {
  cns: FormControl<string>;
  file_cns_id: FormControl<number | null>;
  document_type: FormControl<string>;
  document: FormControl<string>;
  file_document_id: FormControl<number | null>;
}

interface PersonalForm {
  name: FormControl<string>;
  birth_date: FormControl<Moment | null>;
  marital_status: FormControl<string>;
  race: FormControl<string>;
  ethnicity: FormControl<string>;
  naturalness: FormControl<string>;
  gender: FormControl<string>;
  profession: FormControl<string>;
  email: FormControl<string>;
  phone: FormControl<string>;
  cell_phone: FormControl<string>;
  mother_name: FormControl<string>;
  father_name: FormControl<string>;
  newborn: FormControl<boolean>;
  deficiency: FormControl<string>;
  file_deficiency_id: FormControl<number | null>;
}

interface AddressForm {
  cep: FormControl<string>;
  address: FormControl<string>;
  file_address_id: FormControl<number | null>;
  complement: FormControl<string>;
  number: FormControl<string>;
  neighborhood: FormControl<string>;
  city: FormControl<string>;
  state: FormControl<string>;
}

interface InfoForm {
  control_number: FormControl<string>;
  sigadoc: FormControl<string>;
  file_sigadoc_id: FormControl<number | null>;
  observation: FormControl<string>;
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
  selector: 'app-patient-create',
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
  templateUrl: './patient-create.component.html',
  styleUrl: './patient-create.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientCreateComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly patientsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly viacepService = inject(ViacepService);
  private readonly patientService = inject(PatientService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<PatientCreateComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected identificationForm!: FormGroup<IdentificationForm>;
  protected personalForm!: FormGroup<PersonalForm>;
  protected addressForm!: FormGroup<AddressForm>;
  protected infoForm!: FormGroup<InfoForm>;

  protected readonly isSubmitting = signal<boolean>(false);
  protected readonly naturalnessLoading = signal<boolean>(false);
  protected readonly documentMask = signal<string>(COMPONENT_CONFIG.birthCertificateMask);

  private readonly naturalnessOptions = signal<string[]>([]);
  protected readonly filteredNaturalnessOptions = signal<string[]>([]);
  protected readonly filteredProfessionsOptions = signal<string[]>([]);
  protected readonly filteredUfsOptions = signal<string[]>(Object.keys(Ufs));

  // Opções dos Enums Centralizadas
  protected readonly options = {
    documentTypes: Object.values(PatientDocumentType),
    maritalStatuses: Object.values(MaritalStatus),
    races: Object.values(Race),
    ethnicities: Object.values(Ethnicity),
    genders: Object.values(Gender),
    deficiencies: Object.values(Deficiency),
    professions: [] as string[],
    ufs: Object.keys(Ufs),
  } as const;

  // Mapeamento de Mensagens de Erro Tipado
  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    cns: [
      { type: 'required', message: 'O número do CNS é obrigatório.' },
      { type: 'cnsInvalid', message: 'Número de CNS inválido.' },
      { type: 'cnsExists', message: 'CNS já está cadastrado no sistema.' },
    ],
    document_type: [
      { type: 'required', message: 'Selecione o tipo de documento.' },
    ],
    document: [
      { type: 'required', message: 'O número do documento é obrigatório.' },
      { type: 'cpfInvalid', message: 'Formato de CPF inválido.' },
      { type: 'documentInvalid', message: 'Número de certidão de nascimento inválido.' },
      { type: 'documentExists', message: 'Documento já está cadastrado no sistema.' },
    ],
    name: [
      { type: 'required', message: 'O nome do paciente é obrigatório.' },
    ],
    birth_date: [
      { type: 'required', message: 'A data de nascimento é obrigatória.' },
      { type: 'invalidDate', message: 'Digite uma data válida.' },
      { type: 'futureDate', message: 'A data de nascimento está no futuro.' },
    ],
    race: [
      { type: 'required', message: 'Selecione a raça.' },
    ],
    naturalness: [
      { type: 'required', message: 'A naturalidade é obrigatória.' },
    ],
    gender: [
      { type: 'required', message: 'Selecione o gênero.' },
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
    sigadoc: [
      { type: 'required', message: 'O número do SigaDoc é obrigatório.' },
      { type: 'pattern', message: 'Formato do SigaDoc inválido.' },
    ],
  };

  // Gerenciamento de Anexos/Arquivos
  protected readonly files: Record<FileType, AttachedFileState> = {
    cns: { file: null, label: signal(COMPONENT_CONFIG.emptyFileLabel), hasFile: signal(false) },
    document: { file: null, label: signal(COMPONENT_CONFIG.emptyFileLabel), hasFile: signal(false) },
    deficiency: { file: null, label: signal(COMPONENT_CONFIG.emptyFileLabel), hasFile: signal(false) },
    address: { file: null, label: signal(COMPONENT_CONFIG.emptyFileLabel), hasFile: signal(false) },
    sigadoc: { file: null, label: signal(COMPONENT_CONFIG.emptyFileLabel), hasFile: signal(false) },
  };

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.initForms();
    this.registerDocumentTypeDependency();
    this.registerCepListener();
    this.setupAutocompleteFilters();
  }

  ngOnDestroy(): void {
    this.patientsChannel.close();
  }

  // ==========================================
  // Getters para Facilitação do Template
  // ==========================================
  protected get isFormInvalidOrPending(): boolean {
    return (
      this.identificationForm.invalid ||
      this.identificationForm.pending ||
      this.personalForm.invalid ||
      this.personalForm.pending ||
      this.addressForm.invalid ||
      this.addressForm.pending ||
      this.infoForm.invalid ||
      this.infoForm.pending
    );
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onNaturalnessSelected(value: string): void {
    this.personalForm.controls.naturalness.setValue(value);
    this.personalForm.controls.naturalness.markAsDirty();
  }

  protected onBirthDateInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const rawValue = input.value.trim();
    const control = this.personalForm.controls.birth_date;

    if (!rawValue) {
      control.setValue(null, { emitEvent: false });
      control.updateValueAndValidity();
      return;
    }

    const digitsOnly = rawValue.replace(/\D/g, '');
    if (digitsOnly.length < 8) {
      return;
    }

    const formatted = `${digitsOnly.slice(0, 2)}/${digitsOnly.slice(2, 4)}/${digitsOnly.slice(4, 8)}`;
    const parsed = moment(formatted, COMPONENT_CONFIG.dateFormat, true);

    if (!parsed.isValid() || parsed.year() < 1000) {
      control.setErrors({ ...(control.errors ?? {}), invalidDate: true });
      control.markAsTouched();
      return;
    }

    this.clearBirthDateError('invalidDate');
    control.setValue(parsed, { emitEvent: false });
    control.updateValueAndValidity();
    this.personalForm.markAsDirty();
  }

  protected setBirthDate(event: MatDatepickerInputEvent<Moment | null>): void {
    const inputEl = event.targetElement as HTMLInputElement | null;
    const rawValue = inputEl?.value.trim() ?? '';
    const control = this.personalForm.controls.birth_date;

    if (!rawValue && !event.value) {
      control.setValue(null, { emitEvent: false });
      control.updateValueAndValidity();
      return;
    }

    if (rawValue && !/^\d{2}\/\d{2}\/\d{4}$/.test(rawValue)) {
      control.setErrors({ ...(control.errors ?? {}), invalidDate: true });
      control.markAsTouched();
      if (inputEl) {
        inputEl.value = rawValue;
      }
      return;
    }

    const value = event.value;
    if (value && moment.isMoment(value)) {
      if (value.year() < 1000 || !value.isValid()) {
        control.setErrors({ ...(control.errors ?? {}), invalidDate: true });
        control.markAsTouched();
        if (inputEl && rawValue) {
          inputEl.value = rawValue;
        }
        return;
      }

      this.clearBirthDateError('invalidDate');
      control.setValue(value);
      control.updateValueAndValidity();
      this.personalForm.markAsDirty();
    } else if (rawValue) {
      const parsed = moment(rawValue, COMPONENT_CONFIG.dateFormat, true);
      if (!parsed.isValid() || parsed.year() < 1000) {
        control.setErrors({ ...(control.errors ?? {}), invalidDate: true });
        control.markAsTouched();
        if (inputEl) {
          inputEl.value = rawValue;
        }
        return;
      }

      this.clearBirthDateError('invalidDate');
      control.setValue(parsed);
      control.updateValueAndValidity();
      this.personalForm.markAsDirty();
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
    }
  }

  protected onSubmit(): void {
    if (this.isFormInvalidOrPending) {
      this.identificationForm.markAllAsTouched();
      this.personalForm.markAllAsTouched();
      this.addressForm.markAllAsTouched();
      this.infoForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.setFormsState(false);

    const payload = this.getCreatePayload();

    this.patientService
      .createPatient(payload)
      .pipe(
        finalize(() => {
          this.isSubmitting.set(false);
          this.setFormsState(true);
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.patientsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
          this.dialogRef.close(true);
        },
        error: (err: { error?: { message?: string } }) => {
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.createErrorMessage
          );
        },
      });
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private resolveDocumentMask(documentType?: string | null): string {
    if (documentType === PatientDocumentType.CPF) {
      return COMPONENT_CONFIG.cpfMask;
    }

    return COMPONENT_CONFIG.birthCertificateMask;
  }

  private documentByTypeValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      const value = String(control.value ?? '').replace(/\D/g, '');
      if (!value) {
        return null;
      }

      const docType = this.identificationForm?.controls.document_type.value;
      if (docType === PatientDocumentType.CPF) {
        return CustomValidators.cpfValidator()(control);
      }

      if (docType === PatientDocumentType.BIRTH_CERTIFICATE) {
        return value.length === COMPONENT_CONFIG.birthCertificateDigitsLength
          ? null
          : { documentInvalid: true };
      }

      return null;
    };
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
    this.identificationForm = this.fb.group<IdentificationForm>({
      cns: this.fb.control('', [Validators.required, CustomValidators.cnsValidator()]),
      file_cns_id: new FormControl<number | null>(null),
      document_type: this.fb.control('', [Validators.required]),
      document: this.fb.control('', [Validators.required, this.documentByTypeValidator()]),
      file_document_id: new FormControl<number | null>(null),
    });

    this.personalForm = this.fb.group<PersonalForm>({
      name: this.fb.control('', [Validators.required]),
      birth_date: new FormControl<Moment | null>(null, [
        Validators.required,
        CustomValidators.dateValidator(),
        CustomValidators.birthDateValidator(),
      ]),
      marital_status: this.fb.control(''),
      race: this.fb.control('', [Validators.required]),
      ethnicity: this.fb.control(''),
      naturalness: this.fb.control('', [Validators.required]),
      gender: this.fb.control('', [Validators.required]),
      profession: this.fb.control(''),
      email: this.fb.control(''),
      phone: this.fb.control(''),
      cell_phone: this.fb.control(''),
      mother_name: this.fb.control(''),
      father_name: this.fb.control(''),
      newborn: this.fb.control(false),
      deficiency: this.fb.control(''),
      file_deficiency_id: new FormControl<number | null>(null),
    });

    this.addressForm = this.fb.group<AddressForm>({
      cep: this.fb.control('', [Validators.required, Validators.pattern(/^\d{5}-?\d{3}$/)]),
      address: this.fb.control('', [Validators.required]),
      file_address_id: new FormControl<number | null>(null),
      complement: this.fb.control(''),
      number: this.fb.control('', [Validators.required]),
      neighborhood: this.fb.control('', [Validators.required]),
      city: this.fb.control(''),
      state: this.fb.control(''),
    });

    this.infoForm = this.fb.group<InfoForm>({
      control_number: this.fb.control(''),
      sigadoc: this.fb.control('', [Validators.required]),
      file_sigadoc_id: new FormControl<number | null>(null),
      observation: this.fb.control(''),
    });
  }

  private registerDocumentTypeDependency(): void {
    const docTypeControl = this.identificationForm.controls.document_type;
    this.documentMask.set(this.resolveDocumentMask(docTypeControl.value));

    docTypeControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((docType) => {
        this.documentMask.set(this.resolveDocumentMask(docType));
        const docControl = this.identificationForm.controls.document;
        docControl.updateValueAndValidity();
      });
  }

  private registerCepListener(): void {
    this.addressForm.controls.cep.valueChanges
      .pipe(
        map((val) => (val ? String(val).replace(/\D/g, '') : '')),
        filter((val) => val.length === 8),
        debounceTime(400),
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
        }
      });
  }

  private setupAutocompleteFilters(): void {
    this.personalForm.controls.naturalness.valueChanges
      .pipe(startWith(''), takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.filteredNaturalnessOptions.set(
          this.filterOptions(this.naturalnessOptions(), value ?? '')
        );
      });

    this.personalForm.controls.profession.valueChanges
      .pipe(startWith(''), takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.filteredProfessionsOptions.set(
          this.filterOptions(this.options.professions, value ?? '')
        );
      });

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

  private getCreatePayload(): Patient {
    const rawIdentification = this.identificationForm.getRawValue();
    const rawPersonal = this.personalForm.getRawValue();
    const rawAddress = this.addressForm.getRawValue();
    const rawInfo = this.infoForm.getRawValue();

    return {
      cns: rawIdentification.cns,
      file_cns_id: rawIdentification.file_cns_id,
      document_type: rawIdentification.document_type,
      document: rawIdentification.document,
      file_document_id: rawIdentification.file_document_id,
      name: rawPersonal.name,
      birth_date: this.formatDateToIso(rawPersonal.birth_date),
      marital_status: rawPersonal.marital_status,
      race: rawPersonal.race,
      ethnicity: rawPersonal.ethnicity,
      naturalness: rawPersonal.naturalness,
      gender: rawPersonal.gender,
      profession: rawPersonal.profession,
      email: rawPersonal.email,
      phone: rawPersonal.phone,
      cell_phone: rawPersonal.cell_phone,
      mother_name: rawPersonal.mother_name,
      father_name: rawPersonal.father_name,
      newborn: rawPersonal.newborn,
      deficiency: rawPersonal.deficiency,
      file_deficiency_id: rawPersonal.file_deficiency_id,
      cep: rawAddress.cep,
      address: rawAddress.address,
      file_address_id: rawAddress.file_address_id,
      complement: rawAddress.complement,
      number: rawAddress.number,
      neighborhood: rawAddress.neighborhood,
      city: rawAddress.city,
      state: rawAddress.state,
      control_number: rawInfo.control_number,
      sigadoc: rawInfo.sigadoc,
      file_sigadoc_id: rawInfo.file_sigadoc_id,
      observation: rawInfo.observation,
      file_cns: this.files.cns.file,
      file_document: this.files.document.file,
      file_deficiency: this.files.deficiency.file,
      file_address: this.files.address.file,
      file_sigadoc: this.files.sigadoc.file,
    } as unknown as Patient;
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
      this.identificationForm.enable({ emitEvent: false });
      this.personalForm.enable({ emitEvent: false });
      this.addressForm.enable({ emitEvent: false });
      this.infoForm.enable({ emitEvent: false });
    } else {
      this.identificationForm.disable({ emitEvent: false });
      this.personalForm.disable({ emitEvent: false });
      this.addressForm.disable({ emitEvent: false });
      this.infoForm.disable({ emitEvent: false });
    }
  }
}