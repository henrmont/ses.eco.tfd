import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

// Environments & Models
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { PatientRequestTravel } from '../models/patient-request-travel.model';
import { PatientRequest } from '../models/patient-request.model';
import { TravelPassenger } from '../models/travel-passenger.model';
import { TravelRoute } from '../models/travel-route.model';

export interface UnifiedPassengerOption {
  id: number;
  name: string;
  isPatient: boolean;
  typeLabel: string;
}

interface MomentLike {
  format(pattern: string): string;
}

@Injectable({
  providedIn: 'root',
})
export class PatientRequestTravelService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiTfdUrl}/travels`;

  // ==========================================
  // Consultas (GET)
  // ==========================================
  getPatientRequests(): Observable<PatientRequest[]> {
    return this.http.get<PatientRequest[]>(`${this.apiUrl}/patient-requests`);
  }

  getArchivePatientRequests(): Observable<PatientRequest[]> {
    return this.http.get<PatientRequest[]>(`${this.apiUrl}/patient-requests/archived`);
  }

  getPatientEscorts(patientCareId: number): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/patient-cares/${patientCareId}/escorts`);
  }

  getTravels(patientRequestId: number): Observable<PatientRequestTravel[]> {
    return this.http.get<PatientRequestTravel[]>(`${this.apiUrl}/patient-requests/${patientRequestId}`);
  }

  getPassengers(travelId: number): Observable<TravelPassenger[]> {
    return this.http.get<TravelPassenger[]>(`${this.apiUrl}/${travelId}/passengers`);
  }

  getRoutes(travelId: number): Observable<TravelRoute[]> {
    return this.http.get<TravelRoute[]>(`${this.apiUrl}/${travelId}/routes`);
  }

  // ==========================================
  // Operações de Escrita / CRUD
  // ==========================================
  createTravel(patientRequestId: number, data: PatientRequestTravel): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(`${this.apiUrl}/patient-requests/${patientRequestId}`, data);
  }

  updateTravel(travelId: number, data: PatientRequestTravel): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(`${this.apiUrl}/${travelId}`, data);
  }

  deleteTravel(travelId: number): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(`${this.apiUrl}/${travelId}`);
  }

  importTravels(data: Record<string, unknown>): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(`${this.apiUrl}/import`, data);
  }

  createPassenger(
    travelId: number,
    data: TravelPassenger
  ): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(`${this.apiUrl}/${travelId}/passengers`, data);
  }

  updatePassenger(passengerId: number, data: TravelPassenger): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(`${this.apiUrl}/passengers/${passengerId}`, data);
  }

  deletePassenger(passengerId: number): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(`${this.apiUrl}/passengers/${passengerId}`);
  }

  createRoute(travelId: number, data: TravelRoute): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(
      `${this.apiUrl}/${travelId}/routes`,
      this.mountFormData(data)
    );
  }

  updateRoute(routeId: number, data: TravelRoute): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/routes/${routeId}`,
      this.mountFormData(data)
    );
  }

  deleteRoute(routeId: number): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(`${this.apiUrl}/routes/${routeId}`);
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

  archivePatientRequest(patientRequestId: number): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/archive`,
      {}
    );
  }

  haltedPatientRequest(patientRequestId: number): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/halted`,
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

  // ==========================================
  // Métodos Auxiliares Privados
  // ==========================================
  private mountFormData(data: object, method?: 'PUT' | 'PATCH'): FormData {
    const formData = new FormData();

    if (method) {
      formData.append('_method', method);
    }

    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (value === null || value === undefined) {
        continue;
      }

      if (value instanceof File || value instanceof Blob) {
        formData.append(key, value);
      } else if (this.isMomentLike(value)) {
        formData.append(key, value.format('YYYY-MM-DD'));
      } else if (value instanceof Date) {
        formData.append(key, value.toISOString().split('T')[0]);
      } else if (typeof value === 'boolean') {
        formData.append(key, value ? '1' : '0');
      } else {
        formData.append(key, String(value));
      }
    }

    return formData;
  }

  private isMomentLike(value: unknown): value is MomentLike {
    return (
      typeof value === 'object' &&
      value !== null &&
      typeof (value as MomentLike).format === 'function'
    );
  }
}