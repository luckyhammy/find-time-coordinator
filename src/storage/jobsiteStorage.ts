import { JobsiteProgressLog, UploadStatus } from '../types';
import { safeGetItem, safeSetItem, safeRemoveItem } from './safeStorage';

const JOBSITE_LOGS_KEY = '@jobsite_logs';

export class JobsiteStorageService {
  /**
   * Save a new jobsite progress log
   */
  static async saveLog(log: JobsiteProgressLog): Promise<void> {
    const logs = await this.getAllLogs();
    logs.push(log);
    await safeSetItem(JOBSITE_LOGS_KEY, JSON.stringify(logs));
  }

  /**
   * Get all saved jobsite logs (returns [] when storage is unavailable)
   */
  static async getAllLogs(): Promise<JobsiteProgressLog[]> {
    const data = await safeGetItem(JOBSITE_LOGS_KEY);
    if (data == null) return [];
    try {
      return JSON.parse(data);
    } catch {
      return [];
    }
  }

  /**
   * Get a single log by ID
   */
  static async getLogById(id: string): Promise<JobsiteProgressLog | null> {
    const logs = await this.getAllLogs();
    return logs.find(log => log.id === id) || null;
  }

  /**
   * Update an existing log
   */
  static async updateLog(id: string, updates: Partial<JobsiteProgressLog>): Promise<JobsiteProgressLog | null> {
    const logs = await this.getAllLogs();
    const index = logs.findIndex(log => log.id === id);
    
    if (index === -1) return null;
    
    logs[index] = { ...logs[index], ...updates, updatedAt: Date.now() };
    await safeSetItem(JOBSITE_LOGS_KEY, JSON.stringify(logs));
    return logs[index];
  }

  /**
   * Delete a log by ID
   */
  static async deleteLog(id: string): Promise<boolean> {
    const logs = await this.getAllLogs();
    const filteredLogs = logs.filter(log => log.id !== id);
    
    if (filteredLogs.length === logs.length) return false;
    
    await safeSetItem(JOBSITE_LOGS_KEY, JSON.stringify(filteredLogs));
    return true;
  }

  /**
   * Get logs by upload status
   */
  static async getLogsByStatus(status: UploadStatus): Promise<JobsiteProgressLog[]> {
    const logs = await this.getAllLogs();
    return logs.filter(log => log.uploadStatus === status);
  }

  /**
   * Get all pending uploads (logs with status 'pending' or 'failed')
   */
  static async getPendingUploads(): Promise<JobsiteProgressLog[]> {
    return this.getLogsByStatus('pending');
  }

  /**
   * Mark a log as uploaded
   */
  static async markAsUploaded(id: string): Promise<boolean> {
    const log = await this.updateLog(id, {
      uploadStatus: 'uploaded',
      uploadedAt: Date.now()
    });
    return log !== null;
  }

  /**
   * Update upload status
   */
  static async updateUploadStatus(id: string, status: UploadStatus): Promise<boolean> {
    const log = await this.updateLog(id, { uploadStatus: status });
    return log !== null;
  }

  /**
   * Clear all logs (for testing/reset)
   */
  static async clearAll(): Promise<void> {
    await safeRemoveItem(JOBSITE_LOGS_KEY);
  }

  /**
   * Get logs count
   */
  static async getLogsCount(): Promise<number> {
    const logs = await this.getAllLogs();
    return logs.length;
  }

  /**
   * Export all logs as JSON string
   */
  static async exportAll(): Promise<string> {
    const logs = await this.getAllLogs();
    return JSON.stringify(logs, null, 2);
  }
}
