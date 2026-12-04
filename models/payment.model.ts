import { BudgetAllocation } from "./budget-allocation.model";
import { PatientRequestCostAssistance } from "./patient-request-cost-assistance.model";
import { PatientRequestTravel } from "./patient-request-travel.model";
import { PatientRequest } from "./patient-request.model";
import { Professional } from "./professional.model";

export interface Payment {
    id?: number,
    cost_assistance_id?: number,
    name?: string,
    description?: string,
    cost_assistance?: PatientRequestCostAssistance,
    status?: boolean,
    is_payment_bookmark?: boolean,
    patient_request?: PatientRequest,
    sigadoc?: string,
    creditor?: string,
    document_number?: string, 
    travel?: PatientRequestTravel,
    budget_allocation?: BudgetAllocation,
    payment_professional?: Professional,
}
