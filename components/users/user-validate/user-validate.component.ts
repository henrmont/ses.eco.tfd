import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// Core, Services & Models
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { TfdUser as User } from '../../../models/user.model';
import { UserService } from '../../../services/user.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-users-channel',
  updateEvent: 'update',
  fallbackUserName: 'Usuário',
  invalidIdMessage: 'Identificador do usuário inválido.',
  successMessage: 'Status do usuário atualizado com sucesso!',
  validateErrorMessage: 'Erro ao tentar alterar a validação do usuário.',
} as const;

type UserValidateDialogData = {
  user?: User;
};

@Component({
  selector: 'app-user-validate',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './user-validate.component.html',
  styleUrl: './user-validate.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserValidateComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly usersChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<UserValidateDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly userService = inject(UserService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<UserValidateComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly userId = computed<number | null>(() => this.data?.user?.id ?? null);

  protected readonly isValid = computed<boolean>(
    () => Boolean(this.data?.user?.module?.pivot?.is_valid)
  );

  protected readonly userName = computed<string>(() => {
    const user = this.data?.user;
    if (!user) {
      return COMPONENT_CONFIG.fallbackUserName;
    }
    return user.professional?.name ?? user.name ?? COMPONENT_CONFIG.fallbackUserName;
  });

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnDestroy(): void {
    this.usersChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onSubmit(): void {
    const userId = this.userId();

    if (!userId) {
      this.messageService.showMessage(COMPONENT_CONFIG.invalidIdMessage);
      return;
    }

    this.isSubmitting.set(true);

    this.userService
      .validateUser(userId)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || COMPONENT_CONFIG.successMessage
          );
          this.usersChannel.postMessage(COMPONENT_CONFIG.updateEvent);
          this.dialogRef.close(true);
        },
        error: (err: { error?: { message?: string } }) => {
          this.messageService.showMessage(
            err?.error?.message || COMPONENT_CONFIG.validateErrorMessage
          );
        },
      });
  }
}