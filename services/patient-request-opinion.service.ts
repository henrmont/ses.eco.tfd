import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

// Environments & Models
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { PatientRequestOpinion } from '../models/patient-request-opinion.model';
import { PatientRequest } from '../models/patient-request.model';

export type OpinionAreaType = 'medical' | 'social';

export interface UndoPatientRequestData {
  to: string;
  reason: string;
}

@Injectable({
  providedIn: 'root',
})
export class PatientRequestOpinionService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiTfdUrl}/opinions`;

  // ==========================================
  // Consultas (GET)
  // ==========================================
  getPatientRequests(type: OpinionAreaType): Observable<PatientRequest[]> {
    return this.http.get<PatientRequest[]>(`${this.apiUrl}/patient-requests/${type}`);
  }

  getArchivePatientRequests(type: OpinionAreaType): Observable<PatientRequest[]> {
    return this.http.get<PatientRequest[]>(`${this.apiUrl}/patient-requests/${type}/archived`);
  }

  getHistoryPatientRequests(
    reportId: number,
    patientRequestId: number
  ): Observable<PatientRequest[]> {
    return this.http.get<PatientRequest[]>(
      `${this.apiUrl}/reports/${reportId}/patient-requests/${patientRequestId}/history`
    );
  }

  getOpinions(
    _type: OpinionAreaType,
    patientRequestId: number
  ): Observable<PatientRequestOpinion[]> {
    return this.http.get<PatientRequestOpinion[]>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/opinions`
    );
  }

  // ==========================================
  // Operações de Escrita / CRUD
  // ==========================================
  createOpinion(
    _type: OpinionAreaType,
    patientRequestId: number,
    data: PatientRequestOpinion
  ): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}`,
      data
    );
  }

  updateOpinion(
    _type: OpinionAreaType,
    opinionId: number,
    data: PatientRequestOpinion
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(`${this.apiUrl}/${opinionId}`, data);
  }

  deleteOpinion(_type: OpinionAreaType, opinionId: number): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(`${this.apiUrl}/${opinionId}`);
  }

  // ==========================================
  // Tramitações, Ações de Estado e Movimentações
  // ==========================================
  undoPatientRequest(
    type: OpinionAreaType,
    patientRequestId: number,
    data: UndoPatientRequestData
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/undo/${type}`,
      data
    );
  }

  finishBackPatientRequest(
    type: OpinionAreaType,
    patientRequestId: number
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/finish-back/${type}`,
      {}
    );
  }

  archivePatientRequest(
    type: OpinionAreaType,
    patientRequestId: number
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/archive/${type}`,
      {}
    );
  }

  haltedPatientRequest(
    type: OpinionAreaType,
    patientRequestId: number
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/halted/${type}`,
      {}
    );
  }

  movePatientRequestFromArchive(
    type: OpinionAreaType,
    patientRequestId: number
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/move-from-archive/${type}`,
      {}
    );
  }

  movePatientRequestFromOthers(
    type: OpinionAreaType,
    patientRequestId: number
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/move-from-others/${type}`,
      {}
    );
  }
}