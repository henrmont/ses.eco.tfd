import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

// Environments & Models
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { AccountabilityDaily } from '../models/accountability-daily.model';
import { DailyCost } from '../models/daily-cost.model';
import { PatientRequestAccountability } from '../models/patient-request-accountability.model';
import { PatientRequest } from '../models/patient-request.model';

@Injectable({
  providedIn: 'root',
})
export class PatientRequestAccountabilityService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiTfdUrl}/accountabilities`;

  // ==========================================
  // Consultas (GET)
  // ==========================================
  getPatientRequests(): Observable<PatientRequest[]> {
    return this.http.get<PatientRequest[]>(`${this.apiUrl}/patient-requests`);
  }

  getArchivePatientRequests(): Observable<PatientRequest[]> {
    return this.http.get<PatientRequest[]>(`${this.apiUrl}/patient-requests/archived`);
  }

  getBalance(patientCareId: number): Observable<number> {
    return this.http.get<number>(`${this.apiUrl}/patient-cares/${patientCareId}/balance`);
  }

  getAccountabilities(patientRequestId: number): Observable<PatientRequestAccountability[]> {
    return this.http.get<PatientRequestAccountability[]>(
      `${this.apiUrl}/patient-requests/${patientRequestId}`
    );
  }

  getAccountabilityDailies(accountabilityId: number): Observable<AccountabilityDaily[]> {
    return this.http.get<AccountabilityDaily[]>(`${this.apiUrl}/${accountabilityId}/dailies`);
  }

  getDailyCosts(): Observable<DailyCost[]> {
    return this.http.get<DailyCost[]>(`${this.apiUrl}/daily-costs`);
  }

  // ==========================================
  // Operações de Escrita / CRUD
  // ==========================================
  createAccountability(
    patientRequestId: number,
    data: PatientRequestAccountability
  ): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}`,
      data
    );
  }

  updateAccountability(
    accountabilityId: number,
    data: PatientRequestAccountability
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(`${this.apiUrl}/${accountabilityId}`, data);
  }

  deleteAccountability(accountabilityId: number): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(`${this.apiUrl}/${accountabilityId}`);
  }

  createAccountabilityDaily(
    accountabilityId: number,
    data: AccountabilityDaily
  ): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(`${this.apiUrl}/${accountabilityId}/dailies`, data);
  }

  updateAccountabilityDaily(
    accountabilityDailyId: number,
    data: AccountabilityDaily
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/dailies/${accountabilityDailyId}`,
      data
    );
  }

  deleteAccountabilityDaily(accountabilityDailyId: number): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(`${this.apiUrl}/dailies/${accountabilityDailyId}`);
  }

  // ==========================================
  // Tramitações, Ações de Estado e Movimentações
  // ==========================================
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

  movePatientRequestFromOthers(patientRequestId: number): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/move-from-others`,
      {}
    );
  }
}