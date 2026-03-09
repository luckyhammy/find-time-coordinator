import { Meeting, Participant, TimeWindow, CoordinationStatus } from '../types';
import { safeGetItem, safeSetItem, safeRemoveItem } from './safeStorage';

const MEETINGS_KEY = '@findtime_meetings';

export class FindTimeStorageService {
  /**
   * Save a new meeting
   */
  static async saveMeeting(meeting: Meeting): Promise<void> {
    const meetings = await this.getAllMeetings();
    meetings.push(meeting);
    await safeSetItem(MEETINGS_KEY, JSON.stringify(meetings));
  }

  /**
   * Get all saved meetings (returns [] when storage is unavailable)
   */
  static async getAllMeetings(): Promise<Meeting[]> {
    const data = await safeGetItem(MEETINGS_KEY);
    if (data == null) return [];
    try {
      return JSON.parse(data);
    } catch {
      return [];
    }
  }

  /**
   * Get a single meeting by ID
   */
  static async getMeetingById(id: string): Promise<Meeting | null> {
    const meetings = await this.getAllMeetings();
    return meetings.find(m => m.id === id) || null;
  }

  /**
   * Update an existing meeting
   */
  static async updateMeeting(id: string, updates: Partial<Meeting>): Promise<Meeting | null> {
    const meetings = await this.getAllMeetings();
    const index = meetings.findIndex(m => m.id === id);
    
    if (index === -1) return null;
    
    meetings[index] = { ...meetings[index], ...updates, updatedAt: Date.now() };
    await safeSetItem(MEETINGS_KEY, JSON.stringify(meetings));
    return meetings[index];
  }

  /**
   * Delete a meeting by ID
   */
  static async deleteMeeting(id: string): Promise<boolean> {
    const meetings = await this.getAllMeetings();
    const filteredMeetings = meetings.filter(m => m.id !== id);
    
    if (filteredMeetings.length === meetings.length) return false;
    
    await safeSetItem(MEETINGS_KEY, JSON.stringify(filteredMeetings));
    return true;
  }

  /**
   * Update meeting status
   */
  static async updateMeetingStatus(id: string, status: CoordinationStatus): Promise<boolean> {
    const meeting = await this.updateMeeting(id, { status });
    return meeting !== null;
  }

  /**
   * Add participant to a meeting
   */
  static async addParticipant(meetingId: string, participant: Participant): Promise<boolean> {
    const meeting = await this.getMeetingById(meetingId);
    if (!meeting) return false;

    meeting.participants.push(participant);
    await this.updateMeeting(meetingId, { participants: meeting.participants });
    return true;
  }

  /**
   * Update participant availability
   */
  static async updateParticipantAvailability(
    meetingId: string, 
    participantId: string, 
    availability: TimeWindow[]
  ): Promise<boolean> {
    const meeting = await this.getMeetingById(meetingId);
    if (!meeting) return false;

    const participantIndex = meeting.participants.findIndex(p => p.id === participantId);
    if (participantIndex === -1) return false;

    meeting.participants[participantIndex].availability = availability;
    meeting.participants[participantIndex].status = 'available';
    
    await this.updateMeeting(meetingId, { participants: meeting.participants });
    return true;
  }

  /**
   * Confirm meeting time
   */
  static async confirmMeetingTime(meetingId: string, confirmedTime: number): Promise<boolean> {
    const meeting = await this.updateMeeting(meetingId, {
      confirmedTime,
      status: 'confirmed'
    });
    return meeting !== null;
  }

  /**
   * Get meetings by status
   */
  static async getMeetingsByStatus(status: CoordinationStatus): Promise<Meeting[]> {
    const meetings = await this.getAllMeetings();
    return meetings.filter(m => m.status === status);
  }

  /**
   * Get active meetings (not confirmed)
   */
  static async getActiveMeetings(): Promise<Meeting[]> {
    const meetings = await this.getAllMeetings();
    return meetings.filter(m => m.status !== 'confirmed');
  }

  /**
   * Clear all meetings (for testing/reset)
   */
  static async clearAll(): Promise<void> {
    await safeRemoveItem(MEETINGS_KEY);
  }

  /**
   * Get meetings count
   */
  static async getMeetingsCount(): Promise<number> {
    const meetings = await this.getAllMeetings();
    return meetings.length;
  }

  /**
   * Export all meetings as JSON string
   */
  static async exportAll(): Promise<string> {
    const meetings = await this.getAllMeetings();
    return JSON.stringify(meetings, null, 2);
  }
}
