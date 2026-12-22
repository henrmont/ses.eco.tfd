// tfd/services/dashboard.service.ts
import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CostAssistanceVsAccountabilityPoint,
  CostAssistanceVsAccountabilityResponse,
  DailyAllowancesPoint,
  DailyAllowancesResponse,
  IssuedTravels,
  IssuedTravelsResponse,
  LiteralDataMetric,
  LiteralDataResponse,
  OpinionsPoint,
  OpinionsResponse,
  SpecialtiesResponse,
  SpecialtyItem,
  RequestsFlow,
  RequestsFlowResponse,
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

  /**
   * Dashboard 3 — Fluxo de solicitações (total, aprovadas, em aberto, finalizadas)
   * GET {apiTfdUrl}/dashboard/requests-flow
   */
  getRequestsFlow(): Observable<RequestsFlow> {
    return this.http
      .get<RequestsFlowResponse>(`${this.apiUrl}/requests-flow`)
      .pipe(map((response) => response.data));
  }

  /**
   * Dashboard 4 — Passagens emitidas (por mês, por tipo e principais destinos)
   * GET {apiTfdUrl}/dashboard/issued-travels
   */
  getIssuedTravels(): Observable<IssuedTravels> {
    return this.http
      .get<IssuedTravelsResponse>(`${this.apiUrl}/issued-travels`)
      .pipe(map((response) => response.data));
  }

  /**
   * Dashboard 5 — Diárias (quantidade e valor) da ajuda de custo e da prestação de contas
   * GET {apiTfdUrl}/dashboard/daily-allowances?months=12
   */
  getDailyAllowances(months = 12): Observable<DailyAllowancesPoint[]> {
    const params = new HttpParams().set('months', months);

    return this.http
      .get<DailyAllowancesResponse>(`${this.apiUrl}/daily-allowances`, { params })
      .pipe(map((response) => response.data ?? []));
  }

  /**
   * Dashboard 6 — Pareceres realizados (médicos e sociais) mês a mês
   * GET {apiTfdUrl}/dashboard/opinions?months=12
   */
  getOpinions(months = 12): Observable<OpinionsPoint[]> {
    const params = new HttpParams().set('months', months);

    return this.http
      .get<OpinionsResponse>(`${this.apiUrl}/opinions`, { params })
      .pipe(map((response) => response.data ?? []));
  }

  /**
   * Dashboard 7 — Atendimentos por especialidade (as 10 mais requisitadas)
   * GET {apiTfdUrl}/dashboard/specialties
   */
  getSpecialties(): Observable<SpecialtyItem[]> {
    return this.http
      .get<SpecialtiesResponse>(`${this.apiUrl}/specialties`)
      .pipe(map((response) => response.data ?? []));
  }
}