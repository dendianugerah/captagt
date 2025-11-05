import dotenv from 'dotenv';
import { AgentConfig } from './types';

dotenv.config();

export const config: AgentConfig = {
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  linearApiToken: process.env.LINEAR_API_TOKEN,
  linearWorkspaceUrl: process.env.LINEAR_WORKSPACE_URL,
  maxSteps: 30,
  screenshotDelay: 1000,
};

export function validateConfig(): void {
  if (!config.openaiApiKey) {
    throw new Error('OPENAI_API_KEY is required in .env file');
  }
}
