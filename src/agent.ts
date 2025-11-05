import OpenAI from 'openai';
import { config } from './config';
import { AgentAction } from './types';
import { LINEAR_SYSTEM_PROMPT, buildLinearPrompt } from './prompts/agent-prompt';

export class AIAgent {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: config.openaiApiKey,
    });
  }

  async decideNextAction(
    task: string,
    screenshotBase64: string,
    currentUrl: string,
    stepNumber: number,
    previousActions: string[]
  ): Promise<AgentAction> {
    const prompt = buildLinearPrompt(task, currentUrl, stepNumber, previousActions);

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: LINEAR_SYSTEM_PROMPT,
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: prompt,
              },
              {
                type: 'image_url',
                image_url: {
                  url: `data:image/png;base64,${screenshotBase64}`,
                },
              },
            ],
          },
        ],
        max_tokens: 1000,
      });

      const content = response.choices[0].message.content || '';
      return this.parseAgentResponse(content);
    } catch (error) {
      console.error('Error calling OpenAI:', error);
      throw error;
    }
  }

  private parseAgentResponse(content: string): AgentAction {
    try {
      let cleaned = content.trim();
      if (cleaned.startsWith('```json')) {
        cleaned = cleaned.replace(/^```json\n/, '').replace(/\n```$/, '');
      } else if (cleaned.startsWith('```')) {
        cleaned = cleaned.replace(/^```\n/, '').replace(/\n```$/, '');
      }

      const parsed = JSON.parse(cleaned);
      
      return {
        type: parsed.type || 'none',
        selector: parsed.selector,
        value: parsed.value,
        reasoning: parsed.reasoning || 'No reasoning provided',
        shouldCapture: parsed.shouldCapture !== false,
        description: parsed.description,
      };
    } catch (error) {
      console.error('Failed to parse agent response:', content);
      console.error('Parse error:', error);
      
      return {
        type: 'none',
        reasoning: 'Failed to parse AI response',
        shouldCapture: false,
      };
    }
  }
  
  async generateWorkflowSummary(
    task: string,
    states: Array<{ description: string; action?: string }>
  ): Promise<string> {
    const stepsDescription = states
      .map((s, i) => `${i + 1}. ${s.description}${s.action ? ` (${s.action})` : ''}`)
      .join('\n');

    const prompt = `
Generate a concise summary of this workflow:

TASK: ${task}

STEPS CAPTURED:
${stepsDescription}

Provide a 2-3 sentence summary explaining what this workflow accomplishes and the key steps involved.
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4',
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        max_tokens: 200,
      });

      return response.choices[0].message.content || 'Workflow completed.';
    } catch (error) {
      console.error('Error generating summary:', error);
      return 'Workflow completed successfully.';
    }
  }
}
