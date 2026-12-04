import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

// Environments & Models
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { BudgetAllocation } from '../models/budget-allocation.model';
import { Payment } from '../models/payment.model';

export interface PaymentsListResponse {
  payments: Payment[];
  budget_allocation: BudgetAllocation | null;
}

@Injectable({
  providedIn: 'root',
})
export class PaymentService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiTfdUrl}/payments`;

  // ==========================================
  // Consultas (GET)
  // ==========================================
  getPayments(): Observable<PaymentsListResponse> {
    return this.http.get<PaymentsListResponse>(`${this.apiUrl}`);
  }

  getArchivePayments(): Observable<PaymentsListResponse> {
    return this.http.get<PaymentsListResponse>(`${this.apiUrl}/archived`);
  }

  // ==========================================
  // Operações de Escrita / Edição
  // ==========================================
  updatePayment(paymentId: number, data: Partial<Payment> | Record<string, unknown>): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(`${this.apiUrl}/${paymentId}`, data);
  }

  // ==========================================
  // Tramitações, Ações de Estado e Movimentações
  // ==========================================
  haltedPayment(paymentId: number): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(`${this.apiUrl}/${paymentId}/halted`, {});
  }

  archivePayment(paymentId: number): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(`${this.apiUrl}/${paymentId}/archive`, {});
  }

  movePaymentFromArchive(paymentId: number): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(`${this.apiUrl}/${paymentId}/move-from-archive`, {});
  }

  movePaymentFromOthers(paymentId: number): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(`${this.apiUrl}/${paymentId}/move-from-others`, {});
  }

  undoPatientRequest(patientRequestId: number, data: Record<string, unknown>): Observable<ApiResponse> {
    return this.http.patch<ApiResponse>(
      `${this.apiUrl}/patient-requests/${patientRequestId}/undo`,
      data
    );
  }

  // ==========================================
  // Emissão de Documentos e PDFs
  // ==========================================
  /**
   * Faz o download do arquivo PDF mesclado.
   * É obrigatório declarar { responseType: 'blob' } para tratar o binário retornado.
   */
  downloadMergedPdf(paymentId: number): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${paymentId}/download-merged-pdf`, {
      responseType: 'blob',
    });
  }

  /**
   * Faz o download do documento memorando em PDF.
   * É obrigatório declarar { responseType: 'blob' } para tratar o binário retornado.
   */
  downloadMemoPdf(paymentId: number): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${paymentId}/download-memo-pdf`, {
      responseType: 'blob',
    });
  }
}