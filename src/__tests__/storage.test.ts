

const mockStore: Record<string, string> = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn((key: string) => Promise.resolve(mockStore[key] ?? null)),
  setItem: jest.fn((key: string, value: string) => {
    mockStore[key] = value;
    return Promise.resolve();
  }),
  removeItem: jest.fn((key: string) => {
    delete mockStore[key];
    return Promise.resolve();
  }),
}));

import { FindTimeStorageService } from '../storage/findtimeStorage';
import { JobsiteStorageService } from '../storage/jobsiteStorage';
import { Meeting } from '../types';

describe('FindTimeStorageService', () => {
  beforeEach(() => {
    Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  });

  it('should save and get a meeting', async () => {
    const meeting: Meeting = {
      id: 'm1',
      title: 'Sync',
      duration: 30,
      timezone: 'UTC',
      hostId: 'h1',
      hostAvailability: null,
      participants: [],
      status: 'draft',
      createdAt: 1000,
      updatedAt: 1000,
      confirmedTime: null,
    };
    await FindTimeStorageService.saveMeeting(meeting);
    const got = await FindTimeStorageService.getMeetingById('m1');
    expect(got).not.toBeNull();
    expect(got?.title).toBe('Sync');
  });

  it('should update meeting status to confirmed', async () => {
    const meeting: Meeting = {
      id: 'm2',
      title: 'Standup',
      duration: 15,
      timezone: 'America/New_York',
      hostId: 'h2',
      hostAvailability: null,
      participants: [],
      status: 'draft',
      createdAt: 2000,
      updatedAt: 2000,
      confirmedTime: null,
    };
    await FindTimeStorageService.saveMeeting(meeting);
    const ok = await FindTimeStorageService.confirmMeetingTime('m2', 3000);
    expect(ok).toBe(true);
    const updated = await FindTimeStorageService.getMeetingById('m2');
    expect(updated?.status).toBe('confirmed');
    expect(updated?.confirmedTime).toBe(3000);
  });
});

describe('JobsiteStorageService', () => {
  beforeEach(() => {
    Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  });

  it('should save and get a jobsite log', async () => {
    const log = {
      id: 'j1',
      photoUri: 'file:///photo.jpg',
      location: null,
      locationOptOut: false,
      voiceNote: { uri: null, duration: null, transcript: 'Done' },
      project: 'Tower',
      area: '1',
      trade: 'Electrical' as const,
      status: 'Completed' as const,
      progressSummary: 'Wiring done',
      risks: [],
      nextSteps: [],
      materialsOnSite: [],
      percentComplete: 100,
      tags: [],
      confidence: 0.9,
      createdAt: 5000,
      updatedAt: 5000,
      uploadStatus: 'pending' as const,
      uploadedAt: null,
    };
    await JobsiteStorageService.saveLog(log);
    const got = await JobsiteStorageService.getLogById('j1');
    expect(got).not.toBeNull();
    expect(got?.project).toBe('Tower');
    expect(got?.uploadStatus).toBe('pending');
  });

  it('should mark log as uploaded', async () => {
    const log = {
      id: 'j2',
      photoUri: null,
      location: null,
      locationOptOut: true,
      voiceNote: { uri: null, duration: null, transcript: '' },
      project: null,
      area: null,
      trade: null,
      status: null,
      progressSummary: null,
      risks: [],
      nextSteps: [],
      materialsOnSite: [],
      percentComplete: null,
      tags: [],
      confidence: 0,
      createdAt: 6000,
      updatedAt: 6000,
      uploadStatus: 'pending' as const,
      uploadedAt: null,
    };
    await JobsiteStorageService.saveLog(log);
    await JobsiteStorageService.markAsUploaded('j2');
    const updated = await JobsiteStorageService.getLogById('j2');
    expect(updated?.uploadStatus).toBe('uploaded');
    expect(updated?.uploadedAt).not.toBeNull();
  });
});
