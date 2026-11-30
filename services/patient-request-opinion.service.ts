import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { PatientRequestOpinion } from '../models/patient-request-opinion.model';
import { PatientRequest } from '../models/patient-request.model';

export type OpinionAreaType = 'medical' | 'social';

export interface OpinionPayload {
  name: string;
  content: string;
  is_approved: boolean;
}

export interface UndoPatientRequestPayload {
  to: string;
  reason: string;
}

@Injectable({
  providedIn: 'root',
})
export class PatientRequestOpinionService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiTfdUrl}/opinions`;

  getPatientRequests(type: OpinionAreaType): Observable<PatientRequest[]> {
    return this.http.get<PatientRequest[]>(`${this.baseUrl}/patient-requests/${type}`);
  }

  getArchivePatientRequests(type: OpinionAreaType): Observable<PatientRequest[]> {
    return this.http.get<PatientRequest[]>(`${this.baseUrl}/patient-requests/${type}/archived`);
  }

  getHistoryPatientRequests(
    reportId: number,
    patientRequestId: number
  ): Observable<PatientRequest[]> {
    return this.http.get<PatientRequest[]>(
      `${this.baseUrl}/reports/${reportId}/patient-requests/${patientRequestId}/history`
    );
  }

  getOpinions(
    _type: OpinionAreaType,
    patientRequestId: number
  ): Observable<PatientRequestOpinion[]> {
    return this.http.get<PatientRequestOpinion[]>(
      `${this.baseUrl}/patient-requests/${patientRequestId}/opinions`
    );
  }

  createOpinion(
    _type: OpinionAreaType,
    patientRequestId: number,
    payload: OpinionPayload
  ): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(
      `${this.baseUrl}/patient-requests/${patientRequestId}`,
      payload
    );
  }

  updateOpinion(
    _type: OpinionAreaType,
    opinionId: number,
    payload: OpinionPayload
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(`${this.baseUrl}/${opinionId}`, payload);
  }

  deleteOpinion(_type: OpinionAreaType, opinionId: number): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(`${this.baseUrl}/${opinionId}`);
  }

  undoPatientRequest(
    type: OpinionAreaType,
    patientRequestId: number,
    payload: UndoPatientRequestPayload
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.baseUrl}/patient-requests/${patientRequestId}/undo/${type}`,
      payload
    );
  }

  finishBackPatientRequest(
    type: OpinionAreaType,
    patientRequestId: number
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.baseUrl}/patient-requests/${patientRequestId}/finish-back/${type}`,
      {}
    );
  }

  archivePatientRequest(
    type: OpinionAreaType,
    patientRequestId: number
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.baseUrl}/patient-requests/${patientRequestId}/archive/${type}`,
      {}
    );
  }

  haltedPatientRequest(
    type: OpinionAreaType,
    patientRequestId: number
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.baseUrl}/patient-requests/${patientRequestId}/halted/${type}`,
      {}
    );
  }

  movePatientRequestFromArchive(
    type: OpinionAreaType,
    patientRequestId: number
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.baseUrl}/patient-requests/${patientRequestId}/move-from-archive/${type}`,
      {}
    );
  }

  movePatientRequestFromOthers(
    type: OpinionAreaType,
    patientRequestId: number
  ): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.baseUrl}/patient-requests/${patientRequestId}/move-from-others/${type}`,
      {}
    );
  }
}