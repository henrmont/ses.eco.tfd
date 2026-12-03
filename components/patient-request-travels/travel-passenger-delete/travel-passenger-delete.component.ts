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
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

// ============================================================================
// CONFIGURAÇÃO DO COMPONENTE
// ============================================================================
const COMPONENT_CONFIG = {
  channelName: 'tfd-travels-channel',
} as const;

export type TravelPassengerDeleteDialogData = {
  passenger?: TravelPassenger;
};

type PassengerWithRelations = TravelPassenger & {
  patient?: { name?: string | null } | null;
  escort?: { name?: string | null } | null;
  name?: string | null;
};

@Component({
  selector: 'app-travel-passenger-delete',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './travel-passenger-delete.component.html',
  styleUrl: './travel-passenger-delete.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TravelPassengerDeleteComponent implements OnDestroy {
  // Canais de Comunicação Externa
  private readonly travelsChannel = new BroadcastChannel(COMPONENT_CONFIG.channelName);

  // ==========================================
  // Injeção de Dependências
  // ==========================================
  protected readonly data = inject<TravelPassengerDeleteDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly travelService = inject(PatientRequestTravelService);
  private readonly messageService = inject(MessageService);
  private readonly dialogRef = inject(MatDialogRef<TravelPassengerDeleteComponent>);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // Propriedades e Estado Reativo
  // ==========================================
  protected readonly isSubmitting = signal<boolean>(false);

  protected readonly passengerId = computed(() => this.data?.passenger?.id ?? null);

  protected readonly passengerName = computed<string>(() => {
    const passenger = this.data?.passenger as PassengerWithRelations | undefined;
    if (!passenger) {
      return 'Não informado';
    }
    return passenger.patient?.name ?? passenger.escort?.name ?? passenger.name ?? 'Não informado';
  });

  // ==========================================
  // Ciclo de Vida (Hooks)
  // ==========================================
  ngOnDestroy(): void {
    this.travelsChannel.close();
  }

  // ==========================================
  // Métodos Acessíveis pelo Template (Protected)
  // ==========================================
  protected onSubmit(): void {
    const passengerId = this.passengerId();

    if (!passengerId) {
      this.messageService.showMessage('Identificador do passageiro não encontrado.');
      return;
    }

    this.isSubmitting.set(true);

    this.travelService
      .deletePassenger(passengerId)
      .pipe(
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.messageService.showMessage(
            response?.message || 'Passageiro removido com sucesso!'
          );
          this.travelsChannel.postMessage('update');
          this.dialogRef.close(true);
        },
        error: (err) => {
          const fallbackError =
            err?.error?.message || 'Ocorreu um erro ao tentar remover o passageiro.';
          this.messageService.showMessage(fallbackError);
        },
      });
  }
}