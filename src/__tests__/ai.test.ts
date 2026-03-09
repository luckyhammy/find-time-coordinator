// Unit tests for AI extraction and planning services

import { JobsiteAIExtractor } from '../ai/jobsiteExtractor';
import { FindTimePlanner } from '../ai/findtimePlanner';

describe('JobsiteAIExtractor', () => {
  describe('extract', () => {
    it('should extract trade from electrical keywords', async () => {
      const result = await JobsiteAIExtractor.extract('Working on electrical wiring in the main building');
      expect(result.trade).toBe('Electrical');
    });

    it('should extract trade from mechanical keywords', async () => {
      const result = await JobsiteAIExtractor.extract('HVAC installation is progress');
      expect(result.trade).toBe('Mechanical');
    });

    it('should extract trade from GC keywords', async () => {
      const result = await JobsiteAIExtractor.extract('Framing work completed today');
      expect(result.trade).toBe('GC');
    });

    it('should extract status from progress keywords', async () => {
      const result = await JobsiteAIExtractor.extract('Work is in progress on the second floor');
      expect(result.status).toBe('In Progress');
    });

    it('should extract status from completed keywords', async () => {
      const result = await JobsiteAIExtractor.extract('All work is done');
      expect(result.status).toBe('Completed');
    });

    it('should extract status from blocked keywords', async () => {
      const result = await JobsiteAIExtractor.extract('Work is blocked due to material delay');
      expect(result.status).toBe('Blocked');
    });

    it('should extract percent complete from numeric format', async () => {
      const result = await JobsiteAIExtractor.extract('We are at 50% complete with the project');
      expect(result.percent_complete).toBe(50);
    });

    it('should extract tags from keywords', async () => {
      const result = await JobsiteAIExtractor.extract('Switchgear inspection needed');
      expect(result.tags).toContain('switchgear');
      expect(result.tags).toContain('inspection');
    });

    it('should extract project name', async () => {
      const result = await JobsiteAIExtractor.extract('Project Downtown Tower is at 50%');
      expect(result.project).toBe('Downtown Tower');
    });

    it('should extract area information', async () => {
      const result = await JobsiteAIExtractor.extract('Work in room 101 is done');
      expect(result.area).toBe('101');
    });
  });

  describe('validate', () => {
    it('should validate correct data', () => {
      const result = JobsiteAIExtractor.validate({
        project: 'Test',
        area: 'Room 1',
        trade: 'Electrical',
        status: 'In Progress',
        progress_summary: 'Test summary',
        risks: [],
        next_steps: [],
        materials_on_site: [],
        percent_complete: 50,
        tags: ['test'],
        confidence: 0.8
      });
      expect(result.isValid).toBe(true);
    });

    it('should reject invalid percent', () => {
      const result = JobsiteAIExtractor.validate({
        project: null,
        area: null,
        trade: null,
        status: null,
        progress_summary: '',
        risks: [],
        next_steps: [],
        materials_on_site: [],
        percent_complete: 150,
        tags: [],
        confidence: 0.5
      });
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.field === 'percent_complete')).toBe(true);
    });

    it('should reject invalid confidence', () => {
      const result = JobsiteAIExtractor.validate({
        project: null,
        area: null,
        trade: null,
        status: null,
        progress_summary: '',
        risks: [],
        next_steps: [],
        materials_on_site: [],
        percent_complete: null,
        tags: [],
        confidence: 1.5
      });
      expect(result.isValid).toBe(false);
    });

    it('should reject empty data', () => {
      const result = JobsiteAIExtractor.validate({
        project: null,
        area: null,
        trade: null,
        status: null,
        progress_summary: '',
        risks: [],
        next_steps: [],
        materials_on_site: [],
        percent_complete: null,
        tags: [],
        confidence: 0.1
      });
      expect(result.isValid).toBe(false);
    });
  });
});

describe('FindTimePlanner', () => {
  describe('parseConstraints', () => {
    it('should parse afternoon preference', () => {
      const constraints = FindTimePlanner.parseConstraints('Prefer afternoon meetings');
      expect(constraints.some(c => c.value === 'afternoon')).toBe(true);
    });

    it('should parse morning preference', () => {
      const constraints = FindTimePlanner.parseConstraints('Morning is better');
      expect(constraints.some(c => c.value === 'morning')).toBe(true);
    });

    it('should parse friday avoidance', () => {
      const constraints = FindTimePlanner.parseConstraints('Avoid Fridays please');
      expect(constraints.some(c => c.value === 'friday')).toBe(true);
    });

    it('should parse this week constraint', () => {
      const constraints = FindTimePlanner.parseConstraints('This week only');
      expect(constraints.some(c => c.value === 'this_week')).toBe(true);
    });

    it('should return empty for no constraints', () => {
      const constraints = FindTimePlanner.parseConstraints('Hello');
      expect(constraints).toHaveLength(0);
    });
  });

  describe('rankMeetingTimes', () => {
    it('should return empty for no availability', () => {
      const availability = new Map<string, any[]>();
      const result = FindTimePlanner.rankMeetingTimes(availability, [], 30, 30);
      expect(result.proposals).toHaveLength(0);
    });

    it('should find overlapping windows', () => {
      const availability = new Map<string, any[]>();
      const now = Date.now();
      const window = { startTime: now, endTime: now + 60 * 60 * 1000 };
      
      availability.set('user1', [window]);
      availability.set('user2', [window]);
      
      const result = FindTimePlanner.rankMeetingTimes(availability, [], 30, 30);
      expect(result.proposals.length).toBeGreaterThan(0);
    });
  });

  describe('summarizeConflicts', () => {
    it('should detect conflicts', () => {
      const availability = new Map<string, any[]>();
      const now = Date.now();
      
      availability.set('user1', [{ startTime: now, endTime: now + 60 * 60 * 1000 }]);
      availability.set('user2', [{ startTime: now + 2 * 60 * 60 * 1000, endTime: now + 3 * 60 * 60 * 1000 }]);
      
      const names = new Map([['user1', 'Alice'], ['user2', 'Bob']]);
      const result = FindTimePlanner.summarizeConflicts(availability, now + 30 * 60 * 1000, names);
      
      expect(result.conflicts.length).toBeGreaterThan(0);
    });

    it('should handle no conflicts', () => {
      const availability = new Map<string, any[]>();
      const now = Date.now();
      const window = { startTime: now, endTime: now + 60 * 60 * 1000 };
      
      availability.set('user1', [window]);
      availability.set('user2', [window]);
      
      const names = new Map([['user1', 'Alice'], ['user2', 'Bob']]);
      const result = FindTimePlanner.summarizeConflicts(availability, now + 30 * 60 * 1000, names);
      
      expect(result.conflicts).toHaveLength(0);
    });
  });
});
