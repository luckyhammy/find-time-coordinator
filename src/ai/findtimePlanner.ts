import {
  TimeWindow,
  TimeProposal,
  RankMeetingTimesResult,
  SummarizeConflictsResult,
  ConflictInfo,
  AgentConstraint,
  MeetingDuration
} from '../types';

export class FindTimePlanner {
  static rankMeetingTimes(
    availability: Map<string, TimeWindow[]>,
    constraints: AgentConstraint[],
    duration: MeetingDuration,
    durationMinutes: number = 30
  ): RankMeetingTimesResult {
    const proposals: TimeProposal[] = [];
    const constraintsConsidered: string[] = [];
    const allWindows = this.findOverlappingWindows(availability, durationMinutes);
    
    if (allWindows.length === 0) {
      return { proposals: [], reasoning: "No overlapping availability found", constraintsConsidered: [] };
    }

    const scoredWindows = allWindows.map(window => {
      let score = this.calculateOverlapScore(window, availability);
      for (const constraint of constraints) {
        const constraintScore = this.applyConstraint(window, constraint);
        score += constraintScore;
        if (constraintScore !== 0) {
          constraintsConsidered.push(`${constraint.type} ${constraint.dimension}: ${constraint.value}`);
        }
      }
      return { window, score };
    });

    scoredWindows.sort((a, b) => b.score - a.score);
    const topWindows = scoredWindows.slice(0, 3);
    
    for (const { window, score } of topWindows) {
      const availableParticipants = this.getAvailableParticipants(window, availability);
      proposals.push({
        id: `proposal-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        startTime: window.startTime,
        endTime: window.endTime,
        score,
        reasoning: this.generateReasoning(window, availableParticipants, constraints),
        availableParticipants
      });
    }

    return { 
      proposals, 
      reasoning: proposals.length > 0 ? `Found ${proposals.length} optimal time slots` : "No suitable times found",
      constraintsConsidered: [...new Set(constraintsConsidered)] 
    };
  }

  static summarizeConflicts(
    availability: Map<string, TimeWindow[]>,
    chosenTime: number,
    participantNames: Map<string, string>
  ): SummarizeConflictsResult {
    const conflicts: ConflictInfo[] = [];
    const recommendations: string[] = [];

    for (const [participantId, windows] of availability.entries()) {
      const isAvailable = windows.some(w => chosenTime >= w.startTime && chosenTime < w.endTime);
      if (!isAvailable) {
        const name = participantNames.get(participantId) || participantId;
        const nextAvailable = this.findNextAvailable(windows, chosenTime);
        let reason = "Not available at this time";
        if (nextAvailable) {
          const timeUntil = Math.round((nextAvailable.startTime - chosenTime) / 60000);
          if (timeUntil > 0) {
            reason = `Available in ${timeUntil} minutes`;
          }
          recommendations.push(`Consider ${this.formatTime(nextAvailable.startTime)} for ${name}`);
        }
        conflicts.push({ participantId, participantName: name, reason });
      }
    }

    return { 
      summary: conflicts.length === 0 ? "All available" : `${conflicts.length} conflict(s)`,
      conflicts, 
      recommendations 
    };
  }

  static parseConstraints(message: string): AgentConstraint[] {
    const constraints: AgentConstraint[] = [];
    const lower = message.toLowerCase();
    if (lower.includes('afternoon')) constraints.push({ type: 'prefer', dimension: 'timeOfDay', value: 'afternoon' });
    if (lower.includes('morning')) constraints.push({ type: 'prefer', dimension: 'timeOfDay', value: 'morning' });
    if (lower.includes('avoid friday') || lower.includes('fridays')) constraints.push({ type: 'avoid', dimension: 'dayOfWeek', value: 'friday' });
    if (lower.includes('this week')) constraints.push({ type: 'require', dimension: 'dateRange', value: 'this_week' });
    return constraints;
  }

  /**
   * Find time slots of length durationMinutes where every person in availability
   * has at least one window containing the slot. Works for 1 person (any long-enough window)
   * or many (true overlap).
   */
  private static findOverlappingWindows(availability: Map<string, TimeWindow[]>, durationMinutes: number): TimeWindow[] {
    const people = Array.from(availability.entries());
    if (people.length === 0) return [];
    const durationMs = durationMinutes * 60 * 1000;
    const candidateStarts = new Set<number>();
    for (const [, windows] of people) {
      for (const w of windows) {
        if (w.endTime - w.startTime >= durationMs) {
          candidateStarts.add(w.startTime);
          candidateStarts.add(Math.max(w.startTime, w.endTime - durationMs));
        }
      }
    }
    const overlaps: TimeWindow[] = [];
    for (const S of candidateStarts) {
      const end = S + durationMs;
      const worksForAll = people.every(([, windows]) =>
        windows.some((w) => w.startTime <= S && w.endTime >= end)
      );
      if (worksForAll) overlaps.push({ startTime: S, endTime: end });
    }
    const byStart = new Map<number, TimeWindow>();
    for (const w of overlaps) byStart.set(w.startTime, w);
    return Array.from(byStart.values()).sort((a, b) => a.startTime - b.startTime);
  }

  private static calculateOverlapScore(window: TimeWindow, availability: Map<string, TimeWindow[]>): number {
    let total = 0;
    for (const windows of availability.values()) {
      for (const w of windows) {
        const start = Math.max(window.startTime, w.startTime);
        const end = Math.min(window.endTime, w.endTime);
        total += Math.max(0, (end - start) / 60000);
      }
    }
    return total / availability.size;
  }

  private static applyConstraint(window: TimeWindow, constraint: AgentConstraint): number {
    const date = new Date(window.startTime);
    if (constraint.dimension === 'timeOfDay') {
      const hour = date.getHours();
      if (constraint.type === 'prefer') {
        if (constraint.value === 'afternoon' && hour >= 12 && hour < 17) return 20;
        if (constraint.value === 'morning' && hour >= 9 && hour < 12) return 20;
      }
    }
    if (constraint.dimension === 'dayOfWeek') {
      const dayNum = date.getDay();
      const dayMap: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
      if (constraint.type === 'avoid' && dayMap[constraint.value] === dayNum) return -50;
    }
    return 0;
  }

  private static getAvailableParticipants(window: TimeWindow, availability: Map<string, TimeWindow[]>): string[] {
    const available: string[] = [];
    for (const [id, windows] of availability.entries()) {
      if (windows.some(w => window.startTime >= w.startTime && window.endTime <= w.endTime)) {
        available.push(id);
      }
    }
    return available;
  }

  private static findNextAvailable(windows: TimeWindow[], afterTime: number): TimeWindow | null {
    const sorted = [...windows].sort((a, b) => a.startTime - b.startTime);
    return sorted.find(w => w.startTime > afterTime) || null;
  }

  private static formatTime(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }

  private static generateReasoning(window: TimeWindow, availableParticipants: string[], constraints: AgentConstraint[]): string {
    const date = new Date(window.startTime);
    const day = date.toLocaleDateString('en-US', { weekday: 'long' });
    const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return `${day} ${time} - Works for ${availableParticipants.length} participants`;
  }
}
