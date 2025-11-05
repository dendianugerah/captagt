export interface UIState {
  stepNumber: number;
  description: string;
  screenshotPath: string;
  timestamp: string;
  url: string;
  action?: string;
}

export interface Task {
  id: string;
  query: string;
  app: string;
  states: UIState[];
  startTime: string;
  endTime?: string;
  status: 'in-progress' | 'completed' | 'failed';
}

export interface AgentAction {
  type: 'click' | 'type' | 'press' | 'wait' | 'navigate' | 'scroll' | 'complete' | 'none';
  selector?: string;
  value?: string;
  reasoning: string;
  shouldCapture: boolean;
  description?: string;
}

export interface AgentConfig {
  openaiApiKey: string;
  linearApiToken?: string;
  linearWorkspaceUrl?: string;
  maxSteps?: number;
  screenshotDelay?: number;
}
