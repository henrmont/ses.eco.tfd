import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

// Angular Material
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { NgxMaskPipe } from 'ngx-mask';

// Models
import { TfdUser as User } from '../../../models/user.model';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  fallbackEmptyValue: '-',
} as const;

type UserDetailDialogData = {
  user?: User;
};

@Component({
  selector: 'app-user-detail',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatDialogModule,
    MatIconModule,
    NgxMaskPipe,
  ],
  templateUrl: './user-detail.component.html',
  styleUrl: './user-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserDetailComponent {
  // ==========================================
  // Injeção de Dependências e Dados
  // ==========================================
  protected readonly data = inject<UserDetailDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  // ==========================================
  // Estado Reativo Derivado (Computed)
  // ==========================================
  protected readonly user = computed(() => this.data?.user ?? null);

  protected readonly professional = computed(() => this.user()?.professional ?? null);

  protected readonly userName = computed<string>(() => {
    const currentUser = this.user();
    if (!currentUser) {
      return COMPONENT_CONFIG.fallbackEmptyValue;
    }
    return currentUser.professional?.name || currentUser.name || COMPONENT_CONFIG.fallbackEmptyValue;
  });

  protected readonly professionalTypes = computed<string[]>(() => {
    const rawTypes = this.professional()?.types;
    if (!rawTypes || !Array.isArray(rawTypes)) {
      return [];
    }

    return rawTypes.map((t) => (typeof t === 'string' ? t : t.type));
  });
}