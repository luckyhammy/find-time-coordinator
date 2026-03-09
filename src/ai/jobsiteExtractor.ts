import { 
  AIExtractionResult, 
  Trade, 
  ProgressStatus, 
  ValidationResult 
} from '../types';

const TRADE_KEYWORDS: Record<Trade, string[]> = {
  'Electrical': ['electric', 'electrical', 'wiring', 'circuit', 'panel', 'switchgear', ' outlet', 'lightning', 'power'],
  'Mechanical': ['mechanical', 'hvac', 'heating', 'ventilation', 'air conditioning', 'plumbing', 'pipe', 'duct'],
  'GC': ['general contractor', 'general', 'gc', 'construction', 'framing', 'drywall', 'concrete', 'foundation'],
  'Other': []
};

const STATUS_KEYWORDS: Record<ProgressStatus, string[]> = {
  'Not Started': ['not started', 'not yet started', 'hasn\'t started', 'haven\'t started', 'waiting to start'],
  'In Progress': ['in progress', 'ongoing', 'currently', 'working on', 'in progress', 'underway', 'continued'],
  'Blocked': ['blocked', 'on hold', 'waiting', 'stalled', 'stopped', 'issue', 'problem', 'delay'],
  'Completed': ['completed', 'done', 'finished', 'wrap up', 'wrapped up', 'all done', 'complete']
};

const RISK_KEYWORDS = ['risk', 'concern', 'issue', 'problem', 'delay', 'waiting on', 'blocked by', 'dependency'];
const NEXT_STEP_KEYWORDS = ['next', 'will', 'going to', 'plan to', 'should', 'need to', 'coming up'];
const MATERIAL_KEYWORDS = ['material', 'materials', 'delivered', 'on site', 'ordered', 'supplies', 'equipment'];

const TAG_KEYWORDS: Record<string, string[]> = {
  'switchgear': ['switchgear', 'switch gear'],
  'rough-in': ['rough in', 'rough-in'],
  'inspection': ['inspection', 'inspect'],
  'fixture': ['fixture', 'light', 'outlet', 'switch'],
  'conduit': ['conduit', 'conduits'],
  'pipe': ['pipe', 'piping', 'plumbing'],
  'ductwork': ['duct', 'ductwork', 'hvac'],
  'framing': ['framing', 'frame', 'stud'],
  'drywall': ['drywall', 'sheetrock', 'gypsum'],
  'concrete': ['concrete', 'slab', 'foundation'],
  'permit': ['permit', 'permits', 'approval'],
  'safety': ['safety', 'safe', 'ppe'],
  'weather': ['weather', 'rain', 'wind', 'cold', 'hot'],
};

export class JobsiteAIExtractor {
  static async extract(text: string): Promise<AIExtractionResult> {
    const lowerText = text.toLowerCase();
    
    const project = this.extractProject(lowerText);
    const area = this.extractArea(lowerText);
    const trade = this.extractTrade(lowerText);
    const status = this.extractStatus(lowerText);
    const progressSummary = this.extractProgressSummary(text);
    const risks = this.extractRisks(lowerText);
    const nextSteps = this.extractNextSteps(lowerText);
    const materialsOnSite = this.extractMaterials(lowerText);
    const percentComplete = this.extractPercentComplete(lowerText);
    const tags = this.extractTags(lowerText);
    
    const confidence = this.calculateConfidence({
      project, area, trade, status, progressSummary, risks, nextSteps, materialsOnSite, percentComplete, tags
    });

    return {
      project,
      area,
      trade,
      status,
      progress_summary: progressSummary,
      risks,
      next_steps: nextSteps,
      materials_on_site: materialsOnSite,
      percent_complete: percentComplete,
      tags,
      confidence
    };
  }

  static validate(result: AIExtractionResult): ValidationResult {
    const errors: { field: string; message: string }[] = [];

    if (result.percent_complete !== null && 
        (result.percent_complete < 0 || result.percent_complete > 100)) {
      errors.push({
        field: 'percent_complete',
        message: 'Percent complete must be between 0 and 100'
      });
    }

    if (result.confidence < 0 || result.confidence > 1) {
      errors.push({
        field: 'confidence',
        message: 'Confidence must be between 0 and 1'
      });
    }

    const hasMeaningfulData = 
      result.project || 
      result.area || 
      result.trade || 
      result.status || 
      result.progress_summary ||
      result.tags.length > 0;

    if (!hasMeaningfulData) {
      errors.push({
        field: 'general',
        message: 'Could not extract meaningful data from the input'
      });
    }

    return { isValid: errors.length === 0, errors };
  }

  private static extractProject(text: string): string | null {
    const projectPatterns = [
      /project[:\s]+([a-zA-Z0-9\s]+?)(?:\.|,|$)/i,
      /working on[:\s]+([a-zA-Z0-9\s]+?)(?:\.|,|$)/i,
      /at[:\s]+([a-zA-Z0-9\s]+?)(?:\.|,|$)/i
    ];

    for (const pattern of projectPatterns) {
      const match = text.match(pattern);
      if (match && match[1]) return match[1].trim();
    }
    return null;
  }

  private static extractArea(text: string): string | null {
    const areaPatterns = [
      /area[:\s]+([a-zA-Z0-9\s]+?)(?:\.|,|$)/i,
      /in (?:the )?([a-zA-Z0-9\s]+?) (?:area|room|floor)/i,
      /room[:\s]+([a-zA-Z0-9\s]+?)(?:\.|,|$)/i,
      /floor[:\s]+([a-zA-Z0-9\s]+?)(?:\.|,|$)/i
    ];

    for (const pattern of areaPatterns) {
      const match = text.match(pattern);
      if (match && match[1]) return match[1].trim();
    }
    return null;
  }

  private static extractTrade(text: string): Trade | null {
    for (const [trade, keywords] of Object.entries(TRADE_KEYWORDS)) {
      for (const keyword of keywords) {
        if (text.includes(keyword)) return trade as Trade;
      }
    }
    return null;
  }

  private static extractStatus(text: string): ProgressStatus | null {
    for (const [status, keywords] of Object.entries(STATUS_KEYWORDS)) {
      for (const keyword of keywords) {
        if (text.includes(keyword)) return status as ProgressStatus;
      }
    }
    return null;
  }

  private static extractProgressSummary(text: string): string {
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 10);
    
    const progressSentences = sentences.filter(s => {
      const lower = s.toLowerCase();
      return STATUS_KEYWORDS['In Progress'].some(k => lower.includes(k)) ||
             STATUS_KEYWORDS['Completed'].some(k => lower.includes(k)) ||
             lower.includes('progress') ||
             lower.includes('update');
    });

    if (progressSentences.length > 0) return progressSentences[0].trim();
    return sentences[0]?.trim() || text.substring(0, 200);
  }

  private static extractRisks(text: string): string[] {
    const risks: string[] = [];
    const sentences = text.split(/[.!?]+/);

    for (const sentence of sentences) {
      const lower = sentence.toLowerCase();
      if (RISK_KEYWORDS.some(keyword => lower.includes(keyword))) {
        if (lower.includes('risk') || lower.includes('concern') || lower.includes('issue') || lower.includes('problem')) {
          risks.push(sentence.trim());
        }
      }
    }
    return risks.slice(0, 5);
  }

  private static extractNextSteps(text: string): string[] {
    const nextSteps: string[] = [];
    const sentences = text.split(/[.!?]+/);

    for (const sentence of sentences) {
      const lower = sentence.toLowerCase();
      if (NEXT_STEP_KEYWORDS.some(keyword => lower.includes(keyword))) {
        if (lower.includes('will') || lower.includes('going to') || lower.includes('need to') || lower.includes('plan to')) {
          nextSteps.push(sentence.trim());
        }
      }
    }
    return nextSteps.slice(0, 5);
  }

  private static extractMaterials(text: string): string[] {
    const materials: string[] = [];
    const sentences = text.split(/[.!?]+/);

    for (const sentence of sentences) {
      const lower = sentence.toLowerCase();
      if (MATERIAL_KEYWORDS.some(keyword => lower.includes(keyword))) {
        const materialPatterns = [
          /(?:material|materials|supplies|equipment)[:\s]+([a-zA-Z0-9\s,]+?)(?:\.|,|$)/i,
          /([a-zA-Z]+) (?:delivered|ordered|on site|arrived)/i
        ];

        for (const pattern of materialPatterns) {
          const match = sentence.match(pattern);
          if (match && match[1]) materials.push(match[1].trim());
        }
      }
    }
    return [...new Set(materials)].slice(0, 10);
  }

  private static extractPercentComplete(text: string): number | null {
    const percentPatterns = [
      /(\d+)% complete/i,
      /(\d+) percent complete/i,
      /(\d+)% done/i,
      /(\d+) percent done/i,
      /(\d+)\s*out of\s*100/i
    ];

    for (const pattern of percentPatterns) {
      const match = text.match(pattern);
      if (match && match[1]) {
        const value = parseInt(match[1], 10);
        if (value >= 0 && value <= 100) return value;
      }
    }

    const verbalPercentages: Record<string, number> = {
      'not started': 0, 'just started': 5, 'almost done': 90,
      'half done': 50, 'halfway': 50, 'quarter': 25,
      'three quarters': 75, 'mostly done': 85, 'nearly complete': 95, 'complete': 100
    };

    for (const [word, value] of Object.entries(verbalPercentages)) {
      if (text.includes(word)) return value;
    }
    return null;
  }

  private static extractTags(text: string): string[] {
    const tags: string[] = [];
    for (const [tag, keywords] of Object.entries(TAG_KEYWORDS)) {
      for (const keyword of keywords) {
        if (text.includes(keyword) && !tags.includes(tag)) {
          tags.push(tag);
          break;
        }
      }
    }
    return tags;
  }

  private static calculateConfidence(extracted: {
    project: string | null;
    area: string | null;
    trade: Trade | null;
    status: ProgressStatus | null;
    progressSummary: string;
    risks: string[];
    nextSteps: string[];
    materialsOnSite: string[];
    percentComplete: number | null;
    tags: string[];
  }): number {
    let score = 0;
    const maxScore = 10;

    if (extracted.project) score += 1;
    if (extracted.area) score += 1;
    if (extracted.trade) score += 1;
    if (extracted.status) score += 1;
    if (extracted.progressSummary.length > 20) score += 1;
    if (extracted.risks.length > 0) score += 1;
    if (extracted.nextSteps.length > 0) score += 1;
    if (extracted.materialsOnSite.length > 0) score += 1;
    if (extracted.percentComplete !== null) score += 1;
    if (extracted.tags.length > 0) score += 1;

    return score / maxScore;
  }
}
