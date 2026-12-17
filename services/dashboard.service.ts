// tfd/services/dashboard.service.ts
import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CostAssistanceVsAccountabilityPoint,
  CostAssistanceVsAccountabilityResponse,
  LiteralDataMetric,
  LiteralDataResponse,
} from '../models/dashboard.model';

@Injectable({
  providedIn: 'root',
})
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiTfdUrl}/dashboard`;

  /**
   * Dashboard 1 — Dados literais (cards com valor do mês e comparação com o mês anterior)
   * GET {apiTfdUrl}/dashboard/literal-data
   */
  getLiteralData(): Observable<LiteralDataMetric[]> {
    return this.http
      .get<LiteralDataResponse>(`${this.apiUrl}/literal-data`)
      .pipe(map((response) => response.data ?? []));
  }

  /**
   * Dashboard 2 — Ajuda de custo paga x Prestação de contas, mês a mês
   * GET {apiTfdUrl}/dashboard/cost-assistance-vs-accountability?months=6
   *
   * @param months quantidade de meses (contando o atual) a exibir no gráfico
   */
  getCostAssistanceVsAccountability(months = 6): Observable<CostAssistanceVsAccountabilityPoint[]> {
    const params = new HttpParams().set('months', months);

    return this.http
      .get<CostAssistanceVsAccountabilityResponse>(`${this.apiUrl}/cost-assistance-vs-accountability`, {
        params,
      })
      .pipe(map((response) => response.data ?? []));
  }
}