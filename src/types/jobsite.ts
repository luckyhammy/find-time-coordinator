// Test 2: Jobsite Photo + Voice Progress Logging Types

export type Trade = 'Electrical' | 'Mechanical' | 'GC' | 'Other';

export type ProgressStatus = 'Not Started' | 'In Progress' | 'Blocked' | 'Completed';

export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  timestamp: number;
}

export interface VoiceNote {
  uri: string | null;
  duration: number | null;
  transcript: string | null;
}

export interface JobsiteProgressLog {
  id: string;
  photoUri: string | null;
  location: LocationData | null;
  locationOptOut: boolean;
  voiceNote: VoiceNote;
  project: string | null;
  area: string | null;
  trade: Trade | null;
  status: ProgressStatus | null;
  progressSummary: string | null;
  risks: string[];
  nextSteps: string[];
  materialsOnSite: string[];
  percentComplete: number | null;
  tags: string[];
  confidence: number;
  createdAt: number;
  updatedAt: number;
  uploadStatus: UploadStatus;
  uploadedAt: number | null;
}

export type UploadStatus = 'pending' | 'uploading' | 'uploaded' | 'failed';

export interface JobsiteFormData {
  photoUri: string | null;
  location: LocationData | null;
  locationOptOut: boolean;
  voiceNoteText: string;
  project: string;
  area: string;
  trade: Trade | null;
  status: ProgressStatus | null;
  progressSummary: string;
  risks: string[];
  nextSteps: string[];
  materialsOnSite: string[];
  percentComplete: number | null;
  tags: string[];
}

export interface AIExtractionResult {
  project: string | null;
  area: string | null;
  trade: Trade | null;
  status: ProgressStatus | null;
  progress_summary: string;
  risks: string[];
  next_steps: string[];
  materials_on_site: string[];
  percent_complete: number | null;
  tags: string[];
  confidence: number;
}

export interface ValidationError {
  field: string;
  message: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
}
