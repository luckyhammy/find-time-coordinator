import { JobsiteProgressLog } from '../types';
import { HTTP_UPLOAD_ENDPOINT } from '../constants/config';

export interface UploadResult {
  success: boolean;
  message: string;
  externalId?: string;
}

export interface DestinationConnector {
  id: string;
  name: string;
  upload(media: { uri: string; type: string }, metadata: Partial<JobsiteProgressLog>): Promise<UploadResult>;
}

// Mock Procore-like connector
export class ProcoreConnector implements DestinationConnector {
  id = 'procore';
  name = 'Procore';

  async upload(media: { uri: string; type: string }, metadata: Partial<JobsiteProgressLog>): Promise<UploadResult> {
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Mock successful upload
    return {
      success: true,
      message: 'Successfully uploaded to Procore',
      externalId: `procore-${Date.now()}`
    };
  }
}

// HTTP endpoint connector (can use requestbin-style endpoints)
export class HTTPConnector implements DestinationConnector {
  id = 'http';
  name = 'HTTP Endpoint';
  
  constructor(private endpoint: string = HTTP_UPLOAD_ENDPOINT) {
    this.endpoint = endpoint || HTTP_UPLOAD_ENDPOINT;
  }

  async upload(media: { uri: string; type: string }, metadata: Partial<JobsiteProgressLog>): Promise<UploadResult> {
    try {
      const formData = new FormData();
      
      // Add metadata fields
      if (metadata.project) formData.append('project', metadata.project);
      if (metadata.area) formData.append('area', metadata.area);
      if (metadata.trade) formData.append('trade', metadata.trade);
      if (metadata.status) formData.append('status', metadata.status);
      if (metadata.progressSummary) formData.append('progress_summary', metadata.progressSummary);
      if (metadata.percentComplete !== null) formData.append('percent_complete', String(metadata.percentComplete));
      if (metadata.tags) formData.append('tags', JSON.stringify(metadata.tags));
      if (metadata.risks) formData.append('risks', JSON.stringify(metadata.risks));
      if (metadata.nextSteps) formData.append('next_steps', JSON.stringify(metadata.nextSteps));
      
      // Add location if available
      if (metadata.location) {
        formData.append('location', JSON.stringify(metadata.location));
      }
      
      // Add timestamp
      formData.append('timestamp', String(Date.now()));
      
      // Note: In a real app, you'd upload the actual file
      // For now, we just send metadata
      formData.append('photo_uri', media.uri);
      
      const response = await fetch(this.endpoint, {
        method: 'POST',
        body: formData,
        headers: {
          'Accept': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        return {
          success: true,
          message: 'Successfully uploaded to HTTP endpoint',
          externalId: data?.id || `http-${Date.now()}`
        };
      } else {
        return {
          success: false,
          message: `Upload failed: ${response.status}`
        };
      }
    } catch (error) {
      return {
        success: false,
        message: `Upload error: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }
}

// Connector registry
export class ConnectorRegistry {
  private connectors: Map<string, DestinationConnector> = new Map();

  constructor() {
    // Register default connectors
    this.register(new ProcoreConnector());
    this.register(new HTTPConnector());
  }

  register(connector: DestinationConnector): void {
    this.connectors.set(connector.id, connector);
  }

  get(id: string): DestinationConnector | undefined {
    return this.connectors.get(id);
  }

  list(): DestinationConnector[] {
    return Array.from(this.connectors.values());
  }

  async upload(connectorId: string, media: { uri: string; type: string }, metadata: Partial<JobsiteProgressLog>): Promise<UploadResult> {
    const connector = this.connectors.get(connectorId);
    if (!connector) {
      return { success: false, message: `Connector not found: ${connectorId}` };
    }
    return connector.upload(media, metadata);
  }
}

export const connectorRegistry = new ConnectorRegistry();
