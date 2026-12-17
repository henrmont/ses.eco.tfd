import { inject, Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TfdUser as User } from '../models/user.model';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiTfdUrl}/users/me`;

  // 🔒 Estado reativo do TfdUser
  private readonly _currentUser = signal<User | null>(null);

  readonly currentUser = this._currentUser.asReadonly();
  readonly isAuthenticated = computed(() => !!this._currentUser());

  // ➔ Computed resiliente para os tipos profissionais
  readonly userProfessionalTypes = computed<string[]>(() => {
    const user = this._currentUser();
    const professional = user?.professional;
    if (!professional) return [];

    const rawTypes = (professional as any)?.types || (professional as any)?.type || [];
    const typesList = Array.isArray(rawTypes) ? rawTypes : [rawTypes];

    return typesList
      .map((item: any) => (typeof item === 'string' ? item : item?.type || item?.name || ''))
      .filter((type): type is string => Boolean(type))
      .map((type) => type.trim());
  });

  /**
   * Atualiza SOMENTE o usuário do TFD.
   *
   * Antes também sobrescrevia o usuário do core (coreAuthService.setCurrentUser).
   * Como o usuário da API do TFD não tem os mesmos dados do core (valid_modules,
   * module_id, module...), o CoreLayout e o diálogo "Selecionar módulo" ficavam
   * sem esses dados — principalmente no dashboard, onde o tfdGuard e o
   * checkAccess rodam em paralelo e a resposta do TFD podia chegar por último.
   * O usuário do core é responsabilidade exclusiva do AuthService do core.
   */
  setCurrentUser(user: User | null): void {
    this._currentUser.set(user);
  }

  /**
   * Retorna APENAS o usuário do TFD (vindo de /users/me da API do TFD).
   *
   * Antes havia um fallback para o usuário do core. Isso fazia o tfdGuard
   * aceitar o usuário do core (ou de outro módulo, ex.: Homecare) como se fosse o do
   * TFD, sem chamar getMe(). Resultado: o signal _currentUser ficava null
   * e o TfdLayout não encontrava tipos nem permissões.
   */
  getCurrentUser(): User | null {
    return this._currentUser();
  }

  getMe(): Observable<User> {
    return this.http.get<User>(this.apiUrl).pipe(
      tap((user) => this.setCurrentUser(user))
    );
  }

  /** Limpa o usuário do TFD (usar no logout e na troca de módulo). */
  clearTfdSession(): void {
    this._currentUser.set(null);
  }
}