import { CdkDragDrop, DragDropModule, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { STEPPER_GLOBAL_OPTIONS } from '@angular/cdk/stepper';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Observable, finalize, map, startWith } from 'rxjs';

// Angular Material
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatStepperModule } from '@angular/material/stepper';

// Core, Enums, Models e Serviços
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { TravelCompany } from '../../../enums/travel-company';
import { PatientRequestAttachment } from '../../../models/patient-request-attachment.model';
import { PatientRequest } from '../../../models/patient-request.model';
import {
  PatientRequestCostAssistanceService,
  ProcessCostAssistanceToPaymentPayload,
} from '../../../services/patient-request-cost-assistance.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-cost-assistances-channel',
  updateEvent: 'update',
  availableListId: 'available-files-list',
  maxAutocompleteOptions: 10,
  missingIdErrorMessage: 'Identificador da solicitação não encontrado.',
  missingProfessionalErrorMessage: 'A seleção do profissional é obrigatória.',
  successMessage: 'Solicitação processada para pagamento com sucesso!',
  errorMessage: 'Erro ao tentar processar a solicitação para pagamento.',
  loadProfessionalsErrorMessage: 'Não foi possível carregar os profissionais.',
  initialSlots: [
    {
      key: 'cost_assistance_request',
      title: 'Requerimento de ajuda de custo',
      required: true,
    },
    {
      key: 'medical_declaration',
      title: 'Declaração médica',
      required: false,
    },
    {
      key: 'bank_statement',
      title: 'Comprovante bancário',
      required: true,
    },
    {
      key: 'registration_status',
      title: 'Situação cadastral',
      required: true,
    },
  ],
} as const;

interface PatientRequestProcessCostAssistanceDialogData {
  patient_request?: PatientRequest & {
    payment_professional?: PaymentProfessionalOption | null;
    cost_assistance?: CostAssistanceOption | null;
    travel?: TravelOption | null;
  };
  cost_assistances?: CostAssistanceOption[];
  travels?: TravelOption[];
}

interface FixedSlot {
  key: string;
  title: string;
  required: boolean;
  assignedFile: PatientRequestAttachment[];
}

interface ErrorMessage {
  type: string;
  message: string;
}

interface PaymentProfessionalOption {
  id: number;
  name?: string;
  requests_count?: number;
}

interface CostAssistanceOption {
  id: number;
  description?: string;
  name?: string;
  value?: number | string;
  status?: boolean;
}

interface TravelOption {
  id: number;
  origin?: string;
  departure_location?: string;
  destination?: string;
  arrival_location?: string;
  company?: string;
  airline?: string;
  travel_company?: string;
  departure_date?: string;
  travel_date?: string;
  date?: string;
  status?: boolean;
}

interface PaymentProfessionalsResponse {
  payment_professionals?: PaymentProfessionalOption[];
}

type AutocompleteValue = string | PaymentProfessionalOption | null;
type FilterOptionType = 'professional' | 'cost' | 'travel';

@Component({
  selector: 'app-patient-request-process',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    DragDropModule,
    MatStepperModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatAutocompleteModule,
    MatProgressSpinnerModule,
    MatChipsModule,
    MatIconModule,
  ],
  providers: [
    { provide: STEPPER_GLOBAL_OPTIONS, useValue: { showError: true } },
  ],
  templateUrl: './patient-request-process.component.html',
  styleUrl: './patient-request-process.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestProcessComponent implements OnInit, OnDestroy {
  // Canais de Comunicação Externa
  private readonly costAssistancesChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestProcessCostAssistanceDialogData | null>(
    MAT_DIALOG_DATA,
    { optional: true }
  );
  private readonly fb = inject(FormBuilder);
  private readonly costAssistanceService = inject(PatientRequestCostAssistanceService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<PatientRequestProcessComponent>);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected step1FormGroup!: FormGroup;
  protected step2FormGroup!: FormGroup;
  protected tramitPatientRequestForm!: FormGroup;

  // Form Controls específicos para Autocomplete UI
  protected readonly paymentProfessionalControl = new FormControl<AutocompleteValue>('');
  protected readonly costAssistanceControl = new FormControl<AutocompleteValue>('');
  protected readonly travelControl = new FormControl<AutocompleteValue>('');

  protected readonly isSubmitting = signal<boolean>(false);
  protected readonly isLoadingProfessionals = signal<boolean>(false);
  protected readonly isReadOnly = signal<boolean>(false);

  private readonly requestId = computed<number | null>(
    () => this.data?.patient_request?.id ?? null
  );

  // Drag & Drop e Slots
  protected readonly availableFiles = signal<PatientRequestAttachment[]>([]);
  protected readonly fixedSlots = signal<FixedSlot[]>(
    COMPONENT_CONFIG.initialSlots.map((slot) => ({
      ...slot,
      assignedFile: [],
    }))
  );

  protected readonly areSlotsValid = computed<boolean>(() =>
    this.fixedSlots().every((slot: FixedSlot) => !slot.required || slot.assignedFile.length > 0)
  );

  protected readonly availableListId = COMPONENT_CONFIG.availableListId;
  protected readonly slotListIds = computed<string[]>(() =>
    this.fixedSlots().map((_, index: number) => `slot-${index}`)
  );

  // Mapeamento de Mensagens de Erro Tipado
  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    payment_professional_id: [
      { type: 'required', message: 'A seleção do profissional é obrigatória.' },
    ],
    cost_assistance_id: [
      { type: 'required', message: 'A seleção da ajuda de custo é obrigatória.' },
    ],
    travel_id: [
      { type: 'required', message: 'A seleção da viagem é obrigatória.' },
    ],
  };

  // Autocomplete e Observables
  private paymentProfessionalOptions: PaymentProfessionalOption[] = [];
  protected filteredPaymentProfessionalOptions!: Observable<PaymentProfessionalOption[]>;

  private costAssistanceOptions: CostAssistanceOption[] = [];
  protected filteredCostAssistanceOptions!: Observable<CostAssistanceOption[]>;

  private travelOptions: TravelOption[] = [];
  protected filteredTravelOptions!: Observable<TravelOption[]>;

  // ==========================================
  // Construtor
  // ==========================================
  constructor() {
    effect(() => {
      const disabled = this.isLoadingProfessionals() || this.isSubmitting();

      if (disabled) {
        this.step1FormGroup?.disable({ emitEvent: false });
        this.step2FormGroup?.disable({ emitEvent: false });
        this.paymentProfessionalControl.disable({ emitEvent: false });
        this.costAssistanceControl.disable({ emitEvent: false });
        this.travelControl.disable({ emitEvent: false });
      } else {
        this.step1FormGroup?.enable({ emitEvent: false });
        this.step2FormGroup?.enable({ emitEvent: false });
        this.paymentProfessionalControl.enable({ emitEvent: false });
        this.costAssistanceControl.enable({ emitEvent: false });
        this.travelControl.enable({ emitEvent: false });
      }
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnInit(): void {
    this.initForms();
    this.loadArchives();
    this.loadCostAssistanceOptions();
    this.loadTravelOptions();
    this.fetchPaymentProfessionals();
    this.patchInitialValues();
  }

  ngOnDestroy(): void {
    this.costAssistancesChannel.close();
  }

  // ==========================================
  // Getters para Facilitação do Template
  // ==========================================
  protected get isFormInvalid(): boolean {
    return (
      this.tramitPatientRequestForm.invalid ||
      !this.areSlotsValid() ||
      this.isSubmitting() ||
      this.isLoadingProfessionals()
    );
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected displayPaymentProfessional = (professional: AutocompleteValue): string => {
    if (!professional || typeof professional === 'string') {
      return professional || '';
    }
    return professional.name || '';
  };

  protected displayCostAssistance = (item: AutocompleteValue): string => {
    if (!item || typeof item === 'string') {
      return item || '';
    }
    const cost = item as CostAssistanceOption;
    if (cost.description) {
      return `${cost.description} R$ ${cost.value ?? '0,00'}`;
    }
    return cost.name || '';
  };

  protected displayTravel = (item: AutocompleteValue): string => {
    if (!item) {
      return '';
    }
    if (typeof item === 'string') {
      return item;
    }

    const travel = item as TravelOption;
    const origin = travel.origin || travel.departure_location || '';
    const destination = travel.destination || travel.arrival_location || '';
    const rawCompany = travel.company || travel.airline || travel.travel_company || '';
    const company = this.getCompanyLabel(rawCompany);
    const rawDate = travel.departure_date || travel.travel_date || travel.date || '';
    const departureDate = this.formatDepartureDate(rawDate);

    return `TRECHO: (${origin}-${destination}) / COMPANHIA ÁEREA: ${company} / DATA DA VIAGEM: ${departureDate}`;
  };

  protected setPaymentProfessional(option: PaymentProfessionalOption | null): void {
    if (!option) {
      return;
    }

    this.paymentProfessionalControl.setValue(option, { emitEvent: false });
    this.step1FormGroup.patchValue({ payment_professional_id: option.id ?? null });
    this.step1FormGroup.get('payment_professional_id')?.markAsTouched();
    this.cdr.markForCheck();
  }

  protected setCostAssistance(option: CostAssistanceOption | null): void {
    if (!option) {
      return;
    }

    this.costAssistanceControl.setValue(option, { emitEvent: false });
    this.step1FormGroup.patchValue({ cost_assistance_id: option.id ?? null });
    this.step1FormGroup.get('cost_assistance_id')?.markAsTouched();
    this.cdr.markForCheck();
  }

  protected setTravel(option: TravelOption | null): void {
    if (!option) {
      return;
    }

    this.travelControl.setValue(option, { emitEvent: false });
    this.step1FormGroup.patchValue({ travel_id: option.id ?? null });
    this.step1FormGroup.get('travel_id')?.markAsTouched();
    this.cdr.markForCheck();
  }

  protected onSubmit(): void {
    if (this.isFormInvalid) {
      this.tramitPatientRequestForm.markAllAsTouched();
      this.step1FormGroup.markAllAsTouched();
      return;
    }

    if (this.isSubmitting()) {
      return;
    }

    const currentRequestId = this.requestId();
    if (!currentRequestId) {
      this.messageService.showMessage(COMPONENT_CONFIG.missingIdErrorMessage);
      return;
    }

    const paymentProfessionalId = Number(this.step1FormGroup.value.payment_professional_id);
    if (!paymentProfessionalId) {
      this.messageService.showMessage(COMPONENT_CONFIG.missingProfessionalErrorMessage);
      return;
    }

    this.isSubmitting.set(true);

    const attachments = this.fixedSlots()
      .map((slot: FixedSlot) => slot.assignedFile[0]?.id)
      .filter((id: number | undefined): id is number => typeof id === 'number')
      .map((id: number) => ({ id }));

    const payload: ProcessCostAssistanceToPaymentPayload = {
      payment_professional_id: paymentProfessionalId,
      cost_assistance_id: this.step1FormGroup.value.cost_assistance_id ?? null,
      travel_id: this.step1FormGroup.value.travel_id ?? null,
      attachments,
    };

    this.costAssistanceService
      .processPatientRequestToPayment(currentRequestId, payload)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.costAssistancesChannel.postMessage(COMPONENT_CONFIG.updateEvent);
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
  // Drag and Drop
  // ==========================================
  protected dropToAvailable(event: CdkDragDrop<PatientRequestAttachment[]>): void {
    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    } else {
      transferArrayItem(
        event.previousContainer.data,
        event.container.data,
        event.previousIndex,
        event.currentIndex
      );
    }
    this.fixedSlots.set([...this.fixedSlots()]);
    this.validateSlots();
  }

  protected isSlotAvailable = (
    _drag: unknown,
    drop: { data?: PatientRequestAttachment[] }
  ): boolean => {
    return Array.isArray(drop?.data) && drop.data.length === 0;
  };

  protected dropToSlot(event: CdkDragDrop<PatientRequestAttachment[]>, slotIndex: number): void {
    const slots = [...this.fixedSlots()];

    if (event.previousContainer !== event.container) {
      transferArrayItem(
        event.previousContainer.data,
        event.container.data,
        event.previousIndex,
        0
      );
    } else {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    }

    this.fixedSlots.set(slots);
    this.validateSlots();
  }

  protected removeFileFromSlot(slotIndex: number): void {
    const slots = [...this.fixedSlots()];
    const targetSlot = slots[slotIndex];

    if (targetSlot.assignedFile.length > 0) {
      const removedFile = targetSlot.assignedFile.pop();
      if (removedFile) {
        this.availableFiles.update((files: PatientRequestAttachment[]) => [...files, removedFile]);
      }
    }

    this.fixedSlots.set(slots);
    this.validateSlots();
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private initForms(): void {
    this.step1FormGroup = this.fb.group({
      payment_professional_id: [null, [Validators.required]],
      cost_assistance_id: [null, [Validators.required]],
      travel_id: [null, [Validators.required]],
    });

    this.step2FormGroup = this.fb.group({});

    this.tramitPatientRequestForm = this.fb.group({
      step1: this.step1FormGroup,
      step2: this.step2FormGroup,
    });

    this.configureFilters();
    this.validateSlots();
  }

  private loadArchives(): void {
    const rawArchives: PatientRequestAttachment[] = this.data?.patient_request?.attachments || [];
    this.availableFiles.set([...rawArchives]);
  }

  private loadCostAssistanceOptions(): void {
    const rawCostAssistances: CostAssistanceOption[] =
      this.data?.patient_request?.cost_assistances || this.data?.cost_assistances || [];
    this.costAssistanceOptions = rawCostAssistances.filter(
      (item: CostAssistanceOption) => Boolean(item && item.status === true)
    );
  }

  private loadTravelOptions(): void {
    const rawTravels: TravelOption[] =
      this.data?.patient_request?.travels || this.data?.travels || [];
    this.travelOptions = rawTravels.filter(
      (item: TravelOption) => Boolean(item && item.status === true)
    );
  }

  private patchInitialValues(): void {
    const req = this.data?.patient_request;
    if (!req) {
      return;
    }

    if (req.payment_professional) {
      this.setPaymentProfessional(req.payment_professional);
    }
    if (req.cost_assistance) {
      this.setCostAssistance(req.cost_assistance);
    }
    if (req.travel) {
      this.setTravel(req.travel);
    }
  }

  private fetchPaymentProfessionals(): void {
    this.isLoadingProfessionals.set(true);

    this.costAssistanceService
      .getPaymentProfessionals()
      .pipe(
        finalize(() => {
          this.isLoadingProfessionals.set(false);
          this.cdr.markForCheck();
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (
          response: PaymentProfessionalOption[] | PaymentProfessionalsResponse
        ) => {
          if (
            response &&
            !Array.isArray(response) &&
            Array.isArray(response.payment_professionals)
          ) {
            this.paymentProfessionalOptions = response.payment_professionals;
          } else if (Array.isArray(response)) {
            this.paymentProfessionalOptions = response;
          } else {
            this.paymentProfessionalOptions = [];
          }

          this.isReadOnly.set(false);
          this.paymentProfessionalControl.updateValueAndValidity({ emitEvent: true });

          const initialProf = this.data?.patient_request?.payment_professional;
          if (initialProf) {
            const matched = this.paymentProfessionalOptions.find(
              (p: PaymentProfessionalOption) => p.id === initialProf.id
            );
            this.setPaymentProfessional(matched || initialProf);
          }

          this.cdr.markForCheck();
        },
        error: (err: HttpErrorResponse) => {
          this.isReadOnly.set(true);
          this.paymentProfessionalOptions = [];
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.loadProfessionalsErrorMessage
          );
          this.cdr.markForCheck();
        },
      });
  }

  private configureFilters(): void {
    this.filteredPaymentProfessionalOptions = this.paymentProfessionalControl.valueChanges.pipe(
      startWith<AutocompleteValue>(''),
      map((value: AutocompleteValue) => {
        const term =
          typeof value === 'string' ? value : (value as PaymentProfessionalOption | null)?.name || '';
        return term
          ? this.filterOptions(term, this.paymentProfessionalOptions, 'professional')
          : this.paymentProfessionalOptions.slice(0, COMPONENT_CONFIG.maxAutocompleteOptions);
      }),
      takeUntilDestroyed(this.destroyRef)
    );

    this.filteredCostAssistanceOptions = this.costAssistanceControl.valueChanges.pipe(
      startWith<AutocompleteValue>(''),
      map((value: AutocompleteValue) => {
        const term = typeof value === 'string' ? value : this.displayCostAssistance(value);
        return term
          ? this.filterOptions(term, this.costAssistanceOptions, 'cost')
          : this.costAssistanceOptions.slice(0, COMPONENT_CONFIG.maxAutocompleteOptions);
      }),
      takeUntilDestroyed(this.destroyRef)
    );

    this.filteredTravelOptions = this.travelControl.valueChanges.pipe(
      startWith<AutocompleteValue>(''),
      map((value: AutocompleteValue) => {
        const term = typeof value === 'string' ? value : this.displayTravel(value);
        return term
          ? this.filterOptions(term, this.travelOptions, 'travel')
          : this.travelOptions.slice(0, COMPONENT_CONFIG.maxAutocompleteOptions);
      }),
      takeUntilDestroyed(this.destroyRef)
    );

    this.bindControlToFormField(this.paymentProfessionalControl, 'payment_professional_id');
    this.bindControlToFormField(this.costAssistanceControl, 'cost_assistance_id');
    this.bindControlToFormField(this.travelControl, 'travel_id');
  }

  private bindControlToFormField(
    control: FormControl<AutocompleteValue>,
    fieldName: 'payment_professional_id' | 'cost_assistance_id' | 'travel_id'
  ): void {
    control.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val: AutocompleteValue) => {
        const id =
          typeof val === 'object' && val !== null && 'id' in val ? (val as { id: number }).id : null;
        const formControl = this.step1FormGroup.get(fieldName);
        formControl?.setValue(id);
        formControl?.markAsTouched();
      });
  }

  private filterOptions<T extends PaymentProfessionalOption | CostAssistanceOption | TravelOption>(
    searchTerm: string,
    options: T[],
    type: FilterOptionType
  ): T[] {
    if (!searchTerm) {
      return options.slice(0, COMPONENT_CONFIG.maxAutocompleteOptions);
    }

    const filterValue = searchTerm.toLowerCase().trim();

    return options
      .filter((option: T) => {
        let text = '';
        if (type === 'professional') {
          text = (option as PaymentProfessionalOption).name || '';
        } else if (type === 'cost') {
          text = this.displayCostAssistance(option);
        } else if (type === 'travel') {
          text = this.displayTravel(option);
        }
        return text.toLowerCase().includes(filterValue);
      })
      .slice(0, COMPONENT_CONFIG.maxAutocompleteOptions);
  }

  private validateSlots(): void {
    if (!this.areSlotsValid()) {
      this.step2FormGroup.setErrors({ incompleteSlots: true });
    } else {
      this.step2FormGroup.setErrors(null);
    }
  }

  private getCompanyLabel(companyValue: string): string {
    if (!companyValue) {
      return '';
    }

    const upperValue = companyValue.trim().toUpperCase();

    if (upperValue in TravelCompany) {
      return TravelCompany[upperValue as keyof typeof TravelCompany];
    }

    const enumValues = Object.values(TravelCompany) as string[];
    if (enumValues.includes(upperValue)) {
      return upperValue;
    }

    return companyValue;
  }

  private formatDepartureDate(dateVal: unknown): string {
    if (!dateVal) {
      return '';
    }

    if (
      typeof dateVal === 'string' &&
      (/^\d{2}\/\d{4}$/.test(dateVal) || /^\d{2}\/\d{2}\/\d{4}$/.test(dateVal))
    ) {
      return dateVal;
    }

    const dateObj = new Date(dateVal as string | number | Date);
    if (!Number.isNaN(dateObj.getTime())) {
      const userOffset = dateObj.getTimezoneOffset() * 60000;
      const adjustedDate = new Date(dateObj.getTime() + userOffset);

      const day = String(adjustedDate.getDate()).padStart(2, '0');
      const month = String(adjustedDate.getMonth() + 1).padStart(2, '0');
      const year = adjustedDate.getFullYear();

      return `${day}/${month}/${year}`;
    }

    return String(dateVal);
  }
}