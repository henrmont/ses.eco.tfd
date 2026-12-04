import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

// Environments & Models
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { CostAssistanceDaily } from '../models/cost-assistance-daily.model';
import { DailyCost } from '../models/daily-cost.model';
import { PatientRequestCostAssistance } from '../models/patient-request-cost-assistance.model';
import { PatientRequest } from '../models/patient-request.model';
import { Professional } from '../models/professional.model';

export interface ProcessCostAssistanceToPaymentPayload {
  cost_assistance_id?: number | null;
  travel_id?: number | null;
  payment_professional_id: number;
  attachments?: Array<{
    id?: number;
    file_id?: number;
  }>;
}

@Injectable({
  providedIn: 'root',
})
export class PatientRequestCostAssistanceService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiTfdUrl}/cost-assistances`;

  // ==========================================
  // Consultas (GET)
  // ==========================================
  getPatientRequests(): Observable<PatientRequest[]> {
    return this.http.get<PatientRequest[]>(`${this.apiUrl}/patient-requests`);
  }

  getArchivePatientRequests(): Observable<PatientRequest[]> {
    return this.http.get<PatientRequest[]>(`${this.apiUrl}/patient-requests/archived`);
  }

  getHistoryPatientRequests(reportId: number, patientRequestId: number): Observable<PatientRequest[]> {
    return this.http.get<PatientRequest[]>(
      `${this.apiUrl}/patient-requests/${reportId}/${patientRequestId}/history`
    );
  }

  getBalance(patientCareId: number): Observable<number> {
    return this.http.get<number>(`${this.apiUrl}/patient-cares/${patientCareId}/balance`);
  }

  getCostAssistances(patientRequestId: number): Observable<PatientRequestCostAssistance[]> {
    return this.http.get<PatientRequestCostAssistance[]>(
      `${this.apiUrl}/patient-requests/${patientRequestId}`
    );
  }

  getCostAssistanceDailies(costAssistanceId: number): Observable<CostAssistanceDaily[]> {
    return this.http.get<CostAssistanceDaily[]>(`${this.apiUrl}/${costAssistanceId}/dailies`);
  }

  getDailyCosts(): Observable<DailyCost[]> {
    return this.http.get<DailyCost[]>(`${this.apiUrl}/daily-costs`);
  }

  getPaymentProfessionals(): Observable<Professional[]> {
    return this.http.get<Professional[]>(`${this.apiUrl}/payment-professionals`);
  }

  // ==========================================
  // Operações de Escrita / CRUD
  // ==========================================
  createCostAssistance(
    patientRequestId: number,
    data: PatientRequestCostAssistance
  ): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}`,
      data
    );
  }

  updateCostAssistance(
    costAssistanceId: number,
    data: PatientRequestCostAssistance
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(`${this.apiUrl}/${costAssistanceId}`, data);
  }

  deleteCostAssistance(costAssistanceId: number): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(`${this.apiUrl}/${costAssistanceId}`);
  }

  createCostAssistanceDaily(
    costAssistanceId: number,
    data: CostAssistanceDaily
  ): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(`${this.apiUrl}/${costAssistanceId}/dailies`, data);
  }

  updateCostAssistanceDaily(
    costAssistanceDailyId: number,
    data: CostAssistanceDaily
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/dailies/${costAssistanceDailyId}`,
      data
    );
  }

  deleteCostAssistanceDaily(costAssistanceDailyId: number): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(`${this.apiUrl}/dailies/${costAssistanceDailyId}`);
  }

  // ==========================================
  // Tramitações, Ações de Estado e Movimentações
  // ==========================================
  undoPatientRequest(
    patientRequestId: number,
    data: Record<string, unknown>
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/undo`,
      data
    );
  }

  finishBackPatientRequest(patientRequestId: number): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/finish-back`,
      {}
    );
  }

  processPatientRequestToPayment(
    patientRequestId: number,
    data: ProcessCostAssistanceToPaymentPayload
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/process-to-payment`,
      data
    );
  }

  haltedPatientRequest(patientRequestId: number): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/halted`,
      {}
    );
  }

  archivePatientRequest(patientRequestId: number): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/archive`,
      {}
    );
  }

  movePatientRequestFromArchive(patientRequestId: number): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/move-from-archive`,
      {}
    );
  }

  movePatientRequestFromHistory(patientRequestId: number): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/move-from-history`,
      {}
    );
  }

  movePatientRequestFromOthers(patientRequestId: number): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/move-from-others`,
      {}
    );
  }
}