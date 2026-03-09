// Test 1: Find Time Meeting Coordinator Types

export type MeetingDuration = 15 | 30 | 60;

export type ParticipantStatus = 'pending' | 'available' | 'unavailable' | 'confirmed';

export interface TimeWindow {
  startTime: number; // UTC timestamp
  endTime: number;   // UTC timestamp
}

export interface Availability {
  participantId: string;
  windows: TimeWindow[];
}

export interface Contact {
  id: string;
  name: string;
  email: string;
}

export interface Participant {
  id: string;
  contact: Contact;
  status: ParticipantStatus;
  availability: TimeWindow[] | null;
}

export interface Meeting {
  id: string;
  title: string;
  duration: MeetingDuration;
  timezone: string;
  hostId: string;
  /** Host's availability windows (UTC). Each window has start/end with seconds 00. */
  hostAvailability: TimeWindow[] | null;
  participants: Participant[];
  status: CoordinationStatus;
  createdAt: number;
  updatedAt: number;
  confirmedTime: number | null;
}

export type CoordinationStatus = 'draft' | 'collecting' | 'proposing' | 'refining' | 'confirmed';

export interface TimeProposal {
  id: string;
  startTime: number; // UTC timestamp
  endTime: number;  // UTC timestamp
  score: number;
  reasoning: string;
  availableParticipants: string[];
}

export interface AgentConstraint {
  type: 'prefer' | 'avoid' | 'require';
  dimension: 'timeOfDay' | 'dayOfWeek' | 'dateRange';
  value: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'agent';
  content: string;
  timestamp: number;
  tools?: AgentToolCall[];
}

export interface AgentToolCall {
  name: string;
  arguments: Record<string, unknown>;
  result?: unknown;
}

export interface RankMeetingTimesResult {
  proposals: TimeProposal[];
  reasoning: string;
  constraintsConsidered: string[];
}

export interface SummarizeConflictsResult {
  summary: string;
  conflicts: ConflictInfo[];
  recommendations: string[];
}

export interface ConflictInfo {
  participantId: string;
  participantName: string;
  reason: string;
}

export interface AgentState {
  meetingId: string;
  messages: ChatMessage[];
  constraints: AgentConstraint[];
  currentProposals: TimeProposal[];
  isProcessing: boolean;
}

// Time slots for UI
export interface TimeSlot {
  id: string;
  time: Date;
  label: string;
  isAvailable: boolean;
  availableParticipantIds: string[];
}

// Availability form data
export interface AvailabilityFormData {
  participantId: string;
  selectedWindows: TimeWindow[];
}

// Coordination form data
export interface CoordinationFormData {
  title: string;
  duration: MeetingDuration;
  timezone: string;
  participantEmails: string[];
}
