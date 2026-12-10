import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Editor, NgxEditorModule, Toolbar } from 'ngx-editor';
import { finalize } from 'rxjs';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

// Core, Services & Models
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import {
  OpinionAreaType,
  PatientRequestOpinionService,
} from '../../../services/patient-request-opinion.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-opinions-channel',
  updateEvent: 'update',
  invalidDataMessage: 'Identificador do parecer ou perfil inválido.',
  successMessage: 'Parecer atualizado com sucesso!',
  errorMessage: 'Ocorreu um erro ao processar a atualização do parecer.',
  toolbar: [
    ['bold', 'italic'],
    ['underline', 'strike'],
    ['code', 'blockquote'],
    ['ordered_list', 'bullet_list'],
    [{ heading: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] }],
    ['link', 'image'],
    ['text_color', 'background_color'],
    ['align_left', 'align_center', 'align_right', 'align_justify'],
    ['horizontal_rule', 'format_clear', 'indent', 'outdent'],
    ['superscript', 'subscript'],
    ['undo', 'redo'],
  ] as Toolbar,
} as const;

interface PatientRequestOpinionUpdateDialogData {
  opinion?: PatientRequestOpinion;
  type?: OpinionAreaType;
}

interface ErrorMessage {
  type: string;
  message: string;
}

@Component({
  selector: 'app-patient-request-opinion-update',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    NgxEditorModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './patient-request-opinion-update.component.html',
  styleUrl: './patient-request-opinion-update.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRequestOpinionUpdateComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly opinionsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<PatientRequestOpinionUpdateDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly dialogRef = inject(MatDialogRef<PatientRequestOpinionUpdateComponent>);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly opinionService = inject(PatientRequestOpinionService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly opinionForm = this.fb.group({
    name: this.fb.control<string>(this.data?.opinion?.name ?? '', {
      validators: [Validators.required],
    }),
    content: this.fb.control<string>(this.data?.opinion?.content ?? '', {
      validators: [Validators.required],
    }),
    is_approved: this.fb.control<boolean>(Boolean(this.data?.opinion?.is_approved), {
      validators: [Validators.required],
    }),
  });

  protected readonly editor: Editor = new Editor();

  protected readonly errorMessages: Record<string, ErrorMessage[]> = {
    name: [
      { type: 'required', message: 'O título ou nome do parecer é obrigatório.' },
    ],
    content: [
      { type: 'required', message: 'A descrição ou conteúdo do parecer é obrigatório.' },
    ],
    is_approved: [
      { type: 'required', message: 'A definição do status de aprovação é obrigatória.' },
    ],
  };

  protected readonly toolbar: Toolbar = COMPONENT_CONFIG.toolbar;

  constructor() {
    effect(() => {
      if (this.isSubmitting()) {
        this.opinionForm.disable({ emitEvent: false });
      } else {
        this.opinionForm.enable({ emitEvent: false });
      }
    });
  }

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnDestroy(): void {
    this.editor.destroy();
    this.opinionsChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onSubmit(): void {
    const opinionId = this.data?.opinion?.id;
    const areaType = this.data?.type;

    if (!opinionId || !areaType) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidDataMessage);
      return;
    }

    if (this.opinionForm.invalid) {
      this.opinionForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    const payload = this.opinionForm.getRawValue();

    this.opinionService
      .updateOpinion(areaType, opinionId, payload)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.opinionsChannel.postMessage(COMPONENT_CONFIG.updateEvent);
          this.dialogRef.close(true);
        },
        error: (err: HttpErrorResponse) => {
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.errorMessage
          );
        },
      });
  }
}