export type UserRole = 'student' | 'property_manager' | 'university_admin';

export interface User {
  id: string;
  email: string;
  fullName: string;
  nickName?: string;
  studentIdNumber?: string;
  college?: string;
  course?: string;
  phoneNumber?: string;
  role: UserRole;
  avatarUrl?: string;
  isInstitutionalVerified?: boolean;
}

export interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
  studentIdNumber?: string;
  college?: string;
  course?: string;
  phoneNumber?: string;
  nickName?: string;
}


export type PropertyType = 'institutional_dorm' | 'private_boarding_house';
export type PropertyStatus = 'active' | 'pending_review' | 'inactive';

export interface Unit {
  id: string;
  roomNumber: string;
  capacity: number;
  occupiedCount: number;
  monthlyRent: number;
  isAvailable: boolean;
}

export interface CommonArea {
  id: string;
  name: string;
}

export interface StudentResidence {
  property: Property;
  unit: Unit;
  commonAreas: CommonArea[];
}

export interface Property {
  id: string;
  name: string;
  type: PropertyType;
  status?: 'active' | 'pending review' | 'inactive';
  description: string;
  address: string;
  proximityToCollege?: string;
  amenities?: string[];
  photos?: string[];
  minMonthlyRate: number;
  maxMonthlyRate: number;
  isAccredited: boolean;
  status: PropertyStatus;
  availableSlots?: number;
  totalSlots?: number;
  units?: Unit[];
  availableSlots?: number;
  totalSlots?: number;
}

export type ApplicationStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface Application {
  id: string;
  applicant: User;
  property: Property;
  unit?: Unit;
  status: ApplicationStatus;
  remarks?: string;
  createdAt: string;
  updatedAt?: string;
  statusHistory?: ApplicationStatusHistoryEntry[];
  policyException?: boolean;
  policyExceptionReason?: string | null;
  escalated?: boolean;
  escalationReason?: string | null;
}

export interface ApplicationStatusHistoryEntry {
  status: ApplicationStatus;
  changedAt: string;
  changedBy: string;
}

export interface HousingApplicationReportFilters {
  propertyId?: string;
  status?: ApplicationStatus;
  fromDate?: string;
  toDate?: string;
}

export interface HousingApplicationReportItem {
  id: string;
  status: ApplicationStatus;
  statusHistory: ApplicationStatusHistoryEntry[];
  policyException: boolean;
  policyExceptionReason?: string | null;
  escalated: boolean;
  escalationReason?: string | null;
  createdAt: string;
  updatedAt: string;
  applicant: {
    id: string;
    fullName: string;
    studentIdNumber?: string;
    college?: string;
    course?: string;
  };
  property: {
    id: string;
    name: string;
    address: string;
  };
  unit?: {
    id: string;
    roomNumber: string;
  } | null;
}

export interface HousingApplicationReport {
  summary: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    cancelled: number;
    policyExceptions: number;
    escalated: number;
  };
  applications: HousingApplicationReportItem[];
}

export interface HousingApplicationDraft {
  id: string;
  studentId: string;
  fullName: string;
  studentNumber: string;
  email: string;
  contactNumber: string;
  sex: string;
  dateOfBirth: string;
  religion: string;
  homeAddress: string;
  city: string;
  province: string;
  emergencyContactName: string;
  emergencyContactNumber: string;
  emergencyContactRelationship: string;
  university: string;
  college: string;
  degreeProgram: string;
  yearLevel: string;
  academicYear: string;
  semester: string;
  housingType: PropertyType | '';
  propertyId: string;
  roomType: string;
  otherPreferences: string;
  updatedAt: string;
}

export type InvoiceStatus = 'unpaid' | 'partially_paid' | 'paid' | 'overdue';

export type PaymentAnomalyType =
  | 'OVERPAYMENT'
  | 'DUPLICATE_TRANSACTION'
  | 'UNLINKED_PAYMENT';

export interface PaymentAnomalyDetails {
  type: PaymentAnomalyType;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  reason: string;
}

export interface Payment {
  id: string;
  amount: number;
  paymentMethod: 'cash' | 'gcash' | 'bank_transfer';
  paymentDate: string;
  offlineReferenceId?: string;
  receiptUrl?: string;
  isSynced: boolean;
  is_anomaly?: boolean;
  anomaly_details?: PaymentAnomalyDetails | null;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  tenant: User;
  property: Property;
  unit?: Unit;
  rentAmount: number;
  electricityAmount: number;
  waterAmount: number;
  otherFees: number;
  totalAmount: number;
  paidAmount: number;
  status: InvoiceStatus;
  dueDate: string;
  utilitySplitNotes?: string;
  payments?: Payment[];
  createdAt: string;
}

export interface InvoiceTenantOption {
  tenant: Pick<User, 'id' | 'fullName'>;
  units: {
    id: string;
    roomNumber: string;
    monthlyRate: number;
  }[];
}

export interface CreateInvoiceInput {
  tenantId: string;
  propertyId: string;
  unitId?: string;
  rentAmount: number;
  electricityAmount?: number;
  waterAmount?: number;
  otherFees?: number;
  dueDate: string;
  utilitySplitNotes?: string;
}
export type FinancePaymentStatus = InvoiceStatus | 'all';

export interface FinanceSummaryQuery {
  propertyId?: string;
  startDate?: string;
  endDate?: string;
  status?: FinancePaymentStatus;
}

export interface FinanceSummary {
  totalCollected: number;
  totalOutstanding: number;
  totalOverdue: number;
  breakdownByProperty: Array<{
    propertyId: string;
    collected: number;
    outstanding: number;
    overdue: number;
  }>;
  generatedAt: string;
  filters: FinanceSummaryQuery;
}

export type TicketCategory = 'plumbing' | 'electrical' | 'sanitation' | 'carpentry' | 'other';
export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface MaintenanceTicket {
  id: string;
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  photoUrls?: string[];
  property: Property;
  unit?: Unit;
  reporter: User;
  resolutionNotes?: string;
  createdAt: string;
}

export interface OutageReport {
  id: string;
  utilityType: string;
  affectedArea: string;
  message: string;
  isActive: boolean;
  estimatedRestoration?: string;
  createdAt: string;
}

export type FacilityType = 'laundry' | 'parking' | 'study_hall' | 'recreation';

export interface Facility {
  id: string;
  name: string;
  type: FacilityType;
  slotCapacity: number;
  operationalHours: string;
  isActive: boolean;
}

export interface FacilityBooking {
  id: string;
  facility: Facility;
  startTime: string;
  endTime: string;
  status: 'confirmed' | 'cancelled' | 'completed';
}

export type GigStatus = 'open' | 'assigned' | 'completed' | 'cancelled';

export interface Gig {
  id: string;
  title: string;
  description: string;
  category: string;
  compensationAmount: number;
  locationNote?: string;
  status: GigStatus;
  postedBy: User;
  assignedTo?: User;
  createdAt: string;
}

export interface OfflineSyncItem {
  id?: number;
  clientMutationId: string;
  action: 'CREATE_PAYMENT' | 'CREATE_TICKET' | 'CREATE_BOOKING' | 'CREATE_GIG_APPLICATION';
  payload: Record<string, any>;
  queuedAt: string;
  status: 'pending' | 'syncing' | 'failed' | 'synced';
  error?: string;
}
