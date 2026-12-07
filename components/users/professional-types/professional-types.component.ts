import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
} from '@angular/forms';
import { startWith } from 'rxjs';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

// Enums & Models
import { Professionals } from '../../../enums/professionals';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  availableTypes: Object.values(Professionals) as readonly string[],
} as const;

type ProfessionalTypesDialogData = {
  selectedTypes?: string[];
};

interface ProfessionalTypesForm {
  types: FormControl<string[]>;
}

@Component({
  selector: 'app-professional-types',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatSlideToggleModule,
    ReactiveFormsModule,
  ],
  templateUrl: './professional-types.component.html',
  styleUrl: './professional-types.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfessionalTypesComponent {
  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<ProfessionalTypesDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly dialogRef = inject(MatDialogRef<ProfessionalTypesComponent>);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected typesForm!: FormGroup<ProfessionalTypesForm>;
  protected readonly professionalTypes = signal<readonly string[]>(COMPONENT_CONFIG.availableTypes);

  private readonly selectedTypesSignal;
  private readonly selectedTypeSet = computed<Set<string>>(
    () => new Set(this.selectedTypesSignal())
  );

  constructor() {
    this.initForm();

    const initialTypes = this.typesForm.controls.types.value;

    this.selectedTypesSignal = toSignal(
      this.typesForm.controls.types.valueChanges.pipe(startWith<string[]>(initialTypes)),
      { initialValue: initialTypes }
    );
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected toggleType(type: string): void {
    const typesControl = this.typesForm.controls.types;
    const currentSet = new Set(typesControl.value);

    if (currentSet.has(type)) {
      currentSet.delete(type);
    } else {
      currentSet.add(type);
    }

    this.typesForm.markAsDirty();
    typesControl.setValue(Array.from(currentSet));
    typesControl.updateValueAndValidity();
  }

  protected checkType(type: string): boolean {
    return this.selectedTypeSet().has(type);
  }

  protected onConfirm(): void {
    if (this.typesForm.invalid) {
      return;
    }

    this.dialogRef.close(this.selectedTypesSignal());
  }

  // ==========================================
  // Métodos Privados / Auxiliares
  // ==========================================
  private initForm(): void {
    const initialTypes = this.data?.selectedTypes ?? [];

    this.typesForm = this.fb.group<ProfessionalTypesForm>({
      types: this.fb.control<string[]>(initialTypes),
    });
  }
}